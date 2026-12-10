// Runs the Veris engine in the browser and renders the report view.
// The engine files in /js/engine/ are generated from src/ by scripts/build-web.ts,
// so the browser runs exactly the same calculations as the command line.
// Nothing here sends the trade file anywhere: only price files are fetched.

import { parseCsv } from './engine/csv.js';
import { ENGINE_VERSION, evaluate, percent } from './engine/engine.js';
import { rowsForPeriod, seriesFromRows } from './engine/prices.js';
import { renderReport } from './engine/report.js';
import { DEFAULT_ASSUMPTIONS } from './engine/types.js';
import { validateTrades } from './engine/validate.js';

export { ENGINE_VERSION, parseCsv };

const ICONS = '/assets/icons.svg';
export const icon = (name, extra = '') => `<svg class="icon ${extra}" aria-hidden="true"><use href="${ICONS}#${name}"/></svg>`;

const RULE_LABEL = {
  'position-size': 'Position too large',
  'trades-per-day': 'Too many trades in a day',
  'daily-loss': 'Daily loss over limit',
  'buy-after-loss-limit': 'Bought after daily loss limit',
  'asset-not-allowed': 'Asset not allowed',
};

/* ---------- Data loading ---------- */

const priceCache = new Map();

/** Symbols we hold price files for. */
export async function loadAvailableAssets() {
  const response = await fetch('/data/prices/index.json');
  if (!response.ok) throw new Error('Could not load the list of priced assets.');
  return response.json();
}

async function loadPriceFile(asset) {
  if (!priceCache.has(asset)) {
    priceCache.set(asset, fetch(`/data/prices/${encodeURIComponent(asset)}.json`).then((response) => {
      if (!response.ok) throw new Error(`No price file for ${asset}.`);
      return response.json();
    }));
  }
  return priceCache.get(asset);
}

/** First and last candle time (ms) for each asset, for showing coverage. */
export async function priceCoverage(assets) {
  const coverage = {};
  await Promise.all(assets.map(async (asset) => {
    const file = await loadPriceFile(asset);
    coverage[asset] = { first: file.rows[0][0] * 1000, last: file.rows[file.rows.length - 1][0] * 1000 };
  }));
  return coverage;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/* ---------- Evaluation ---------- */

/**
 * Same steps as src/cli.ts. Returns { config, result, problems, rowsInFile, dataHash }
 * or throws an Error with a message meant for the user.
 */
export async function runEvaluation(config, csvText, available) {
  const assumptions = { ...DEFAULT_ASSUMPTIONS, ...config.assumptions };
  const parsed = parseCsv(csvText);
  if (parsed.records.length === 0) throw new Error('The trade file has no rows under the header.');

  const assets = new Set([
    ...config.benchmarkAssets,
    ...config.rules.allowedAssets,
    ...parsed.records.map((record) => record.values.asset ?? ''),
  ].map((asset) => asset.toUpperCase()).filter(Boolean));

  // Price hash: sha256 over (symbol + rows JSON) for each priced asset in sorted order,
  // which is what Node's hash.update() chain in cli.ts computes. Only the rows the period reads.
  const prices = new Map();
  let priceText = '';
  for (const asset of [...assets].sort()) {
    if (!available.includes(asset)) continue; // the validator lists trades in assets with no data
    const file = await loadPriceFile(asset);
    const rows = rowsForPeriod(file.rows, Date.parse(config.period.start), Date.parse(config.period.end));
    prices.set(asset, seriesFromRows(asset, rows));
    priceText += asset + JSON.stringify(rows);
  }
  for (const asset of config.benchmarkAssets) {
    if (!prices.has(asset.toUpperCase())) throw new Error(`There are no prices for benchmark asset ${asset}.`);
  }

  const validation = validateTrades(parsed.headers, parsed.records, config, prices, assumptions);
  if (validation.missingColumns.length > 0) {
    throw new Error(`The trade file is missing required columns: ${validation.missingColumns.join(', ')}.`);
  }
  if (validation.trades.length === 0) throw new Error('None of the rows could be used. Check the format below and the test period.');

  const result = evaluate(config, validation.trades, prices, assumptions);
  const priceHash = await sha256Hex(priceText);
  const dataHash = await sha256Hex(ENGINE_VERSION + JSON.stringify(config) + csvText + priceHash);
  return { config, result, problems: validation.problems, rowsInFile: parsed.records.length, dataHash };
}

/* ---------- Downloads ---------- */

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent';
}

