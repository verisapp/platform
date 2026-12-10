// Agents and their versions, read and written for one owner.
// Every function takes the session's userId and filters on it: the database key bypasses Row Level
// Security, so this file is where ownership is enforced for reads. Writes go through database
// functions (migration 0002) that check ownership and save related rows in one transaction.

import 'server-only';
import { database } from '@/lib/server/database';

export type AgentVersion = {
  id: string;
  label: string;
  notes: string;
  createdAt: string;
  testCount: number;
};

export type Agent = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  /** Newest first. */
  versions: AgentVersion[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a well-formed id; anything else is treated as "not found" without asking the database. */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

type VersionRow = { id: string; label: string; notes: string; created_at: string; tests: { count: number }[] };
type AgentRow = { id: string; name: string; description: string; created_at: string; agent_versions: VersionRow[] };

const AGENT_COLUMNS = 'id, name, description, created_at, agent_versions (id, label, notes, created_at, tests (count))';

function toAgent(row: AgentRow): Agent {
  const versions = row.agent_versions
    .map((version) => ({
      id: version.id,
      label: version.label,
      notes: version.notes,
      createdAt: version.created_at,
      testCount: version.tests[0]?.count ?? 0,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { id: row.id, name: row.name, description: row.description, createdAt: row.created_at, versions };
}

/** All of the owner's agents, newest first. */
export async function listAgents(userId: string): Promise<Agent[]> {
  const { data, error } = await database()
    .from('agents')
    .select(AGENT_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .returns<AgentRow[]>();
  if (error) throw new Error(`Could not load agents: ${error.message}`);
  return data.map(toAgent);
}

/** One agent, or null when it doesn't exist or belongs to someone else (the two look the same). */
export async function getAgent(userId: string, agentId: string): Promise<Agent | null> {
  if (!isId(agentId)) return null;
  const { data, error } = await database()
    .from('agents')
    .select(AGENT_COLUMNS)
    .eq('id', agentId)
    .eq('user_id', userId)
    .returns<AgentRow[]>()
    .maybeSingle();
  if (error) throw new Error(`Could not load the agent: ${error.message}`);
  return data ? toAgent(data as AgentRow) : null;
}

export type SaveResult =
  | { ok: true; agentId: string; versionId: string }
  | { ok: false; reason: 'name_taken' | 'label_taken' | 'not_found' };

type FunctionResult = { agent_id: string; version_id: string };

/** Maps the codes raised in migration 0002 to reasons the form can explain. */
function refusal(code: string | undefined): SaveResult | null {
  if (code === 'VA001') return { ok: false, reason: 'name_taken' };
  if (code === 'VA002') return { ok: false, reason: 'label_taken' };
  if (code === 'VA404') return { ok: false, reason: 'not_found' };
  return null;
}

/** Saves a new agent and its first version together. Inputs must already be validated. */
export async function createAgentWithVersion(
  userId: string,
  input: { name: string; description: string; label: string; notes: string },
): Promise<SaveResult> {
  const { data, error } = await database().rpc('create_agent_with_version', {
    p_user_id: userId,
    p_name: input.name,
    p_description: input.description,
    p_label: input.label,
    p_notes: input.notes,
  });
  if (error) {
    const known = refusal(error.code);
    if (known) return known;
    throw new Error(`Could not save the agent: ${error.message}`);
  }
  const saved = data as FunctionResult;
  return { ok: true, agentId: saved.agent_id, versionId: saved.version_id };
}

/** Saves a new, locked version of one of the owner's agents. Inputs must already be validated. */
export async function createVersion(
  userId: string,
  agentId: string,
  input: { label: string; notes: string },
): Promise<SaveResult> {
  if (!isId(agentId)) return { ok: false, reason: 'not_found' };
  const { data, error } = await database().rpc('create_agent_version', {
    p_user_id: userId,
    p_agent_id: agentId,
    p_label: input.label,
    p_notes: input.notes,
  });
  if (error) {
    const known = refusal(error.code);
    if (known) return known;
    throw new Error(`Could not save the version: ${error.message}`);
  }
  const saved = data as FunctionResult;
  return { ok: true, agentId: saved.agent_id, versionId: saved.version_id };
}

export type VersionRef = { id: string; label: string; agentId: string; agentName: string };

/** One of the owner's versions with its agent's name, or null when missing or someone else's. */
export async function getVersion(userId: string, versionId: string): Promise<VersionRef | null> {
  if (!isId(versionId)) return null;
  const { data, error } = await database()
    .from('agent_versions')
    .select('id, label, agents!inner (id, name, user_id)')
    .eq('id', versionId)
    .eq('agents.user_id', userId)
    .returns<{ id: string; label: string; agents: { id: string; name: string } }[]>()
    .maybeSingle();
  if (error) throw new Error(`Could not load the version: ${error.message}`);
  if (!data) return null;
  const row = data as { id: string; label: string; agents: { id: string; name: string } };
  return { id: row.id, label: row.label, agentId: row.agents.id, agentName: row.agents.name };
}
