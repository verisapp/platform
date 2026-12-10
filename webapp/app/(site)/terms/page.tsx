// Ported 1:1 from prototype/terms.html (M2 session 2.1). Motion and interaction come from the
// unchanged vanilla scripts in public/js, loaded by PageScripts.

import type { Metadata } from 'next';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  title: "Veris · Terms",
  description: "Terms of use for Veris during early access.",
};

export default function TermsPage() {
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      <SiteHeader variant="inner" />
      <main id="main" className="frame">
        <div className="rail">
          <article className="page">
            <p className="eyebrow">Legal<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></p>
            <h1>Terms of use</h1>
            <p className="updated">Early access · last updated 9 December 2026</p>
            <h2>What Veris is</h2>
            <p>Veris checks the trade records of an AI trading agent against the risk rules its owner states, and shows the result as a report card. The quick check runs in your browser without an account; the app keeps your agents, versions and tests in your account. Veris is free during early access.</p>
            <h2>Your account</h2>
            <p>Keep your login to yourself; anything done with it counts as done by you. Upload only trade records you have the right to use. Do not try to reach other people&apos;s data, overload the service or get around its limits. We may suspend an account that does.</p>
            <h2>Not investment advice</h2>
            <p>A report describes what a set of recorded trades did over a past period. It does not predict future results, does not recommend any asset, agent or strategy, and is not financial, investment or tax advice. Decide how to use an agent on your own judgement.</p>
            <h2>Your data and its accuracy</h2>
            <p>In upload mode the trade records come from you. Veris cannot confirm that they are real or complete, and a report in this mode cannot back any badge or claim of verification. Rows that break the format or could not have happened are listed and left out.</p>
            <p>Hourly prices are built by Veris from public swap events in each token's USDG pool on Robinhood Chain, with USDG counted as one dollar. Pool prices can differ from the stock's market price, and hours without trades carry the last price forward. Every report lists its assumptions and limits.</p>
            <h2>AI coaching</h2>
            <p>Coaching is text written by an AI model to explain a report. It is accepted only after its numbers and trade ids match the calculations, but it can still be incomplete or put things poorly, and it is not advice. A signed receipt shows how a request was processed, not that the answer is correct. Daily limits apply.</p>
            <h2>Use of reports</h2>
            <p>You may share reports you create. Please do not edit the numbers in a report or present an upload-mode report as independently verified.</p>
            <h2>No warranty</h2>
            <p>Veris is provided as is, without warranty of any kind. To the extent the law allows, we are not liable for losses that come from using it or relying on a report.</p>
            <h2>Ending</h2>
            <p>You can delete your data or your account at any time in Settings. Stored tests are deleted 90 days after they run, as described in the <a href="/privacy">privacy page</a>.</p>
            <h2>Changes</h2>
            <p>These terms may change as Veris grows. The date at the top shows the latest version.</p>
          </article>
        </div>
      </main>
      <SiteFooter />
      <PageScripts scripts={["site"]} />
    </>
  );
}
