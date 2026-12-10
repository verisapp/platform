// New agent (/app/new-agent), ported from prototype/js/demo/pages/new-agent.js:
// the agent plus its first version, saved together.

import type { Metadata } from 'next';
import { NewAgentForm } from '@/components/app/AgentForms';
import { Crumbs, LoggedOutBlock } from '@/components/app/AppBlocks';
import { currentSession } from '@/lib/server/session';

export const metadata: Metadata = { title: 'Veris · New agent' };

export default async function NewAgentPage() {
  const session = await currentSession();
  if (!session) return <div className="ui-page"><LoggedOutBlock what="this page" /></div>;
  return (
    <div className="ui-page">
      <Crumbs items={[['Agents', '/app/agents'], ['New agent']]} />
      <header className="ui-head"><div><h1 className="ui-h1">New agent</h1><p className="ui-sub">Name the agent and save its first version. You can add versions later.</p></div></header>
      <NewAgentForm />
    </div>
  );
}
