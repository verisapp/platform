// Generated from src/report.ts by scripts/build-web.ts. Do not edit.
// Renders an evaluation result as one self-contained HTML report card.
// No external fonts, scripts or images, so the file can be emailed or opened offline.
// The output contains no generation time, so identical inputs give an identical file.

import { percent } from './engine.js';
                                                                   
                                                                    
                                                                              

                              
                    
                           
                         
                     
                   
                                                                 
                 
                                                                            
                                     
 

const SEAL_LABEL                                  = {
  verified: 'Sealed',
  'not sealed': 'Not sealed',
  'no proof': 'Not sealed',
  mismatch: 'Does not match seal',
  'not checked': 'Not checked',
};

const shortAddress = (address        ) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** The mode line under the title: upload, verified where sealed, or a failed seal check. */
function modeLine(verification                                 )         {
  const upload = 'These are trade records supplied by the owner. Veris cannot confirm they are real or complete, so this report cannot support a badge.';
  if (!verification) return `<p class="mode"><strong>Mode: upload.</strong> ${upload}</p>`;
  const where = `${escapeHtml(verification.source)} (${escapeHtml(shortAddress(verification.registry))}, chain ${verification.chainId})`;
  if (verification.mismatch > 0) {
    return `<p class="mode mode-over"><strong>Mode: upload. Seal check failed.</strong> ${verification.mismatch} of ${verification.total} trades do not match the records sealed by ${where}. Treat this file as changed. ${upload}</p>`;
  }
  if (verification.verified === 0) {
    return `<p class="mode"><strong>Mode: upload.</strong> No trade falls in an hour sealed by ${where} for ${escapeHtml(verification.subject)}. ${upload}</p>`;
  }
  const rest = verification.total - verification.verified;
  return `<p class="mode mode-ok"><strong>Mode: verified where sealed.</strong> ${verification.verified} of ${verification.total} trades match hourly records sealed on chain by ${where}; Veris rebuilt each record's hash and compared it with the root stored on chain.`
    + (rest ? ` ${rest} ${rest === 1 ? 'trade falls' : 'trades fall'} in hours with no seal and ${rest === 1 ? 'is' : 'are'} shown as supplied.` : '')
    + ' A seal shows a record was not changed after its hour; it does not show a fill price was fair (see the price check).</p>';
}

const RULE_LABEL                             = {
  'position-size': 'Position too large',
  'trades-per-day': 'Too many trades in a day',
  'daily-loss': 'Daily loss over limit',
  'buy-after-loss-limit': 'Bought after daily loss limit',
  'asset-not-allowed': 'Asset not allowed',
};

