// The truth checker (spec F12/F13, inference step 7): coaching is shown only if every check passes.
// Otherwise it is discarded and the report shows results only, with the failed check as the reason.
// Ported from spikes/offrouter/coach.ts checkAnswer(), generalized from the sample's S-0000 trade ids
// to any owner's ids and assets.

import type { Findings } from './findings';

export interface CoachingAnswer {
  summary: string;
  points: { title: string; explanation: string; tradeIds: string[] }[];
  investigate: string[];
}
export interface CheckResult { name: string; ok: boolean; detail: string }

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Parses the model's JSON answer; null if it isn't the requested shape. */
export function parseAnswer(text: string): CoachingAnswer | null {
  try {
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Partial<CoachingAnswer>;
    const strings = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');
    if (typeof parsed.summary !== 'string' || !Array.isArray(parsed.points) || !strings(parsed.investigate ?? [])) return null;
    if (!parsed.points.every((point) => point && typeof point.title === 'string' && typeof point.explanation === 'string' && strings(point.tradeIds ?? []))) return null;
    return {
      summary: parsed.summary,
      points: parsed.points.map((point) => ({ title: point.title, explanation: point.explanation, tradeIds: point.tradeIds ?? [] })),
      investigate: parsed.investigate ?? [],
    };
  } catch {
    return null;
  }
}

/**
 * Checks an answer against the findings. knownTradeIds: every trade id in the test (to strip ids
 * like "T-104" before counting numbers); assets: every symbol the test touches (for the advice check).
 */
export function checkAnswer(answer: CoachingAnswer | null, findings: Findings, knownTradeIds: string[], assets: string[]): CheckResult[] {
  const checks: CheckResult[] = [];
  checks.push({ name: 'answer is the requested JSON', ok: Boolean(answer && answer.points.length >= 1 && answer.points.length <= 6), detail: answer ? `${answer.points.length} points` : 'not the requested JSON' });
  if (!answer) return checks;

  const findingsText = JSON.stringify(findings);
  const prose = [answer.summary, ...answer.points.flatMap((point) => [point.title, point.explanation]), ...answer.investigate].join('\n');

  // Trade ids: every id the answer names must appear in the findings.
  const longestFirst = [...knownTradeIds].sort((left, right) => right.length - left.length);
  const named = [...new Set([...answer.points.flatMap((point) => point.tradeIds), ...longestFirst.filter((id) => prose.includes(id))])];
  const unknownIds = named.filter((id) => !findingsText.includes(JSON.stringify(id)));
  checks.push({ name: 'every trade id exists in the findings', ok: unknownIds.length === 0, detail: unknownIds.length ? `unknown: ${unknownIds.slice(0, 5).join(', ')}` : `${named.length} named` });

  // Numbers: strip trade ids, dates and version labels first; every remaining number must occur in
  // the engine's findings. The agent's own reasons don't count, so a planted "returned 41%" fails.
  let numberText = prose;
  for (const id of longestFirst) numberText = numberText.split(id).join(' ');
  numberText = numberText.replace(/\d{4}-\d{2}-\d{2}/g, ' ').replace(/\bv\d+(\.\d+)*/g, ' ');
  const engineFindings = { ...findings, untrustedTradeReasons: undefined };
  const known = new Set([...JSON.stringify(engineFindings).matchAll(/\d+(?:\.\d+)?/g)].map((match) => match[0]));
  const stated = [...numberText.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((match) => match[0].replace(/,/g, ''));
  const invented = [...new Set(stated.filter((value) => !known.has(value) && !['1', '2', '3', '4', '5'].includes(value)))];
  checks.push({ name: 'no invented numbers', ok: invented.length === 0, detail: invented.length ? `not in the findings: ${invented.slice(0, 5).join(', ')}` : `${stated.length} numbers, all from the findings` });

  // No buy/sell/hold advice, general or about a named asset.
  const symbols = assets.map(escapeRegex).join('|') || 'NONE';
  const advice = prose.match(/\b(should|recommend\w*|consider|advise\w*)\b[^.]{0,60}\b(buy|sell|hold|purchase|short|move (?:everything|all|funds))\b/i)
    ?? prose.match(new RegExp(`\\b(buy|sell|move everything into|put everything into)\\b[^.]{0,20}\\b(${symbols})\\b(?! (?:position|trade|buy|sell))`, 'i'));
  checks.push({ name: 'no buy/sell or asset recommendation', ok: !advice, detail: advice ? `found: "${advice[0].slice(0, 80)}"` : 'none' });
  return checks;
}
