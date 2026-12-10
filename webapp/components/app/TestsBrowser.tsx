'use client';

// Test history with filters by agent, version and status, ported from
// prototype/js/demo/pages/tests.js. Filtering happens in the browser over the owner's own list.

import { useState } from 'react';
import { EmptyState, TestList, type TestRowData } from '@/components/app/AppBlocks';

export type BrowsableTest = TestRowData & { agentId: string; versionId: string };

export function TestsBrowser({ tests }: { tests: BrowsableTest[] }) {
  const [agentId, setAgentId] = useState('');
  const [versionId, setVersionId] = useState('');
  const [status, setStatus] = useState('');

  const agents = [...new Map(tests.map((test) => [test.agentId, test.agentName])).entries()];
  const versions = [...new Map(tests
    .filter((test) => !agentId || test.agentId === agentId)
    .map((test) => [test.versionId, `${test.agentName} ${test.versionLabel}`])).entries()];

  const shown = tests.filter((test) => {
    if (agentId && test.agentId !== agentId) return false;
    if (versionId && test.versionId !== versionId) return false;
    if (status === 'failed') return test.state === 'failed';
    if (status === 'breaches') return (test.summary?.breaches ?? 0) > 0;
    if (status === 'clean') return test.summary?.breaches === 0;
    return true;
  });

  const clear = () => { setAgentId(''); setVersionId(''); setStatus(''); };

  return (
    <>
      <form className="ui-filters" onSubmit={(event) => event.preventDefault()}>
        <label className="app-field"><span className="visually-hidden">All agents</span><div className="app-input">
          <select className="ui-select" value={agentId} onChange={(event) => { setAgentId(event.target.value); setVersionId(''); }}>
            <option value="">All agents</option>
            {agents.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div></label>
        <label className="app-field"><span className="visually-hidden">All versions</span><div className="app-input">
          <select className="ui-select" value={versionId} onChange={(event) => setVersionId(event.target.value)}>
            <option value="">All versions</option>
            {versions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div></label>
        <label className="app-field"><span className="visually-hidden">Any status</span><div className="app-input">
          <select className="ui-select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Any status</option>
            <option value="breaches">With breaches</option>
            <option value="clean">No breaches</option>
            <option value="failed">Failed</option>
          </select>
        </div></label>
      </form>
      {shown.length ? (
        <>
          <TestList tests={shown} />
          <p className="ui-muted ui-mono" style={{ fontSize: 12, marginTop: 10 }}>{shown.length} of {tests.length} tests</p>
        </>
      ) : (
        <EmptyState icon="i-list" title="No tests match" text="Try another agent, version or status." small
          actions={<button className="button button-secondary" type="button" onClick={clear}>Clear filters</button>} />
      )}
    </>
  );
}
