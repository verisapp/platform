// Agent detail (/app/agent?id=), ported from prototype/js/demo/pages/agent.js: versions, newest
// first, each locked once saved, with their tests.

import type { Metadata } from 'next';
import Link from 'next/link';
import { Crumbs, day, EmptyState, LoggedOutBlock, TestList, testCountOf } from '@/components/app/AppBlocks';
import { SavedToast } from '@/components/app/SavedToast';
import { Icon } from '@/components/ui/Icon';
import { newTestHref, newVersionHref } from '@/lib/app-paths';
import { getAgent } from '@/lib/server/agents';
import { currentSession } from '@/lib/server/session';
import { listTests } from '@/lib/server/tests';

export const metadata: Metadata = { title: 'Veris · Agent' };

const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;

export default async function AgentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id, saved, deleted } = await searchParams;
  const session = await currentSession();
  if (!session) return <div className="ui-page"><LoggedOutBlock what="this agent" /></div>;

  const agent = typeof id === 'string' ? await getAgent(session.userId, id) : null;
  if (!agent) {
    return (
      <div className="ui-page">
        <Crumbs items={[['Agents', '/app/agents'], ['Not found']]} />
        <EmptyState icon="i-alert" title="This agent does not exist" text="It may have been deleted, or the link is incomplete."
          actions={<Link className="button button-secondary" href="/app/agents">All agents</Link>} />
      </div>
    );
  }

  const latest = agent.versions[0];
  const tests = (await listTests(session.userId)).filter((test) => test.agentId === agent.id);
  return (
    <div className="ui-page">
      {saved && <SavedToast message="Saved. The new version is locked." />}
      {deleted && <SavedToast message="Test deleted, with its file and report." />}
      <Crumbs items={[['Agents', '/app/agents'], [agent.name]]} />
      <header className="ui-head">
        <div>
          <h1 className="ui-h1">{agent.name}</h1>
          <p className="ui-sub">{agent.description}</p>
          <p className="ui-muted ui-mono" style={{ fontSize: 12, marginTop: 8 }}>
            {plural(agent.versions.length, 'version')} · {plural(testCountOf(agent), 'test')} · added {day(agent.createdAt)}
          </p>
        </div>
        <div className="ui-actions">
          <Link className="button button-secondary" href={newVersionHref(agent.id)}><Icon name="i-plus" />New version</Link>
          {latest && <Link className="button button-primary" href={newTestHref(latest.id)}><Icon name="i-play" />Test {latest.label}</Link>}
        </div>
      </header>
      <div style={{ display: 'grid', gap: 12 }}>
        {agent.versions.length ? agent.versions.map((version) => (
          <section key={version.id} className="ui-card ui-version" aria-label={`Version ${version.label}`}>
            <div className="ui-version-head">
              <div className="ui-version-title"><b>{version.label}</b><span className="ui-lock" title="Saved versions can't be edited"><Icon name="i-lock" />Saved {day(version.createdAt)}</span></div>
              <Link className="button button-secondary button-small" href={newTestHref(version.id)}><Icon name="i-play" />Test this version</Link>
            </div>
            <p className="ui-muted">{version.notes || 'No notes.'}</p>
            {tests.some((test) => test.versionId === version.id)
              ? <TestList tests={tests.filter((test) => test.versionId === version.id)} />
              : <p className="ui-muted" style={{ fontSize: 13 }}>No tests for this version yet.</p>}
          </section>
        )) : (
          <EmptyState icon="i-lock" title="No versions yet"
            text="Save a version before running a test. A saved version can't be edited, so every report points at one fixed build."
            actions={<Link className="button button-primary" href={newVersionHref(agent.id)}><Icon name="i-plus" />New version</Link>} />
        )}
      </div>
    </div>
  );
}
