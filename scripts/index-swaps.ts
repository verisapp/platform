// Builds hourly price candles for Robinhood Chain stock tokens from on-chain swap events,
// so Veris owns its price data instead of storing a third party's.
//
// Usage: VERIS_DOH=1 node scripts/index-swaps.ts --from 2026-10-10T00:00:00Z [--assets NVDA,META] [--cap 3000]
//
// How a price and a candle are made: see scripts/lib/swaps.ts (shared with prices-worker/).
//
// Resumable: progress per asset is kept in data/chain/<SYMBOL>.json (last block read + candles).
// Limits: a hard cap on RPC requests per run; queries are split so each returns under 10,000 logs
// and spans at most 10,000,000 blocks (the public RPC's limits, measured 2026-12-08).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { blockAtTime, blockNumber, call, getLogs, rpcBatch, RpcError, toHex, usage } from './lib/rpc.ts';
import type { Log } from './lib/rpc.ts';
import { addSwap, candleRow, POOL_MANAGER, sortLogs, swapPrice, swapTopics, V4_INITIALIZE } from './lib/swaps.ts';
import type { Candle, CandleState, PoolInfo } from './lib/swaps.ts';

const MAX_SPAN = 9_999_999;
const START_SPAN = 200_000;
const PAUSE_MS = 250;
// Block-time table: one timestamp every TIME_STEP blocks, interpolated in between. Swap logs from
// wide queries come back with blockTimestamp 0x0, so times come from this table instead.
const TIME_STEP = 36_000; // about an hour; block times are steady (100-108 ms), so interpolation is within ~20 s (measured 2026-12-08)
const TIME_BATCH = 50; // larger batches are rate limited by the public RPC

interface AssetEntry { symbol: string; address: string; pricePool: string; verifiedOfficial: boolean }
interface ChainState extends CandleState {
  asset: string;
  pool: PoolInfo;
  fromTime: number;
  lastBlock: number;
  candles: Record<string, Candle>;
}

const { values } = parseArgs({
  options: { from: { type: 'string' }, assets: { type: 'string' }, cap: { type: 'string' } },
});
if (!values.from) {
  console.error('Usage: node scripts/index-swaps.ts --from <ISO time> [--assets NVDA,META] [--cap 3000]');
  process.exit(1);
}
usage.cap = Number(values.cap ?? 3000);
const fromTime = Date.parse(values.from);

const list = JSON.parse(readFileSync('data/assets.json', 'utf8')) as { quoteToken: { address: string }; assets: AssetEntry[] };
const QUOTE = list.quoteToken.address.toLowerCase();
const wanted = values.assets ? new Set(values.assets.split(',').map((item) => item.trim().toUpperCase())) : null;
const assets = list.assets.filter((asset) => !wanted || wanted.has(asset.symbol));

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
const address = (word: string) => '0x' + word.slice(-40).toLowerCase();
const decimals = async (token: string) => Number(await call(token, '0x313ce567'));

async function poolInfo(asset: AssetEntry): Promise<PoolInfo> {
  const stock = asset.address.toLowerCase();
  let token0: string;
  let token1: string;
  let kind: 'v3' | 'v4';
  let hooks: string | null = null;
  if (asset.pricePool.length === 42) {
    kind = 'v3';
    token0 = address(await call(asset.pricePool, '0x0dfe1681'));
    token1 = address(await call(asset.pricePool, '0xd21220a7'));
  } else {
    kind = 'v4';
    // The pool's Initialize event names its two currencies and its hook.
    const latest = await blockNumber();
    let found: Log | undefined;
    for (let to = latest; to > 0 && !found; to -= MAX_SPAN + 1) {
      const logs = await getLogs({ address: POOL_MANAGER, topics: [V4_INITIALIZE, asset.pricePool], fromBlock: Math.max(0, to - MAX_SPAN), toBlock: to });
      found = logs[0];
    }
    if (!found) throw new Error(`${asset.symbol}: no Initialize event for v4 pool ${asset.pricePool}`);
    token0 = address(found.topics[2]);
    token1 = address(found.topics[3]);
    const hookWord = found.data.slice(2 + 64 * 2, 2 + 64 * 3);
    hooks = /^0+$/.test(hookWord) ? null : address(hookWord);
  }
  const pair = [token0, token1];
  if (!pair.includes(stock) || !pair.includes(QUOTE)) {
    throw new Error(`${asset.symbol}: pool ${asset.pricePool} pairs ${token0}/${token1}, not ${stock}/USDG`);
  }
  return {
    kind,
    pool: asset.pricePool,
    emitter: kind === 'v3' ? asset.pricePool : POOL_MANAGER,
    stockIsToken0: token0 === stock,
    stockDecimals: await decimals(stock),
    quoteDecimals: await decimals(QUOTE),
    hooks,
  };
}

