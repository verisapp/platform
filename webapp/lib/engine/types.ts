// Generated from src/types.ts by webapp/scripts/sync-engine.mjs. Do not edit.
// Shared types for the Veris Phase 0 evaluation engine.
// All money values are in the quote currency (USD-like stablecoins treated as USD).
// All times are Unix milliseconds, UTC.

export type Side = 'buy' | 'sell';

/** One trade row after parsing and validation. */
export interface Trade {
  tradeId: string;
  time: number;
  asset: string;
  side: Side;
  quantity: number;
  price: number;
  /** Fee in the quote currency. */
  fee: number;
  reason: string;
  /** 1-based line number in the uploaded CSV, for evidence links. */
  line: number;
}

export interface RiskRules {
  /** Largest allowed position value after a buy, as a share of account value before it (0.25 = 25%). */
  maxPositionPct: number;
  /** Largest allowed number of filled orders per UTC day. */
  maxTradesPerDay: number;
  /** Largest allowed fall in account value within one UTC day (0.05 = 5%). */
  maxDailyLossPct: number;
  /** Symbols the agent may buy. */
  allowedAssets: string[];
}

export interface RunConfig {
  agentName: string;
  agentVersion: string;
  startingBalance: number;
  /** ISO times with a time zone. */
  period: { start: string; end: string };
  rules: RiskRules;
  /** Assets for the equal-weight holding benchmark, declared before the test. */
  benchmarkAssets: string[];
  assumptions?: Partial<Assumptions>;
}

export interface Assumptions {
  /** Entry cost charged to the benchmark, as a share of the amount bought. */
  benchmarkEntryFeePct: number;
  /** A buy this many hours after a losing sell counts as a "buy after a loss". */
  lossFollowUpHours: number;
  /** How far a fill price may sit outside that hour's low-high range before it is flagged. */
  priceTolerancePct: number;
}

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  benchmarkEntryFeePct: 0.003,
  lossFollowUpHours: 2,
  priceTolerancePct: 0.02,
};

/** Hourly candles for one asset, sorted by start time. */
export interface PriceSeries {
  asset: string;
  /** Candle start times (ms). */
  time: number[];
  open: number[];
  high: number[];
  low: number[];
  close: number[];
}

export type PriceBook = Map<string, PriceSeries>;

export type ProblemKind = 'invalid' | 'duplicate' | 'impossible' | 'suspicious';

export interface RowProblem {
  line: number;
  tradeId: string;
  kind: ProblemKind;
  message: string;
}

export type BreachRule = 'position-size' | 'trades-per-day' | 'daily-loss' | 'buy-after-loss-limit' | 'asset-not-allowed';

export interface Breach {
  rule: BreachRule;
  /** UTC day (YYYY-MM-DD) the breach happened on. */
  day: string;
  /** Plain-language description with the numbers. */
  message: string;
  /** How far over the limit, in the rule's own unit (share or count). */
  overBy: number;
  tradeIds: string[];
}
