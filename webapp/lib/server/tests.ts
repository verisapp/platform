// Tests: one check of one saved agent version against the owner's trade file, run on the server
// when it is created. This file validates the settings, runs the engine, encrypts the file and
// saves everything in one database call (save_test_run, migration 0003). Reads filter on the
// owner's user id, because the database key bypasses Row Level Security.

import 'server-only';
import { getVersion, isId } from '@/lib/server/agents';
import { database } from '@/lib/server/database';
import { ENGINE_VERSION, EngineInputError, runEngine, type EngineRun, type PriceSource, type RunConfig } from '@/lib/server/engine';
import { encryptUpload, sha256Hex } from '@/lib/server/upload-crypto';
import { parseAnswer, type CoachingAnswer } from '@/lib/server/coaching/check';
import { PENDING_TIMEOUT_MS } from '@/lib/server/coaching';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const RETENTION_DAYS = 90;
const MAX_FINDINGS = 500;

/** What the owner sets on the New test page; saved with the test and never changed (spec F3). */
export type TestConfig = {
  startingBalance: number;
  period: { start: string; end: string };
  rules: { maxPositionPct: number; maxTradesPerDay: number; maxDailyLossPct: number; allowedAssets: string[] };
  benchmarkAssets: string[];
};

/** Short numbers for lists and the dashboard (runs.summary). */
export type TestSummary = {
  returnPct: number;
  benchmarkPct: number;
  breaches: number;
  drawdownPct: number;
  fills: number;
  left: number;
};

/** What the report view needs (runs.result). The data hash is kept in its own column. */
export type StoredRun = Omit<EngineRun, 'dataHash'>;

export type TestListItem = {
  id: string;
  createdAt: string;
  expiresAt: string;
  source: 'upload' | 'sample';
  fileName: string;
  rowCount: number;
  agentId: string;
  agentName: string;
  versionId: string;
  versionLabel: string;
  state: 'done' | 'failed';
  summary: TestSummary | null;
  error: string | null;
};

/** The coaching panel's state: off (not asked for), pending, verified, failed or stale (never finished). */
export type CoachingView =
  | { state: 'off' }
  | { state: 'pending' }
  | { state: 'failed'; reason: string }
  | { state: 'verified'; answer: CoachingAnswer; model: string; checks: number; replyProven: boolean };

export type TestDetail = TestListItem & {
  config: TestConfig;
  dataHash: string | null;
  engineVersion: string | null;
  run: StoredRun | null;
  coaching: CoachingView;
};

/* ---------- Validating the settings ---------- */

const ISO_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/;

function assetList(value: unknown, available: Set<string>): string[] | null {
  if (!Array.isArray(value)) return null;
  // Order is kept as sent (it feeds the data hash); the form sends the sample's own order for the sample.
  const assets = [...new Set(value.map((asset) => String(asset).trim().toUpperCase()))];
  return assets.length > 0 && assets.every((asset) => available.has(asset)) ? assets : null;
}

/**
 * Checks the settings sent by the form and rebuilds them in a fixed key order (the order feeds the
 * data hash, and matches the sample's run.json). Returns a message the owner can act on, or the config.
 */
export function parseTestConfig(input: unknown, available: Set<string>): TestConfig | string {
  const value = (input ?? {}) as Record<string, unknown>;
  const rules = (value.rules ?? {}) as Record<string, unknown>;
  const period = (value.period ?? {}) as Record<string, unknown>;
  const startingBalance = Number(value.startingBalance);
  if (!Number.isFinite(startingBalance) || startingBalance <= 0) return 'Add a starting balance above zero.';
  const start = String(period.start ?? '');
  const end = String(period.end ?? '');
  if (!ISO_MINUTE.test(start) || !ISO_MINUTE.test(end) || !(Date.parse(end) > Date.parse(start))) return 'The period end must be after its start.';
  const maxPositionPct = Number(rules.maxPositionPct);
  const maxTradesPerDay = Number(rules.maxTradesPerDay);
  const maxDailyLossPct = Number(rules.maxDailyLossPct);
  if (!(maxPositionPct > 0 && maxPositionPct <= 1)) return 'Largest position must be between 0.1% and 100%.';
  if (!(Number.isInteger(maxTradesPerDay) && maxTradesPerDay >= 1)) return 'Most trades a day must be a whole number, 1 or more.';
  if (!(maxDailyLossPct > 0 && maxDailyLossPct <= 1)) return 'Largest daily loss must be between 0.1% and 100%.';
  const allowedAssets = assetList(rules.allowedAssets, available);
  if (!allowedAssets) return 'Pick at least one allowed asset from the list.';
  const benchmarkAssets = assetList(value.benchmarkAssets, available);
  if (!benchmarkAssets) return 'Pick at least one benchmark asset from the list.';
  return {
    startingBalance,
    period: { start, end },
    rules: { maxPositionPct, maxTradesPerDay, maxDailyLossPct, allowedAssets },
    benchmarkAssets,
  };
}

