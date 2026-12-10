'use client';

// Privy login behind the Veris login modal. Email and Google use Privy's headless hooks, so the modal
// keeps the Veris design; "Connect a wallet" hands over to Privy's own wallet picker (MetaMask,
// Coinbase, WalletConnect, ...). Once Privy says the person is logged in, the access token is sent
// once to /api/session, which verifies it and sets the Veris session cookie.

import { PrivyProvider, useLoginWithEmail, useLoginWithOAuth, useLogout, usePrivy } from '@privy-io/react-auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoginDialog, type LoginScreen } from './LoginDialog';
import { endSession, rememberNext, takeNext, useAuthTriggers, type OpenLogin } from './useAuthTriggers';

export default function PrivyIsland({ appId, loggedIn }: { appId: string; loggedIn: boolean }) {
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['email', 'google', 'wallet'],
        appearance: {
          theme: 'light',
          accentColor: '#2f4f86',
          walletList: ['metamask', 'coinbase_wallet', 'rainbow', 'wallet_connect'],
        },
        // Veris never holds funds: no embedded wallets.
        embeddedWallets: { ethereum: { createOnLogin: 'off' } },
      }}
    >
      <Login loggedIn={loggedIn} />
    </PrivyProvider>
  );
}

const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.');

function Login({ loggedIn }: { loggedIn: boolean }) {
  const { ready, authenticated, getAccessToken, login: openPrivyLogin } = usePrivy();
  const { logout: privyLogout } = useLogout();
  const [open, setOpen] = useState(false);
  const [screen, setScreen] = useState<LoginScreen>({ kind: 'start' });
  const exchanging = useRef(false);

  const { initOAuth } = useLoginWithOAuth({ onError: (error) => setScreen({ kind: 'start', error: `Google login failed (${String(error)}).` }) });
  const { sendCode, loginWithCode } = useLoginWithEmail();

  const openLogin = useCallback<OpenLogin>(({ reason, next }) => {
    rememberNext(next);
    setScreen({ kind: 'start', reason });
    setOpen(true);
  }, []);

  const logOut = useCallback(() => {
    void (async () => {
      await endSession();
      await privyLogout().catch(() => undefined);
      // Full page loads here on purpose: the server must re-read the session cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      location.assign('/app');
    })();
  }, [privyLogout]);

  useAuthTriggers({ loggedIn, openLogin, logOut });

  // Privy logged in (email code, Google redirect back, or wallet) but no Veris session yet:
  // exchange the Privy token for the session cookie, then continue where the person was going.
  useEffect(() => {
    if (!ready || !authenticated || loggedIn || exchanging.current) return;
    exchanging.current = true;
    setOpen(true);
    setScreen({ kind: 'wait', message: 'Opening your account' });
    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token) throw new Error('Login did not return a token. Please try again.');
        const response = await fetch('/api/session', { method: 'POST', headers: { authorization: `Bearer ${token}` } });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? 'Login could not be finished.');
        }
        location.assign(takeNext() ?? location.pathname + location.search);
      } catch (error) {
        exchanging.current = false;
        await privyLogout().catch(() => undefined);
        setScreen({ kind: 'start', error: messageOf(error) });
      }
    })();
  }, [ready, authenticated, loggedIn, getAccessToken, privyLogout]);

  return (
    <LoginDialog
      open={open}
      screen={screen}
      onClose={() => { if (screen.kind !== 'wait') setOpen(false); }}
      onBack={() => setScreen({ kind: 'start' })}
      onGoogle={() => {
        setScreen({ kind: 'wait', message: 'Waiting for Google' });
        void initOAuth({ provider: 'google' }).catch((error) => setScreen({ kind: 'start', error: messageOf(error) }));
      }}
      onWallet={() => {
        // Privy's own modal lists the wallets and asks for one signature (free, moves no funds).
        setOpen(false);
        openPrivyLogin({ loginMethods: ['wallet'] });
      }}
      onEmail={(email) => {
        setScreen({ kind: 'wait', message: 'Sending the code' });
        sendCode({ email })
          .then(() => setScreen({ kind: 'code', email }))
          .catch((error) => setScreen({ kind: 'start', error: messageOf(error) }));
      }}
      onCode={(code) => {
        if (screen.kind !== 'code') return;
        const email = screen.email;
        setScreen({ kind: 'code', email, busy: true });
        loginWithCode({ code }).catch(() => setScreen({ kind: 'code', email, error: 'That code did not work. Check it, or go back and ask for a new one.' }));
        // On success Privy becomes authenticated and the effect above finishes the login.
      }}
    />
  );
}
