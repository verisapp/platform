// Ported from prototype/privacy.html (M2 session 2.1); rewritten for stored data in 2.8 with the
// spec's approved privacy statement (docs/spec-v1.0.pdf) and the reply-path limit (docs/offrouter-test.md). Motion and interaction come from the
// unchanged vanilla scripts in public/js, loaded by PageScripts.

import type { Metadata } from 'next';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  title: "Veris · Privacy",
  description: "How Veris handles your data: what the app stores, how it is encrypted, AI coaching, and deletion after 90 days.",
};

export default function PrivacyPage() {
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      <SiteHeader variant="inner" />
      <main id="main" className="frame">
        <div className="rail">
          <article className="page">
            <p className="eyebrow">Legal<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></p>
            <h1>Privacy</h1>
            <p className="updated">Early access · last updated 9 December 2026</p>
            <p>AI explanations are processed through a verified confidential inference environment. Trading records are encrypted in storage and access-controlled. The Veris application processes records and decisions and is not yet protected by its own confidential enclave. Veris does not claim that its operators cannot read user data. A receipt shows how a request was processed, not that the answer is correct.</p>
            <p>One limit applies to the first sentence today: our request to the AI model is end-to-end encrypted to the verified enclave, but its reply, while encrypted, passes through our provider&apos;s gateway (OffRouter), so the reply is not yet provably private.</p>
            <h2>Two ways to use Veris</h2>
            <p>The quick check (<a href="/check">/check</a>) reads your trade file in your browser. The file, your rules and the report are not sent to Veris and nothing is stored. The app (behind &quot;Go to app&quot;) stores your tests so you can compare versions; the rest of this page is about the app.</p>
            <h2>What the app stores</h2>
            <p>Your login (a Privy account id and your email address, or a wallet address), the agents and versions you create, and for each test: its rules and settings, your trade file, the calculated results and any AI coaching text. Trade files are encrypted by Veris before they are stored (AES-256-GCM, on top of our database host&apos;s disk encryption) and only your account can open them in the app. People who run Veris can technically reach stored data; we access it only to keep the service working and secure.</p>
            <p>We also keep an audit log of actions (for example &quot;test created&quot; or &quot;test deleted&quot;) with ids and times. It never contains your trades or files.</p>
            <h2>AI coaching</h2>
            <p>AI coaching is optional and chosen per test. When it is on, Veris sends the report&apos;s findings (the calculated numbers and the trades they name) and your agent&apos;s stated reasons for those trades, never your file, encrypted to an enclave we check before every request. The answer is shown only if every number and trade id in it matches the calculations. It explains the report; it never changes it.</p>
            <h2>Services we use</h2>
            <p>Cloudflare hosts the site and app. Supabase hosts the database (Tokyo region). Privy handles login. OffRouter runs the AI model for coaching. Each receives only what its job needs. Our hosting provider may keep standard request logs (such as IP address and page requested) for security and reliability.</p>
            <h2>Cookies</h2>
            <p>One login cookie keeps you signed in for up to 7 days. The site keeps one item in your browser&apos;s session storage to remember that you closed the announcement bar. There are no advertising or tracking cookies.</p>
            <h2>How long we keep it</h2>
            <p>Each test, with its trade file, results and coaching, is deleted 90 days after it runs; a job removes expired tests every day. You can delete a test, all your data or your whole account sooner in the app (Settings). Deleting your account also deletes your Privy login. Veris makes no backup copies, and our database host&apos;s current plan keeps no daily backups, so deleted data is not kept anywhere else. Audit log entries stay, without any trade data.</p>
            <h2>Reports you download</h2>
            <p>A downloaded report is a single file on your device. It contains your trades. Share it only with people you want to see them.</p>
          </article>
        </div>
      </main>
      <SiteFooter />
      <PageScripts scripts={["site"]} />
    </>
  );
}
