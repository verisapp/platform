// App page: reads the trade file locally, collects the run setup, runs the engine and shows the report.
// The trade file is read with the File API and never leaves the page.

import { REQUIRED_COLUMNS } from './engine/validate.js';
import {
  downloadHtml, downloadJson, escapeHtml, icon, loadAvailableAssets, mountView, parseCsv, priceCoverage, runEvaluation,
} from './run.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const DAY_MS = 86_400_000;

const form = document.querySelector('[data-setup]');
const fileInput = form.querySelector('[data-file]');
const drop = form.querySelector('[data-drop]');
const fileInfo = form.querySelector('[data-file-info]');
const fileError = form.querySelector('[data-file-error]');
const coverageNote = form.querySelector('[data-coverage-note]');
const runButton = form.querySelector('[data-run]');
const runError = form.querySelector('[data-run-error]');
const reportSection = document.querySelector('[data-report-section]');
const reportTarget = document.querySelector('[data-report]');

const state = {
  available: [],
  csvText: null,
  fileName: null,
  tradedAssets: [],
  allowed: new Set(),
  benchmark: new Set(),
  // Once someone picks chips by hand, a new file no longer overwrites their choice.
  touched: { allowed: false, benchmark: false },
  run: null,
};

/* ---------- Small helpers ---------- */

const field = (name) => form.elements.namedItem(name);
const isoToLocal = (iso) => new Date(iso).toISOString().slice(0, 16);
const localToIso = (value) => (value ? `${value}:00Z` : '');
const dayLabel = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function showMessage(element, html) {
  element.innerHTML = html ? `${icon('i-alert')}<span>${html}</span>` : '';
  element.classList.toggle('shown', Boolean(html));
}

/* ---------- Asset chips ---------- */

function renderChips(group) {
  const container = form.querySelector(`[data-chips="${group}"]`);
  const selected = state[group];
  container.innerHTML = state.available.map((asset) => `
    <button class="app-chip" type="button" data-asset="${asset}" aria-pressed="${selected.has(asset)}">
      ${icon('i-check')}${asset}${state.tradedAssets.includes(asset) ? '<span class="app-chip-seen" title="In your file"></span>' : ''}
    </button>`).join('');
}

function setChips(group, assets) {
  state[group] = new Set(assets.filter((asset) => state.available.includes(asset)));
  renderChips(group);
}

form.addEventListener('click', (event) => {
  const chip = event.target.closest('.app-chip');
  if (chip) {
    const group = chip.parentElement.dataset.chips;
    const asset = chip.dataset.asset;
    if (state[group].has(asset)) state[group].delete(asset); else state[group].add(asset);
    state.touched[group] = true;
    chip.setAttribute('aria-pressed', String(state[group].has(asset)));
    updateReady();
    return;
  }
  const tool = event.target.closest('[data-chip-action]');
  if (tool) {
    const [group, action] = tool.dataset.chipAction.split(':');
    const choices = { traded: state.tradedAssets, all: state.available, none: [], allowed: [...state.allowed] };
    setChips(group, choices[action]);
    state.touched[group] = true;
    updateReady();
  }
});

/* ---------- Trade file ---------- */

function describeFile(text, name) {
  const parsed = parseCsv(text);
  const missing = REQUIRED_COLUMNS.filter((column) => !parsed.headers.includes(column));
  if (missing.length) throw new Error(`This file is missing required columns: <b>${missing.map(escapeHtml).join(', ')}</b>. <a class="text-link" style="display:inline;color:inherit;text-decoration:underline" href="#format">See the format</a>.`);
  if (parsed.records.length === 0) throw new Error('This file has a header but no trade rows.');

  const times = parsed.records.map((record) => Date.parse(record.values.time ?? '')).filter(Number.isFinite);
  const assets = [...new Set(parsed.records.map((record) => (record.values.asset ?? '').trim().toUpperCase()).filter(Boolean))].sort();
  return {
    name,
    rows: parsed.records.length,
    first: times.length ? Math.min(...times) : null,
    last: times.length ? Math.max(...times) : null,
    assets,
  };
}

async function acceptFile(file) {
  showMessage(fileError, '');
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) { showMessage(fileError, 'This file is larger than 5 MB. Split it by period and check each part.'); return; }
  try {
    const text = await file.text();
    loadCsv(text, file.name);
  } catch (error) {
    clearFile();
    showMessage(fileError, error.message);
  }
}

