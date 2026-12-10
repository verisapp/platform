// Agents list (/app/agents), ported from prototype/js/demo/pages/agents.js.

import type { Metadata } from 'next';
import Link from 'next/link';
import { AgentCard, EmptyState, lastReturns, LoggedOutBlock } from '@/components/app/AppBlocks';
import { Icon } from '@/components/ui/Icon';
import { listAgents } from '@/lib/server/agents';
import { currentSession } from '@/lib/server/session';
import { listTests } from '@/lib/server/tests';

export const metadata: Metadata = { title: 'Veris · Agents' };

export default async function AgentsPage() {
  const session = await currentSession();
  const [agents, tests] = session ? await Promise.all([listAgents(session.userId), listTests(session.userId)]) : [[], []];
  const latest = lastReturns(tests);
  const newAgent = <Link className="button button-primary" href="/app/new-agent"><Icon name="i-plus" />New agent</Link>;
  return (
    <div className="ui-page">
      <header className="ui-head">
        <div><h1 className="ui-h1">Agents</h1><p className="ui-sub">Each agent has versions. Tests and reports belong to one version.</p></div>
        {session && <div className="ui-actions">{newAgent}</div>}
      </header>
      {!session ? <LoggedOutBlock what="your agents" />
        : agents.length ? <div className="ui-grid">{agents.map((agent) => <AgentCard key={agent.id} agent={agent} lastReturn={latest.get(agent.id) ?? null} />)}</div>
          : <EmptyState icon="i-bot" title="No agents yet" text="Add the agent you want to test. You can add versions of it later and compare their reports." actions={newAgent} />}
    </div>
  );
}
