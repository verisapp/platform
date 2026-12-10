// Branded 404, ported 1:1 from prototype/404.html (M2 session 2.1).

import type { Metadata } from 'next';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = { title: "Veris · Page not found" };

export default function NotFound() {
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      <SiteHeader variant="inner" />
      <main id="main" className="frame">
        <div className="rail">
          <section className="app-missing" aria-labelledby="missing-title">
            <canvas className="dots" data-dot-matrix="light" aria-hidden="true"></canvas>
            <div>
              <p className="eyebrow" style={{ justifyContent: 'center' }}>Error 404<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></p>
              <h1 className="title" id="missing-title">404 <span>No such page</span></h1>
              <p className="lede">The link may be old, or the address has a typo.</p>
              <div className="cta-actions" style={{ justifyContent: 'center' }}>
                <a className="button button-primary" href="/">Back to home</a>
                <a className="button button-secondary" href="/app/new-test" data-go-app>Go to app</a>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
      <PageScripts scripts={["site"]} />
    </>
  );
}