/** Takes CSV text from a file or the sample, fills what it can, and shows the facts. */
function loadCsv(text, name, { fillPeriod = true } = {}) {
  const facts = describeFile(text, name);
  state.csvText = text;
  state.fileName = name;
  state.tradedAssets = facts.assets;

  form.querySelector('[data-file-name]').textContent = name;
  const unknown = facts.assets.filter((asset) => !state.available.includes(asset));
  form.querySelector('[data-file-facts]').innerHTML = `
    <dt>Rows</dt><dd>${facts.rows}</dd>
    <dt>First trade</dt><dd>${facts.first ? dayLabel(facts.first) : 'n/a'}</dd>
    <dt>Last trade</dt><dd>${facts.last ? dayLabel(facts.last) : 'n/a'}</dd>
    <dt>Assets</dt><dd>${facts.assets.map(escapeHtml).join(', ') || 'none'}</dd>
    ${unknown.length ? `<dt>No prices for</dt><dd style="color:var(--color-risk)">${unknown.map(escapeHtml).join(', ')}</dd>` : ''}`;
  fileInfo.classList.add('shown');
  drop.hidden = true;

  // Fill the period with whole UTC days around the trades.
  if (fillPeriod && facts.first && facts.last) {
    field('periodStart').value = isoToLocal(Math.floor(facts.first / DAY_MS) * DAY_MS);
    field('periodEnd').value = isoToLocal((Math.floor(facts.last / DAY_MS) + 1) * DAY_MS);
  }
  if (!state.touched.allowed) setChips('allowed', facts.assets);
  if (!state.touched.benchmark) setChips('benchmark', facts.assets);
  updateReady();
}

function clearFile() {
  state.csvText = null;
  state.fileName = null;
  state.tradedAssets = [];
  fileInput.value = '';
  fileInfo.classList.remove('shown');
  drop.hidden = false;
  renderChips('allowed');
  renderChips('benchmark');
  updateReady();
}

fileInput.addEventListener('change', () => acceptFile(fileInput.files[0]));
form.querySelector('[data-file-clear]').addEventListener('click', clearFile);
for (const type of ['dragenter', 'dragover']) {
  drop.addEventListener(type, (event) => { event.preventDefault(); drop.classList.add('dragging'); });
}
for (const type of ['dragleave', 'drop']) {
  drop.addEventListener(type, () => drop.classList.remove('dragging'));
}
drop.addEventListener('drop', (event) => {
  event.preventDefault();
  acceptFile(event.dataTransfer.files[0]);
});

/* ---------- Readiness and config ---------- */

function readConfig() {
  const number = (name) => Number(field(name).value);
  return {
    agentName: field('agentName').value.trim(),
    agentVersion: field('agentVersion').value.trim(),
    startingBalance: number('startingBalance'),
    period: { start: localToIso(field('periodStart').value), end: localToIso(field('periodEnd').value) },
    rules: {
      maxPositionPct: number('maxPositionPct') / 100,
      maxTradesPerDay: number('maxTradesPerDay'),
      maxDailyLossPct: number('maxDailyLossPct') / 100,
      allowedAssets: [...state.allowed].sort(),
    },
    benchmarkAssets: [...state.benchmark].sort(),
  };
}

function setReady(key, done, detail) {
  const item = form.querySelector(`[data-ready="${key}"]`);
  item.classList.toggle('done', done);
  item.querySelector('[data-ready-detail]').textContent = detail;
}

let coverageTimer;
function updateReady() {
  const config = readConfig();
  const start = Date.parse(config.period.start);
  const end = Date.parse(config.period.end);
  const periodOk = Number.isFinite(start) && Number.isFinite(end) && end > start;
  const accountOk = Boolean(config.agentName) && config.startingBalance > 0 && periodOk;
  const rulesOk = config.rules.maxPositionPct > 0 && config.rules.maxPositionPct <= 1
    && Number.isInteger(config.rules.maxTradesPerDay) && config.rules.maxTradesPerDay >= 1
    && config.rules.maxDailyLossPct > 0 && config.rules.maxDailyLossPct <= 1
    && config.rules.allowedAssets.length > 0;

  setReady('file', Boolean(state.csvText), state.csvText ? state.fileName : 'Not added yet');
  setReady('account', accountOk, accountOk
    ? `${Math.round((end - start) / DAY_MS)} days from $${config.startingBalance.toLocaleString('en-US')}`
    : !config.agentName ? 'Add an agent name' : !(config.startingBalance > 0) ? 'Add a starting balance' : 'Period end must be after start');
  setReady('rules', rulesOk, rulesOk
    ? `${config.rules.allowedAssets.length} assets, ${config.rules.maxTradesPerDay}/day`
    : config.rules.allowedAssets.length ? 'Check the rule values' : 'Pick allowed assets');
  setReady('benchmark', config.benchmarkAssets.length > 0, config.benchmarkAssets.length ? config.benchmarkAssets.join(', ') : 'Pick at least one');

  for (const name of ['agentName', 'startingBalance', 'periodEnd']) {
    const value = field(name).value;
    const bad = value !== '' && ((name === 'startingBalance' && !(Number(value) > 0)) || (name === 'periodEnd' && !periodOk));
    field(name).closest('.app-field').classList.toggle('invalid', bad);
  }

  runButton.disabled = !(state.csvText && accountOk && rulesOk && config.benchmarkAssets.length);
  clearTimeout(coverageTimer);
  coverageTimer = setTimeout(() => checkCoverage(config, periodOk ? { start, end } : null), 250);
}

