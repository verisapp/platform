// Small building blocks shared by the app pages, ported from prototype/js/demo/shell.js
// (crumbs, emptyState, loggedOutBlock, agentCard, day).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { agentHref } from '@/lib/app-paths';
import type { Agent } from '@/lib/server/agents';

/** "9 Dec 2026", always in UTC so the server and the browser agree. */
export function day(time: string): string {
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Breadcrumb trail; the last item (no href) is the current page. */
export function Crumbs({ items }: { items: [label: string, href?: string][] }) {
  return (
    <nav className="ui-crumbs" aria-label="Breadcrumb">
      {items.map(([label, href], index) => (
        <span key={`${index}-${label}`} style={{ display: 'contents' }}>
          {index > 0 && <Icon name="i-chevron" />}
          {href ? <Link href={href}>{label}</Link> : <span aria-current="page">{label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function EmptyState({ icon = 'i-file', title, text, actions, small = false }: {
  icon?: string;
  title: string;
  text?: ReactNode;
  actions?: ReactNode;
  small?: boolean;
}) {
  return (
    <div className={`ui-empty${small ? ' ui-empty-small' : ''}`}>
      <span className="ui-empty-icon"><Icon name={icon} /></span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {actions && <div className="ui-actions">{actions}</div>}
    </div>
  );
}

/** Shown on app pages other than the dashboard when nobody is logged in. */
export function LoggedOutBlock({ what }: { what: string }) {
  return (
    <EmptyState
      icon="i-lock"
      title={`Log in to see ${what}`}
      text="Your agents, versions and reports are private to your account."
      actions={<>
        <button className="button button-primary" type="button" data-log-in>Log in</button>
        <a className="button button-secondary" href="/check">Quick check, no account</a>
      </>}
    />
  );
}

export function testCountOf(agent: Agent): number {
  return agent.versions.reduce((total, version) => total + version.testCount, 0);
}

/** Agent card for the dashboard and the agents page. lastReturn: the newest finished test's result. */
export function AgentCard({ agent, lastReturn = null }: { agent: Agent; lastReturn?: number | null }) {
  return (
    <Link className="ui-card ui-agent" href={agentHref(agent.id)}>
      <div className="ui-agent-top"><span className="ui-agent-icon"><Icon name="i-bot" /></span><h3>{agent.name}</h3></div>
      <p>{agent.description || 'No description.'}</p>
      <dl>
        <div><dt>Latest version</dt><dd>{agent.versions[0]?.label ?? 'none'}</dd></div>
        <div><dt>Tests</dt><dd>{testCountOf(agent)}</dd></div>
        <div><dt>Last result</dt><dd className={lastReturn === null ? '' : lastReturn >= 0 ? 'ui-up' : 'ui-down'}>{lastReturn === null ? 'n/a' : signedPct(lastReturn)}</dd></div>
      </dl>
    </Link>
  );
}

/* ---------- Tests ---------- */

export const pct = (share: number, digits = 1) => `${(share * 100).toFixed(digits)}%`;
export const signedPct = (share: number) => `${share >= 0 ? '+' : ''}${pct(share)}`;

/** The fields a test row needs; TestListItem (lib/server/tests) has them all. */
export type TestRowData = {
  id: string;
  createdAt: string;
  fileName: string;
  agentName: string;
  versionLabel: string;
  state: 'done' | 'failed';
  summary: { returnPct: number; benchmarkPct: number; breaches: number; fills: number } | null;
};

export function StatusBadge({ test }: { test: TestRowData }) {
  if (test.state === 'failed') return <span className="status status-over">Failed</span>;
  if (!test.summary) return <span className="status status-note">Report ready</span>;
  const breaches = test.summary.breaches;
  return breaches
    ? <span className="status status-over">{breaches} {breaches === 1 ? 'breach' : 'breaches'}</span>
    : <span className="status status-ok">No breaches</span>;
}

export function TestHead() {
  return <div className="ui-row ui-row-head"><span>Agent and file</span><span>Status</span><span>Result</span><span>Run on</span><span /></div>;
}

export function TestRow({ test }: { test: TestRowData }) {
  const summary = test.summary;
  return (
    <Link className="ui-row" href={`/app/test?id=${encodeURIComponent(test.id)}`}>
      <div><b>{test.agentName} <span className="ui-mono" style={{ fontWeight: 400, color: 'var(--color-small)' }}>{test.versionLabel}</span></b><small>{test.fileName}</small></div>
      <div className="ui-row-keep"><StatusBadge test={test} /></div>
      <div>
        {test.state === 'failed' ? <span className="ui-muted">Not run</span>
          : summary ? <><span className={`ui-num ${summary.returnPct >= 0 ? 'ui-up' : 'ui-down'}`}>{signedPct(summary.returnPct)}</span><small>holding {signedPct(summary.benchmarkPct)}</small></>
            : <span className="ui-muted">n/a</span>}
      </div>
      <div><span className="ui-num">{day(test.createdAt)}</span><small>{test.state === 'failed' ? 'file rejected' : summary ? `${summary.fills} trades` : ''}</small></div>
      <Icon name="i-chevron" />
    </Link>
  );
}

export function TestList({ tests }: { tests: TestRowData[] }) {
  return <div className="ui-list"><TestHead />{tests.map((test) => <TestRow key={test.id} test={test} />)}</div>;
}

/** Newest finished result per agent id, from a newest-first test list. */
export function lastReturns(tests: (TestRowData & { agentId: string })[]): Map<string, number> {
  const latest = new Map<string, number>();
  for (const test of tests) {
    if (test.summary && !latest.has(test.agentId)) latest.set(test.agentId, test.summary.returnPct);
  }
  return latest;
}
