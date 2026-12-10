'use client';

// New test form, ported from prototype/js/demo/pages/new-test.js: pick a saved version, add the
// trade file, set the account, rules and benchmark, then run. The browser only previews the file
// (rows, dates, assets) to fill in the period and chips; the server checks everything again and
// runs the engine (lib/server/test-actions.ts).

import Link from 'next/link';
import { useActionState, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { parseCsv } from '@engine/csv.ts';
import { REQUIRED_COLUMNS } from '@engine/validate.ts';
import { Icon } from '@/components/ui/Icon';
import { startTest } from '@/lib/server/test-actions';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const DAY_MS = 86_400_000;
const SAMPLE_PATH = '/data/sample/sample-trades.csv';

/** The invented sample's own settings (public/data/sample/sample-run.json), in its own asset order,
 *  so a sample test reproduces the public sample report exactly. */
const SAMPLE = {
  startingBalance: 10000,
  period: { start: '2026-11-03T00:00:00Z', end: '2026-12-03T00:00:00Z' },
  rules: { maxPositionPct: 0.25, maxTradesPerDay: 6, maxDailyLossPct: 0.04, allowedAssets: ['NVDA', 'META', 'TSLA'] },
  benchmarkAssets: ['NVDA', 'META', 'TSLA'],
};

export type VersionOption = { id: string; label: string; notes: string; agentId: string; agentName: string };

type FileInfo = { name: string; rows: number; first: number | null; last: number | null; assets: string[]; source: 'upload' | 'sample' };
type Group = 'allowed' | 'benchmark';

const day = (time: number) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const isoToLocal = (time: number | string) => new Date(time).toISOString().slice(0, 16);
const localToIso = (value: string) => (value ? `${value}:00Z` : '');

/** Reads the file in the browser for the preview. Throws a message for the owner. */
function preview(text: string): Omit<FileInfo, 'name' | 'source'> {
  const parsed = parseCsv(text);
  const missing = REQUIRED_COLUMNS.filter((column) => !parsed.headers.includes(column));
  if (missing.length) throw new Error(`This file is missing required columns: ${missing.join(', ')}. Nothing was saved.`);
  if (!parsed.records.length) throw new Error('This file has a header but no trade rows.');
  const times = parsed.records.map((record) => Date.parse(record.values.time ?? '')).filter(Number.isFinite);
  const assets = [...new Set(parsed.records.map((record) => (record.values.asset ?? '').trim().toUpperCase()).filter(Boolean))].sort();
  return { rows: parsed.records.length, first: times.length ? Math.min(...times) : null, last: times.length ? Math.max(...times) : null, assets };
}

export function NewTestForm({ versions, selectedVersionId, available }: {
  versions: VersionOption[];
  selectedVersionId: string;
  available: string[];
}) {
  const [state, action, pending] = useActionState(startTest, { error: '' });
  const fileInput = useRef<HTMLInputElement>(null);
  const [versionId, setVersionId] = useState(selectedVersionId);
  const [file, setFile] = useState<FileInfo | null>(null);
  // Controlled, so React's reset after a failed run keeps the owner's choice.
  const [coaching, setCoaching] = useState(true);
  const [fileError, setFileError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [startingBalance, setStartingBalance] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [maxPositionPct, setMaxPositionPct] = useState('25');
  const [maxTradesPerDay, setMaxTradesPerDay] = useState('6');
  const [maxDailyLossPct, setMaxDailyLossPct] = useState('4');
  const [chips, setChips] = useState<Record<Group, string[]>>({ allowed: [], benchmark: [] });
  const [touched, setTouched] = useState<Record<Group, boolean>>({ allowed: false, benchmark: false });

  // React resets the form after the action returns, which empties the file input. If the server
  // refused the test, ask for the file again instead of showing a file that would not be sent.
  useEffect(() => {
    if (!state.error) return;
    if (fileInput.current && !fileInput.current.files?.length) {
      setFile((current) => (current?.source === 'upload' ? null : current));
    }
  }, [state]);

  const version = versions.find((item) => item.id === versionId);
  const agents = useMemo(() => {
    const byAgent = new Map<string, VersionOption[]>();
    for (const item of versions) byAgent.set(item.agentId, [...(byAgent.get(item.agentId) ?? []), item]);
    return [...byAgent.values()];
  }, [versions]);

  /* ---------- File ---------- */

  /** Shows the file's preview. fromSample: the sample sets its own period and chips, so leave them. */
  const applyFile = (text: string, name: string, source: FileInfo['source'], fromSample: boolean) => {
    const info = { ...preview(text), name, source };
    setFile(info);
    if (fromSample) return;
    if (info.first !== null && info.last !== null) {
      setPeriodStart(isoToLocal(Math.floor(info.first / DAY_MS) * DAY_MS));
      setPeriodEnd(isoToLocal((Math.floor(info.last / DAY_MS) + 1) * DAY_MS));
    }
    const traded = info.assets.filter((asset) => available.includes(asset));
    setChips((current) => ({
      allowed: touched.allowed ? current.allowed : traded,
      benchmark: touched.benchmark ? current.benchmark : traded,
    }));
  };

  const clearFile = () => {
    setFile(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const acceptFile = async (picked: File | undefined) => {
    setFileError('');
    if (!picked) return;
    if (picked.size > MAX_FILE_BYTES) { clearFile(); setFileError('This file is larger than 5 MB. Split it by period and test each part.'); return; }
    try {
      applyFile(await picked.text(), picked.name, 'upload', false);
    } catch (error) {
      clearFile();
      setFileError(error instanceof Error ? error.message : 'The file could not be read.');
    }
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped && fileInput.current) {
      // Put the dropped file into the input, so it is sent with the form.
      const transfer = new DataTransfer();
      transfer.items.add(dropped);
      fileInput.current.files = transfer.files;
    }
    void acceptFile(dropped);
  };

  const loadSample = async () => {
    setFileError('');
    const text = await fetch(SAMPLE_PATH).then((response) => response.text());
    if (fileInput.current) fileInput.current.value = '';
    setStartingBalance(String(SAMPLE.startingBalance));
    setPeriodStart(isoToLocal(SAMPLE.period.start));
    setPeriodEnd(isoToLocal(SAMPLE.period.end));
    setMaxPositionPct(String(SAMPLE.rules.maxPositionPct * 100));
    setMaxTradesPerDay(String(SAMPLE.rules.maxTradesPerDay));
    setMaxDailyLossPct(String(SAMPLE.rules.maxDailyLossPct * 100));
    setTouched({ allowed: true, benchmark: true });
    setChips({ allowed: SAMPLE.rules.allowedAssets, benchmark: SAMPLE.benchmarkAssets });
    applyFile(text, 'sample-trades.csv (invented)', 'sample', true);
  };

  /* ---------- Chips ---------- */

  const toggle = (group: Group, asset: string) => {
    setTouched((current) => ({ ...current, [group]: true }));
    setChips((current) => {
      const has = current[group].includes(asset);
      const next = has ? current[group].filter((item) => item !== asset) : [...current[group], asset].sort();
      return { ...current, [group]: next };
    });
  };
  const setGroup = (group: Group, assets: string[]) => {
    setTouched((current) => ({ ...current, [group]: true }));
    setChips((current) => ({ ...current, [group]: assets.filter((asset) => available.includes(asset)).sort() }));
  };

  /* ---------- Readiness (same rules as the server's parseTestConfig) ---------- */

  const config = {
    startingBalance: Number(startingBalance),
    period: { start: localToIso(periodStart), end: localToIso(periodEnd) },
    rules: {
      maxPositionPct: Number(maxPositionPct) / 100,
      maxTradesPerDay: Number(maxTradesPerDay),
      maxDailyLossPct: Number(maxDailyLossPct) / 100,
      allowedAssets: chips.allowed,
    },
    benchmarkAssets: chips.benchmark,
  };
  const start = Date.parse(config.period.start);
  const end = Date.parse(config.period.end);
  const periodOk = Number.isFinite(start) && Number.isFinite(end) && end > start;
  const balanceOk = config.startingBalance > 0;
  const accountOk = balanceOk && periodOk;
  const rulesOk = config.rules.maxPositionPct > 0 && config.rules.maxPositionPct <= 1
    && Number.isInteger(config.rules.maxTradesPerDay) && config.rules.maxTradesPerDay >= 1
    && config.rules.maxDailyLossPct > 0 && config.rules.maxDailyLossPct <= 1 && config.rules.allowedAssets.length > 0;
  const benchmarkOk = config.benchmarkAssets.length > 0;
  const ready = Boolean(version && file && accountOk && rulesOk && benchmarkOk);
  const unknownAssets = file ? file.assets.filter((asset) => !available.includes(asset)) : [];

  const readyItems: { key: string; label: string; done: boolean; detail: string }[] = [
    { key: 'version', label: 'Agent version', done: Boolean(version), detail: version ? `${version.agentName} ${version.label}` : 'Pick a version' },
    { key: 'file', label: 'Trade file', done: Boolean(file), detail: file ? `${file.name}, ${file.rows} rows` : 'Not added yet' },
    { key: 'account', label: 'Balance and period', done: accountOk, detail: accountOk ? `${Math.round((end - start) / DAY_MS)} days from $${config.startingBalance.toLocaleString('en-US')}` : !balanceOk ? 'Add a starting balance' : 'Period end must be after start' },
    { key: 'rules', label: 'Risk rules', done: rulesOk, detail: rulesOk ? `${config.rules.allowedAssets.length} assets, ${config.rules.maxTradesPerDay}/day` : config.rules.allowedAssets.length ? 'Check the rule values' : 'Pick allowed assets' },
    { key: 'benchmark', label: 'Benchmark', done: benchmarkOk, detail: benchmarkOk ? config.benchmarkAssets.join(', ') : 'Pick at least one' },
  ];

  const chipGroup = (group: Group, labelledBy?: string, label?: string) => (
    <div className="app-chips" role="group" aria-labelledby={labelledBy} aria-label={label}>
      {available.map((asset) => (
        <button key={asset} className="app-chip" type="button" aria-pressed={chips[group].includes(asset)} onClick={() => toggle(group, asset)}>
          <Icon name="i-check" />{asset}{file?.assets.includes(asset) && <span className="app-chip-seen" title="In your file" />}
        </button>
      ))}
    </div>
  );

  const textLink = { display: 'inline', fontSize: 13, color: 'var(--color-accent)' } as const;

  return (
    <form className="app-layout" style={{ padding: 0, border: 0 }} action={action} noValidate>
      <input type="hidden" name="config" value={JSON.stringify(config)} />
      <input type="hidden" name="source" value={file?.source ?? 'upload'} />
      <div className="app-steps">
        <section className="app-step" aria-labelledby="step-version">
          <div className="app-step-head"><span className="app-step-number">01</span><div><h2 id="step-version">Agent version</h2><p className="app-step-hint">Saved versions can&apos;t change, so this report will always match this build. <Link className="text-link" style={textLink} href="/app/agents">Add a version</Link></p></div></div>
          <label className="app-field"><span className="visually-hidden">Version</span><div className="app-input">
            <select className="ui-select" name="versionId" value={versionId} onChange={(event) => setVersionId(event.target.value)}>
              {agents.map((group) => (
                <optgroup key={group[0].agentId} label={group[0].agentName}>
                  {group.map((item) => <option key={item.id} value={item.id}>{item.agentName} {item.label}</option>)}
                </optgroup>
              ))}
            </select>
          </div></label>
          <p className="ui-muted" style={{ marginTop: 8, fontSize: 13 }}>{version ? `What is in this version: ${version.notes || 'no notes.'}` : ''}</p>
        </section>

        <section className="app-step" aria-labelledby="step-file">
          <div className="app-step-head"><span className="app-step-number">02</span><div><h2 id="step-file">Trade file</h2><p className="app-step-hint">One CSV row per filled trade. <a className="text-link" style={textLink} href="/check#format">See the columns</a></p></div></div>
          <label className={`app-drop${dragging ? ' dragging' : ''}`} hidden={Boolean(file)}
            onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}>
            <input ref={fileInput} type="file" name="file" accept=".csv,text/csv" onChange={(event) => void acceptFile(event.target.files?.[0])} />
            <span className="app-drop-icon"><Icon name="i-upload" /></span>
            <strong>Drop your CSV here, or click to choose</strong>
            <span>Up to 5 MB. Kept encrypted in your account for 90 days.</span>
          </label>
          <div className={`app-file${file ? ' shown' : ''}`}>
            <div className="file-row">
              <span><Icon name="i-file" /><b>{file?.name}</b></span>
              <button className="app-clear" type="button" aria-label="Remove file" onClick={clearFile}><Icon name="i-close" /></button>
            </div>
            {file && (
              <dl className="kv">
                <dt>Rows</dt><dd>{file.rows}</dd>
                <dt>First trade</dt><dd>{file.first !== null ? day(file.first) : 'n/a'}</dd>
                <dt>Last trade</dt><dd>{file.last !== null ? day(file.last) : 'n/a'}</dd>
                <dt>Assets</dt><dd>{file.assets.join(', ') || 'none'}</dd>
                {unknownAssets.length > 0 && <><dt>No prices for</dt><dd style={{ color: 'var(--color-risk)' }}>{unknownAssets.join(', ')}</dd></>}
              </dl>
            )}
          </div>
          <div className={`app-message app-message-error${fileError ? ' shown' : ''}`} role="alert" style={{ marginTop: 12 }}>
            {fileError && <><Icon name="i-alert" /><span>{fileError}</span></>}
          </div>
          {!file && <div className="app-chip-tools" style={{ marginTop: 12 }}><button type="button" onClick={() => void loadSample()}>Use the invented sample file instead</button></div>}
        </section>

        <section className="app-step" aria-labelledby="step-account">
          <div className="app-step-head"><span className="app-step-number">03</span><div><h2 id="step-account">Account and period</h2><p className="app-step-hint">Times are UTC. The period fills in from your file.</p></div></div>
          <div className="app-fields">
            <label className={`app-field${startingBalance !== '' && !balanceOk ? ' invalid' : ''}`}><span>Starting balance</span><div className="app-input"><span className="app-prefix">$</span><input type="number" min="1" step="any" inputMode="decimal" placeholder="10000" value={startingBalance} onChange={(event) => setStartingBalance(event.target.value)} required /></div></label>
            <label className="app-field"><span>Period start (UTC)</span><div className="app-input"><input type="datetime-local" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required /></div></label>
            <label className={`app-field${periodEnd !== '' && !periodOk ? ' invalid' : ''}`}><span>Period end (UTC)</span><div className="app-input"><input type="datetime-local" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required /></div></label>
          </div>
        </section>

        <section className="app-step" aria-labelledby="step-rules">
          <div className="app-step-head"><span className="app-step-number">04</span><div><h2 id="step-rules">Risk rules</h2><p className="app-step-hint">The rules the agent was told to follow during the run.</p></div></div>
          <div className="app-fields">
            <label className="app-field"><span>Largest position</span><div className="app-input"><input type="number" min="0.1" max="100" step="any" inputMode="decimal" value={maxPositionPct} onChange={(event) => setMaxPositionPct(event.target.value)} required /><span className="app-unit">% of account</span></div></label>
            <label className="app-field"><span>Most trades a day</span><div className="app-input"><input type="number" min="1" step="1" inputMode="numeric" value={maxTradesPerDay} onChange={(event) => setMaxTradesPerDay(event.target.value)} required /><span className="app-unit">trades</span></div></label>
            <label className="app-field"><span>Largest daily loss</span><div className="app-input"><input type="number" min="0.1" max="100" step="any" inputMode="decimal" value={maxDailyLossPct} onChange={(event) => setMaxDailyLossPct(event.target.value)} required /><span className="app-unit">%</span></div></label>
          </div>
          <div className="app-field" style={{ marginTop: 18 }}>
            <span id="allowed-label">Assets it may buy</span>
            {chipGroup('allowed', 'allowed-label')}
            <div className="app-chip-tools">
              <button type="button" onClick={() => setGroup('allowed', file?.assets ?? [])}>Assets in my file</button>
              <button type="button" onClick={() => setGroup('allowed', available)}>All</button>
              <button type="button" onClick={() => setGroup('allowed', [])}>None</button>
            </div>
            <small>A dot marks assets that appear in your file.</small>
          </div>
        </section>

        <section className="app-step" aria-labelledby="step-benchmark">
          <div className="app-step-head"><span className="app-step-number">05</span><div><h2 id="step-benchmark">Compare with holding</h2><p className="app-step-hint">Veris buys these in equal amounts at the start, pays a 0.3% entry cost, and holds. Pick them before you see the result.</p></div></div>
          {chipGroup('benchmark', undefined, 'Benchmark assets')}
          <div className="app-chip-tools">
            <button type="button" onClick={() => setGroup('benchmark', chips.allowed)}>Same as allowed</button>
            <button type="button" onClick={() => setGroup('benchmark', [])}>None</button>
          </div>
        </section>
      </div>

      <aside className="app-aside" style={{ top: 24 }} aria-label="Start the test">
        <div className="window">
          <div className="window-bar"><i /><i /><i /><span>veris / new test</span></div>
          <div className="window-body">
            <p className="window-title">{pending ? 'Running the test' : 'Ready to run'}</p>
            <ul className="app-check-list">
              {readyItems.map((item) => (
                <li key={item.key} className={item.done ? 'done' : undefined}>
                  <span className="app-tick"><Icon name="i-check" /></span><span>{item.label}<small>{item.detail}</small></span>
                </li>
              ))}
            </ul>
            <label className="app-option">
              <input type="checkbox" name="coaching" checked={coaching} onChange={(event) => setCoaching(event.target.checked)} disabled={pending} />
              <span><b>Get AI coaching</b><small>Sends the report&apos;s findings and your agent&apos;s reasons for the trades they name, never your file, encrypted to a verified enclave.</small></span>
            </label>
            <button className="button button-primary app-run" type="submit" disabled={!ready || pending}>
              {pending ? 'Checking the file and working out the report…' : <>Run the test<Icon name="i-arrow" /></>}
            </button>
          </div>
        </div>
        <div className={`app-message app-message-error${state.error ? ' shown' : ''}`} role="alert">
          {state.error && <><Icon name="i-alert" /><span>{state.error}</span></>}
        </div>
        <p className="app-private"><Icon name="i-lock" /><span>Your file is stored encrypted and only your account can open it. It is deleted after 90 days.</span></p>
      </aside>
    </form>
  );
}
