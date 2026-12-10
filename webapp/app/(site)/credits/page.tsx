// Ported 1:1 from prototype/credits.html (M2 session 2.1). Motion and interaction come from the
// unchanged vanilla scripts in public/js, loaded by PageScripts.

import type { Metadata } from 'next';
import { PageScripts } from '@/components/site/PageScripts';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';

export const metadata: Metadata = {
  title: "Veris · Painting credits",
  description: "Sources and licences for the public-domain paintings used on Veris.",
};

export default function CreditsPage() {
  return (
    <>
      <link rel="stylesheet" href="/css/app.css" precedence="default" />
      <SiteHeader variant="inner" />
      <main id="main" className="frame">
        <div className="rail">
          <article className="page" style={{ maxWidth: '980px' }}>
            <p className="eyebrow">Credits<svg className="icon icon-chevron" aria-hidden="true"><use href="/assets/icons.svg#i-chevron" /></svg></p>
            <h1>Painting credits</h1>
            <p>Every painting on this site is in the public domain or released under CC0, taken from museum scans on Wikimedia Commons. They were resized and cropped for the web on 8 December 2026.</p>
            <div className="rv-table" style={{ marginTop: '28px' }}>
              <table>
                <thead><tr><th>Work</th><th>Artist</th><th>Licence</th><th>Used on</th><th>Source</th></tr></thead>
                <tbody>
              <tr><td>‘Cader Idris - Merionethshire - N.Wales’ - Anthony Vandyke Copley Fielding - ref Fielding-K07733</td><td>Copley Fielding</td><td>Public domain</td><td>Home, top</td><td><a href="https://commons.wikimedia.org/wiki/File:%E2%80%98Cader_Idris_-_Merionethshire_-_N.Wales%E2%80%99_-_Anthony_Vandyke_Copley_Fielding_-_ref_Fielding-K07733.jpg" rel="noopener">Wikimedia Commons</a></td></tr>
              <tr><td>Anton Reckziegel Blumenwiese auf dem Lande</td><td>Anton Reckziegel</td><td>Public domain</td><td>Home, profit section</td><td><a href="https://commons.wikimedia.org/wiki/File:Anton_Reckziegel_Blumenwiese_auf_dem_Lande.jpg" rel="noopener">Wikimedia Commons</a></td></tr>
              <tr><td>Grasland met sloot in het midden, RP-T-1913-40</td><td>Rijksmuseum</td><td>CC0</td><td>Home, breach section</td><td><a href="https://commons.wikimedia.org/wiki/File:Grasland_met_sloot_in_het_midden,_RP-T-1913-40.jpg" rel="noopener">Wikimedia Commons</a></td></tr>
              <tr><td>Wildflowers MET DT4258</td><td>Ellen Robbins</td><td>CC0</td><td>Home, privacy section</td><td><a href="https://commons.wikimedia.org/wiki/File:Wildflowers_MET_DT4258.jpg" rel="noopener">Wikimedia Commons</a></td></tr>
              <tr><td>Vergezicht van weilanden met boerderijen, RP-T-1947-30</td><td>Rijksmuseum</td><td>CC0</td><td>Home, how it works</td><td><a href="https://commons.wikimedia.org/wiki/File:Vergezicht_van_weilanden_met_boerderijen,_RP-T-1947-30.jpg" rel="noopener">Wikimedia Commons</a></td></tr>
              <tr><td>Mount Albert Ōwairaka 1845 (cropped)</td><td>John Guise Mitford</td><td>Public domain</td><td>Home, footer</td><td><a href="https://commons.wikimedia.org/wiki/File:Mount_Albert_%C5%8Cwairaka_1845_(cropped).jpg" rel="noopener">Wikimedia Commons</a></td></tr>
              <tr><td>Hackensack Meadows MET ap1992.97</td><td>Jasper Francis Cropsey</td><td>CC0</td><td>Home, inside a check</td><td><a href="https://commons.wikimedia.org/wiki/File:Hackensack_Meadows_MET_ap1992.97.jpg" rel="noopener">Wikimedia Commons</a></td></tr>
                </tbody>
              </table>
            </div>
            <h2>Fonts</h2>
            <p>Geist, Geist Mono and Geist Pixel by Vercel, and Instrument Sans by Instrument, all under the SIL Open Font License 1.1. Licence files ship with the fonts in <code>/assets/fonts/</code>.</p>
            <h2>Price data</h2>
            <p>Hourly prices are built by Veris from public swap events on Robinhood Chain.</p>
          </article>
        </div>
      </main>
      <SiteFooter />
      <PageScripts scripts={["site"]} />
    </>
  );
}