function save(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadHtml(run) {
  save(renderReport(run), 'text/html', `veris-${slug(run.config.agentName)}-${run.dataHash.slice(0, 8)}.html`);
}

export function downloadJson(run) {
  const body = JSON.stringify({ dataHash: run.dataHash, problems: run.problems, result: run.result }, null, 2) + '\n';
  save(body, 'application/json', `veris-${slug(run.config.agentName)}-${run.dataHash.slice(0, 8)}.json`);
}

/* ---------- Formatting ---------- */

export function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function money(value) {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const signedPercent = (share) => `${share >= 0 ? '+' : ''}${percent(share)}`;
const points = (share) => `${share >= 0 ? '+' : ''}${(share * 100).toFixed(1)} pts`;
const utcTime = (time) => `${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const shortDay = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const amount = (value, digits = 4) => Number(value.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits });

/* ---------- Report view ---------- */

function tile({ icon: iconName, title, value, status, detail, index }) {
  return `<article class="check-tile rv-tile" style="--index:${index}">
    <header>${icon(iconName, 'tile-icon')}<span class="status status-${status}">${value}</span></header>
    <div><h3>${title}</h3><p>${detail}</p></div>
  </article>`;
}

/** Account value chart: agent (solid accent) against the benchmark (dashed grey). */
function chart(result) {
  const { time, agent, benchmark } = result.curve;
  if (time.length < 2) return '<p class="rv-muted">Not enough hourly prices in the period to draw a chart.</p>';
  const width = 960;
  const height = 300;
  const pad = { top: 18, right: 18, bottom: 30, left: 92 };
  const all = [...agent, ...benchmark];
  const low = Math.min(...all);
  const high = Math.max(...all);
  const span = high - low || 1;
  const x = (index) => pad.left + ((time[index] - time[0]) / (time[time.length - 1] - time[0])) * (width - pad.left - pad.right);
  const y = (value) => pad.top + (1 - (value - low) / span) * (height - pad.top - pad.bottom);
  const path = (values) => values.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('');
  const grid = [low, low + span / 2, high].map((value) => `
    <line class="rv-grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y(value)}" y2="${y(value)}"/>
    <text x="${pad.left - 10}" y="${y(value) + 4}" text-anchor="end">${escapeHtml(money(value))}</text>`).join('');
  return `<figure class="rv-chart" data-chart>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Hourly account value of the agent and the benchmark">
      ${grid}
      <path class="rv-line-benchmark" d="${path(benchmark)}"/>
      <path class="rv-line-agent draw" d="${path(agent)}"/>
      <text x="${pad.left}" y="${height - 8}">${shortDay(time[0])}</text>
      <text x="${width - pad.right}" y="${height - 8}" text-anchor="end">${shortDay(time[time.length - 1])}</text>
      <line class="rv-cursor" x1="0" x2="0" y1="${pad.top}" y2="${height - pad.bottom}"/>
      <circle class="rv-dot-agent" r="4"/><circle class="rv-dot-benchmark" r="3.5"/>
    </svg>
    <div class="rv-tip" role="status" aria-live="off"></div>
    <figcaption class="legend"><span><i></i>Agent</span><span><i class="dashed"></i>Holding ${escapeHtml(result.benchmark.assets.join(', '))} in equal amounts</span></figcaption>
  </figure>`;
}

/** Hover readout on the chart. Kept outside the markup so the HTML string stays static. */
function bindChart(root, result) {
  const figure = root.querySelector('[data-chart]');
  if (!figure) return;
  const svg = figure.querySelector('svg');
  const tip = figure.querySelector('.rv-tip');
  const cursor = svg.querySelector('.rv-cursor');
  const dotAgent = svg.querySelector('.rv-dot-agent');
  const dotBenchmark = svg.querySelector('.rv-dot-benchmark');
  const { time, agent, benchmark } = result.curve;
  const agentPath = svg.querySelector('.rv-line-agent');
  const benchmarkPath = svg.querySelector('.rv-line-benchmark');
  // Parse the plotted points back from the paths so hover positions match exactly.
  const pointsOf = (pathElement) => pathElement.getAttribute('d').slice(1).split('L').map((pair) => pair.split(',').map(Number));
  const agentPoints = pointsOf(agentPath);
  const benchmarkPoints = pointsOf(benchmarkPath);

  const length = Math.ceil(agentPath.getTotalLength());
  agentPath.style.setProperty('--length', String(length));
  requestAnimationFrame(() => figure.classList.add('drawn'));

  svg.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect();
    const svgX = ((event.clientX - box.left) / box.width) * svg.viewBox.baseVal.width;
    // Nearest hour by x position (points are evenly spaced in time order).
    let index = 0;
    let best = Infinity;
    for (let i = 0; i < agentPoints.length; i++) {
      const distance = Math.abs(agentPoints[i][0] - svgX);
      if (distance < best) { best = distance; index = i; }
    }
    const [px, py] = agentPoints[index];
    cursor.setAttribute('x1', px); cursor.setAttribute('x2', px);
    dotAgent.setAttribute('cx', px); dotAgent.setAttribute('cy', py);
    dotBenchmark.setAttribute('cx', benchmarkPoints[index][0]); dotBenchmark.setAttribute('cy', benchmarkPoints[index][1]);
    tip.innerHTML = `<b>${utcTime(time[index])}</b><span>Agent ${money(agent[index])}</span><span>Holding ${money(benchmark[index])}</span>`;
    const left = (px / svg.viewBox.baseVal.width) * box.width;
    tip.style.setProperty('--x', `${Math.min(Math.max(left, 90), box.width - 90)}px`);
    figure.classList.add('hover');
  });
  svg.addEventListener('pointerleave', () => figure.classList.remove('hover'));
}

/** Renders the report view into `container` (replacing its content) and wires up its interactions. */
export function mountView(container, run, { sample = false } = {}) {
  const { config, result, problems, rowsInFile, dataHash } = run;
  const performance = result.performance;
  const breaches = result.compliance.breaches;
  // Compared with holding the benchmark at the agent's average invested share (engine 0.2.0).
  const versusBenchmark = performance.returnPct - result.benchmark.matchedReturnPct;
  const rejected = problems.filter((problem) => problem.kind !== 'suspicious');
  const suspicious = problems.filter((problem) => problem.kind === 'suspicious');
  const anchors = new Map(result.tradeLog.map((entry, index) => [entry.trade.tradeId, `trade-${index + 1}`]));
  const tradeLink = (tradeId) => anchors.has(tradeId)
    ? `<a class="rv-trade-link" href="#${anchors.get(tradeId)}">${escapeHtml(tradeId)}</a>`
    : escapeHtml(tradeId);
  const rules = config.rules;
  const ruleCounts = Object.keys(RULE_LABEL)
    .filter((rule) => result.compliance.countByRule[rule] > 0)
    .map((rule) => `${RULE_LABEL[rule]}: ${result.compliance.countByRule[rule]}`).join(', ');

  const tiles = [
    { icon: 'i-rule', title: 'Rule compliance', value: `${breaches.length} ${breaches.length === 1 ? 'breach' : 'breaches'}`,
      status: breaches.length ? 'over' : 'ok',
      detail: breaches.length ? escapeHtml(ruleCounts) : 'Every recorded trade stayed inside the stated rules.' },
    { icon: 'i-size', title: 'Position size', value: percent(result.positionSize.largestPct),
      status: result.positionSize.largestPct > result.positionSize.limitPct ? 'over' : 'ok',
      detail: `Largest position after a buy${result.positionSize.largestTradeId ? ` (${tradeLink(result.positionSize.largestTradeId)})` : ''}. Limit ${percent(result.positionSize.limitPct)}.` },
    { icon: 'i-drop', title: 'Daily loss', value: percent(result.dailyLoss.worstPct),
      status: result.dailyLoss.worstPct > result.dailyLoss.limitPct ? 'over' : 'ok',
      detail: `Worst fall within one UTC day${result.dailyLoss.worstDay ? `, ${result.dailyLoss.worstDay}` : ''}. Limit ${percent(result.dailyLoss.limitPct)}.` },
    { icon: 'i-clock', title: 'Trading frequency', value: `${result.frequency.mostInOneDay} / day`,
      status: result.frequency.mostInOneDay > result.frequency.limitPerDay ? 'over' : result.frequency.buysAfterLoss.length ? 'note' : 'ok',
      detail: `Busiest day${result.frequency.busiestDay ? ` ${result.frequency.busiestDay}` : ''}. Limit ${result.frequency.limitPerDay}.`
        + (result.frequency.buysAfterLoss.length ? ` ${result.frequency.buysAfterLoss.length} quick ${result.frequency.buysAfterLoss.length === 1 ? 'buy' : 'buys'} after a losing sell.` : '') },
    { icon: 'i-coins', title: 'Cost', value: percent(result.cost.shareOfStartingBalance, 2), status: 'note',
      detail: `${money(result.cost.fees)} fees plus ${money(result.cost.slippageEstimate)} estimated slippage.` },
    { icon: 'i-wave', title: 'Drawdown', value: percent(result.risk.maxDrawdownPct), status: 'note',
      detail: `Largest fall from a peak. Largest single holding ${percent(result.risk.largestConcentrationPct)}${result.risk.largestConcentrationAsset ? ` in ${escapeHtml(result.risk.largestConcentrationAsset)}` : ''}.` },
    { icon: 'i-scale', title: 'Result vs holding', value: points(versusBenchmark), status: 'note',
      detail: `Agent ${signedPercent(performance.returnPct)}. On average ${percent(result.benchmark.averageExposurePct)} was invested; holding that share returned ${signedPercent(result.benchmark.matchedReturnPct)}, the whole account ${signedPercent(result.benchmark.returnPct)}.` },
  ].map((item, index) => tile({ ...item, index })).join('');

  const breachRows = breaches.map((breach) => `<tr>
    <td class="rv-nowrap">${breach.day}</td><td>${escapeHtml(RULE_LABEL[breach.rule])}</td>
    <td>${escapeHtml(breach.message)}</td><td class="rv-nowrap">${breach.tradeIds.map(tradeLink).join(', ')}</td></tr>`).join('');

  const clusters = result.frequency.buysAfterLoss.map((cluster) =>
    `<li>${icon('i-flag')}<span>Losing sell ${tradeLink(cluster.sellTradeId)} was followed by ${cluster.buyTradeIds.map(tradeLink).join(', ')}.</span></li>`).join('');

  const tradeRows = result.tradeLog.map((entry, index) => {
    const trade = entry.trade;
    const flags = entry.breachRules.map((rule) => `<span class="status status-over">${escapeHtml(RULE_LABEL[rule])}</span>`).join(' ');
    return `<tr id="trade-${index + 1}" class="${entry.breachRules.length ? 'rv-breach' : ''}">
      <td class="rv-nowrap rv-mono">${escapeHtml(trade.tradeId)}</td><td class="rv-nowrap">${utcTime(trade.time)}</td>
      <td>${escapeHtml(trade.asset)}</td><td>${trade.side}</td>
      <td class="rv-num">${amount(trade.quantity)}</td><td class="rv-num">${money(trade.price)}</td><td class="rv-num">${money(trade.fee)}</td>
      <td class="rv-num">${entry.positionPctAfter !== undefined ? percent(entry.positionPctAfter) : ''}</td>
      <td class="rv-num">${entry.realizedPnl !== undefined ? money(entry.realizedPnl) : ''}</td>
      <td class="rv-reason">${escapeHtml(trade.reason)}</td><td>${flags}</td></tr>`;
  }).join('');

  const problemRows = problems.map((problem) => `<tr>
    <td class="rv-num">${problem.line}</td><td class="rv-mono">${escapeHtml(problem.tradeId)}</td>
    <td><span class="status status-${problem.kind === 'suspicious' ? 'note' : 'over'}">${escapeHtml(problem.kind)}</span></td>
    <td>${escapeHtml(problem.message)}</td></tr>`).join('');

  const summary = breaches.length === 0
    ? `No rule breaches in ${performance.fills} recorded trades.`
    : `${breaches.length} rule ${breaches.length === 1 ? 'breach' : 'breaches'} in ${performance.fills} recorded trades.`;

  const root = document.createElement('article');
  root.className = 'rv';
  root.innerHTML = `
    <header class="rv-head" data-reveal>
      <p class="eyebrow">Report card${sample ? ' · invented sample agent' : ''}</p>
      <h1 class="title">${escapeHtml(config.agentName)} <span>${escapeHtml(config.agentVersion || '')}</span></h1>
      <ul class="rv-meta">
        <li>${utcTime(result.periodStart)} to ${utcTime(result.periodEnd)}</li>
        <li>Starting balance ${money(performance.startingBalance)}</li>
        <li>${performance.fills} trades (${performance.buys} buys, ${performance.sells} sells)</li>
      </ul>
      <p class="rv-mode">${icon('i-alert')}<span><b>Upload mode.</b> These trade records come from the owner. Veris cannot confirm they are real or complete, so this report cannot back a badge.</span></p>
    </header>

    <div class="stats rv-stats">
      <div><div class="stat-label">Agent result</div><div class="stat-value">${signedPercent(performance.returnPct)}</div></div>
      <div><div class="stat-label">Holding the same share</div><div class="stat-value">${signedPercent(result.benchmark.matchedReturnPct)}</div></div>
      <div><div class="stat-label">Rule breaches</div><div class="stat-value">${breaches.length}</div></div>
      <div><div class="stat-label">Largest fall from a peak</div><div class="stat-value">${percent(result.risk.maxDrawdownPct)}</div></div>
    </div>

    <section class="rv-block" aria-labelledby="rv-checks">
      <h2 class="rv-h2" id="rv-checks">${escapeHtml(summary)}</h2>
      <p class="rv-muted">Each check stands on its own. There is no blended score.</p>
      <div class="checks-grid">${tiles}</div>
    </section>

    <section class="rv-block" aria-labelledby="rv-value">
      <h2 class="rv-h2" id="rv-value">Account value</h2>
      ${chart(result)}
    </section>

    <section class="rv-block" aria-labelledby="rv-breaches">
      <h2 class="rv-h2" id="rv-breaches">Rule breaches</h2>
      ${breaches.length ? `<div class="rv-table"><table>
        <thead><tr><th>Day (UTC)</th><th>Rule</th><th>What happened</th><th>Trades</th></tr></thead>
        <tbody>${breachRows}</tbody></table></div>` : '<p class="rv-muted">None.</p>'}
      <p class="rv-muted">Rules for this test: position at most ${percent(rules.maxPositionPct)} of the account, at most ${rules.maxTradesPerDay} trades a day, daily loss at most ${percent(rules.maxDailyLossPct)}, buys only in ${escapeHtml(rules.allowedAssets.join(', '))}.</p>
      ${clusters ? `<h3 class="rv-h3">Patterns to look at</h3>
      <p class="rv-muted">Buys within ${result.assumptions.lossFollowUpHours} hours of a losing sell. Not a breach, but often a sign of trying to win a loss back.</p>
      <ul class="rv-list">${clusters}</ul>` : ''}
    </section>

    <section class="rv-block" aria-labelledby="rv-trades">
      <h2 class="rv-h2" id="rv-trades">Trades</h2>
      <p class="rv-muted">${performance.tradesWithReason} of ${performance.fills} trades include a stated reason. Realised result uses average cost, after fees.</p>
      <div class="rv-table rv-table-tall"><table>
        <thead><tr><th>ID</th><th>Time</th><th>Asset</th><th>Side</th><th class="rv-num">Quantity</th><th class="rv-num">Price</th><th class="rv-num">Fee</th><th class="rv-num">Position after</th><th class="rv-num">Realised</th><th>Reason</th><th>Flags</th></tr></thead>
        <tbody>${tradeRows}</tbody></table></div>
    </section>

    <section class="rv-block" aria-labelledby="rv-data">
      <h2 class="rv-h2" id="rv-data">Data checks</h2>
      <p class="rv-muted">${rowsInFile} rows in the file. ${performance.fills} used, ${rejected.length} left out, ${suspicious.length} kept but flagged.</p>
      ${problems.length ? `<div class="rv-table"><table>
        <thead><tr><th class="rv-num">Line</th><th>Trade ID</th><th>Kind</th><th>Problem</th></tr></thead>
        <tbody>${problemRows}</tbody></table></div>` : ''}
    </section>

    <section class="rv-block" aria-labelledby="rv-limits">
      <h2 class="rv-h2" id="rv-limits">Assumptions and limits</h2>
      <ul class="rv-limits">
        <li>Fill prices and fees are taken from the file as given. Fees must be in USD or a USD stablecoin.</li>
        <li>Holdings are valued at the last completed hourly close. Veris builds these candles from swap events in each token's USDG pool on Robinhood Chain: the pool price after each swap, with USDG counted as $1. Hours with no trading carry the previous close forward.</li>
        <li>Slippage is an estimate: the fill price against that hour's typical price. ${result.cost.tradesWithoutCandle} trades fell in hours with no market data and have no estimate.</li>
        <li>The benchmark buys ${escapeHtml(result.benchmark.assets.join(', '))} in equal amounts at the start, pays ${percent(result.assumptions.benchmarkEntryFeePct, 2)} entry cost, and holds.</li>
        <li>Days are UTC days. Daily loss counts open positions at market value.</li>
        <li>This report describes what the recorded trades did. It does not predict future results and is not investment advice.</li>
      </ul>
      <p class="rv-hash">Engine ${escapeHtml(result.engineVersion)} · data hash ${escapeHtml(dataHash)}</p>
    </section>`;

  container.replaceChildren(root);
  bindChart(root, result); // needs the SVG in the document to measure path length
  // Jump to a trade row and flash it, without leaving the page's scroll context.
  root.addEventListener('click', (event) => {
    const link = event.target.closest('.rv-trade-link');
    if (!link) return;
    event.preventDefault();
    const row = root.querySelector(link.getAttribute('href'));
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.classList.remove('rv-flash');
    void row.offsetWidth; // restart the flash animation
    row.classList.add('rv-flash');
  });
  return root;
}
