// Ported 1:1 from prototype/sample.html (M2 session 2.1). Motion and interaction come from the
// unchanged vanilla scripts in public/js, loaded by PageScripts.

import type { Metadata } from 'next';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  title: "Veris · Sample report (invented agent)",
  description: "A full Veris report card for an invented trading agent, worked out in your browser.",
};

export default function SamplePage() {
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      <SiteHeader variant="inner" />
      <main id="main" className="frame">
        <div className="rail">
          <section className="app-report" id="report" aria-label="Sample report card" style={{ borderTop: '0' }}>
            <div className="app-report-bar">
              <p data-report-status>Working out the sample report</p>
              <div>
                <a className="button button-secondary button-small" href="/app/new-test" data-go-app><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-upload" /></svg>Check my agent</a>
                <button className="button button-secondary button-small" type="button" data-download-json disabled><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-download" /></svg>JSON</button>
                <button className="button button-primary button-small" type="button" data-download-html disabled><svg className="icon" aria-hidden="true"><use href="/assets/icons.svg#i-download" /></svg>Download report</button>
              </div>
            </div>
            <div data-report>
              <div className="app-loading"><div className="progress"><span></span></div>Running the engine on 50 invented trades</div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
      <PageScripts scripts={["site","sample"]} />
    </>
  );
}