/** Warns when the period runs outside the hours we hold prices for. */
async function checkCoverage(config, period) {
  if (!period) { showMessage(coverageNote, ''); return; }
  const assets = [...new Set([...state.tradedAssets, ...config.benchmarkAssets])].filter((asset) => state.available.includes(asset));
  if (!assets.length) { showMessage(coverageNote, ''); return; }
  try {
    const coverage = await priceCoverage(assets);
    const gaps = assets.filter((asset) => coverage[asset].first > period.start || coverage[asset].last + 3_600_000 < Math.min(period.end, Date.now() - 3_600_000));
    showMessage(coverageNote, gaps.length
      ? `Prices do not cover the whole period for ${gaps.map((asset) => `<b>${asset}</b> (${dayLabel(coverage[asset].first)} to ${dayLabel(coverage[asset].last)})`).join(', ')}. Trades outside those dates are flagged, and values there carry the nearest price.`
      : '');
  } catch {
    showMessage(coverageNote, '');
  }
}

form.addEventListener('input', updateReady);

/* ---------- Run ---------- */

async function run() {
  showMessage(runError, '');
  runButton.classList.add('busy');
  runButton.disabled = true;
  const started = performance.now();
  try {
    const config = readConfig();
    state.run = await runEvaluation(config, state.csvText, state.available);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    mountView(reportTarget, state.run, { sample: state.fileName?.includes('(invented)') });
    document.querySelector('[data-report-status]').textContent = `Checked ${state.run.result.performance.fills} trades in ${seconds} s · hash ${state.run.dataHash.slice(0, 12)}`;
    reportSection.hidden = false;
    for (const element of reportSection.querySelectorAll('[data-reveal]')) element.classList.add('in');
    reportSection.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (error) {
    console.error(error);
    showMessage(runError, escapeHtml(error.message || 'Something went wrong while checking the file.'));
  } finally {
    runButton.classList.remove('busy');
    updateReady();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!runButton.disabled) run();
});

document.querySelector('[data-edit]').addEventListener('click', () => form.scrollIntoView({ behavior: 'smooth' }));
document.querySelector('[data-download-html]').addEventListener('click', () => state.run && downloadHtml(state.run));
document.querySelector('[data-download-json]').addEventListener('click', () => state.run && downloadJson(state.run));

/* ---------- Sample ---------- */

async function trySample() {
  const [csv, config] = await Promise.all([
    fetch('/data/sample/sample-trades.csv').then((response) => response.text()),
    fetch('/data/sample/sample-run.json').then((response) => response.json()),
  ]);
  field('agentName').value = config.agentName;
  field('agentVersion').value = config.agentVersion;
  field('startingBalance').value = config.startingBalance;
  field('periodStart').value = isoToLocal(config.period.start);
  field('periodEnd').value = isoToLocal(config.period.end);
  field('maxPositionPct').value = config.rules.maxPositionPct * 100;
  field('maxTradesPerDay').value = config.rules.maxTradesPerDay;
  field('maxDailyLossPct').value = config.rules.maxDailyLossPct * 100;
  state.touched = { allowed: true, benchmark: true };
  setChips('allowed', config.rules.allowedAssets);
  setChips('benchmark', config.benchmarkAssets);
  loadCsv(csv, 'sample-trades.csv (invented)', { fillPeriod: false });
  await run();
}

const sampleButton = document.querySelector('[data-try-sample]');
sampleButton.addEventListener('click', () => {
  sampleButton.disabled = true;
  trySample()
    .catch((error) => { console.error(error); showMessage(runError, 'Could not load the sample. Reload the page to try again.'); })
    .finally(() => { sampleButton.disabled = false; });
});

/* ---------- Start ---------- */

try {
  state.available = await loadAvailableAssets();
  renderChips('allowed');
  renderChips('benchmark');
  updateReady();
  if (new URLSearchParams(location.search).has('sample')) sampleButton.click();
} catch (error) {
  showMessage(runError, 'Could not load the price list. Reload the page to try again.');
  console.error(error);
}
