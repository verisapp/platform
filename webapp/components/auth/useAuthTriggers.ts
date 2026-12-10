'use client';

// Wires every login trigger on the page to the login modal, the same way the prototype did:
//   [data-go-app]  links: logged in -> normal navigation; logged out -> modal, then continue to the link
//   [data-log-in]  buttons: modal, then reload the page
//   [data-log-out] buttons: end the session and go to the app home
// The pages themselves are server-rendered HTML, so this listens on the document.

import { useEffect } from 'react';

const AFTER_LOGIN_KEY = 'veris:after-login';

export type OpenLogin = (options: { reason?: string; next: string }) => void;

/** Where to go once login finishes. Kept in sessionStorage so it survives the Google redirect. */
export function rememberNext(next: string) {
  sessionStorage.setItem(AFTER_LOGIN_KEY, next);
}

export function takeNext(): string | null {
  const next = sessionStorage.getItem(AFTER_LOGIN_KEY);
  sessionStorage.removeItem(AFTER_LOGIN_KEY);
  // Only ever continue to a page on this site.
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

export function useAuthTriggers({ loggedIn, openLogin, logOut }: { loggedIn: boolean; openLogin: OpenLogin; logOut: () => void }) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;

      if (target.closest('[data-log-out]')) {
        event.preventDefault();
        logOut();
        return;
      }
      if (target.closest('[data-log-in]')) {
        event.preventDefault();
        openLogin({ next: location.pathname + location.search });
        return;
      }
      const link = target.closest<HTMLAnchorElement>('a[data-go-app]');
      if (!link || loggedIn) return;
      event.preventDefault();
      const next = link.getAttribute('href') ?? '/app';
      openLogin({
        next,
        reason: next.includes('new-test') ? 'Log in to start a test. Your agents and reports stay in your account.' : undefined,
      });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [loggedIn, openLogin, logOut]);
}

/** Ends the Veris session cookie. */
export async function endSession() {
  await fetch('/api/session', { method: 'DELETE' });
}
