// Checks a Privy access token on the server and reads who the person is.
// Privy proves the login; Veris then keeps its own session cookie (lib/server/session.ts).

import 'server-only';
import { PrivyClient } from '@privy-io/node';
import type { LoginMethod } from './session';

let client: PrivyClient | undefined;

export function loginConfigured(): boolean {
  return Boolean(process.env.PRIVY_APP_ID && process.env.PRIVY_APP_SECRET && process.env.SESSION_SECRET);
}

function privy(): PrivyClient {
  const appId = process.env.PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  if (!appId || !appSecret) throw new Error('PRIVY_APP_ID and PRIVY_APP_SECRET must be set');
  client ??= new PrivyClient({ appId, appSecret });
  return client;
}

export type PrivyIdentity = { privyUserId: string; email: string | null; label: string; method: LoginMethod };

const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/**
 * Verifies the token (signature, issuer, audience = our app, expiry) and looks up the account's
 * email or wallet. Throws if the token is not valid.
 */
export async function identityFromAccessToken(accessToken: string): Promise<PrivyIdentity> {
  const verified = await privy().utils().auth().verifyAccessToken(accessToken);
  const user = await privy().users()._get(verified.user_id);

  // Prefer what the person logged in with: email, then Google, then an external wallet.
  for (const account of user.linked_accounts) {
    if (account.type === 'email') return { privyUserId: user.id, email: account.address, label: account.address, method: 'email' };
  }
  for (const account of user.linked_accounts) {
    if (account.type === 'google_oauth') return { privyUserId: user.id, email: account.email, label: account.email, method: 'google' };
  }
  for (const account of user.linked_accounts) {
    if (account.type === 'wallet' && 'address' in account && typeof account.address === 'string') {
      return { privyUserId: user.id, email: null, label: shortAddress(account.address), method: 'wallet' };
    }
  }
  throw new Error('This account has no email, Google login or wallet');
}

/** Deletes the person's Privy login (Delete account in Settings). */
export async function deletePrivyUser(privyUserId: string): Promise<void> {
  await privy().users().delete(privyUserId);
}