interface TimeTable { step: number; startBlock: number; times: number[] }
let timeTable: TimeTable;

async function buildTimeTable(startBlock: number, latest: number) {
  const path = 'data/chain/block-times.json';
  const first = Math.floor(startBlock / TIME_STEP) * TIME_STEP;
  timeTable = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as TimeTable : { step: TIME_STEP, startBlock: first, times: [] };
  // timeOf() interpolates with TIME_STEP, so a table saved with another step would give wrong swap times.
  if (timeTable.step !== TIME_STEP) {
    console.log(`Saved block-time table uses step ${timeTable.step}, not ${TIME_STEP}; rebuilding it`);
    timeTable = { step: TIME_STEP, startBlock: first, times: [] };
  }
  if (timeTable.startBlock > first) throw new Error('Saved block-time table starts later than --from; delete data/chain/block-times.json');
  const needed = Math.ceil((latest - timeTable.startBlock) / TIME_STEP) + 1;
  while (timeTable.times.length < needed) {
    const blocks: number[] = [];
    for (let index = timeTable.times.length; index < needed && blocks.length < TIME_BATCH; index++) {
      blocks.push(Math.min(latest, timeTable.startBlock + index * TIME_STEP));
    }
    try {
      const results = await rpcBatch<{ timestamp: string }>(blocks.map((block) => ({ method: 'eth_getBlockByNumber', params: [toHex(block), false] })));
      timeTable.times.push(...results.map((block) => Number(block.timestamp)));
    } catch (error) {
      if (error instanceof RpcError && error.code === 429) { await new Promise((resolve) => setTimeout(resolve, 15_000)); continue; }
      throw error;
    }
    if (timeTable.times.length % 1000 < TIME_BATCH) writeFileSync(path, JSON.stringify(timeTable) + '\n');
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  // The last entry may be a partial step (the latest block); drop it next run so it is refetched.
  writeFileSync(path, JSON.stringify({ ...timeTable, times: timeTable.times.slice(0, Math.floor((latest - timeTable.startBlock) / TIME_STEP) + 1) }) + '\n');
  console.log(`Block-time table: ${timeTable.times.length} points`);
}

/** Unix seconds for a block, interpolated from the table. */
function timeOf(block: number): number {
  const offset = (block - timeTable.startBlock) / TIME_STEP;
  const low = Math.floor(offset);
  const high = Math.min(low + 1, timeTable.times.length - 1);
  if (low < 0 || low >= timeTable.times.length) throw new Error(`Block ${block} is outside the block-time table`);
  if (high === low) return timeTable.times[low];
  // The final point may be the latest block rather than a full step.
  const highBlock = Math.min(timeTable.startBlock + high * TIME_STEP, latestBlock);
  const lowBlock = timeTable.startBlock + low * TIME_STEP;
  const share = (block - lowBlock) / (highBlock - lowBlock);
  return timeTable.times[low] + (timeTable.times[high] - timeTable.times[low]) * share;
}

async function indexAsset(asset: AssetEntry, latest: number, startBlock: number) {
  const path = `data/chain/${asset.symbol}.json`;
  let state: ChainState;
  if (existsSync(path)) {
    state = JSON.parse(readFileSync(path, 'utf8')) as ChainState;
    if (state.fromTime > fromTime) throw new Error(`${asset.symbol}: saved data starts later than --from; delete ${path} to rebuild`);
  } else {
    state = { asset: asset.symbol, pool: await poolInfo(asset), fromTime, lastBlock: startBlock - 1, lastPrice: null, candles: {} };
  }
  const pool = state.pool;
  const topics = swapTopics(pool);
  let span = START_SPAN;
  let swaps = 0;
  const save = () => writeFileSync(path, JSON.stringify(state) + '\n');

  while (state.lastBlock < latest) {
    const fromBlock = state.lastBlock + 1;
    const toBlock = Math.min(latest, fromBlock + span - 1);
    let logs: Log[];
    try {
      logs = await getLogs({ address: pool.emitter, topics, fromBlock, toBlock });
    } catch (error) {
      const message = (error as Error).message;
      if (/exceeds limit|narrow the block range|too many/i.test(message) && span > 1000) {
        span = Math.floor(span / 2);
        continue;
      }
      if (error instanceof RpcError && error.code === 429) {
        console.log('Rate limited; waiting 30 s');
        await new Promise((resolve) => setTimeout(resolve, 30_000));
        continue;
      }
      save();
      throw error;
    }
    for (const log of sortLogs(logs)) {
      const stamp = Number(log.blockTimestamp ?? 0);
      addSwap(state, { time: stamp > 0 ? stamp : timeOf(Number(log.blockNumber)), ...swapPrice(log, pool) });
    }
    swaps += logs.length;
    state.lastBlock = toBlock;
    // Aim for about 5,000 logs a query.
    if (logs.length < 2500) span = Math.min(MAX_SPAN, Math.floor(span * 1.8));
    else if (logs.length > 7500) span = Math.max(1000, Math.floor(span * 0.6));
    save();
    await pause();
  }
  return { swaps, hours: Object.keys(state.candles).length, hooks: pool.hooks };
}

/** Writes the engine's price file (same shape as before: [time s, open, high, low, close, volume]). */
function writePriceFile(symbol: string) {
  const state = JSON.parse(readFileSync(`data/chain/${symbol}.json`, 'utf8')) as ChainState;
  const rows = Object.entries(state.candles)
    .map(([hour, candle]) => candleRow(hour, candle))
    .sort((left, right) => left[0] - right[0]);
  writeFileSync(`data/prices/${symbol}.json`, JSON.stringify({
    asset: symbol,
    pool: state.pool.pool,
    source: `Robinhood Chain ${state.pool.kind} swap events, pool price after each swap, hourly, USDG as USD`,
    fetchedAt: new Date().toISOString(),
    rows,
  }) + '\n');
  return rows.length;
}

mkdirSync('data/chain', { recursive: true });
const latest = await blockNumber();
const latestBlock = latest;
const startBlock = await blockAtTime(fromTime, 1, latest);
console.log(`Blocks ${startBlock} to ${latest} (${values.from} to now)`);
await buildTimeTable(startBlock, latest);

for (const asset of assets) {
  const started = Date.now();
  try {
    const result = await indexAsset(asset, latest, startBlock);
    const rows = writePriceFile(asset.symbol);
    console.log(`${asset.symbol}: ${result.swaps} swaps read, ${rows} hourly candles${result.hooks ? `, hook ${result.hooks}` : ''} (${((Date.now() - started) / 1000).toFixed(0)} s, ${usage.requests} requests so far)`);
  } catch (error) {
    console.error(`${asset.symbol}: stopped: ${(error as Error).message}`);
    if (/cap of/.test((error as Error).message)) break;
  }
}
console.log(`Requests used: ${usage.requests}/${usage.cap}`);
