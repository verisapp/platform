// The owner's account data for Settings, and deleting it (migration 0006). Deleting the account
// also deletes the login at Privy, so nothing is carried over if the person signs up again.

import 'server-only';
import { database } from '@/lib/server/database';
import { deletePrivyUser } from '@/lib/server/privy';

export type AccountSummary = {
  agents: number;
  versions: number;
  tests: number;
  /** The test that is deleted first, if any. */
  next: { expiresAt: string; fileName: string } | null;
  /** Coached tests in the last 24 hours (counted like the daily limit). */
  coachingToday: number;
};

export async function accountSummary(userId: string): Promise<AccountSummary> {
  const [summary, next] = await Promise.all([
    database().rpc('account_summary', { p_user_id: userId }),
    database()
      .from('tests')
      .select('expires_at, uploads (file_name), agent_versions!inner (agents!inner (user_id))')
      .eq('agent_versions.agents.user_id', userId)
      .order('expires_at', { ascending: true })
      .limit(1)
      .returns<{ expires_at: string; uploads: { file_name: string } | null }[]>(),
  ]);
  if (summary.error) throw new Error(`Could not load your account: ${summary.error.message}`);
  if (next.error) throw new Error(`Could not load your account: ${next.error.message}`);
  const counts = summary.data as { agents: number; versions: number; tests: number; coachingToday: number };
  const first = next.data[0];
  return {
    agents: counts.agents,
    versions: counts.versions,
    tests: counts.tests,
    coachingToday: counts.coachingToday,
    next: first ? { expiresAt: first.expires_at, fileName: first.uploads?.file_name ?? 'trade file' } : null,
  };
}

/** Deletes every agent, version, test, file and report of the owner. The account stays. */
export async function deleteAllData(userId: string): Promise<void> {
  const { error } = await database().rpc('delete_all_data', { p_user_id: userId });
  if (error) throw new Error(`Could not delete your data: ${error.message}`);
}

/**
 * Deletes the account and everything under it, then the Privy login. The Veris data goes first:
 * if Privy is unreachable the data is still gone, and the failure is logged for a manual retry.
 */
export async function deleteAccount(userId: string, privyUserId: string): Promise<void> {
  const { error } = await database().rpc('delete_account', { p_user_id: userId });
  if (error && error.code !== 'VU404') throw new Error(`Could not delete your account: ${error.message}`);
  try {
    await deletePrivyUser(privyUserId);
  } catch (privyError) {
    console.error(`account: Veris data deleted, but the Privy login ${privyUserId} was not: ${(privyError as Error).message}`);
  }
}
