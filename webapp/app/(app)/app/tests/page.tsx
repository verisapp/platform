// Test history (/app/tests), ported from prototype/js/demo/pages/tests.js: every test of every
// version, newest first, filterable by agent, version and status.

import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, LoggedOutBlock } from '@/components/app/AppBlocks';
import { TestsBrowser } from '@/components/app/TestsBrowser';
import { Icon } from '@/components/ui/Icon';
import { listAgents } from '@/lib/server/agents';
import { currentSession } from '@/lib/server/session';
import { listTests, RETENTION_DAYS } from '@/lib/server/tests';

export const metadata: Metadata = { title: 'Veris · Tests' };

export default async function TestsPage() {
  const session = await currentSession();
  const newTest = <Link className="button button-primary" href="/app/new-test"><Icon name="i-plus" />New test</Link>;
  const head = (
    <header className="ui-head">
      <div><h1 className="ui-h1">Tests</h1><p className="ui-sub">Every test you have run, newest first. Each file and report is deleted {RETENTION_DAYS} days after the run.</p></div>
      {session && <div className="ui-actions">{newTest}</div>}
    </header>
  );
  if (!session) return <div className="ui-page">{head}<LoggedOutBlock what="your tests" /></div>;

  const tests = await listTests(session.userId);
  if (!tests.length) {
    const hasVersions = (await listAgents(session.userId)).some((agent) => agent.versions.length > 0);
    return (
      <div className="ui-page">
        {head}
        <EmptyState icon="i-list" title="No tests yet"
          text={hasVersions ? 'Run a test on one of your saved versions to get its report card.' : 'Add an agent and save a version first, then run a test.'}
          actions={hasVersions ? newTest : <Link className="button button-primary" href="/app/new-agent"><Icon name="i-plus" />New agent</Link>} />
      </div>
    );
  }
  return <div className="ui-page">{head}<TestsBrowser tests={tests} /></div>;
}
