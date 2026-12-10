// Veris's own login session: a small signed cookie set after Privy proves who the person is.
// Pages read it on the server, so the header and the app know the login state on the first paint.
//
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, SESSION_SECRET)).
// The cookie is HttpOnly, Secure (outside local http), SameSite=Lax, and expires after 7 days.

import 'server-only';
import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'veris_session';
const SESSION_DAYS = 7;

export type LoginMethod = 'email' | 'google' | 'wallet';

export type Session = {
  /** users.id in the Veris database. */
  userId: string;
  /** Privy's user id (did:privy:...). */
  privyUserId: string;
  /** What the app shows for the account: an email address or a short wallet address. */
  label: string;
  method: LoginMethod;
  /** Expiry, unix seconds. */
  expiresAt: number;
};

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

let keyPromise: Promise<CryptoKey> | undefined;

function signingKey(): Promise<CryptoKey> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be set (at least 32 characters)');
  keyPromise ??= crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return keyPromise;
}

export async function encodeSession(session: Session): Promise<string> {
  const payload = base64url(encoder.encode(JSON.stringify(session)));
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await signingKey(), encoder.encode(payload)));
  return `${payload}.${base64url(signature)}`;
}

/** Returns the session if the signature is valid and it has not expired; otherwise null. */
export async function decodeSession(value: string | undefined): Promise<Session | null> {
  if (!value) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    // crypto.subtle.verify compares in constant time.
    const valid = await crypto.subtle.verify('HMAC', await signingKey(), fromBase64url(signature), encoder.encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as Session;
    if (typeof session.expiresAt !== 'number' || session.expiresAt * 1000 <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

export function newSessionExpiry(): number {
  return Math.floor(Date.now() / 1000) + SESSION_DAYS * 24 * 60 * 60;
}

export function sessionCookieOptions(expiresAt: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    expires: new Date(expiresAt * 1000),
  };
}

/** The current visitor's session, or null when logged out (or when login is not configured). */
export async function currentSession(): Promise<Session | null> {
  // Read cookies first, always: it is what tells Next.js the page depends on the visitor. Returning
  // before this (e.g. when SESSION_SECRET is missing at build time) would prerender the page as
  // permanently logged out.
  const store = await cookies();
  if (!process.env.SESSION_SECRET) return null;
  return decodeSession(store.get(SESSION_COOKIE)?.value);
}
