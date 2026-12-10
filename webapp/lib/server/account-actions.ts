'use server';

// Server actions behind Settings' "Delete all data" and "Delete account". Both act only on the
// logged-in session's own account.

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { deleteAccount, deleteAllData } from '@/lib/server/account';
import { currentSession, SESSION_COOKIE } from '@/lib/server/session';

export async function removeAllData(): Promise<void> {
  const session = await currentSession();
  if (!session) redirect('/app/settings');
  await deleteAllData(session.userId);
  redirect('/app/settings?deleted=1');
}

export async function removeAccount(): Promise<void> {
  const session = await currentSession();
  if (!session) redirect('/');
  await deleteAccount(session.userId, session.privyUserId);
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/');
}
