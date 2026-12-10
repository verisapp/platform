'use server';

// Server actions behind the "New agent" and "New version" forms. They check the session, validate
// every field again (the browser's checks are only a convenience), save through lib/server/agents
// and send the browser to the agent page. Next.js only accepts these from the same origin.

import { redirect } from 'next/navigation';
import { agentHref } from '@/lib/app-paths';
import { LIMITS } from '@/lib/agent-fields';
import { createAgentWithVersion, createVersion } from '@/lib/server/agents';
import { currentSession } from '@/lib/server/session';

export type FormState = {
  error: string;
  /** Fields to outline in red. */
  invalid: string[];
  /** What the person typed, so a refused form keeps it (React resets forms after an action). */
  values: Record<string, string>;
};

const SESSION_ENDED = 'Your session has ended. Log in again, then save.';
const SAVE_FAILED = 'Could not save right now. Please try again in a moment.';

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

/** Too-long values only reach the server when someone bypasses the form's maxLength. */
function tooLong(values: Record<string, string>): string | null {
  for (const [field, value] of Object.entries(values)) {
    const limit = LIMITS[field as keyof typeof LIMITS];
    if (limit && value.length > limit) return field;
  }
  return null;
}

export async function saveNewAgent(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = {
    name: text(formData, 'name'),
    description: text(formData, 'description'),
    label: text(formData, 'label'),
    notes: text(formData, 'notes'),
  };
  const session = await currentSession();
  if (!session) return { error: SESSION_ENDED, invalid: [], values };

  const missing = (['name', 'label'] as const).filter((field) => !values[field]);
  if (missing.length) return { error: 'Add a name and a version label.', invalid: missing, values };
  const long = tooLong(values);
  if (long) return { error: `That ${long} is too long.`, invalid: [long], values };

  let result;
  try {
    result = await createAgentWithVersion(session.userId, values);
  } catch (error) {
    console.error(error);
    return { error: SAVE_FAILED, invalid: [], values };
  }
  if (!result.ok) {
    return {
      error: `You already have an agent called ${values.name}. Add a version to it instead, or pick another name.`,
      invalid: ['name'],
      values,
    };
  }
  redirect(`${agentHref(result.agentId)}&saved=1`);
}

export async function saveNewVersion(_previous: FormState, formData: FormData): Promise<FormState> {
  const agentId = text(formData, 'agent');
  const agentName = text(formData, 'agentName');
  const values = { label: text(formData, 'label'), notes: text(formData, 'notes') };
  const session = await currentSession();
  if (!session) return { error: SESSION_ENDED, invalid: [], values };

  if (!values.label) return { error: 'Add a version label.', invalid: ['label'], values };
  const long = tooLong(values);
  if (long) return { error: `That ${long} is too long.`, invalid: [long], values };

  let result;
  try {
    result = await createVersion(session.userId, agentId, values);
  } catch (error) {
    console.error(error);
    return { error: SAVE_FAILED, invalid: [], values };
  }
  if (!result.ok) {
    return result.reason === 'label_taken'
      ? { error: `${agentName || 'This agent'} already has a version ${values.label}. Saved versions can't be replaced; pick a new label.`, invalid: ['label'], values }
      : { error: 'This agent no longer exists.', invalid: [], values };
  }
  redirect(`${agentHref(result.agentId)}&saved=1`);
}
