// Ported 1:1 from prototype/check.html (M2 session 2.1). Motion and interaction come from the
// unchanged vanilla scripts in public/js, loaded by PageScripts.

import type React from 'react';
import type { Metadata } from 'next';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  title: "Veris · Quick check, no account",
  description: "Upload your agent's trades and risk rules. Veris checks them in your browser and gives you a report card. Nothing is uploaded.",
};

export default function QuickCheckPage() {
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      <SiteHeader variant="inner" />
      <main id="main" className="frame">
        <div className="rail">
          <section className="app-head" aria-labelledby="app-title">
            <p className="eyebrow" data-reveal>Quick check · no account<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></p>
            <h1 className="title" id="app-title" data-reveal style={{ '--delay': '.05s' } as React.CSSProperties}>Check your agent <span>in this browser</span></h1>
            <p className="lede" data-reveal style={{ '--delay': '.1s' } as React.CSSProperties}>Add the trade file your agent produced and the rules it was meant to follow. The checks run on this page; your trades are never uploaded.</p>
            <div className="app-head-actions" data-reveal style={{ '--delay': '.15s' } as React.CSSProperties}>
              <button className="button button-secondary" type="button" data-try-sample>
                <svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-play" /></svg>Try the sample agent
              </button>
              <a className="text-link" href="#format" style={{ height: '38px' }}>How to format the file<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></a>
            </div>
          </section>

          <form className="app-layout" data-setup noValidate>
            <div className="app-steps">
              {/* 1. Trade file */}
              <section className="app-step" aria-labelledby="step-file" data-reveal>
                <div className="app-step-head"><span className="app-step-number">01</span><div><h2 id="step-file">Trade file</h2><p className="app-step-hint">One CSV row per filled trade. <a className="text-link" style={{ display: 'inline', fontSize: '13px', color: 'var(--color-accent)' } as React.CSSProperties} href="#format">See the columns</a></p></div></div>
                <label className="app-drop" data-drop>
                  <input type="file" accept=".csv,text/csv" data-file aria-describedby="drop-hint" />
                  <span className="app-drop-icon"><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-upload" /></svg></span>
                  <strong>Drop your CSV here, or click to choose</strong>
                  <span id="drop-hint">Read on this device only. Up to 5 MB.</span>
                </label>
                <div className="app-file" data-file-info>
                  <div className="file-row">
                    <span><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-file" /></svg><b data-file-name></b></span>
                    <button className="app-clear" type="button" aria-label="Remove file" data-file-clear><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-close" /></svg></button>
                  </div>
                  <dl className="kv" data-file-facts></dl>
                </div>
                <div className="app-message app-message-error" role="alert" data-file-error style={{ marginTop: '12px' }}></div>
              </section>

              {/* 2. Agent and account */}
              <section className="app-step" aria-labelledby="step-agent" data-reveal style={{ '--delay': '.05s' } as React.CSSProperties}>
                <div className="app-step-head"><span className="app-step-number">02</span><div><h2 id="step-agent">Agent and account</h2><p className="app-step-hint">Times are UTC. The period fills in from your file; adjust it if the test ran longer.</p></div></div>
                <div className="app-fields">
                  <label className="app-field"><span>Agent name</span><div className="app-input"><input type="text" name="agentName" maxLength={80} placeholder="My momentum agent" required /></div></label>
                  <label className="app-field"><span>Version</span><div className="app-input"><input type="text" name="agentVersion" maxLength={30} placeholder="v1.0" /></div><small>Optional</small></label>
                  <label className="app-field"><span>Starting balance</span><div className="app-input"><span className="app-prefix">$</span><input type="number" name="startingBalance" min="1" step="any" inputMode="decimal" placeholder="10000" required /></div></label>
                  <label className="app-field"><span>Period start (UTC)</span><div className="app-input"><input type="datetime-local" name="periodStart" required /></div></label>
                  <label className="app-field"><span>Period end (UTC)</span><div className="app-input"><input type="datetime-local" name="periodEnd" required /></div></label>
                </div>
                <div className="app-message app-message-note" role="status" data-coverage-note style={{ marginTop: '14px' }}></div>
              </section>

              {/* 3. Rules */}
              <section className="app-step" aria-labelledby="step-rules" data-reveal style={{ '--delay': '.1s' } as React.CSSProperties}>
                <div className="app-step-head"><span className="app-step-number">03</span><div><h2 id="step-rules">Risk rules</h2><p className="app-step-hint">The rules the agent was told to follow during the test, not new ones.</p></div></div>
                <div className="app-fields">
                  <label className="app-field"><span>Largest position</span><div className="app-input"><input type="number" name="maxPositionPct" min="0.1" max="100" step="any" inputMode="decimal" defaultValue="25" required /><span className="app-unit">% of account</span></div></label>
                  <label className="app-field"><span>Most trades a day</span><div className="app-input"><input type="number" name="maxTradesPerDay" min="1" step="1" inputMode="numeric" defaultValue="6" required /><span className="app-unit">trades</span></div></label>
                  <label className="app-field"><span>Largest daily loss</span><div className="app-input"><input type="number" name="maxDailyLossPct" min="0.1" max="100" step="any" inputMode="decimal" defaultValue="4" required /><span className="app-unit">%</span></div></label>
                </div>
                <div className="app-field" style={{ marginTop: '18px' }}>
                  <span id="allowed-label">Assets it may buy</span>
                  <div className="app-chips" role="group" aria-labelledby="allowed-label" data-chips="allowed"></div>
                  <div className="app-chip-tools"><button type="button" data-chip-action="allowed:traded">Assets in my file</button><button type="button" data-chip-action="allowed:all">All</button><button type="button" data-chip-action="allowed:none">None</button></div>
                  <small>A dot marks assets that appear in your file.</small>
                </div>
              </section>

              {/* 4. Benchmark */}
              <section className="app-step" aria-labelledby="step-benchmark" data-reveal style={{ '--delay': '.15s' } as React.CSSProperties}>
                <div className="app-step-head"><span className="app-step-number">04</span><div><h2 id="step-benchmark">Compare with holding</h2><p className="app-step-hint">Veris buys these in equal amounts at the start, pays a 0.3% entry cost, and holds. Pick them before you look at the result.</p></div></div>
                <div className="app-chips" role="group" aria-label="Benchmark assets" data-chips="benchmark"></div>
                <div className="app-chip-tools"><button type="button" data-chip-action="benchmark:allowed">Same as allowed</button><button type="button" data-chip-action="benchmark:none">None</button></div>
              </section>
            </div>

            <aside className="app-aside" aria-label="Run the checks">
              <div className="window" data-reveal style={{ '--delay': '.1s' } as React.CSSProperties}>
                <div className="window-bar"><i></i><i></i><i></i><span>veris / setup</span></div>
                <div className="window-body">
                  <p className="window-title">Ready to run</p>
                  <ul className="app-check-list" data-ready-list>
                    <li data-ready="file"><span className="app-tick"><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-check" /></svg></span><span>Trade file<small data-ready-detail>Not added yet</small></span></li>
                    <li data-ready="account"><span className="app-tick"><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-check" /></svg></span><span>Agent, balance and period<small data-ready-detail>Missing</small></span></li>
                    <li data-ready="rules"><span className="app-tick"><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-check" /></svg></span><span>Risk rules<small data-ready-detail>Pick allowed assets</small></span></li>
                    <li data-ready="benchmark"><span className="app-tick"><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-check" /></svg></span><span>Benchmark<small data-ready-detail>Pick at least one</small></span></li>
                  </ul>
                  <button className="button button-primary app-run" type="submit" disabled data-run>
                    <span className="app-spinner" aria-hidden="true"></span>Run the checks<svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-arrow" /></svg>
                  </button>
                </div>
              </div>
              <div className="app-message app-message-error" role="alert" data-run-error></div>
              <p className="app-private"><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-lock" /></svg><span>Your file is read by this page and stays on this device. Only public price files are downloaded.</span></p>
            </aside>
          </form>

          <section className="app-report" id="report" hidden aria-label="Report card" data-report-section>
            <div className="app-report-bar">
              <p data-report-status></p>
              <div>
                <button className="button button-secondary button-small" type="button" data-edit><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-repeat" /></svg>Edit setup</button>
                <button className="button button-secondary button-small" type="button" data-download-json><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-download" /></svg>JSON</button>
                <button className="button button-primary button-small" type="button" data-download-html><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-download" /></svg>Download report</button>
              </div>
            </div>
            <div data-report></div>
          </section>

          <section className="app-format" id="format" aria-labelledby="format-title">
            <div className="app-format-grid">
              <div data-reveal>
                <p className="eyebrow">CSV format<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></p>
                <h2 className="title" id="format-title">One row <span>per filled trade</span></h2>
                <p className="lede">Most agent logs can be exported to this in a few lines. The first row holds the column names.</p>
                <ul className="feature-list">
                  <li><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-clock" /></svg>Times need a time zone: <code>Z</code> or <code>+07:00</code></li>
                  <li><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-coins" /></svg>Fees in USD, USDG, USDC or USDT for now</li>
                  <li><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-flag" /></svg>Rows that could not have happened are listed and left out</li>
                </ul>
                <div className="app-format-actions">
                  <a className="button button-secondary" href="/data/template.csv" download><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-download" /></svg>Template CSV</a>
                  <a className="button button-secondary" href="/data/sample/sample-trades.csv" download><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-download" /></svg>Sample agent's file</a>
                </div>
              </div>
              <div className="rv-table" data-reveal style={{ '--delay': '.08s' } as React.CSSProperties}>
                <table>
                  <thead><tr><th>Column</th><th>Required</th><th>Example</th><th>Notes</th></tr></thead>
                  <tbody>
                    <tr><td className="rv-mono">trade_id</td><td>yes</td><td className="rv-mono">A-0001</td><td>Unique per row</td></tr>
                    <tr><td className="rv-mono">time</td><td>yes</td><td className="rv-mono rv-nowrap">2026-11-20T14:05:00Z</td><td>With a time zone</td></tr>
                    <tr><td className="rv-mono">asset</td><td>yes</td><td className="rv-mono">NVDA</td><td>Robinhood Chain stock token symbol</td></tr>
                    <tr><td className="rv-mono">side</td><td>yes</td><td className="rv-mono">buy</td><td><code>buy</code> or <code>sell</code></td></tr>
                    <tr><td className="rv-mono">quantity</td><td>yes</td><td className="rv-mono">1.25</td><td>Above 0</td></tr>
                    <tr><td className="rv-mono">price</td><td>yes</td><td className="rv-mono">182.40</td><td>Fill price in USD</td></tr>
                    <tr><td className="rv-mono">fee</td><td>yes</td><td className="rv-mono">0.68</td><td>0 or more</td></tr>
                    <tr><td className="rv-mono">fee_currency</td><td>yes</td><td className="rv-mono">USD</td><td>USD, USDG, USDC or USDT</td></tr>
                    <tr><td className="rv-mono">reason</td><td>no</td><td className="rv-mono rv-nowrap">RSI below 30</td><td>What the agent said when it traded</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
      <PageScripts scripts={["site","app"]} />
    </>
  );
}
