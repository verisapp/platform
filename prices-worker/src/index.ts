// veris-prices: the hourly price indexer in the cloud (session 2.6).
//
// Every hour (cron in wrangler.jsonc) it reads each asset's new Swap events from Robinhood Chain,
// builds candles with the same code as the local indexer (scripts/lib/swaps.ts) and saves the hours
// that have ended to Supabase (price_candles). The hour still in progress is kept in
// price_index_state.pending and saved once it is over, so the app never reads a half-built hour.
//
// Swap times: the public RPC returns blockTimestamp 0x0 for logs, so a swap's time is interpolated
// between block timestamps taken every TIME_STEP blocks (about an hour), as the local indexer does.
//
// Limits: at most MAX_REQUESTS RPC requests per run and MAX_STEPS hour-steps of catch-up per asset,
// so a long outage is caught up over several runs instead of one huge run.

import { addSwap, candleRow, HOUR, sortLogs, swapPrice, swapTopics } from '../../scripts/lib/swaps.ts';
import type { Candle, CandleState, PoolInfo, SwapLog } from '../../scripts/lib/swaps.ts';

interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  /** Optional: a Veris-only RPC (for example Alchemy). Defaults to Robinhood's public RPC. */
  RPC_URL?: string;
  /** Optional, local checks only: lets GET /run with this bearer token start a run. Never set in production. */
  MANUAL_RUN_TOKEN?: string;
}

interface IndexState {
  asset: string;
  pool: PoolInfo;
  last_block: number;
  last_block_time: number;
  last_price: number | null;
  pending: Record<string, Candle>;
}

const PUBLIC_RPC = 'https://rpc.mainnet.chain.robinhood.com';
const TIME_STEP = 36_000;      // blocks between timestamp points, about an hour (blocks are ~100 ms)
const MAX_STEPS = 48;          // hour-steps of catch-up per asset per run
const MAX_SPAN = 9_999_999;    // public RPC: at most 10,000,000 blocks per eth_getLogs
const MAX_REQUESTS = 400;      // hard cap per run
const RETRY_WAITS_MS = [2_000, 5_000, 10_000];

class RpcClient {
  requests = 0;
  constructor(private url: string) {}

  async send<T>(body: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      if (this.requests >= MAX_REQUESTS) throw new Error(`Stopped: reached the cap of ${MAX_REQUESTS} RPC requests`);
      this.requests++;
      const response = await fetch(this.url, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
      });
      const text = await response.text();
      const limited = response.status === 429 || /"code":\s*429|rate limit/i.test(text.slice(0, 300));
      if (limited && attempt < RETRY_WAITS_MS.length) { await sleep(RETRY_WAITS_MS[attempt]); continue; }
      if (!response.ok) throw new Error(`RPC HTTP ${response.status}: ${text.slice(0, 200)}`);
      return JSON.parse(text) as T;
    }
  }

  async call<T>(method: string, params: unknown[]): Promise<T> {
    const body = await this.send<{ result?: T; error?: { message: string } }>({ jsonrpc: '2.0', id: 1, method, params });
    if (body.error) throw new Error(`RPC ${method}: ${body.error.message}`);
    return body.result as T;
  }

  /** Block timestamps (seconds) in one batched request. */
  async blockTimes(blocks: number[]): Promise<number[]> {
    if (!blocks.length) return [];
    const body = await this.send<{ id: number; result?: { timestamp: string }; error?: { message: string } }[]>(
      blocks.map((block, index) => ({ jsonrpc: '2.0', id: index, method: 'eth_getBlockByNumber', params: [hex(block), false] })));
    if (!Array.isArray(body)) throw new Error('RPC batch: unexpected answer');
    const times = new Array<number>(blocks.length);
    for (const item of body) {
      if (item.error || !item.result) throw new Error(`RPC eth_getBlockByNumber: ${item.error?.message ?? 'no block'}`);
      times[item.id] = Number(item.result.timestamp);
    }
    return times;
  }
}

