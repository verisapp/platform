'use client';

// The login modal, ported from the prototype (prototype/js/demo/auth.js) with the same markup and
// classes (css/shell.css). It only draws screens; the Privy calls live in PrivyIsland.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

export type LoginScreen =
  | { kind: 'start'; reason?: string; error?: string }
  | { kind: 'code'; email: string; error?: string; busy?: boolean }
  | { kind: 'wait'; message: ReactNode }
  | { kind: 'unavailable' };

type Props = {
  open: boolean;
  screen: LoginScreen;
  onClose: () => void;
  onGoogle: () => void;
  onWallet: () => void;
  onEmail: (email: string) => void;
  onCode: (code: string) => void;
  onBack: () => void;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginDialog({ open, screen, onClose, onGoogle, onWallet, onEmail, onCode, onBack }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className="login-dialog"
      aria-labelledby="login-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    >
      <div className="login-card">
        {screen.kind === 'start' && <StartScreen screen={screen} onClose={onClose} onGoogle={onGoogle} onWallet={onWallet} onEmail={onEmail} />}
        {screen.kind === 'code' && <CodeScreen key={screen.email} screen={screen} onClose={onClose} onCode={onCode} onBack={onBack} />}
        {screen.kind === 'wait' && (
          <>
            <Top title="Logging in" onClose={onClose} />
            <div className="login-wait" role="status"><span className="login-spinner" /><span>{screen.message}</span></div>
          </>
        )}
        {screen.kind === 'unavailable' && (
          <>
            <Top title="Accounts open soon" lede="Saved agents and reports are almost ready. Until then, the quick check runs in your browser and stores nothing." onClose={onClose} />
            <a className="button button-primary" href="/check">Quick check, no account</a>
          </>
        )}
      </div>
    </dialog>
  );
}

function Top({ title, lede, onClose }: { title: string; lede?: ReactNode; onClose: () => void }) {
  return (
    <>
      <div className="login-top">
        <span className="wordmark">VERIS</span>
        <button className="login-close" type="button" aria-label="Close" onClick={onClose}><Icon name="i-close" /></button>
      </div>
      <div>
        <h2 id="login-title">{title}</h2>
        {lede && <p className="login-lede">{lede}</p>}
      </div>
    </>
  );
}

function StartScreen({ screen, onClose, onGoogle, onWallet, onEmail }: {
  screen: Extract<LoginScreen, { kind: 'start' }>; onClose: () => void; onGoogle: () => void; onWallet: () => void; onEmail: (email: string) => void;
}) {
  const [error, setError] = useState<string | undefined>(undefined);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    if (!EMAIL_PATTERN.test(email)) {
      setError('Enter an email address like name@example.com.');
      return;
    }
    setError(undefined);
    onEmail(email);
  };
  return (
    <>
      <Top title="Log in to Veris" lede={screen.reason ?? 'Save your agents, versions and test reports in one place.'} onClose={onClose} />
      <div className="login-options">
        <button className="login-option" type="button" onClick={onGoogle}><Icon name="i-user" />Continue with Google<Icon name="i-chevron" /></button>
        <button className="login-option" type="button" onClick={onWallet}><Icon name="i-wallet" />Connect a wallet<Icon name="i-chevron" /></button>
      </div>
      <div className="login-divider">or with email</div>
      <form className="login-form" noValidate onSubmit={submit}>
        <label><span className="visually-hidden">Email address</span>
          <input className="login-input" type="email" name="email" placeholder="you@example.com" autoComplete="email" required />
        </label>
        <p className="login-error" role="alert">{error ?? screen.error}</p>
        <button className="button button-primary" type="submit">Continue with email</button>
      </form>
    </>
  );
}

function CodeScreen({ screen, onClose, onCode, onBack }: {
  screen: Extract<LoginScreen, { kind: 'code' }>; onClose: () => void; onCode: (code: string) => void; onBack: () => void;
}) {
  const [digits, setDigits] = useState<string[]>(() => Array(6).fill(''));
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const complete = digits.every((digit) => /^\d$/.test(digit));

  useEffect(() => { inputs.current[0]?.focus(); }, []);

  // Spreads digits from position `start` on, so typing fast, pasting or autofill all work.
  const fill = (start: number, text: string) => {
    const incoming = text.replace(/\D/g, '').slice(0, 6 - start).split('');
    if (incoming.length === 0) return;
    setDigits((current) => current.map((digit, index) => (index >= start && index < start + incoming.length ? incoming[index - start] : digit)));
    inputs.current[Math.min(start + incoming.length, 5)]?.focus();
  };

  return (
    <>
      <Top title="Check your email" lede={<>Enter the 6-digit code we sent to <b>{screen.email}</b>.</>} onClose={onClose} />
      <form className="login-form" onSubmit={(event) => { event.preventDefault(); if (complete && !screen.busy) onCode(digits.join('')); }}>
        <div className="login-code" role="group" aria-label="6-digit code">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => { inputs.current[index] = element; }}
              inputMode="numeric"
              aria-label={`Digit ${index + 1}`}
              autoComplete={index ? 'off' : 'one-time-code'}
              value={digit}
              onChange={(event) => {
                const text = event.target.value.replace(/\D/g, '');
                if (text) fill(index, text);
                else setDigits((current) => current.map((value, position) => (position === index ? '' : value)));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Backspace' && !digit && index > 0) inputs.current[index - 1]?.focus();
              }}
              onPaste={(event) => {
                event.preventDefault();
                fill(0, event.clipboardData.getData('text'));
              }}
            />
          ))}
        </div>
        <p className="login-error" role="alert">{screen.error}</p>
        <button className="button button-primary" type="submit" disabled={!complete || screen.busy}>{screen.busy ? 'Checking…' : 'Log in'}</button>
        <button className="login-back" type="button" onClick={onBack}>Use another way</button>
      </form>
    </>
  );
}
