// AI coaching for one finished test (spec F12/F13). Runs after the test is saved (next/server
// after()), so the owner sees the report at once and the coaching panel fills in when it is done.
//
//   start_coaching   ownership + daily limits, in the database (migration 0005)
//   privateChat      verified enclave, encrypted request, receipt (channel.ts)
//   checkAnswer      every number and trade id from the engine, no advice (check.ts)
//   finish_coaching  verified with its evidence, or failed with the reason shown on the report
//
// Only findings and the agent's trade reasons for the trades they name are sent; never the file.

import 'server-only';
import type { EvaluationResult } from '@engine/engine.ts';
import { database } from '@/lib/server/database';
import { ChannelError, privateChat } from './channel';
import { checkAnswer, parseAnswer, type CheckResult } from './check';
import { buildFindings, SYSTEM_PROMPT } from './findings';

export const COACHING_MODEL = 'gemma-4-31b';
const MAX_TOKENS = 3000;
/** Attempts per user and for the whole app in any 24 hours (only attempts that reached the paid step count). */
export const USER_DAILY_LIMIT = 20;
const APP_DAILY_LIMIT = 300;
/** A pending attempt older than this is shown as not finished (the Worker's background time ran out). */
export const PENDING_TIMEOUT_MS = 90_000;

type Outcome =
  | { state: 'verified'; text: string; checks: CheckResult[]; attestation: unknown; receipt: unknown; paid: true; chargeUsd: number | null; replyProven: boolean }
  | { state: 'failed'; reason: string; checks?: CheckResult[]; paid: boolean; chargeUsd?: number | null };

async function finish(userId: string, attemptId: string, outcome: Outcome) {
  const { error } = await database().rpc('finish_coaching', { p_user_id: userId, p_attempt_id: attemptId, p_outcome: outcome });
  if (error) console.error(`coaching ${attemptId}: could not record the outcome: ${error.message}`);
}

/** Runs one coaching attempt for a finished run. Never throws: every outcome is recorded. */
export async function coachRun(userId: string, runId: string, result: EvaluationResult, agentLabel: string, assets: string[]) {
  const { data, error } = await database().rpc('start_coaching', {
    p_user_id: userId, p_run_id: runId, p_model: COACHING_MODEL, p_user_limit: USER_DAILY_LIMIT, p_global_limit: APP_DAILY_LIMIT,
  });
  if (error) { console.error(`coaching for run ${runId} did not start: ${error.message}`); return; }
  const start = data as { attemptId: string; state: 'pending' | 'failed' };
  if (start.state !== 'pending') return; // over a limit: already recorded with its reason

  const apiKey = process.env.OFFROUTER_API_KEY;
  if (!apiKey) {
    await finish(userId, start.attemptId, { state: 'failed', reason: 'AI coaching is not set up on this server yet.', paid: false });
    return;
  }

  let paid = false;
  try {
    const findings = buildFindings(result, agentLabel);
    const reply = await privateChat(apiKey, COACHING_MODEL, [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Findings:\n${JSON.stringify(findings, null, 2)}` },
    ], MAX_TOKENS, {
      beforePaidCall: async () => {
        paid = true;
        await database().rpc('mark_coaching_paid', { p_attempt_id: start.attemptId });
      },
    });
    const answer = parseAnswer(reply.content);
    const checks = checkAnswer(answer, findings, result.tradeLog.map((entry) => entry.trade.tradeId), assets);
    const failedCheck = checks.find((check) => !check.ok);
    if (failedCheck || !answer) {
      await finish(userId, start.attemptId, {
        state: 'failed', paid: true, chargeUsd: reply.chargeUsd, checks,
        reason: `The model's answer was discarded because it failed a check (${failedCheck?.name ?? 'answer is the requested JSON'}).`,
      });
      return;
    }
    await finish(userId, start.attemptId, {
      state: 'verified', text: JSON.stringify(answer), checks, paid: true,
      attestation: reply.attestation, receipt: reply.receipt, chargeUsd: reply.chargeUsd, replyProven: reply.replyProven,
    });
  } catch (error) {
    const known = error instanceof ChannelError;
    const reason = known ? error.message : 'Coaching stopped because of an unexpected error.';
    if (!known) console.error(`coaching ${start.attemptId}: ${(error as Error).stack ?? error}`);
    await finish(userId, start.attemptId, { state: 'failed', reason, paid: known ? error.paid || paid : paid });
  }
}
