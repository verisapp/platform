// Login and logout for the Veris session cookie.
//   POST   Authorization: Bearer <Privy access token>  -> verifies it, records the user, sets the cookie
//   DELETE                                             -> clears the cookie
// Both only accept same-origin requests from the browser.

import { cookies } from 'next/headers';
import { database, DatabaseNotConfiguredError } from '@/lib/server/database';
import { identityFromAccessToken, loginConfigured } from '@/lib/server/privy';
import { encodeSession, newSessionExpiry, SESSION_COOKIE, sessionCookieOptions } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Blocks other sites from logging a visitor in or out (the Origin header must match this site). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin !== null && origin === new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: 'Cross-site request refused' }, 403);
  if (!loginConfigured()) return json({ error: 'Login is not switched on yet' }, 503);

  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return json({ error: 'Missing login token' }, 401);

  let identity;
  try {
    identity = await identityFromAccessToken(token);
  } catch (error) {
    console.warn('session: Privy token rejected', error instanceof Error ? error.message : error);
    return json({ error: 'Login could not be verified. Please try again.' }, 401);
  }

  try {
    // Create the user on first login; keep the email current; note the visit.
    const { data: user, error } = await database()
      .from('users')
      .upsert({ privy_user_id: identity.privyUserId, email: identity.email, last_seen_at: new Date().toISOString() }, { onConflict: 'privy_user_id' })
      .select('id, created_at')
      .single();
    if (error || !user) throw new Error(error?.message ?? 'no user row returned');
    await database().from('audit_log').insert({ user_id: user.id, action: 'user.login', target_type: 'user', target_id: user.id, detail: { method: identity.method } });

    const expiresAt = newSessionExpiry();
    const value = await encodeSession({ userId: user.id, privyUserId: identity.privyUserId, label: identity.label, method: identity.method, expiresAt });
    (await cookies()).set(SESSION_COOKIE, value, sessionCookieOptions(expiresAt));
    return json({ ok: true });
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) return json({ error: 'Login is not switched on yet' }, 503);
    console.error('session: could not record login', error instanceof Error ? error.message : error);
    return json({ error: 'Login worked but your account could not be opened. Please try again.' }, 500);
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return json({ error: 'Cross-site request refused' }, 403);
  (await cookies()).delete(SESSION_COOKIE);
  return json({ ok: true });
}
