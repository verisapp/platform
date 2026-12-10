// New version (/app/new-version?agent=), ported from prototype/js/demo/pages/new-version.js:
// saves a locked version of one of the owner's agents.

import type { Metadata } from 'next';
import Link from 'next/link';
import { NewVersionForm } from '@/components/app/AgentForms';
import { Crumbs, EmptyState, LoggedOutBlock } from '@/components/app/AppBlocks';
import { agentHref } from '@/lib/app-paths';
import { getAgent } from '@/lib/server/agents';
import { currentSession } from '@/lib/server/session';

export const metadata: Metadata = { title: 'Veris · New version' };

/** Suggests the next label: v1.3 -> v1.4, otherwise empty. */
function nextLabel(label: string | undefined): string {
  const match = /^(.*?)(\d+)$/.exec(label ?? '');
  return match ? `${match[1]}${Number(match[2]) + 1}` : '';
}

export default async function NewVersionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { agent: agentId } = await searchParams;
  const session = await currentSession();
  if (!session) return <div className="ui-page"><LoggedOutBlock what="this page" /></div>;

  const agent = typeof agentId === 'string' ? await getAgent(session.userId, agentId) : null;
  if (!agent) {
    return (
      <div className="ui-page">
        <EmptyState icon="i-alert" title="Pick an agent first" text="A version belongs to an agent."
          actions={<Link className="button button-primary" href="/app/agents">Agents</Link>} />
      </div>
    );
  }

  const latest = agent.versions[0];
  return (
    <div className="ui-page">
      <Crumbs items={[['Agents', '/app/agents'], [agent.name, agentHref(agent.id)], ['New version']]} />
      <header className="ui-head"><div>
        <h1 className="ui-h1">New version <span>of {agent.name}</span></h1>
        <p className="ui-sub">{latest ? `Latest saved: ${latest.label}.` : 'This agent has no versions yet.'} Save one version per build you want to test.</p>
      </div></header>
      <NewVersionForm agentId={agent.id} agentName={agent.name} suggestedLabel={nextLabel(latest?.label) || 'v1.0'} cancelHref={agentHref(agent.id)} />
    </div>
  );
}