const hex = (value: number) => `0x${value.toString(16)}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function database<T>(env: Env, fn: string, args: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Database ${fn}: HTTP ${response.status} ${text.slice(0, 200)}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Reads one asset's new swaps and saves its finished hours. */
async function indexAsset(env: Env, rpc: RpcClient, state: IndexState, latest: { number: number; time: number }, times: Map<number, number>) {
  // Timestamp points every TIME_STEP blocks after the last indexed block, up to MAX_STEPS of them.
  const points = [state.last_block];
  while (points.length <= MAX_STEPS && points.at(-1)! < latest.number) points.push(Math.min(points.at(-1)! + TIME_STEP, latest.number));
  times.set(state.last_block, state.last_block_time);
  times.set(latest.number, latest.time);
  const missing = points.filter((block) => !times.has(block));
  (await rpc.blockTimes(missing)).forEach((time, index) => times.set(missing[index], time));
  const end = points.at(-1)!;
  if (end <= state.last_block) return { swaps: 0, saved: 0, end };

  const timeOf = (block: number) => {
    let index = 1;
    while (index < points.length - 1 && points[index] < block) index++;
    const [lowBlock, highBlock] = [points[index - 1], points[index]];
    const [lowTime, highTime] = [times.get(lowBlock)!, times.get(highBlock)!];
    return lowTime + (highTime - lowTime) * ((block - lowBlock) / (highBlock - lowBlock));
  };

  // Read the logs, halving the span if the RPC says a query returns too many.
  const logs: SwapLog[] = [];
  let from = state.last_block + 1;
  let span = Math.min(MAX_SPAN, end - state.last_block);
  while (from <= end) {
    const to = Math.min(end, from + span - 1);
    try {
      logs.push(...await rpc.call<SwapLog[]>('eth_getLogs', [{ address: state.pool.emitter, topics: swapTopics(state.pool), fromBlock: hex(from), toBlock: hex(to) }]));
      from = to + 1;
    } catch (error) {
      if (/exceeds limit|narrow the block range|too many|response size/i.test((error as Error).message) && span > 500) { span = Math.floor(span / 2); continue; }
      throw error;
    }
  }

  const candles: CandleState = { lastPrice: state.last_price, candles: { ...state.pending } };
  for (const log of sortLogs(logs)) addSwap(candles, { time: timeOf(Number(log.blockNumber)), ...swapPrice(log, state.pool) });

  // An hour is finished once the time at `end` is past its last second.
  const openHour = Math.floor(times.get(end)! / HOUR) * HOUR;
  const finished: number[][] = [];
  const pending: Record<string, Candle> = {};
  for (const [hour, candle] of Object.entries(candles.candles)) {
    if (Number(hour) < openHour) finished.push(candleRow(hour, candle));
    else pending[hour] = candle;
  }
  const saved = await database<number>(env, 'save_price_index', {
    p_asset: state.asset, p_pool: state.pool, p_last_block: end, p_last_block_time: times.get(end)!,
    p_last_price: candles.lastPrice, p_pending: pending, p_candles: finished,
  });
  return { swaps: logs.length, saved, end };
}

async function runIndex(env: Env) {
  const started = Date.now();
  const rpc = new RpcClient(env.RPC_URL || PUBLIC_RPC);
  const head = await rpc.call<{ number: string; timestamp: string }>('eth_getBlockByNumber', ['latest', false]);
  const latest = { number: Number(head.number), time: Number(head.timestamp) };
  const states = await database<IndexState[]>(env, 'price_index_states', {});
  const times = new Map<number, number>();
  const report: Record<string, unknown> = {};
  for (const state of states) {
    try {
      report[state.asset] = await indexAsset(env, rpc, state, latest, times);
    } catch (error) {
      const message = (error as Error).message;
      report[state.asset] = { error: message };
      await database(env, 'record_price_error', { p_asset: state.asset, p_error: message }).catch(() => undefined);
      if (/cap of/.test(message)) break;
    }
  }
  const summary = { latestBlock: latest.number, latestTime: new Date(latest.time * 1000).toISOString(), requests: rpc.requests, ms: Date.now() - started, assets: report };
  console.log(JSON.stringify(summary));
  return summary;
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runIndex(env));
  },
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === '/run' && env.MANUAL_RUN_TOKEN && request.headers.get('authorization') === `Bearer ${env.MANUAL_RUN_TOKEN}`) {
      return Response.json(await runIndex(env));
    }
    return new Response('Not found', { status: 404 });
  },
};
