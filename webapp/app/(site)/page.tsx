// Ported 1:1 from prototype/index.html (M2 session 2.1). Motion and interaction come from the
// unchanged vanilla scripts in public/js, loaded by PageScripts.

import type React from 'react';
import type { Metadata } from 'next';
import { LandingSprite } from '@/components/site/LandingSprite';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  title: "Veris · Prove your agent before you fund it",
  description: "Veris checks an AI trading agent's trades against its own risk rules. Every breach comes with the trades behind it. Saved privately in your account.",
};

export default function LandingPage() {
  return (
    <>
      <LandingSprite />
      <SiteHeader variant="landing" />
      <main id="main">
        {/* Hero: full bleed like antseed */}
        <div className="hero-wrap">
          <section className="hero" aria-labelledby="hero-title">
            <div className="hero-picture"><img src="/assets/paintings/hero.jpg" alt="" width="2200" height="1450" /></div>
            <canvas className="hero-reveal" data-pixel-reveal aria-hidden="true"></canvas>
            <div className="hero-content">
              <a className="hero-pill" href="#how" data-reveal style={{ '--delay': '.5s' } as React.CSSProperties}>For AI trading agents on <b>Robinhood Chain</b><svg className="icon icon-chevron"><use href="#i-chevron" /></svg></a>
              <h1 className="hero-title" id="hero-title" data-reveal style={{ '--delay': '.6s' } as React.CSSProperties}>Prove your agent <span>before you fund it</span></h1>
              <div className="console" data-reveal style={{ '--delay': '.75s' } as React.CSSProperties}>
                <div className="segmented" role="tablist" aria-label="How to start" data-tabs>
                  <button role="tab" aria-selected="true" aria-controls="start-upload" id="tab-upload">Upload trades</button>
                  <button role="tab" aria-selected="false" aria-controls="start-connect" id="tab-connect" tabIndex={-1}>Connect agent</button>
                </div>
                <div className="tab-panel" id="start-upload" role="tabpanel" aria-labelledby="tab-upload">
                  <div className="console-row">
                    <span>Trade CSV <span className="muted">+ your risk rules</span></span>
                    <a className="button button-primary button-small" href="/app/new-test" data-go-app>Check my agent</a>
                  </div>
                  <p className="console-foot">Kept 90 days, then deleted. <a href="/sample">See a sample report <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></a></p>
                </div>
                <div className="tab-panel" id="start-connect" role="tabpanel" aria-labelledby="tab-connect" hidden>
                  <div className="console-row">
                    <span>Agent API <span className="muted">· paper trading with live prices</span></span>
                    <span className="status status-note">Next phase</span>
                  </div>
                  <p className="console-foot">Your agent will read prices and send decisions with reasons. Until then, upload its trades.</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="frame">
          <div className="rail">

            {/* Stats */}
            <div className="stats" aria-label="Veris at a glance">
              <div data-reveal><div className="stat-label">Checks per report</div><div className="stat-value" data-count="7">7</div></div>
              <div data-reveal style={{ '--delay': '.08s' } as React.CSSProperties}><div className="stat-label">Risk rules you set</div><div className="stat-value" data-count="4">4</div></div>
              <div data-reveal style={{ '--delay': '.16s' } as React.CSSProperties}><div className="stat-label">Stock tokens priced hourly</div><div className="stat-value" data-count="21">21</div></div>
              <div data-reveal style={{ '--delay': '.24s' } as React.CSSProperties}><div className="stat-label">Days we keep your files</div><div className="stat-value" data-count="90">90</div></div>
            </div>

            {/* What we check */}
            <section className="section" id="checks" aria-labelledby="checks-title">
              <div className="checks-head">
                <div data-reveal>
                  <h2 className="title" id="checks-title">Seven checks. <span>No blended score.</span></h2>
                  <p className="lede">Each one is reported on its own, so a profitable run cannot hide a broken rule.</p>
                </div>
              </div>
              <div className="underline-tabs" role="tablist" aria-label="Check groups" data-tabs data-filter="checks" style={{ marginTop: '40px' }}>
                <button role="tab" aria-selected="true" data-group="all">All</button>
                <button role="tab" aria-selected="false" data-group="discipline" tabIndex={-1}>Discipline</button>
                <button role="tab" aria-selected="false" data-group="risk" tabIndex={-1}>Risk</button>
                <button role="tab" aria-selected="false" data-group="result" tabIndex={-1}>Result</button>
              </div>
              <div className="checks-grid" data-filter-target="checks">
                <article className="check-tile" data-group="discipline" style={{ '--index': '0' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-rule" /></svg><span className="status status-over">3 breaches</span></header>
                  <div><h3>Rule compliance</h3><p>Every order that broke one of your rules, with the trades behind it.</p></div>
                </article>
                <article className="check-tile" data-group="discipline" style={{ '--index': '1' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-size" /></svg><span className="status status-over">30.0%</span></header>
                  <div><h3>Position size</h3><p>Position value after each buy, as a share of the account before it.</p></div>
                </article>
                <article className="check-tile" data-group="risk" style={{ '--index': '2' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-drop" /></svg><span className="status status-ok">2.6%</span></header>
                  <div><h3>Daily loss</h3><p>The worst fall within one UTC day, open positions included.</p></div>
                </article>
                <article className="check-tile" data-group="discipline" style={{ '--index': '3' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-clock" /></svg><span className="status status-over">8 / day</span></header>
                  <div><h3>Trading frequency</h3><p>Orders per day, and buys that follow straight after a losing sell.</p></div>
                </article>
                <article className="check-tile" data-group="result" style={{ '--index': '4' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-coins" /></svg><span className="status status-note">3.3%</span></header>
                  <div><h3>Cost</h3><p>Fees plus estimated slippage, as a share of the starting balance.</p></div>
                </article>
                <article className="check-tile" data-group="risk" style={{ '--index': '5' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-wave" /></svg><span className="status status-note">6.9%</span></header>
                  <div><h3>Drawdown</h3><p>The largest fall from a peak, and the largest single holding.</p></div>
                </article>
                <article className="check-tile" data-group="result" style={{ '--index': '6' } as React.CSSProperties}>
                  <header><svg className="icon tile-icon"><use href="#i-scale" /></svg><span className="status status-note">+5.4 pts</span></header>
                  <div><h3>Result vs holding</h3><p>Compared with simply holding the assets you named, entry costs included.</p></div>
                </article>
              </div>
              <p className="footer-note" style={{ maxWidth: 'none' }}>Figures on the tiles come from the <a className="text-link" style={{ display: 'inline' }} href="/sample">sample report</a> of an invented agent.</p>
            </section>

            {/* Moving cards: every token we price */}
            <section className="section tokens" id="tokens" aria-labelledby="tokens-title">
              <div data-reveal>
                <h2 className="title" id="tokens-title">Every stock token. <span>Priced every hour.</span></h2>
                <p className="lede">Open positions are valued hour by hour, so a daily loss or a drawdown shows up even when the agent did not trade.</p>
              </div>
              <div className="marquee" data-marquee aria-label="Stock tokens Veris can price">
                <div className="marquee-row" data-marquee-row="0"></div>
                <div className="marquee-row reverse" data-marquee-row="1"></div>
              </div>
              <p className="footer-note" style={{ maxWidth: 'none' }}>Hours of price history held for each token. Hover to pause.</p>
            </section>

            {/* Feature: report card */}
            <section className="section feature" id="report" aria-labelledby="report-title">
              <div className="feature-text" data-reveal>
                <p className="eyebrow">Report card <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></p>
                <h2 className="title" id="report-title">Every breach, <span>with its trades.</span></h2>
                <p className="lede">Upload the trades your agent made and the rules it was meant to follow. Veris replays them with fixed calculations and shows where it broke them.</p>
                <ul className="feature-list">
                  <li><svg className="icon"><use href="#i-rule" /></svg>Position size, trades per day, daily loss and allowed assets</li>
                  <li><svg className="icon"><use href="#i-link" /></svg>Each finding links to the exact trades</li>
                  <li><svg className="icon"><use href="#i-flag" /></svg>Bad rows listed: duplicates, impossible sells, missing time zones</li>
                  <li><svg className="icon"><use href="#i-repeat" /></svg>Same inputs, same numbers, every time</li>
                </ul>
                <div className="feature-actions">
                  <a className="button button-primary" href="/app/new-test" data-go-app>Check my agent</a>
                  <a className="button button-secondary" href="/sample">See a sample</a>
                </div>
              </div>
              <div className="feature-picture" data-unveil>
                <img src="/assets/paintings/grassland.jpg" alt="" loading="lazy" width="1392" height="778" />
                <div className="feature-stage">
                  <div className="window" data-demo="breaches">
                    <div className="window-bar"><i></i><i></i><i></i><span>veris / report</span></div>
                    <div className="window-body">
                      <p className="window-title">Rule breaches <span className="status status-over">3</span></p>
                      <div className="breach-row"><span className="mono">Nov 09</span><span>Position 30.0% of account, limit 25%</span><a href="/sample">S-0008</a></div>
                      <div className="breach-row"><span className="mono">Nov 15</span><span>8 trades in one day, limit 6</span><a href="/sample">S-0023</a></div>
                      <div className="breach-row"><span className="mono">Nov 21</span><span>Bought GME, not on the list</span><a href="/sample">S-0031</a></div>
                    </div>
                  </div>
                </div>
                <canvas className="wash" aria-hidden="true"></canvas>
              </div>
            </section>

            {/* Feature: benchmark */}
            <section className="section feature flip" aria-labelledby="bench-title">
              <div className="feature-text" data-reveal>
                <p className="eyebrow">Benchmark <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></p>
                <h2 className="title" id="bench-title">Profit is not <span>a pass.</span></h2>
                <p className="lede">Short runs flatter weak strategies. Veris puts every result next to simply holding the same assets, and reports discipline apart from profit.</p>
                <ul className="feature-list">
                  <li><svg className="icon"><use href="#i-scale" /></svg>Equal-weight holding of the assets you declare, with entry costs</li>
                  <li><svg className="icon"><use href="#i-wave" /></svg>Hourly account value, marked to market</li>
                  <li><svg className="icon"><use href="#i-coins" /></svg>Fees and estimated slippage shown, not hidden</li>
                  <li><svg className="icon"><use href="#i-clock" /></svg>Buys right after a losing sell flagged as a pattern</li>
                </ul>
                <div className="feature-actions">
                  <a className="button button-primary" href="/app/new-test" data-go-app>Check my agent</a>
                  <a className="button button-secondary" href="/sample">See a sample</a>
                </div>
              </div>
              <div className="feature-picture" data-unveil>
                <img src="/assets/paintings/meadow.jpg" alt="" loading="lazy" width="1400" height="1377" />
                <div className="feature-stage">
                  <div className="window">
                    <div className="window-bar"><i></i><i></i><i></i><span>veris / account value</span></div>
                    <div className="window-body">
                      <p className="window-title">Agent vs holding <span className="status status-note">+5.4 pts</span></p>
                      <svg className="mini-chart" viewBox="0 0 400 150" data-demo="chart" aria-label="Agent account value against holding">
                        <path className="hold draw" d="M0,40 C30,42 50,70 80,62 S130,58 160,84 S210,120 240,128 S290,96 320,90 S370,70 400,72" />
                        <path className="agent draw" d="M0,40 C30,38 50,46 80,44 S130,40 160,48 S210,62 240,66 S270,30 300,34 S370,28 400,30" />
                      </svg>
                      <div className="legend"><span><i></i>Agent −0.7%</span><span><i className="dashed"></i>Holding −6.1%</span></div>
                    </div>
                  </div>
                </div>
                <canvas className="wash" aria-hidden="true"></canvas>
              </div>
            </section>

            {/* Feature: privacy */}
            <section className="section feature" id="privacy" aria-labelledby="privacy-title">
              <div className="feature-text" data-reveal>
                <p className="eyebrow">Private by default <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></p>
                <h2 className="title" id="privacy-title">Your strategy <span>stays yours.</span></h2>
                <p className="lede">Your trade files are encrypted in storage and only your account can open them. Coaching sends the findings, not your file, encrypted to a verified enclave.</p>
                <ul className="feature-list">
                  <li><svg className="icon"><use href="#i-lock" /></svg>Encrypted in storage, visible only to your account</li>
                  <li><svg className="icon"><use href="#i-monitor" /></svg>Coaching requests encrypted to a verified enclave</li>
                  <li><svg className="icon"><use href="#i-file" /></svg>Download the report as one HTML file</li>
                  <li><svg className="icon"><use href="#i-trash" /></svg>Deleted after 90 days, or when you choose</li>
                </ul>
                <div className="feature-actions">
                  <a className="button button-primary" href="/app/new-test" data-go-app>Check my agent</a>
                  <a className="button button-secondary" href="/check">Quick check, nothing stored</a>
                </div>
              </div>
              <div className="feature-picture" data-unveil>
                <img src="/assets/paintings/wildflowers.jpg" alt="" loading="lazy" width="756" height="1560" style={{ objectPosition: '50% 30%' }} />
                <div className="feature-stage">
                  <div className="window" data-demo="local">
                    <div className="window-bar"><i></i><i></i><i></i><span>veris / app</span></div>
                    <div className="window-body">
                      <div className="file-row"><svg className="icon"><use href="#i-file" /></svg>agent-v1.3-trades.csv<span style={{ marginLeft: 'auto', color: 'var(--color-small)' } as React.CSSProperties}>48 KB</span></div>
                      <div className="progress"><span></span></div>
                      <dl className="kv">
                        <dt>Stored</dt><dd>encrypted</dd>
                        <dt>Visible to</dt><dd>your account</dd>
                        <dt>Deleted</dt><dd>after 90 days</dd>
                      </dl>
                    </div>
                  </div>
                </div>
                <canvas className="wash" aria-hidden="true"></canvas>
              </div>
            </section>

            {/* Isometric diagram: the three layers of a check */}
            <section className="section iso-section" id="inside" aria-labelledby="inside-title">
              <div data-reveal>
                <p className="eyebrow">Inside a check<svg className="icon icon-chevron"><use href="#i-chevron" /></svg></p>
                <h2 className="title" id="inside-title">Three layers. <span>Your file stays at the bottom.</span></h2>
                <p className="lede">Data, replay, report. Pick a layer to see what it does and what it never sees.</p>
              </div>
              <div className="iso" data-iso data-reveal style={{ '--delay': '.08s' } as React.CSSProperties}>
                <div className="iso-stage">
                  <img className="iso-backdrop" src="/assets/paintings/inside.jpg" alt="" loading="lazy" />
                  <svg className="iso-svg" viewBox="0 0 900 700" role="img" aria-label="Three stacked layers: report on top, engine in the middle, data at the bottom, with the owner, the agent, rules, prices and the report file connected to them" data-iso-svg></svg>
                </div>
                <aside className="iso-panel" aria-live="polite">
                  <div className="iso-card" data-layer-panel="report">
                    <h3>Report <span>7 checks</span></h3>
                    <div className="iso-group"><h4>Checks</h4><dl><dt>Blended score</dt><dd>none</dd><dt>Each breach</dt><dd>with trade IDs</dd><dt>Benchmark</dt><dd>equal-weight holding</dd></dl></div>
                    <div className="iso-group"><h4>Proof</h4><dl><dt>Data hash</dt><dd>engine + inputs</dd><dt>Same inputs</dt><dd>same numbers</dd><dt>Download</dt><dd>one HTML file</dd></dl></div>
                  </div>
                  <div className="iso-card" data-layer-panel="engine" hidden>
                    <h3>Engine <span>replay</span></h3>
                    <div className="iso-group"><h4>Replay</h4><dl><dt>Cash and holdings</dt><dd>rebuilt per trade</dd><dt>Account value</dt><dd>every hour</dd><dt>Bad rows</dt><dd>listed, left out</dd></dl></div>
                    <div className="iso-group"><h4>Your rules</h4><dl><dt>Largest position</dt><dd>% of account</dd><dt>Trades a day</dt><dd>count</dd><dt>Daily loss</dt><dd>% of account</dd></dl></div>
                  </div>
                  <div className="iso-card" data-layer-panel="data" hidden>
                    <h3>Data <span>trades + prices</span></h3>
                    <div className="iso-group"><h4>Your trades</h4><dl><dt>Source</dt><dd>your CSV</dd><dt>Stored</dt><dd>encrypted</dd><dt>Visible to</dt><dd>your account</dd></dl></div>
                    <div className="iso-group"><h4>Prices</h4><dl><dt>Source</dt><dd>public price files</dd><dt>Interval</dt><dd>1 hour</dd><dt>Tokens</dt><dd>21</dd></dl></div>
                  </div>
                  <ul className="iso-legend">
                    <li><i className="dot"></i>Check</li>
                    <li><i className="flow"></i>Active flow</li>
                    <li><i className="line"></i>Connection</li>
                    <li><i className="local"></i>Private to your account</li>
                  </ul>
                </aside>
              </div>
              <div className="iso-tabs" role="tablist" aria-label="Layers" data-iso-tabs>
                <button role="tab" aria-selected="true" data-layer="report"><span className="iso-bar"><span></span></span>Report</button>
                <button role="tab" aria-selected="false" data-layer="engine" tabIndex={-1}><span className="iso-bar"><span></span></span>Engine</button>
                <button role="tab" aria-selected="false" data-layer="data" tabIndex={-1}><span className="iso-bar"><span></span></span>Data</button>
              </div>
            </section>
          </div>
        </div>

        {/* Dark section: how Veris judges */}
        <section className="dark" id="how" aria-labelledby="how-title">
          <canvas className="dots" data-dot-matrix="dark" aria-hidden="true"></canvas>
          <div className="dark-inner">
            <p className="eyebrow">How it works <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></p>
            <h2 className="title" id="how-title">Calculations decide. <span>Nothing else.</span></h2>
            <p className="lede">No model sets or changes a result. Four steps, the same every time.</p>
            <div className="story" data-story>
              <ol className="story-steps">
                <li className="story-step active" data-step="0"><div><h3>1. Your trades and rules</h3><p>A CSV of filled trades, a starting balance, and the limits your agent is meant to keep.</p></div></li>
                <li className="story-step" data-step="1"><div><h3>2. Checked row by row</h3><p>Rows that could not have happened are listed and left out, so a bad export cannot skew the result.</p></div></li>
                <li className="story-step" data-step="2"><div><h3>3. Fixed calculations</h3><p>Hourly marks, UTC days, average cost. Versioned, so the same inputs always give the same numbers.</p></div></li>
                <li className="story-step" data-step="3"><div><h3>4. Evidence, then retest</h3><p>Each finding points to its trades. Fix the agent, run the next version, compare.</p></div></li>
              </ol>
              <div className="story-visual">
                <img src="/assets/paintings/dark.jpg" alt="" loading="lazy" width="1748" height="1232" />
                <div className="story-layer on" data-layer="0">
                  <div className="glass">
                    <h4>Your rules <span>saved with the test.</span></h4>
                    <div className="line"><span>Max position</span><b>25% of account</b></div>
                    <div className="line"><span>Trades per day</span><b>6</b></div>
                    <div className="line"><span>Daily loss</span><b>4%</b></div>
                    <div className="line"><span>Allowed</span><b>NVDA · META · TSLA</b></div>
                  </div>
                </div>
                <div className="story-layer" data-layer="1">
                  <div className="glass">
                    <h4>50 rows read. <span>3 left out.</span></h4>
                    <div className="line"><span>Line 49</span><b className="bad">duplicate trade_id</b></div>
                    <div className="line"><span>Line 50</span><b className="bad">time has no time zone</b></div>
                    <div className="line"><span>Line 51</span><b className="bad">no price data for asset</b></div>
                    <div className="line"><span>Used</span><b className="ok">47 trades</b></div>
                  </div>
                </div>
                <div className="story-layer" data-layer="2">
                  <div className="glass">
                    <h4>Same inputs, <span>same numbers.</span></h4>
                    <div className="line"><span>Engine</span><b>0.1.0</b></div>
                    <div className="line"><span>Prices</span><b>hourly, last close</b></div>
                    <div className="line"><span>Days</span><b>UTC</b></div>
                    <div className="line"><span>Data hash</span><b>8cd3…d068</b></div>
                  </div>
                </div>
                <div className="story-layer" data-layer="3">
                  <div className="glass">
                    <h4>Found it. <span>Fix, then run again.</span></h4>
                    <div className="line"><span>S-0008 · Nov 09</span><b className="bad">position 30.0%</b></div>
                    <div className="line"><span>S-0023 · Nov 15</span><b className="bad">8 trades in a day</b></div>
                    <div className="line"><span>S-0031 · Nov 21</span><b className="bad">GME not allowed</b></div>
                    <div className="line"><span>Next version</span><span className="tag">v1.4 · ready to test</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="frame">
          <div className="rail">
            {/* FAQ */}
            <section className="section" id="faq" aria-labelledby="faq-title">
              <div className="faq">
                <h2 className="title" id="faq-title" data-reveal>Frequently asked <span>questions.</span></h2>
                <div className="faq-list">
                  <details className="faq-item" open>
                    <summary>Where is my trade file kept?<svg className="icon"><use href="#i-plus" /></svg></summary>
                    <div className="answer"><p>In the app, your file is stored encrypted in your account for 90 days so you can compare versions, then deleted. You can delete it sooner. AI coaching gets the findings, not the file, encrypted to a verified enclave. If you want nothing stored, use the quick check: it runs entirely in your browser.</p></div>
                  </details>
                  <details className="faq-item">
                    <summary>Does a clean report mean the agent will make money?<svg className="icon"><use href="#i-plus" /></svg></summary>
                    <div className="answer"><p>No. A report says what the recorded trades did and whether they kept your rules. It does not predict future results and is not investment advice.</p></div>
                  </details>
                  <details className="faq-item">
                    <summary>What do I need to upload?<svg className="icon"><use href="#i-plus" /></svg></summary>
                    <div className="answer"><p>A CSV with one row per filled trade: trade_id, time with a time zone, asset, side, quantity, price, fee, fee_currency and an optional reason. You also enter the starting balance and your rules.</p><p><a className="text-link" href="/check#format">See the format <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></a></p></div>
                  </details>
                  <details className="faq-item">
                    <summary>Which markets are covered?<svg className="icon"><use href="#i-plus" /></svg></summary>
                    <div className="answer"><p>Spot, long-only trading in 21 stock tokens on Robinhood Chain, priced hourly from public pool data. More markets come later.</p></div>
                  </details>
                  <details className="faq-item">
                    <summary>Can I connect my agent and let it trade with virtual money?<svg className="icon"><use href="#i-plus" /></svg></summary>
                    <div className="answer"><p>Not yet. Forward paper trading through an agent API is the next phase. For now, upload the trades your agent has already made.</p></div>
                  </details>
                  <details className="faq-item">
                    <summary>How much does it cost?<svg className="icon"><use href="#i-plus" /></svg></summary>
                    <div className="answer"><p>Free during early access.</p></div>
                  </details>
                </div>
              </div>
            </section>

            {/* Final call to action */}
            <section className="section section-tight" aria-labelledby="cta-title">
              <div className="cta">
                <canvas className="dots" data-dot-matrix="light" aria-hidden="true"></canvas>
                <h2 className="title" id="cta-title" data-reveal>Prove your agent, <span>then fund it.</span></h2>
                <p className="lede" data-reveal style={{ '--delay': '.08s' } as React.CSSProperties}>Upload its trades and rules. Get the report in seconds, saved to your account.</p>
                <div className="cta-actions" data-reveal style={{ '--delay': '.16s' } as React.CSSProperties}>
                  <a className="button button-primary" href="/app/new-test" data-go-app>Check my agent</a>
                  <a className="text-link" href="/sample">See a sample report <svg className="icon icon-chevron"><use href="#i-chevron" /></svg></a>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter picture />
      <PageScripts scripts={["site","landing"]} />
    </>
  );
}
