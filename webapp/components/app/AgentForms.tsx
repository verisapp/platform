'use client';

// "New agent" and "New version" forms, ported from prototype/js/demo/pages/new-agent.js and
// new-version.js. They post to server actions; errors come back as form state and are shown
// in place, with what the person typed kept.

import Link from 'next/link';
import { useActionState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { LIMITS } from '@/lib/agent-fields';
import { saveNewAgent, saveNewVersion, type FormState } from '@/lib/server/agent-actions';

function fieldClass(state: FormState, name: string): string {
  return state.invalid.includes(name) ? 'app-field invalid' : 'app-field';
}

export function NewAgentForm() {
  const [state, action, pending] = useActionState(saveNewAgent, {
    error: '', invalid: [], values: { label: 'v1.0' },
  });
  const value = (name: string) => state.values[name] ?? '';
  return (
    // Fresh keys after each refusal re-apply the kept values (defaultValue is only read on mount).
    <form className="ui-form" action={action} noValidate key={JSON.stringify(state.values)}>
      <div className="app-step">
        <div className="app-step-head"><span className="app-step-number">01</span><div><h2>Agent</h2><p className="app-step-hint">Only you can see this.</p></div></div>
        <div style={{ display: 'grid', gap: 14 }}>
          <label className={fieldClass(state, 'name')}><span>Name</span><div className="app-input"><input type="text" name="name" maxLength={LIMITS.name} placeholder="My momentum agent" defaultValue={value('name')} required /></div></label>
          <label className="app-field"><span>What it does</span><div className="app-input"><textarea name="description" maxLength={LIMITS.description} placeholder="Buys NVDA and TSLA when they trade above their 24-hour average." defaultValue={value('description')} /></div><small>Optional. Helps you tell reports apart later.</small></label>
        </div>
      </div>
      <div className="app-step">
        <div className="app-step-head"><span className="app-step-number">02</span><div><h2>First version</h2><p className="app-step-hint">A fixed build of the agent: its code, prompt, model and settings at one point in time.</p></div></div>
        <div style={{ display: 'grid', gap: 14 }}>
          <label className={fieldClass(state, 'label')}><span>Version label</span><div className="app-input"><input type="text" name="label" maxLength={LIMITS.label} defaultValue={value('label')} required /></div></label>
          <label className="app-field"><span>What is in this version</span><div className="app-input"><textarea name="notes" maxLength={LIMITS.notes} placeholder="Model, prompt or settings that define this build." defaultValue={value('notes')} /></div><small>Optional</small></label>
        </div>
      </div>
      <p className="ui-warning"><Icon name="i-lock" /><span>Once saved, a version can&apos;t be edited or renamed. To change the agent, save a new version. This keeps every report tied to exactly one build.</span></p>
      <p className="login-error" role="alert">{state.error}</p>
      <div className="ui-form-actions">
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save agent and version'}</button>
        <Link className="button button-secondary" href="/app/agents">Cancel</Link>
      </div>
    </form>
  );
}

export function NewVersionForm({ agentId, agentName, suggestedLabel, cancelHref }: {
  agentId: string;
  agentName: string;
  suggestedLabel: string;
  cancelHref: string;
}) {
  const [state, action, pending] = useActionState(saveNewVersion, {
    error: '', invalid: [], values: { label: suggestedLabel },
  });
  const value = (name: string) => state.values[name] ?? '';
  return (
    <form className="ui-form" action={action} noValidate key={JSON.stringify(state.values)}>
      <input type="hidden" name="agent" value={agentId} />
      <input type="hidden" name="agentName" value={agentName} />
      <div className="app-step" style={{ display: 'grid', gap: 14 }}>
        <label className={fieldClass(state, 'label')}><span>Version label</span><div className="app-input"><input type="text" name="label" maxLength={LIMITS.label} defaultValue={value('label')} required /></div><small>Must be new for this agent.</small></label>
        <label className="app-field"><span>What changed</span><div className="app-input"><textarea name="notes" maxLength={LIMITS.notes} placeholder="New prompt, model, stop rule, asset list..." defaultValue={value('notes')} /></div><small>Optional</small></label>
      </div>
      <p className="ui-warning"><Icon name="i-lock" /><span>Once saved, this version can&apos;t be edited. Its tests and reports will always point at this build.</span></p>
      <p className="login-error" role="alert">{state.error}</p>
      <div className="ui-form-actions">
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save version'}</button>
        <Link className="button button-secondary" href={cancelHref}>Cancel</Link>
      </div>
    </form>
  );
}
