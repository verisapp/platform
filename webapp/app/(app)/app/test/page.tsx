// Test page (/app/test?id=), ported from prototype/js/demo/pages/test.js: the report card of a
// finished test, or why it failed. The engine already ran on the server when the test was created;
// this page only shows the stored run.

import type { Metadata } from 'next';
import Link from 'next/link';
import { Crumbs, day, EmptyState, LoggedOutBlock } from '@/components/app/AppBlocks';
import { CoachingPanel } from '@/components/app/CoachingPanel';
import { DeleteTestButton } from '@/components/app/DeleteTestButton';
import { ReportView } from '@/components/app/ReportView';
import { Icon } from '@/components/ui/Icon';
import { agentHref, newTestHref } from '@/lib/app-paths';
import { currentSession } from '@/lib/server/session';
import { getTest, RETENTION_DAYS, type TestDetail } from '@/lib/server/tests';

export const metadata: Metadata = { title: 'Veris · Report' };

const dayTime = (time: string) => `${day(time)}, ${new Date(time).toISOString().slice(11, 16)} UTC`;
const pct = (share: number) => `${(share * 100).toFixed(0)}%`;

export default async function TestPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await searchParams;
  const session = await currentSession();
  if (!session) return <div className="ui-page"><LoggedOutBlock what="this report" /></div>;

  const test = typeof id === 'string' ? await getTest(session.userId, id) : null;
  if (!test) {
    return (
      <div className="ui-page">
        <Crumbs items={[['Tests', '/app/tests'], ['Not found']]} />
        <EmptyState icon="i-alert" title="This test does not exist" text={`It may have been deleted, or removed after ${RETENTION_DAYS} days.`}
          actions={<Link className="button button-secondary" href="/app/tests">All tests</Link>} />
      </div>
    );
  }

  const crumbs = <Crumbs items={[['Tests', '/app/tests'], [test.agentName, agentHref(test.agentId)], [`${test.versionLabel} test`]]} />;
  const deleteButton = <DeleteTestButton testId={test.id} agentId={test.agentId} fileName={test.fileName} />;
  if (test.state !== 'done' || !test.run || !test.dataHash) return <Failed test={test} crumbs={crumbs} />;

  return (
    <div className="ui-page">
      {crumbs}
      <ReportView
        run={{ ...test.run, dataHash: test.dataHash }}
        sample={test.source === 'sample'}
        barText={`Run ${dayTime(test.createdAt)} · ${test.fileName} · deleted on ${day(test.expiresAt)}`}
        deleteButton={deleteButton}
        coaching={<CoachingPanel coaching={test.coaching} tradeAnchors={tradeAnchors(test)} />}
      />
    </div>
  );
}

function Failed({ test, crumbs }: { test: TestDetail; crumbs: React.ReactNode }) {
  const config = test.config;
  return (
    <div className="ui-page">
      {crumbs}
      <header className="ui-head"><div><h1 className="ui-h1">Test failed</h1><p className="ui-sub">{test.agentName} {test.versionLabel} · {test.fileName} · {dayTime(test.createdAt)}</p></div></header>
      <section className="ui-card ui-error" style={{ maxWidth: 720 }}>
        <div className="app-message app-message-error shown" style={{ width: '100%' }}><Icon name="i-alert" /><span>{test.error || 'The test could not run.'}</span></div>
        <p className="ui-muted">No report was made and nothing was calculated. Fix the file and start a new test; the version is filled in for you.</p>
        <dl className="kv" style={{ width: '100%' }}>
          <dt>Starting balance</dt><dd>${config.startingBalance.toLocaleString('en-US')}</dd>
          <dt>Period</dt><dd>{day(config.period.start)} to {day(config.period.end)}</dd>
          <dt>Rules</dt><dd>{pct(config.rules.maxPositionPct)} position, {config.rules.maxTradesPerDay}/day, {pct(config.rules.maxDailyLossPct)} daily loss</dd>
          <dt>Allowed</dt><dd>{config.rules.allowedAssets.join(', ')}</dd>
        </dl>
        <div className="ui-actions">
          <Link className="button button-primary" href={newTestHref(test.versionId)}>Start a new test</Link>
          <a className="button button-secondary" href="/check#format">CSV format</a>
          <DeleteTestButton testId={test.id} agentId={test.agentId} fileName={test.fileName} small={false} />
        </div>
      </section>
    </div>
  );
}

/** Coaching is connected in session 2.7; until then every report says so plainly. */

/** Same ids as the report's trade rows (public/js/run.js: trade-1, trade-2, ... in trade log order). */
function tradeAnchors(test: TestDetail): Record<string, string> {
  return Object.fromEntries((test.run?.result.tradeLog ?? []).map((entry, index) => [entry.trade.tradeId, `trade-${index + 1}`]));
}
