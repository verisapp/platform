// Sample page: runs the invented sample agent through the engine with the exact
// run config the command line uses, so the data hash matches `npm run report`.

import { downloadHtml, downloadJson, loadAvailableAssets, mountView, runEvaluation } from './run.js';

const target = document.querySelector('[data-report]');
const status = document.querySelector('[data-report-status]');
const htmlButton = document.querySelector('[data-download-html]');
const jsonButton = document.querySelector('[data-download-json]');

try {
  const [available, csv, config] = await Promise.all([
    loadAvailableAssets(),
    fetch('/data/sample/sample-trades.csv').then((response) => response.text()),
    fetch('/data/sample/sample-run.json').then((response) => response.json()),
  ]);
  const run = await runEvaluation(config, csv, available);
  mountView(target, run, { sample: true });
  for (const element of target.querySelectorAll('[data-reveal]')) element.classList.add('in');
  status.textContent = `Invented agent · ${run.result.performance.fills} trades · hash ${run.dataHash.slice(0, 12)}`;
  htmlButton.disabled = false;
  jsonButton.disabled = false;
  htmlButton.addEventListener('click', () => downloadHtml(run));
  jsonButton.addEventListener('click', () => downloadJson(run));
} catch (error) {
  console.error(error);
  status.textContent = 'The sample could not be worked out. Reload the page to try again.';
  target.replaceChildren();
}