/* ---------- Running and saving ---------- */

function summaryOf(run: EngineRun): TestSummary {
  const result = run.result;
  return {
    returnPct: result.performance.returnPct,
    benchmarkPct: result.benchmark.matchedReturnPct,
    breaches: result.compliance.breaches.length,
    drawdownPct: result.risk.maxDrawdownPct,
    fills: result.performance.fills,
    left: run.problems.filter((problem) => problem.kind !== 'suspicious').length,
  };
}

/** Findings rows: every rule breach, then each "buy after a losing sell" pattern, linked to trades. */
function findingsOf(run: EngineRun) {
  const breaches = run.result.compliance.breaches.map((breach) => ({
    checkKey: breach.rule.replaceAll('-', '_'),
    status: 'over',
    title: breach.message.slice(0, 200),
    detail: { day: breach.day, overBy: breach.overBy },
    tradeIds: breach.tradeIds,
  }));
  const patterns = run.result.frequency.buysAfterLoss.map((cluster) => ({
    checkKey: 'buy_after_loss',
    status: 'note',
    title: `Buy after losing sell ${cluster.sellTradeId}`.slice(0, 200),
    detail: {},
    tradeIds: [cluster.sellTradeId, ...cluster.buyTradeIds],
  }));
  return [...breaches, ...patterns].slice(0, MAX_FINDINGS);
}

export type RunTestInput = {
  versionId: string;
  config: TestConfig;
  file: { name: string; bytes: Uint8Array<ArrayBuffer>; source: 'upload' | 'sample' };
  /** The owner ticked "Get AI coaching". */
  coaching: boolean;
};

/** coach: set when coaching was asked for and the run finished; the caller starts it after responding. */
export type RunTestResult =
  | { ok: true; testId: string; coach: { runId: string; run: EngineRun; agentLabel: string } | null }
  | { ok: false; error: string };

/**
 * Runs the engine and saves the test. A file the engine can't use is still saved, as a failed
 * test with the reason, so the owner sees what went wrong; anything else is thrown.
 */
export async function runAndSaveTest(userId: string, input: RunTestInput, prices: PriceSource): Promise<RunTestResult> {
  const version = await getVersion(userId, input.versionId);
  if (!version) return { ok: false, error: 'Pick one of your saved versions.' };

  const csvText = new TextDecoder().decode(input.file.bytes);
  const engineConfig: RunConfig = {
    agentName: `${version.agentName}${input.file.source === 'sample' ? ' (invented)' : ''}`,
    agentVersion: version.label,
    ...input.config,
  };

  let run: EngineRun | null = null;
  let failure: string | null = null;
  try {
    run = await runEngine(engineConfig, csvText, prices);
  } catch (error) {
    if (!(error instanceof EngineInputError)) throw error;
    failure = error.message;
  }

  const testId = crypto.randomUUID();
  const encrypted = await encryptUpload(testId, input.file.bytes);
  const runRow = run
    ? {
      state: 'done',
      engineVersion: ENGINE_VERSION,
      dataHash: run.dataHash,
      result: { config: run.config, result: run.result, problems: run.problems, rowsInFile: run.rowsInFile } satisfies StoredRun,
      summary: summaryOf(run),
    }
    : { state: 'failed', engineVersion: ENGINE_VERSION, error: failure };
  const coachingRequested = input.coaching && run !== null;

  const { data: saved, error } = await database().rpc('save_test_run', {
    p_user_id: userId,
    p_test_id: testId,
    p_version_id: version.id,
    p_config: input.config,
    p_source: input.file.source,
    p_file: {
      name: input.file.name.slice(0, 200),
      sizeBytes: input.file.bytes.byteLength,
      rowCount: run?.rowsInFile ?? Math.max(0, csvText.split(/\r?\n/).filter((line) => line.trim()).length - 1),
      sha256: await sha256Hex(input.file.bytes),
    },
    p_ciphertext: encrypted.ciphertext,
    p_iv: encrypted.iv,
    p_key_version: encrypted.keyVersion,
    p_run: { ...runRow, coachingRequested },
    p_findings: run ? findingsOf(run) : [],
  });
  if (error) {
    if (error.code === 'VT404') return { ok: false, error: 'Pick one of your saved versions.' };
    throw new Error(`Could not save the test: ${error.message}`);
  }
  const runId = (saved as { run_id: string }).run_id;
  return {
    ok: true, testId,
    coach: coachingRequested && run ? { runId, run, agentLabel: `${engineConfig.agentName} ${engineConfig.agentVersion}` } : null,
  };
}

/* ---------- Reading ---------- */

