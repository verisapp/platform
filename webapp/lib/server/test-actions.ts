'use server';

// Server actions behind the New test form and the Delete button on a test. The form's own checks
// are a convenience; everything is checked again here, and the engine runs here, so the numbers
// in a report always come from the server.

import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { coachRun } from '@/lib/server/coaching';
import { agentHref } from '@/lib/app-paths';
import { databasePrices, readAsset } from '@/lib/server/prices';
import { currentSession } from '@/lib/server/session';
import { deleteTest, MAX_FILE_BYTES, parseTestConfig, runAndSaveTest } from '@/lib/server/tests';

export type StartTestState = { error: string };

const SESSION_ENDED = 'Your session has ended. Log in again, then run the test.';
const SAMPLE_PATH = '/data/sample/sample-trades.csv';
const SAMPLE_NAME = 'sample-trades.csv (invented)';

export async function startTest(_previous: StartTestState, formData: FormData): Promise<StartTestState> {
  const session = await currentSession();
  if (!session) return { error: SESSION_ENDED };

  const prices = databasePrices();
  let config;
  try {
    config = parseTestConfig(JSON.parse(String(formData.get('config') ?? '{}')), new Set(await prices.available()));
  } catch {
    config = 'The settings could not be read. Reload the page and try again.';
  }
  if (typeof config === 'string') return { error: config };

  // The invented sample is read from the app's own copy, so a "sample" label can't be put on
  // someone's real file (sample reports are labelled as invented everywhere).
  let file: { name: string; bytes: Uint8Array<ArrayBuffer>; source: 'upload' | 'sample' };
  if (formData.get('source') === 'sample') {
    const bytes = new Uint8Array(await (await readAsset(SAMPLE_PATH)).arrayBuffer());
    file = { name: SAMPLE_NAME, bytes, source: 'sample' };
  } else {
    const upload = formData.get('file');
    if (!(upload instanceof File) || upload.size === 0) return { error: 'Add a trade file first.' };
    if (upload.size > MAX_FILE_BYTES) return { error: 'This file is larger than 5 MB. Split it by period and test each part.' };
    file = { name: upload.name || 'trades.csv', bytes: new Uint8Array(await upload.arrayBuffer()), source: 'upload' };
  }

  let result;
  try {
    result = await runAndSaveTest(session.userId, { versionId: String(formData.get('versionId') ?? ''), config, file, coaching: formData.get('coaching') === 'on' }, prices);
  } catch (error) {
    console.error(error);
    return { error: 'The test could not be saved right now. Nothing was stored; please try again in a moment.' };
  }
  if (!result.ok) return { error: result.error };
  // Coaching runs after the response, so the report opens at once and its panel fills in.
  const coach = result.coach;
  if (coach) {
    const assets = [...new Set([...config.rules.allowedAssets, ...config.benchmarkAssets, ...coach.run.result.tradeLog.map((entry) => entry.trade.asset)])];
    after(() => coachRun(session.userId, coach.runId, coach.run.result, coach.agentLabel, assets));
  }
  redirect(`/app/test?id=${encodeURIComponent(result.testId)}`);
}

/** Deletes a test, then goes back to its agent (or the tests list). */
export async function removeTest(formData: FormData): Promise<void> {
  const session = await currentSession();
  if (!session) redirect('/app/tests');
  const testId = String(formData.get('testId') ?? '');
  const agentId = String(formData.get('agentId') ?? '');
  await deleteTest(session.userId, testId);
  redirect(agentId ? `${agentHref(agentId)}&deleted=1` : '/app/tests');
}
