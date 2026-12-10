'use client';

// The report's AI coaching panel, ported from prototype/js/demo/pages/test.js coachingPanel():
// the verified answer with its trust notes, "in progress" while the server works on it, or
// "results only" with the reason. Trade ids are report links (rv-trade-link): the report's own
// script (public/js/run.js) scrolls to the row and flashes it.

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { CoachingView } from '@/lib/server/tests';

const REFRESH_MS = 4000;

/** tradeAnchors: trade id to its row's element id in the report (trade-1, trade-2, ...). */
export function CoachingPanel({ coaching, tradeAnchors }: { coaching: CoachingView; tradeAnchors: Record<string, string> }) {
  const router = useRouter();

  // While coaching runs on the server, re-read the page until it has an outcome.
  useEffect(() => {
    if (coaching.state !== 'pending') return;
    const timer = window.setInterval(() => router.refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [coaching.state, router]);

  const head = (badge: React.ReactNode) => (
    <div className="coach-head"><h2 id="coach-title"><Icon name="i-sparkle" />AI coaching</h2>{badge}</div>
  );

  if (coaching.state === 'pending') {
    return (
      <section className="coach" aria-labelledby="coach-title" aria-busy="true">
        {head(<span className="status status-note">Working</span>)}
        <p className="coach-off" role="status"><Icon name="i-shield" /><span><b>Coaching in progress.</b> Veris is checking the private model&apos;s enclave, then the answer against the numbers below. This usually takes under a minute; the page updates by itself.</span></p>
      </section>
    );
  }

  if (coaching.state !== 'verified') {
    const reason = coaching.state === 'off'
      ? 'AI coaching was not asked for when this test was started; nothing was sent to a model.'
      : coaching.reason;
    return (
      <section className="coach" aria-labelledby="coach-title">
        {head(<span className="status status-note">Results only</span>)}
        <p className="coach-off"><Icon name="i-alert" /><span><b>No coaching for this test.</b> {reason} The checks and numbers below are complete without it.</span></p>
      </section>
    );
  }

  const { answer } = coaching;

  return (
    <section className="coach" aria-labelledby="coach-title">
      {head(<span className="status status-ok">Verified and checked</span>)}
      <div className="coach-body">
        <p className="coach-summary">{answer.summary}</p>
        <div className="coach-points">
          {answer.points.map((point, index) => (
            <article className="coach-point" key={index}>
              <h3>{point.title}</h3>
              <p>{point.explanation}</p>
              {point.tradeIds.length > 0 && (
                <div className="coach-ids">
                  {point.tradeIds.map((tradeId) => tradeAnchors[tradeId]
                    ? <a key={tradeId} className="rv-trade-link" href={`#${tradeAnchors[tradeId]}`}>{tradeId}</a>
                    : <span key={tradeId}>{tradeId}</span>)}
                </div>
              )}
            </article>
          ))}
        </div>
        {answer.investigate.length > 0 && (
          <div className="coach-investigate"><h3>Worth looking into</h3><ul>{answer.investigate.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
        )}
        <p className="ui-muted" style={{ fontSize: 12.5 }}>This text explains the numbers in the report; it never changes them. It was written by {coaching.model} and accepted only after every number and trade id matched the calculations.</p>
      </div>
      <div className="coach-trust">
        <span><Icon name="i-shield" />Enclave verified: Intel TDX quote, fresh nonce, pinned release</span>
        <span><Icon name="i-lock" />Request end-to-end encrypted to the enclave; only findings are sent, not your file</span>
        {coaching.replyProven
          ? <span><Icon name="i-check" />Reply bytes covered by the enclave&apos;s signed receipt</span>
          : <span className="coach-gap"><Icon name="i-alert" />Reply encrypted, but passes OffRouter&apos;s gateway; not yet provably private</span>}
        <span><Icon name="i-check" />Answer passed {coaching.checks} checks: format, trade ids, numbers from the report, no advice</span>
      </div>
    </section>
  );
}
