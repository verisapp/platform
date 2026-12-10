'use client';

// Mounted once on every page (root layout). Loads Privy in the browser only, and only when login is
// configured; without a Privy app id the login triggers open an "accounts open soon" message.

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';
import { LoginDialog } from './LoginDialog';
import { endSession, useAuthTriggers } from './useAuthTriggers';

const PrivyIsland = dynamic(() => import('./PrivyIsland'), { ssr: false });

export function AuthIsland({ privyAppId, loggedIn }: { privyAppId: string | null; loggedIn: boolean }) {
  if (privyAppId) return <PrivyIsland appId={privyAppId} loggedIn={loggedIn} />;
  return <LoginUnavailable loggedIn={loggedIn} />;
}

function LoginUnavailable({ loggedIn }: { loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const openLogin = useCallback(() => setOpen(true), []);
  // Full page load on purpose: the server must re-read the session cookie.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const logOut = useCallback(() => { void endSession().then(() => location.assign('/app')); }, []);
  useAuthTriggers({ loggedIn, openLogin, logOut });
  const noop = () => undefined;
  return (
    <LoginDialog open={open} screen={{ kind: 'unavailable' }} onClose={() => setOpen(false)}
      onGoogle={noop} onWallet={noop} onEmail={noop} onCode={noop} onBack={noop} />
  );
}
