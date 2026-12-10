// Turning swap events into hourly candles. Pure functions with no Node or network code, shared by
// the local indexer (scripts/index-swaps.ts) and the hourly cloud indexer (prices-worker/), so both
// build candles the same way.
//
// How a price is taken: after every swap the pool emits its new price (sqrtPriceX96). That is the
// pool's own price, without the swap's fee and without the swap's own price impact. All tracked
// pools quote in USDG, a dollar stablecoin, which is counted as $1.
//   open  = pool price at the start of the hour (the previous swap's price)
//   high, low, close = from the prices after each swap in the hour
//   volume = USDG side of the hour's swaps
// Hours with no swaps get no candle; the engine carries the last close forward.

export const POOL_MANAGER = '0x8366a39cc670b4001a1121b8f6a443a643e40951'; // Uniswap v4 on Robinhood Chain
export const V3_SWAP = '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67';
export const V4_SWAP = '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f';
export const V4_INITIALIZE = '0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438';
export const HOUR = 3600;

export interface SwapLog { topics: string[]; data: string; blockNumber: string; blockTimestamp?: string; logIndex: string }

export interface PoolInfo {
  kind: 'v3' | 'v4';
  pool: string;
  /** Contract that emits the Swap events. */
  emitter: string;
  stockIsToken0: boolean;
  stockDecimals: number;
  quoteDecimals: number;
  hooks: string | null;
}

/** [open, high, low, close, volume] */
export type Candle = [number, number, number, number, number];

export interface CandleState {
  /** Pool price after the last swap read, carried into the next hour's open. */
  lastPrice: number | null;
  /** hour start (unix seconds, as a string key) -> candle */
  candles: Record<string, Candle>;
}

/** Topic filter for a pool's Swap events. */
export const swapTopics = (pool: PoolInfo): string[] => (pool.kind === 'v3' ? [V3_SWAP] : [V4_SWAP, pool.pool]);

/** Logs in chain order. */
export const sortLogs = <T extends SwapLog>(logs: T[]): T[] =>
  logs.sort((left, right) => Number(left.blockNumber) - Number(right.blockNumber) || Number(left.logIndex) - Number(right.logIndex));

/** Signed 256-bit word to bigint. */
function signed(word: string): bigint {
  const value = BigInt('0x' + word);
  return value >= 1n << 255n ? value - (1n << 256n) : value;
}

/** USD price of the stock and USDG volume from one Swap log (v3 and v4 share the first three words). */
export function swapPrice(log: SwapLog, pool: PoolInfo): { price: number; volume: number } {
  const words = log.data.slice(2).match(/.{64}/g)!;
  const amount0 = signed(words[0]);
  const amount1 = signed(words[1]);
  const sqrtPrice = Number(BigInt('0x' + words[2])) / 2 ** 96;
  const rawRatio = sqrtPrice * sqrtPrice; // token1 raw units per token0 raw unit
  const [decimals0, decimals1] = pool.stockIsToken0 ? [pool.stockDecimals, pool.quoteDecimals] : [pool.quoteDecimals, pool.stockDecimals];
  const token1PerToken0 = rawRatio * 10 ** (decimals0 - decimals1);
  const price = pool.stockIsToken0 ? token1PerToken0 : 1 / token1PerToken0;
  const quoteAmount = pool.stockIsToken0 ? amount1 : amount0;
  const volume = Math.abs(Number(quoteAmount)) / 10 ** pool.quoteDecimals;
  return { price, volume };
}

/** Adds one swap (time in unix seconds) to its hour's candle. */
export function addSwap(state: CandleState, swap: { time: number; price: number; volume: number }) {
  if (!Number.isFinite(swap.price) || swap.price <= 0) return;
  const hour = String(Math.floor(swap.time / HOUR) * HOUR);
  const candle = state.candles[hour];
  if (!candle) {
    const open = state.lastPrice ?? swap.price;
    state.candles[hour] = [open, Math.max(open, swap.price), Math.min(open, swap.price), swap.price, swap.volume];
  } else {
    candle[1] = Math.max(candle[1], swap.price);
    candle[2] = Math.min(candle[2], swap.price);
    candle[3] = swap.price;
    candle[4] += swap.volume;
  }
  state.lastPrice = swap.price;
}

/** A candle as a price-file row: [hour start s, open, high, low, close, volume], 10 significant digits. */
export const candleRow = (hour: string | number, candle: Candle): number[] =>
  [Number(hour), ...candle.map((value) => Number(value.toPrecision(10)))];
