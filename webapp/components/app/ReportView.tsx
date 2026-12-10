'use client';

// Shows a stored run with the same report view as /sample and /check (public/js/run.js, which also
// builds the downloadable HTML and JSON), so every report in Veris looks and reads the same.
// The numbers come from the server's stored run; the browser only draws them.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { EmptyState } from '@/components/app/AppBlocks';
import { Icon } from '@/components/ui/Icon';

/** The shape public/js/run.js mountView() and the downloads expect. */
export type ViewRun = {
  config: unknown;
  result: unknown;
  problems: unknown[];
  rowsInFile: number;
  dataHash: string;
};

type RunModule = {
  mountView: (container: HTMLElement, run: ViewRun, options: { sample: boolean }) => HTMLElement;
  downloadHtml: (run: ViewRun) => void;
  downloadJson: (run: ViewRun) => void;
};

function loadRunModule(): Promise<RunModule> {
  // A plain browser import of the site's own script, not bundled.
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ '/js/run.js' as string) as Promise<RunModule>;
}

export function ReportView({ run, sample, barText, deleteButton, coaching }: {
  run: ViewRun;
  sample: boolean;
  barText: string;
  deleteButton: ReactNode;
  coaching: ReactNode;
}) {
  const target = useRef<HTMLDivElement>(null);
  // mountView owns the report's DOM, so the coaching panel is portalled into a slot it doesn't touch.
  const [coachSlot, setCoachSlot] = useState<HTMLElement | null>(null);
  const [module, setModule] = useState<RunModule | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadRunModule().then((loaded) => {
      if (cancelled || !target.current) return;
      const root = loaded.mountView(target.current, run, { sample });
      // The app shows the report at once; the site's scroll-reveal fade isn't wanted here.
      for (const element of root.querySelectorAll('[data-reveal]')) element.removeAttribute('data-reveal');
      // Coaching sits right under the headline numbers, as in the prototype.
      const slot = document.createElement('div');
      root.querySelector('.rv-stats')?.after(slot);
      setCoachSlot(slot);
      setModule(loaded);
    }).catch((error) => {
      console.error(error);
      if (!cancelled) setFailed(true);
    });
    return () => { cancelled = true; };
  }, [run, sample]);

  return (
    <>
      <div className="ui-report-bar">
        <p>{barText}</p>
        <div className="ui-actions">
          {deleteButton}
          <button className="button button-secondary button-small" type="button" disabled={!module} onClick={() => module?.downloadJson(run)}><Icon name="i-download" />JSON</button>
        <button className="button button-primary button-small" type="button" disabled={!module} onClick={() => module?.downloadHtml(run)}><Icon name="i-download" />Download report</button>
        </div>
      </div>
      {coachSlot && createPortal(coaching, coachSlot)}
      {failed && <EmptyState icon="i-alert" title="The report could not be shown" text="Reload the page to try again." />}
      {!module && !failed && (
        <div aria-hidden="true">
          <div className="ui-skeleton" style={{ height: 56, width: '55%' }} />
          <div className="ui-stats" style={{ marginTop: 28 }}>{[0, 1, 2, 3].map((index) => <div key={index} className="ui-skeleton" style={{ height: 84 }} />)}</div>
        </div>
      )}
      {/* Filled by mountView; React never renders children here. */}
      <div ref={target} />
    </>
  );
}
