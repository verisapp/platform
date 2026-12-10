// One-time (and repeatable) copy of the local price data into the database, so the hourly cloud
// indexer (prices-worker/) carries on from where the local indexer (scripts/index-swaps.ts) stopped.
//
// Usage: VERIS_DOH=1 node scripts/backfill-prices.ts [--assets NVDA,META]
//
// Per asset: finished hours come from data/prices/<SYMBOL>.json exactly as written (so test hashes
// match the price files); the hour the local run stopped in goes to price_index_state.pending, unrounded,
// for the cloud indexer to finish. Progress (last block, its time, last price) comes from
// data/chain/<SYMBOL>.json. The database refuses to move an asset backwards, so re-running after
// the cloud indexer has moved on fails for that asset instead of undoing its work.
// Reads SUPABASE_URL and SUPABASE_SECRET_KEY from webapp/.dev.vars; prints neither.

import { readdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { rpcBatch, toHex, usage } from './lib/rpc.ts';
import { candleRow, HOUR } from './lib/swaps.ts';
import type { Candle, PoolInfo } from './lib/swaps.ts';

const { values } = parseArgs({ options: { assets: { type: 'string' } } });
const wanted = values.assets ? new Set(values.assets.split(',').map((item) => item.trim().toUpperCase())) : null;
usage.cap = 5;

const vars = Object.fromEntries(readFileSync('webapp/.dev.vars', 'utf8').split(/\r?\n/)
  .filter((line) => /^[A-Z_]+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
if (!vars.SUPABASE_URL || !vars.SUPABASE_SECRET_KEY) throw new Error('webapp/.dev.vars needs SUPABASE_URL and SUPABASE_SECRET_KEY');

async function database<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${vars.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: vars.SUPABASE_SECRET_KEY, authorization: `Bearer ${vars.SUPABASE_SECRET_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${fn}: HTTP ${response.status} ${text.slice(0, 300)}`);
  return JSON.parse(text) as T;
}

interface ChainState { asset: string; pool: PoolInfo; lastBlock: number; lastPrice: number | null; candles: Record<string, Candle> }

const symbols = readdirSync('data/chain').filter((file) => file.endsWith('.json') && file !== 'block-times.json')
  .map((file) => file.replace('.json', '')).filter((symbol) => !wanted || wanted.has(symbol)).sort();
const states = symbols.map((symbol) => JSON.parse(readFileSync(`data/chain/${symbol}.json`, 'utf8')) as ChainState);

// Timestamps of every distinct last block, in one batched request.
const blocks = [...new Set(states.map((state) => state.lastBlock))];
const blockTimes = await rpcBatch<{ timestamp: string }>(blocks.map((block) => ({ method: 'eth_getBlockByNumber', params: [toHex(block), false] })));
const timeOf = new Map(blocks.map((block, index) => [block, Number(blockTimes[index].timestamp)]));

for (const state of states) {
  const lastBlockTime = timeOf.get(state.lastBlock)!;
  const openHour = Math.floor(lastBlockTime / HOUR) * HOUR;
  const fileRows = (JSON.parse(readFileSync(`data/prices/${state.asset}.json`, 'utf8')) as { rows: number[][] }).rows;
  const finished = fileRows.filter((row) => row[0] < openHour);
  const pending = Object.fromEntries(Object.entries(state.candles).filter(([hour]) => Number(hour) >= openHour));
  // The price file must be exactly the rounded chain candles, or the two sources disagree.
  const fromChain = Object.entries(state.candles).filter(([hour]) => Number(hour) < openHour)
    .map(([hour, candle]) => candleRow(hour, candle)).sort((left, right) => left[0] - right[0]);
  if (JSON.stringify(fromChain) !== JSON.stringify(finished)) throw new Error(`${state.asset}: price file and chain state differ; re-run index-swaps first`);

  const saved = await database<number>('save_price_index', {
    p_asset: state.asset, p_pool: state.pool, p_last_block: state.lastBlock, p_last_block_time: lastBlockTime,
    p_last_price: state.lastPrice, p_pending: pending, p_candles: finished,
  });
  // Read back and compare with the file, as the app will read it.
  const back = await database<number[][]>('price_rows', { p_asset: state.asset });
  const same = JSON.stringify(back) === JSON.stringify(finished);
  console.log(`${state.asset}: ${saved} finished hours saved, ${Object.keys(pending).length} pending, block ${state.lastBlock} (${new Date(lastBlockTime * 1000).toISOString()}), read back ${same ? 'identical' : 'DIFFERENT'}`);
  if (!same) process.exitCode = 1;
}
console.log(`RPC requests: ${usage.requests}`);
