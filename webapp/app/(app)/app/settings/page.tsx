// Settings (/app/settings), ported from prototype/js/demo/pages/settings.js: account, the data
// Veris keeps and when it goes, AI coaching, delete data, delete account.

import type { Metadata } from 'next';
import { day, LoggedOutBlock } from '@/components/app/AppBlocks';
import { DangerButton } from '@/components/app/DangerButton';
import { SavedToast } from '@/components/app/SavedToast';
import { Icon } from '@/components/ui/Icon';
import { accountSummary } from '@/lib/server/account';
import { removeAccount, removeAllData } from '@/lib/server/account-actions';
import { USER_DAILY_LIMIT } from '@/lib/server/coaching';
import { currentSession } from '@/lib/server/session';
import { RETENTION_DAYS } from '@/lib/server/tests';

export const metadata: Metadata = { title: 'Veris · Settings' };

const count = (value: number, word: string) => `${value} ${word}${value === 1 ? '' : 's'}`;
const METHOD_LABEL = { email: 'email', google: 'Google', wallet: 'wallet' } as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const session = await currentSession();
  const head = (
    <header className="ui-head"><div><h1 className="ui-h1">Settings</h1>{session && <p className="ui-sub">Your account and the data Veris keeps for it.</p>}</div></header>
  );
  if (!session) return <div className="ui-page">{head}<LoggedOutBlock what="your settings" /></div>;

  const [summary, { deleted }] = await Promise.all([accountSummary(session.userId), searchParams]);
  const method = METHOD_LABEL[session.method];
  const hasData = summary.agents > 0 || summary.tests > 0;

  return (
    <div className="ui-page">
      {deleted && <SavedToast message="All data deleted" />}
      {head}
      <div className="ui-settings">
        <section className="ui-card ui-setting" aria-labelledby="set-account">
          <div><h2 id="set-account">Account</h2><p className="ui-muted">Signed in with {method}.</p></div>
          <button className="button button-secondary" type="button" data-log-out><Icon name="i-logout" />Log out</button>
          <dl className="kv">
            <dt>Account</dt><dd>{session.label}</dd>
            <dt>Login</dt><dd>{method}</dd>
          </dl>
        </section>

        <section className="ui-card ui-setting" aria-labelledby="set-data">
          <div><h2 id="set-data">Your data</h2><p className="ui-muted">Trade files are stored encrypted and only your account can open them. Each test, with its file and report, is deleted {RETENTION_DAYS} days after it runs.</p></div>
          <span />
          <dl className="kv">
            <dt>Agents</dt><dd>{summary.agents}</dd>
            <dt>Versions</dt><dd>{summary.versions}</dd>
            <dt>Tests and files</dt><dd>{summary.tests}</dd>
            <dt>Next deletion</dt><dd>{summary.next ? `${day(summary.next.expiresAt)} (${summary.next.fileName})` : 'nothing stored'}</dd>
            <dt>Kept for</dt><dd>{RETENTION_DAYS} days, not changeable in this version</dd>
          </dl>
        </section>

        <section className="ui-card ui-setting" aria-labelledby="set-coach">
          <div><h2 id="set-coach">AI coaching</h2><p className="ui-muted">Chosen per test on the New test page. Coaching sends the report&apos;s findings, never your file, encrypted to a verified enclave. Requests are end-to-end encrypted; replies are encrypted but pass through OffRouter&apos;s gateway.</p></div>
          <span className="status status-note">{summary.coachingToday} of {USER_DAILY_LIMIT} today</span>
        </section>

        <section className="ui-card ui-setting ui-danger" aria-labelledby="set-delete">
          <div><h2 id="set-delete">Delete data</h2><p className="ui-muted">Deletes every agent, version, test, report and stored file now. Your login stays.</p></div>
          <DangerButton
            label="Delete all data" action={removeAllData} disabled={!hasData}
            title="Delete all your data?"
            text={`${count(summary.agents, 'agent')}, ${count(summary.versions, 'version')} and ${count(summary.tests, 'test')} with their files and reports are deleted for good. This can't be undone.`}
          />
        </section>

        <section className="ui-card ui-setting ui-danger" aria-labelledby="set-account-delete">
          <div><h2 id="set-account-delete">Delete account</h2><p className="ui-muted">Deletes your data and your login. You can sign up again later with nothing carried over.</p></div>
          <DangerButton
            label="Delete account" action={removeAccount} danger
            title="Delete your account?"
            text="Your login and all your data are deleted for good. This can't be undone."
          />
        </section>
      </div>
    </div>
  );
}
