// Seal verification: matches trades to hourly records that a source sealed on chain and that Veris
// checked itself (for Tauro: spikes/tauro-seal/seal-check.ts). It never changes a number; it only says
// which trades are confirmed, so the report can show "verified where sealed" instead of "upload".

import type { Trade } from './types.ts';

export type HourStatus = 'verified' | 'not sealed' | 'mismatch' | 'no proof';
export type TradeSealStatus = HourStatus | 'not checked';

/** The file a seal check writes. Hours are unix seconds at the start of a UTC hour. */
export interface SealVerification {
  /** Who sealed the records, in words, e.g. "Tauro SealRegistry". */
  source: string;
  chainId: number;
  registry: string;
  /** Subject the records belong to (the source's agent id). */
  subject: string;
  hours: Record<string, HourStatus>;
}

export interface VerificationSummary {
  source: string;
  chainId: number;
  registry: string;
  subject: string;
  byTrade: Map<string, TradeSealStatus>;
  verified: number;
  notSealed: number;
  mismatch: number;
  notChecked: number;
  total: number;
}

const HOUR_SECONDS = 3600;
const STATUSES: readonly HourStatus[] = ['verified', 'not sealed', 'mismatch', 'no proof'];

/** Checks the shape of a verification file, so a bad file fails loudly instead of marking trades. */
export function parseVerification(value: unknown): SealVerification {
  const file = value as Partial<SealVerification>;
  if (!file || typeof file.source !== 'string' || typeof file.registry !== 'string' || typeof file.subject !== 'string'
    || !Number.isInteger(file.chainId) || typeof file.hours !== 'object' || file.hours === null) {
    throw new Error('Verification file needs source, chainId, registry, subject and hours');
  }
  for (const [hour, status] of Object.entries(file.hours)) {
    if (!/^\d+$/.test(hour) || Number(hour) % HOUR_SECONDS !== 0) throw new Error(`Verification hour ${hour} is not a whole UTC hour in unix seconds`);
    if (!STATUSES.includes(status)) throw new Error(`Verification hour ${hour} has unknown status "${status}"`);
  }
  return file as SealVerification;
}

/** A trade is covered by the sealed record of the UTC hour it filled in. */
export function summarizeVerification(verification: SealVerification, trades: readonly Trade[]): VerificationSummary {
  const byTrade = new Map<string, TradeSealStatus>();
  for (const trade of trades) {
    const hour = Math.floor(trade.time / 1000 / HOUR_SECONDS) * HOUR_SECONDS;
    byTrade.set(trade.tradeId, verification.hours[String(hour)] ?? 'not checked');
  }
  const count = (wanted: (status: TradeSealStatus) => boolean) => [...byTrade.values()].filter(wanted).length;
  return {
    source: verification.source,
    chainId: verification.chainId,
    registry: verification.registry,
    subject: verification.subject,
    byTrade,
    verified: count((status) => status === 'verified'),
    // A missing proof leaves the trade as supplied, the same as an unsealed hour.
    notSealed: count((status) => status === 'not sealed' || status === 'no proof'),
    mismatch: count((status) => status === 'mismatch'),
    notChecked: count((status) => status === 'not checked'),
    total: trades.length,
  };
}
