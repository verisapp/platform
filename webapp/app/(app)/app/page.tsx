// Dashboard (/app), ported from prototype/js/demo/pages/dashboard.js.
// Logged out: what the app is, with a login button. Logged in without agents: the new-user steps.
// With agents: the latest report's headline numbers, recent tests and the agent cards.

import type { Metadata } from 'next';
import Link from 'next/link';
import { AgentCard, day, EmptyState, lastReturns, pct, signedPct, TestList } from '@/components/app/AppBlocks';
import { Icon } from '@/components/ui/Icon';
import { listAgents, type Agent } from '@/lib/server/agents';
import { currentSession } from '@/lib/server/session';
import { listTests, type TestListItem } from '@/lib/server/tests';

export const metadata: Metadata = { title: 'Veris · Dashboard' };

const RETENTION_DAYS = 90;

export default async function Dashboard() {
  const session = await currentSession();
  if (!session) return <LoggedOut />;
  const [agents, tests] = await Promise.all([listAgents(session.userId), listTests(session.userId, 50)]);
  return agents.length ? <WithData label={session.label} agents={agents} tests={tests} /> : <NewUser label={session.label} />;
}

/** Greet by email name, never by a wallet address. */
function firstName(label: string): string {
  return label.includes('@') ? label.split('@')[0] : '';
}

function WithData({ label, agents, tests: recent }: { label: string; agents: Agent[]; tests: TestListItem[] }) {
  const name = firstName(label);
  const versions = agents.reduce((total, agent) => total + agent.versions.length, 0);
  const tests = agents.reduce((total, agent) => total + agent.versions.reduce((sum, version) => sum + version.testCount, 0), 0);
  const latest = recent.find((test) => test.summary);
  const lastResults = lastReturns(recent);
  const count = (value: number, word: string) => `${value} ${value === 1 ? word : `${word}s`}`;
  return (
    <div className="ui-page">
      <header className="ui-head">
        <div>
          <h1 className="ui-h1">Hi{name ? ` ${name}` : ''}</h1>
          <p className="ui-sub">{count(agents.length, 'agent')}, {count(versions, 'version')}, {count(tests, 'test')}. Files are deleted {RETENTION_DAYS} days after upload.</p>
        </div>
        <div className="ui-actions">
          <Link className="button button-secondary" href="/app/new-agent"><Icon name="i-plus" />New agent</Link>
          <Link className="button button-primary" href="/app/new-test"><Icon name="i-plus" />New test</Link>
        </div>
      </header>
      {latest?.summary && (
        <section className="ui-card" aria-labelledby="latest-title">
          <div className="ui-section-head">
            <div><h2 className="ui-h2" id="latest-title">Latest report: {latest.agentName} {latest.versionLabel}</h2>
              <p className="ui-muted ui-mono" style={{ fontSize: 12, marginTop: 4 }}>{day(latest.createdAt)} · {latest.fileName}</p></div>
            <Link className="button button-secondary button-small" href={`/app/test?id=${encodeURIComponent(latest.id)}`}>Open report<Icon name="i-arrow" /></Link>
          </div>
          <div className="ui-stats" style={{ marginTop: 8 }}>
            <div className="ui-stat"><div className="stat-label">Agent result</div><div className="stat-value">{signedPct(latest.summary.returnPct)}</div></div>
            <div className="ui-stat"><div className="stat-label">Holding the same share</div><div className="stat-value">{signedPct(latest.summary.benchmarkPct)}</div></div>
            <div className="ui-stat"><div className="stat-label">Rule breaches</div><div className="stat-value">{latest.summary.breaches}</div></div>
            <div className="ui-stat"><div className="stat-label">Largest fall from a peak</div><div className="stat-value">{pct(latest.summary.drawdownPct)}</div></div>
          </div>
        </section>
      )}
      <section className="ui-section">
        <div className="ui-section-head"><h2 className="ui-h2">Recent tests</h2><Link className="text-link" href="/app/tests">All tests<Icon name="i-chevron" className="icon-chevron" /></Link></div>
        {recent.length ? <TestList tests={recent.slice(0, 5)} /> : (
          <EmptyState small title="No tests yet" text="Run your first test to see a report card here."
            actions={<Link className="button button-primary" href="/app/new-test">New test</Link>} />
        )}
      </section>
      <section className="ui-section">
        <div className="ui-section-head"><h2 className="ui-h2">Agents</h2><Link className="text-link" href="/app/agents">All agents<Icon name="i-chevron" className="icon-chevron" /></Link></div>
        <div className="ui-grid">{agents.map((agent) => <AgentCard key={agent.id} agent={agent} lastReturn={lastResults.get(agent.id) ?? null} />)}</div>
      </section>
    </div>
  );
}

