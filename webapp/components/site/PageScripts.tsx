// Loads the prototype's vanilla scripts (motion, tabs, the in-browser engine) unchanged, as ES modules.
// They work on the server-rendered markup through data attributes. Site pages link with plain <a>, so
// every page is a full load and each script runs once per page.

import Script from 'next/script';

export function PageScripts({ scripts }: { scripts: string[] }) {
  return (
    <>
      {scripts.map((name) => <Script key={name} src={`/js/${name}.js`} type="module" strategy="afterInteractive" />)}
    </>
  );
}