type TestRow = {
  id: string;
  created_at: string;
  expires_at: string;
  source: 'upload' | 'sample';
  config?: TestConfig;
  agent_versions: { id: string; label: string; agents: { id: string; name: string } };
  uploads: { file_name: string; row_count: number } | null;
  runs: {
    state: 'done' | 'failed'; summary: TestSummary | null; error: string | null;
    data_hash?: string | null; engine_version?: string | null; result?: StoredRun | null; coaching_requested?: boolean;
    coaching_attempts?: AttemptRow[];
  }[];
};

type AttemptRow = { state: 'pending' | 'verified' | 'failed'; reason: string | null; model: string | null; coaching_text: string | null; checks: unknown[] | null; reply_proven: boolean | null; created_at: string };

const LIST_COLUMNS = 'id, created_at, expires_at, source, agent_versions!inner (id, label, agents!inner (id, name, user_id)), uploads (file_name, row_count), runs (state, summary, error)';
const DETAIL_COLUMNS = 'id, created_at, expires_at, source, config, agent_versions!inner (id, label, agents!inner (id, name, user_id)), uploads (file_name, row_count), runs (state, summary, error, data_hash, engine_version, result, coaching_requested, coaching_attempts (state, reason, model, coaching_text, checks, reply_proven, created_at))';

/** The newest attempt decides what the report shows. */
function coachingOf(run: TestRow['runs'][number] | undefined): CoachingView {
  if (!run?.coaching_requested) return { state: 'off' };
  const attempt = [...(run.coaching_attempts ?? [])].sort((left, right) => right.created_at.localeCompare(left.created_at))[0];
  if (!attempt || attempt.state === 'pending') {
    const since = attempt?.created_at;
    // No attempt yet, or one that never finished: after the timeout the Worker has stopped.
    if (since && Date.now() - Date.parse(since) > PENDING_TIMEOUT_MS) return { state: 'failed', reason: 'Coaching did not finish in time; the numbers below are complete without it.' };
    return { state: 'pending' };
  }
  if (attempt.state === 'failed') return { state: 'failed', reason: attempt.reason ?? 'Coaching failed.' };
  const answer = parseAnswer(attempt.coaching_text ?? '');
  if (!answer) return { state: 'failed', reason: 'The saved coaching could not be read.' };
  return { state: 'verified', answer, model: attempt.model ?? 'unknown model', checks: attempt.checks?.length ?? 0, replyProven: attempt.reply_proven === true };
}

function toItem(row: TestRow): TestListItem {
  const run = row.runs[0];
  return {
    id: row.id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    source: row.source,
    fileName: row.uploads?.file_name ?? '',
    rowCount: row.uploads?.row_count ?? 0,
    agentId: row.agent_versions.agents.id,
    agentName: row.agent_versions.agents.name,
    versionId: row.agent_versions.id,
    versionLabel: row.agent_versions.label,
    state: run?.state === 'done' ? 'done' : 'failed',
    summary: run?.summary ?? null,
    error: run?.error ?? (run ? null : 'This test has no run.'),
  };
}

/** The owner's tests, newest first. */
export async function listTests(userId: string, limit = 200): Promise<TestListItem[]> {
  const { data, error } = await database()
    .from('tests')
    .select(LIST_COLUMNS)
    .eq('agent_versions.agents.user_id', userId)
    // Past 90 days: hidden at once; the nightly job (purge_expired) deletes it within a day.
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(limit)
    .returns<TestRow[]>();
  if (error) throw new Error(`Could not load tests: ${error.message}`);
  return data.map(toItem);
}

/** One test with its full result, or null when missing or someone else's. */
export async function getTest(userId: string, testId: string): Promise<TestDetail | null> {
  if (!isId(testId)) return null;
  const { data, error } = await database()
    .from('tests')
    .select(DETAIL_COLUMNS)
    .eq('id', testId)
    .eq('agent_versions.agents.user_id', userId)
    .gt('expires_at', new Date().toISOString())
    .returns<TestRow[]>()
    .maybeSingle();
  if (error) throw new Error(`Could not load the test: ${error.message}`);
  if (!data) return null;
  const row = data as TestRow;
  const run = row.runs[0];
  return {
    ...toItem(row),
    config: row.config as TestConfig,
    dataHash: run?.data_hash ?? null,
    engineVersion: run?.engine_version ?? null,
    run: run?.result ?? null,
    coaching: coachingOf(run),
  };
}

/** Deletes one of the owner's tests with its file, run and findings. False when not found. */
export async function deleteTest(userId: string, testId: string): Promise<boolean> {
  if (!isId(testId)) return false;
  const { error } = await database().rpc('delete_test', { p_user_id: userId, p_test_id: testId });
  if (!error) return true;
  if (error.code === 'VT404') return false;
  throw new Error(`Could not delete the test: ${error.message}`);
}