function LoggedOut() {
  return (
    <div className="ui-page">
      <section className="ui-hero" aria-labelledby="hero-title">
        <div className="ui-hero-copy">
          <p className="eyebrow" style={{ margin: 0 }}>Veris app</p>
          <h1 className="ui-h1" id="hero-title">Every agent, every version, <span>one report card each</span></h1>
          <p className="ui-sub" style={{ margin: 0 }}>Log in to keep your agents and their test reports in one place and compare versions over time.</p>
          <ul className="feature-list">
            <li><Icon name="i-bot" />Agents and versions that can&apos;t be changed after saving</li>
            <li><Icon name="i-rule" />Rules and benchmark saved with every test</li>
            <li><Icon name="i-shield" />Optional AI coaching from a verified private model</li>
          </ul>
          <div className="ui-actions">
            <button className="button button-primary" type="button" data-log-in>Log in or sign up</button>
            <a className="button button-secondary" href="/check">Quick check, no account</a>
          </div>
        </div>
        <div className="ui-hero-art">
          {/* eslint-disable-next-line @next/next/no-img-element -- prototype painting, fixed size */}
          <img src="/assets/paintings/meadow.jpg" alt="" loading="lazy" />
          <div className="window">
            <div className="window-bar"><i /><i /><i /><span>veris / dashboard</span></div>
            <div className="window-body">
              <p className="window-title">Sample momentum agent <span className="status status-note">invented</span></p>
              <dl className="kv"><dt>Versions</dt><dd>v1.2, v1.3</dd><dt>Tests</dt><dd>2</dd><dt>Kept for</dt><dd>{RETENTION_DAYS} days</dd></dl>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function NewUser({ label }: { label: string }) {
  const name = firstName(label);
  return (
    <div className="ui-page">
      <header className="ui-head">
        <div>
          <h1 className="ui-h1">Welcome{name ? `, ${name}` : ''}</h1>
          <p className="ui-sub">Three steps to your first report card. It takes about two minutes with a trade file ready.</p>
        </div>
      </header>
      <ol className="ui-steps">
        <li className="ui-card"><h3>Add your agent</h3><p>Give it a name and say what it does, so reports are easy to tell apart.</p><Link className="button button-primary button-small" href="/app/new-agent"><Icon name="i-plus" />New agent</Link></li>
        <li className="ui-card"><h3>Save a version</h3><p>A version is a fixed build of the agent. Once saved it can&apos;t be edited, so every report points at exactly one build.</p></li>
        <li className="ui-card"><h3>Run a test</h3><p>Set the rules it was given, upload its trade file and get the report card. Files are deleted after {RETENTION_DAYS} days.</p></li>
      </ol>
      <section className="ui-section">
        <div className="ui-empty">
          <span className="ui-empty-icon"><Icon name="i-play" /></span>
          <h2>No trade file yet?</h2>
          <p>Download the template to see the columns, or try the quick check with the invented sample agent. It runs in your browser and stores nothing.</p>
          <div className="ui-actions">
            <a className="button button-secondary" href="/check"><Icon name="i-play" />Quick check with the sample</a>
            <a className="button button-secondary" href="/data/template.csv" download><Icon name="i-download" />Template CSV</a>
          </div>
        </div>
      </section>
    </div>
  );
}
