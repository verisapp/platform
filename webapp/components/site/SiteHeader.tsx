// Site header, ported 1:1 from the prototype. The landing page links to its own sections and shows the
// early-access bar; inner pages link back to the landing sections.
// "Go to app" (data-go-app) opens the login modal when logged out (components/auth); when logged in it
// reads "Open app" and goes straight to the dashboard. The session is read on the server: no flicker.

import { currentSession } from '@/lib/server/session';
import { ChevronIcon, CloseIcon } from './icons';

export async function SiteHeader({ variant }: { variant: 'landing' | 'inner' }) {
  const loggedIn = (await currentSession()) !== null;
  const landing = variant === 'landing';
  const section = (id: string) => (landing ? `#${id}` : `/#${id}`);
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      {landing && (
        <div className="announce" data-announce>
          <a href="/app/new-test" data-go-app>Free during early access: get a report card for your trading agent. <span>Check my agent</span><ChevronIcon sprite="inline" /></a>
          <button className="announce-close" type="button" aria-label="Close" data-announce-close><CloseIcon /></button>
        </div>
      )}
      <header className="nav">
        <div className="nav-inner">
          <a className="wordmark" href="/" aria-label="Veris home">VERIS</a>
          <nav className="nav-links" aria-label="Main">
            <a href={section('checks')}>What we check</a>
            <a href={section('report')}>Report card</a>
            <a href={section('privacy')}>Privacy</a>
            <a href={section('how')}>How it works</a>
            {landing ? <a href="#faq">FAQ</a> : <a href="/check#format">CSV format</a>}
          </nav>
          <div className="nav-actions">
            <a className="button button-secondary button-small" href="/sample">Sample report</a>
            <a className="button button-primary button-small" href="/app" data-go-app>{loggedIn ? 'Open app' : 'Go to app'}</a>
          </div>
        </div>
      </header>
    </>
  );
}
