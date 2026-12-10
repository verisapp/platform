// New test (/app/new-test[?version=]), ported from prototype/js/demo/pages/new-test.js.
// The settings are saved with the test, as the spec asks (F3).

import type { Metadata } from 'next';
import Link from 'next/link';
import { Crumbs, EmptyState, LoggedOutBlock } from '@/components/app/AppBlocks';
import { NewTestForm, type VersionOption } from '@/components/app/NewTestForm';
import { Icon } from '@/components/ui/Icon';
import { listAgents } from '@/lib/server/agents';
import { databasePrices } from '@/lib/server/prices';
import { currentSession } from '@/lib/server/session';

export const metadata: Metadata = { title: 'Veris · New test' };

export default async function NewTestPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { version: wanted } = await searchParams;
  const session = await currentSession();
  if (!session) return <div className="ui-page"><LoggedOutBlock what="this page" /></div>;

  const agents = await listAgents(session.userId);
  const versions: VersionOption[] = agents.flatMap((agent) => agent.versions.map((version) => ({
    id: version.id, label: version.label, notes: version.notes, agentId: agent.id, agentName: agent.name,
  })));
  if (!versions.length) {
    return (
      <div className="ui-page">
        <header className="ui-head"><div><h1 className="ui-h1">New test</h1></div></header>
        <EmptyState icon="i-bot" title="Add an agent first"
          text="A test runs against one saved version of an agent, so the report always points at a fixed build."
          actions={<Link className="button button-primary" href="/app/new-agent"><Icon name="i-plus" />New agent</Link>} />
      </div>
    );
  }

  // Default to the newest saved version across all agents.
  const newest = [...versions].sort((left, right) => {
    const time = (id: string) => agents.flatMap((agent) => agent.versions).find((version) => version.id === id)?.createdAt ?? '';
    return time(right.id).localeCompare(time(left.id));
  })[0];
  const selected = versions.some((version) => version.id === wanted) ? String(wanted) : newest.id;
  const available = await databasePrices().available();

  return (
    <div className="ui-page">
      <Crumbs items={[['Tests', '/app/tests'], ['New test']]} />
      <header className="ui-head"><div><h1 className="ui-h1">New test</h1><p className="ui-sub">Use the rules the agent was given during the run, not new ones. They are saved with this test.</p></div></header>
      <NewTestForm versions={versions} selectedVersionId={selected} available={available} />
    </div>
  );
}