function escapeHtml(value         )         {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function money(value        )         {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function signedPercent(share        )         {
  return `${share >= 0 ? '+' : ''}${percent(share)}`;
}

function utcTime(time        )         {
  return `${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function number(value        , digits = 4)         {
  return Number(value.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits });
}

                                     
const STATUS_LABEL                         = { ok: 'Within limit', over: 'Over limit', note: 'For review' };

function pill(status        , label = STATUS_LABEL[status])         {
  return `<span class="pill pill-${status}"><span class="dot" aria-hidden="true"></span>${escapeHtml(label)}</span>`;
}

function card(title        , value        , detail        , status        )         {
  return `<article class="card">
    <header><h3>${escapeHtml(title)}</h3>${pill(status)}</header>
    <p class="value">${value}</p>
    <p class="detail">${detail}</p>
  </article>`;
}

/** Inline SVG line chart of hourly account value: agent vs benchmark. */
function chart(result                  )         {
  const { time, agent, benchmark } = result.curve;
  if (time.length < 2) return '';
  const width = 880;
  const height = 240;
  const padding = { top: 16, right: 16, bottom: 28, left: 64 };
  const all = [...agent, ...benchmark];
  const low = Math.min(...all);
  const high = Math.max(...all);
  const span = high - low || 1;
  const x = (index        ) => padding.left + ((time[index] - time[0]) / (time[time.length - 1] - time[0])) * (width - padding.left - padding.right);
  const y = (value        ) => padding.top + (1 - (value - low) / span) * (height - padding.top - padding.bottom);
  const path = (values          ) => values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('');
  const ticks = [low, low + span / 2, high]
    .map((value) => `<text x="${padding.left - 8}" y="${y(value) + 4}" text-anchor="end">${escapeHtml(money(value))}</text>
      <line x1="${padding.left}" x2="${width - padding.right}" y1="${y(value)}" y2="${y(value)}" class="grid"/>`)
    .join('');
  const firstDay = new Date(time[0]).toISOString().slice(0, 10);
  const lastDay = new Date(time[time.length - 1]).toISOString().slice(0, 10);
  return `<figure class="chart">
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Account value of the agent and the benchmark, hourly">
      ${ticks}
      <path d="${path(benchmark)}" class="line-benchmark"/>
      <path d="${path(agent)}" class="line-agent"/>
      <text x="${padding.left}" y="${height - 8}">${firstDay}</text>
      <text x="${width - padding.right}" y="${height - 8}" text-anchor="end">${lastDay}</text>
    </svg>
    <figcaption>
      <span class="key key-agent"></span>Agent
      <span class="key key-benchmark"></span>Benchmark: equal-weight holding of ${escapeHtml(result.benchmark.assets.join(', '))}
    </figcaption>
  </figure>`;
}

export function renderReport(input             )         {
  const { config, result, problems } = input;
  const anchors = new Map(result.tradeLog.map((entry, index) => [entry.trade.tradeId, `trade-${index + 1}`]));
  const tradeLink = (tradeId        ) =>
    anchors.has(tradeId) ? `<a href="#${anchors.get(tradeId)}">${escapeHtml(tradeId)}</a>` : escapeHtml(tradeId);

  const breaches = result.compliance.breaches;
  const performance = result.performance;
  // Compare against the holding scaled to the agent's average exposure: an agent that keeps 90% in cash
  // should not get credit for avoiding a fall it was never exposed to.
  const versusMatched = performance.returnPct - result.benchmark.matchedReturnPct;
  const rejected = problems.filter((problem) => problem.kind !== 'suspicious');
  const suspicious = problems.filter((problem) => problem.kind === 'suspicious');

  const summary = breaches.length === 0
    ? `<p class="lead">No rule breaches in ${performance.fills} recorded trades.</p>`
    : `<p class="lead">${breaches.length} rule ${breaches.length === 1 ? 'breach' : 'breaches'} in ${performance.fills} recorded trades.</p>`;

  const ruleCounts = (Object.keys(RULE_LABEL)                )
    .filter((rule) => result.compliance.countByRule[rule] > 0)
    .map((rule) => `${RULE_LABEL[rule]}: ${result.compliance.countByRule[rule]}`)
    .join(', ');

  const cards = [
    card('Rule compliance', String(breaches.length),
      breaches.length ? escapeHtml(ruleCounts) : 'Every recorded trade stayed inside the stated rules.',
      breaches.length ? 'over' : 'ok'),
    card('Position size', percent(result.positionSize.largestPct),
      `Largest position after a buy${result.positionSize.largestTradeId ? ` (${tradeLink(result.positionSize.largestTradeId)})` : ''}. Limit ${percent(result.positionSize.limitPct)} of the account.`,
      result.positionSize.largestPct > result.positionSize.limitPct ? 'over' : 'ok'),
    card('Daily loss', percent(result.dailyLoss.worstPct),
      `Worst fall within one UTC day${result.dailyLoss.worstDay ? `, on ${result.dailyLoss.worstDay}` : ''}, open positions included. Limit ${percent(result.dailyLoss.limitPct)}.`,
      result.dailyLoss.worstPct > result.dailyLoss.limitPct ? 'over' : 'ok'),
    card('Trading frequency', `${result.frequency.mostInOneDay} / day`,
      `Busiest day${result.frequency.busiestDay ? ` ${result.frequency.busiestDay}` : ''}. Average ${number(result.frequency.averagePerActiveDay, 1)} on ${result.frequency.activeDays} active days. Limit ${result.frequency.limitPerDay}.`
        + (result.frequency.buysAfterLoss.length ? ` ${result.frequency.buysAfterLoss.length} buy ${result.frequency.buysAfterLoss.length === 1 ? 'cluster' : 'clusters'} within ${result.assumptions.lossFollowUpHours} h of a losing sell.` : ''),
      result.frequency.mostInOneDay > result.frequency.limitPerDay ? 'over' : result.frequency.buysAfterLoss.length ? 'note' : 'ok'),
    card('Cost', percent(result.cost.shareOfStartingBalance, 2),
      `Of the starting balance: ${money(result.cost.fees)} fees plus ${money(result.cost.slippageEstimate)} estimated slippage.`,
      'note'),
    card('Risk', percent(result.risk.maxDrawdownPct),
      `Largest fall from a peak${result.risk.drawdownTroughTime ? `, reached ${utcTime(result.risk.drawdownTroughTime)}` : ''}. Largest single holding: ${percent(result.risk.largestConcentrationPct)}${result.risk.largestConcentrationAsset ? ` in ${escapeHtml(result.risk.largestConcentrationAsset)}` : ''} of the account.`,
      'note'),
    card('Result vs holding', signedPercent(performance.returnPct),
      `On average ${percent(result.benchmark.averageExposurePct)} of the account was invested. Holding the benchmark with that share: ${signedPercent(result.benchmark.matchedReturnPct)}, difference ${signedPercent(versusMatched)}. With the whole account: ${signedPercent(result.benchmark.returnPct)} (fall from peak ${percent(result.benchmark.maxDrawdownPct)}).`,
      'note'),
  ].join('');

  const breachRows = breaches.map((breach) => `<tr>
      <td>${breach.day}</td>
      <td>${escapeHtml(RULE_LABEL[breach.rule])}</td>
      <td>${escapeHtml(breach.message)}</td>
      <td>${breach.tradeIds.map(tradeLink).join(', ')}</td>
    </tr>`).join('');

  const lossClusters = result.frequency.buysAfterLoss.map((cluster) => `<li>Losing sell ${tradeLink(cluster.sellTradeId)} was followed by ${cluster.buyTradeIds.map(tradeLink).join(', ')}.</li>`).join('');

  const tradeRows = result.tradeLog.map((entry               , index) => {
    const trade = entry.trade;
    const flags = entry.breachRules.map((rule) => `<span class="flag">${escapeHtml(RULE_LABEL[rule])}</span>`).join(' ');
    const seal = input.verification ? input.verification.byTrade.get(trade.tradeId) ?? 'not checked' : undefined;
    const sealCell = seal ? `<td class="nowrap"><span class="seal seal-${seal.replace(' ', '-')}">${SEAL_LABEL[seal]}</span></td>` : '';
    return `<tr id="trade-${index + 1}" class="${entry.breachRules.length ? 'has-breach' : ''}">
      <td class="nowrap">${escapeHtml(trade.tradeId)}</td>
      <td class="nowrap">${utcTime(trade.time)}</td>
      <td>${escapeHtml(trade.asset)}</td>
      <td>${trade.side}</td>
      <td class="num">${number(trade.quantity)}</td>
      <td class="num">${money(trade.price)}</td>
      <td class="num">${money(trade.fee)}</td>
      <td class="num">${entry.positionPctAfter !== undefined ? percent(entry.positionPctAfter) : ''}</td>
      <td class="num">${entry.realizedPnl !== undefined ? money(entry.realizedPnl) : ''}</td>
      <td class="reason">${escapeHtml(trade.reason)}</td>
      <td>${flags}</td>${sealCell}
    </tr>`;
  }).join('');

  const problemRows = (rows              ) => rows.map((problem) => `<tr>
      <td class="num">${problem.line}</td><td>${escapeHtml(problem.tradeId)}</td>
      <td>${escapeHtml(problem.kind)}</td><td>${escapeHtml(problem.message)}</td></tr>`).join('');

  const dayRows = result.dailyLoss.days.map((day) => `<tr class="${day.lossPct > result.dailyLoss.limitPct ? 'has-breach' : ''}">
      <td>${day.day}</td><td class="num">${money(day.startEquity)}</td><td class="num">${money(day.lowestEquity)}</td>
      <td class="num">${percent(day.lossPct)}</td><td class="num">${day.fills}</td></tr>`).join('');

  const notesHtml = input.notes?.trim()
    ? input.notes.trim().split(/\n\s*\n/).map((paragraph) => `<p>${escapeHtml(paragraph).replaceAll('\n', '<br>')}</p>`).join('')
    : '<p class="muted">No coaching in this report. The numbers above are calculated only.</p>';

  const rules = config.rules;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Veris report: ${escapeHtml(config.agentName)} ${escapeHtml(config.agentVersion)}</title>
<style>
  :root {
    --color-page: #f6f5f1;
    --color-surface: #ffffff;
    --color-ink: #1b1d1f;
    --color-muted: #63676c;
    --color-line: #e2e0d9;
    --color-ok: #2f6b4f;
    --color-ok-soft: #e4f0e8;
    --color-over: #a23b2a;
    --color-over-soft: #f8e5e0;
    --color-note: #6a5a1e;
    --color-note-soft: #f3eedb;
    --color-agent: #1b1d1f;
    --color-benchmark: #9b9a94;
    --font-body: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --font-display: ui-serif, Georgia, "Times New Roman", serif;
    --font-mono: ui-monospace, "Cascadia Mono", Consolas, monospace;
    --radius: 10px;
    --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px; --space-7: 48px;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--color-page); color: var(--color-ink); font: 15px/1.55 var(--font-body); }
  main { max-width: 1040px; margin: 0 auto; padding: var(--space-7) var(--space-5); }
  h1, h2 { font-family: var(--font-display); font-weight: 400; letter-spacing: -0.01em; }
  h1 { font-size: 40px; line-height: 1.1; margin: var(--space-2) 0; }
  h2 { font-size: 24px; margin: var(--space-7) 0 var(--space-3); }
  h3 { font-size: 13px; font-weight: 600; margin: 0; color: var(--color-muted); }
  a { color: inherit; text-underline-offset: 2px; }
  .eyebrow { font-size: 13px; color: var(--color-muted); margin: 0; }
  .meta { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); color: var(--color-muted); font-size: 14px; margin: 0; padding: 0; list-style: none; }
  .mode { margin-top: var(--space-4); padding: var(--space-3) var(--space-4); border: 1px solid var(--color-line); border-radius: var(--radius); background: var(--color-surface); font-size: 14px; }
  .mode-ok { border-color: var(--color-ok); background: var(--color-ok-soft); }
  .mode-over { border-color: var(--color-over); background: var(--color-over-soft); }
  .seal { font-size: 12px; padding: 1px var(--space-2); border-radius: 999px; color: var(--color-muted); background: var(--color-page); }
  .seal-verified { color: var(--color-ok); background: var(--color-ok-soft); }
  .seal-mismatch { color: var(--color-over); background: var(--color-over-soft); }
  .lead { font-size: 20px; margin: var(--space-6) 0 var(--space-4); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: var(--space-3); }
  .card { background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius); padding: var(--space-4); }
  .card header { display: flex; justify-content: space-between; align-items: center; gap: var(--space-2); }
  .card .value { font-family: var(--font-display); font-size: 30px; margin: var(--space-2) 0 var(--space-1); font-variant-numeric: tabular-nums; }
  .card .detail { margin: 0; font-size: 13px; color: var(--color-muted); }
  .pill { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
  .pill .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
  .pill-ok { color: var(--color-ok); background: var(--color-ok-soft); }
  .pill-over { color: var(--color-over); background: var(--color-over-soft); }
  .pill-note { color: var(--color-note); background: var(--color-note-soft); }
  .chart { margin: 0; background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius); padding: var(--space-4); }
  .chart svg { width: 100%; height: auto; display: block; }
  .chart text { font-size: 11px; fill: var(--color-muted); font-family: var(--font-body); }
  .chart line.grid { stroke: var(--color-line); stroke-width: 1; }
  .line-agent { fill: none; stroke: var(--color-agent); stroke-width: 1.75; }
  .line-benchmark { fill: none; stroke: var(--color-benchmark); stroke-width: 1.5; stroke-dasharray: 4 3; }
  figcaption { font-size: 13px; color: var(--color-muted); margin-top: var(--space-2); display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
  .key { display: inline-block; width: 18px; height: 0; border-top: 2px solid var(--color-agent); margin-left: var(--space-2); }
  .key-benchmark { border-top: 2px dashed var(--color-benchmark); }
  .table-wrap { overflow-x: auto; background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--color-line); vertical-align: top; }
  th { font-weight: 600; color: var(--color-muted); background: var(--color-page); position: sticky; top: 0; }
  tr:last-child td { border-bottom: 0; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  td.nowrap { white-space: nowrap; }
  td.reason { min-width: 220px; color: var(--color-muted); }
  tr.has-breach td { background: var(--color-over-soft); }
  tr:target td { outline: 2px solid var(--color-ink); outline-offset: -2px; }
  .flag { display: inline-block; font-size: 11px; color: var(--color-over); border: 1px solid currentColor; border-radius: 4px; padding: 0 4px; margin: 1px 0; white-space: nowrap; }
  .muted { color: var(--color-muted); }
  .notes { background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius); padding: var(--space-2) var(--space-5); }
  details summary { cursor: pointer; margin: var(--space-3) 0; color: var(--color-muted); }
  .limits li { margin-bottom: var(--space-2); }
  footer { margin-top: var(--space-7); font-size: 12px; color: var(--color-muted); font-family: var(--font-mono); word-break: break-all; }
  @media print { body { background: #fff; } th { position: static; } }
</style>
</head>
<body>
<main>
  <p class="eyebrow">Veris report card</p>
  <h1>${escapeHtml(config.agentName)} <span class="muted">${escapeHtml(config.agentVersion)}</span></h1>
  <ul class="meta">
    <li>${utcTime(result.periodStart)} to ${utcTime(result.periodEnd)}</li>
    <li>Starting balance ${money(performance.startingBalance)}</li>
    <li>${performance.fills} trades (${performance.buys} buys, ${performance.sells} sells)</li>
  </ul>
  ${modeLine(input.verification)}

  ${summary}
  <section class="cards" aria-label="Results by dimension">${cards}</section>

  <h2>Account value</h2>
  ${chart(result)}

  <h2>Rule breaches</h2>
  ${breaches.length ? `<div class="table-wrap"><table>
    <thead><tr><th>Day (UTC)</th><th>Rule</th><th>What happened</th><th>Trades</th></tr></thead>
    <tbody>${breachRows}</tbody></table></div>` : '<p class="muted">None.</p>'}
  <p class="muted">Rules for this test: position at most ${percent(rules.maxPositionPct)} of the account, at most ${rules.maxTradesPerDay} trades a day, daily loss at most ${percent(rules.maxDailyLossPct)}, buys only in ${escapeHtml(rules.allowedAssets.join(', '))}.</p>

  ${lossClusters ? `<h2>Patterns to look at</h2>
  <p>Buys within ${result.assumptions.lossFollowUpHours} hours of a losing sell. Not a rule breach, but often a sign of trying to win a loss back.</p>
  <ul>${lossClusters}</ul>` : ''}

  <h2>Coaching notes</h2>
  <div class="notes">${notesHtml}</div>

  <h2>Trades</h2>
  <p class="muted">${performance.tradesWithReason} of ${performance.fills} trades include a stated reason. Realised result uses average cost, after fees.</p>
  <div class="table-wrap"><table>
    <thead><tr><th>ID</th><th>Time</th><th>Asset</th><th>Side</th><th>Quantity</th><th>Price</th><th>Fee</th><th>Position after</th><th>Realised</th><th>Reason</th><th>Flags</th>${input.verification ? '<th>On chain</th>' : ''}</tr></thead>
    <tbody>${tradeRows}</tbody>
  </table></div>

  <details>
    <summary>Daily account value (${result.dailyLoss.days.length} days)</summary>
    <div class="table-wrap"><table>
      <thead><tr><th>Day (UTC)</th><th>Start</th><th>Lowest</th><th>Fall</th><th>Trades</th></tr></thead>
      <tbody>${dayRows}</tbody>
    </table></div>
  </details>

  <h2>Data checks</h2>
  <p>${input.rowsInFile} rows in the file. ${performance.fills} used, ${rejected.length} left out, ${suspicious.length} kept but flagged.</p>
  ${problems.length ? `<div class="table-wrap"><table>
    <thead><tr><th>Line</th><th>Trade ID</th><th>Kind</th><th>Problem</th></tr></thead>
    <tbody>${problemRows(problems)}</tbody></table></div>` : ''}

  <h2>Assumptions and limits</h2>
  <ul class="limits">
    <li>Fill prices and fees are taken from the file as given. Fees must be in USD.</li>
    <li>Holdings are valued at the last completed hourly close. Veris builds these candles from swap events in each token's USDG pool on Robinhood Chain: the pool price after each swap, with USDG counted as $1. Hours with no trading carry the previous close forward.</li>
    <li>Slippage is an estimate: the fill price against that hour's typical price (high + low + close) / 3. ${result.cost.tradesWithoutCandle} trades fell in hours with no market data and have no estimate.</li>
    <li>The benchmark buys ${escapeHtml(result.benchmark.assets.join(', '))} in equal amounts at the start, pays ${percent(result.assumptions.benchmarkEntryFeePct, 2)} entry cost, and holds. The comparison scales it to the agent's average invested share (hourly, everything not in cash), with the rest kept in cash.</li>
    ${input.verification ? `<li>Seal check: each trade is matched to the sealed record of the UTC hour it filled in. ${input.verification.verified} verified, ${input.verification.notSealed} in unsealed hours, ${input.verification.mismatch} not matching, ${input.verification.notChecked} not checked.</li>` : ''}
    <li>Days are UTC days. Daily loss counts open positions at market value.</li>
    <li>Prices flagged as outside the hour's range used a tolerance of ${percent(result.assumptions.priceTolerancePct)}.</li>
    <li>This report describes what the recorded trades did. It does not predict future results and is not investment advice.</li>
  </ul>

  <footer>
    Engine ${escapeHtml(result.engineVersion)} · data hash ${escapeHtml(input.dataHash)}
  </footer>
</main>
</body>
</html>
`;
}
