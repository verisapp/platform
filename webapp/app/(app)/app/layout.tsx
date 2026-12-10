// App shell, ported from prototype/js/demo/shell.js: sidebar on desktop; on phones a top bar and a
// bottom tab bar. The marketing header never appears here. Login state comes from the server session.

import type { Metadata } from 'next';
import Link from 'next/link';
import { SideNav, TabBar } from '@/components/app/AppNav';
import { Icon } from '@/components/ui/Icon';
import { currentSession, type Session } from '@/lib/server/session';

export const metadata: Metadata = { robots: { index: false } };

const METHOD_LABEL: Record<Session['method'], string> = { email: 'email', google: 'Google', wallet: 'wallet' };
const initials = (label: string) => label.replace(/^0x/, '').slice(0, 2);

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await currentSession();
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      {/* The prototype set this on <body class="shell-body">; the root layout owns <body>. */}
      <style>{'body:has(.shell){background:var(--color-page)}'}</style>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="shell-top">
        <Link className="wordmark" href="/app" aria-label="Veris app home">VERIS <small>app</small></Link>
        {session
          ? <Link href="/app/settings" aria-label="Account and settings"><span className="shell-avatar">{initials(session.label)}</span></Link>
          : <button className="button button-primary button-small" type="button" data-log-in>Log in</button>}
      </header>
      <div className="shell">
        <aside className="shell-side" aria-label="App">
          <div className="shell-brand"><Link className="wordmark" href="/app" aria-label="Veris app home">VERIS <small>app</small></Link></div>
          <Link className="button button-primary shell-new" href="/app/new-test"><Icon name="i-plus" />New test</Link>
          <SideNav />
          <div className="shell-foot">
            {/* Plain link: site pages need a full load to run their scripts. */}
            <a className="shell-back" href="/"><Icon name="i-home" />Back to the site</a>
            {session ? (
              <div className="shell-user">
                <span className="shell-avatar" aria-hidden="true">{initials(session.label)}</span>
                <div><b>{session.label}</b><small>{METHOD_LABEL[session.method]}</small></div>
                <button className="shell-icon-button" type="button" aria-label="Log out" title="Log out" data-log-out><Icon name="i-logout" /></button>
              </div>
            ) : (
              <button className="button button-secondary" type="button" data-log-in><Icon name="i-user" />Log in</button>
            )}
          </div>
        </aside>
        <main id="main" className="shell-main">{children}</main>
      </div>
      <TabBar />
    </>
  );
}
