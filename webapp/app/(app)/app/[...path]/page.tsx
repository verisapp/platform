// Every other app page (agents, tests, new test, settings, ...) until it is built in sessions 2.4-2.5.
// Logged out it asks for login, like the prototype's loggedOutBlock; logged in it says what is coming.

import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { currentSession } from '@/lib/server/session';

export const metadata: Metadata = { title: 'Veris · App' };

export default async function AppPageComingSoon() {
  const session = await currentSession();
  return (
    <div className="ui-page">
      {session ? (
        <div className="ui-empty">
          <span className="ui-empty-icon"><Icon name="i-file" /></span>
          <h2>This page is being built</h2>
          <p>Agents, versions and tests open in the next update. Until then, the quick check gives you a full report in your browser.</p>
          <div className="ui-actions"><a className="button button-primary" href="/check">Quick check</a><Link className="button button-secondary" href="/app">Dashboard</Link></div>
        </div>
      ) : (
        <div className="ui-empty">
          <span className="ui-empty-icon"><Icon name="i-lock" /></span>
          <h2>Log in to see this page</h2>
          <p>Your agents, versions and reports are private to your account.</p>
          <div className="ui-actions"><button className="button button-primary" type="button" data-log-in>Log in</button><a className="button button-secondary" href="/check">Quick check, no account</a></div>
        </div>
      )}
    </div>
  );
}
