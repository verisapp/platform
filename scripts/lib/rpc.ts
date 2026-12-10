// Minimal JSON-RPC client for Robinhood Chain, used by local scripts only.
//
// RPC: VERIS_RPC_URL from the environment if set (for example a Veris-only Alchemy app),
// otherwise Robinhood's free public RPC. Never reuse another project's key.
//
// DNS: the developer's ISP answers DNS for *.robinhood.com with a block page (seen 2026-10-24 and
// 2026-11-16). With VERIS_DOH=1 the host name is resolved over DNS-over-HTTPS (Cloudflare) and
// the connection goes to the real address; TLS and the Host header still use the real name.

import https from 'node:https';
import type { LookupFunction } from 'node:net';

export const PUBLIC_RPC = 'https://rpc.mainnet.chain.robinhood.com';
const RPC_URL = process.env.VERIS_RPC_URL || PUBLIC_RPC;
const USE_DOH = process.env.VERIS_DOH === '1';
const TIMEOUT_MS = 60_000;

const dnsCache = new Map<string, string>();

async function resolveOverHttps(host: string): Promise<string> {
  const cached = dnsCache.get(host);
  if (cached) return cached;
  const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, {
    headers: { accept: 'application/dns-json' },
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json() as { Answer?: { type: number; data: string }[] };
  const record = body.Answer?.find((answer) => answer.type === 1);
  if (!record) throw new Error(`DoH: no address for ${host}`);
  dnsCache.set(host, record.data);
  return record.data;
}

const RETRY_WAITS_MS = [5_000, 10_000, 20_000, 40_000, 60_000];

/** Sends a request, waiting and retrying when the RPC answers 429 (rate limited). */
async function postWithRetry(body: string): Promise<{ status: number; text: string }> {
  for (let attempt = 0; ; attempt++) {
    const answer = await post(body);
    const limited = answer.status === 429 || /"code":\s*429|rate limit/i.test(answer.text.slice(0, 300));
    if (!limited || attempt >= RETRY_WAITS_MS.length) return answer;
    await new Promise((resolve) => setTimeout(resolve, RETRY_WAITS_MS[attempt]));
  }
}

async function post(body: string): Promise<{ status: number; text: string }> {
  if (!USE_DOH) {
    const response = await fetch(RPC_URL, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: response.status, text: await response.text() };
  }
  const url = new URL(RPC_URL);
  const address = await resolveOverHttps(url.hostname);
  const lookup: LookupFunction = (_hostname, options, callback) => {
    if (typeof options === 'object' && options?.all) callback(null, [{ address, family: 4 }]);
    else callback(null, address, 4);
  };
  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, lookup, timeout: TIMEOUT_MS,
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 500, text: Buffer.concat(chunks).toString('utf8') }));
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('RPC request timed out')));
    request.on('error', reject);
    request.end(body);
  });
}

export class RpcError extends Error {
  code: number | undefined;
  constructor(message: string, code?: number) { super(message); this.code = code; }
}

/** Counts every HTTP request so scripts can enforce a hard cap. */
export const usage = { requests: 0, cap: Infinity };

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  if (usage.requests >= usage.cap) throw new Error(`Stopped: reached the cap of ${usage.cap} RPC requests`);
  usage.requests++;
  const { status, text } = await postWithRetry(JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }));
  if (status === 429) throw new RpcError('HTTP 429 rate limited', 429);
  if (status >= 400) throw new RpcError(`HTTP ${status}: ${text.slice(0, 200)}`, status);
  const body = JSON.parse(text) as { result?: T; error?: { code: number; message: string } };
  if (body.error) throw new RpcError(body.error.message, body.error.code);
  return body.result as T;
}

export const toHex = (value: number | bigint) => `0x${value.toString(16)}`;

export async function blockNumber(): Promise<number> {
  return Number(await rpc<string>('eth_blockNumber', []));
}

export async function blockTime(block: number): Promise<number> {
  const result = await rpc<{ timestamp: string }>('eth_getBlockByNumber', [toHex(block), false]);
  return Number(result.timestamp) * 1000;
}

/** First block whose timestamp is at or after `time` (ms), by binary search. */
export async function blockAtTime(time: number, low = 1, high?: number): Promise<number> {
  let top = high ?? await blockNumber();
  let bottom = low;
  while (bottom < top) {
    const middle = Math.floor((bottom + top) / 2);
    if (await blockTime(middle) < time) bottom = middle + 1;
    else top = middle;
  }
  return bottom;
}

export async function call(to: string, data: string): Promise<string> {
  return rpc<string>('eth_call', [{ to, data }, 'latest']);
}

export interface Log { address: string; topics: string[]; data: string; blockNumber: string; blockTimestamp: string; transactionHash: string; logIndex: string }

export async function getLogs(filter: { address: string; topics: (string | null)[]; fromBlock: number; toBlock: number }): Promise<Log[]> {
  return rpc<Log[]>('eth_getLogs', [{ ...filter, fromBlock: toHex(filter.fromBlock), toBlock: toHex(filter.toBlock) }]);
}

/** Several calls in one HTTP request (JSON-RPC batch). Counts as one request against the cap. */
export async function rpcBatch<T>(calls: { method: string; params: unknown[] }[]): Promise<T[]> {
  if (usage.requests >= usage.cap) throw new Error(`Stopped: reached the cap of ${usage.cap} RPC requests`);
  usage.requests++;
  const { status, text } = await postWithRetry(JSON.stringify(calls.map((item, index) => ({ jsonrpc: '2.0', id: index, ...item }))));
  if (status === 429) throw new RpcError('HTTP 429 rate limited', 429);
  if (status >= 400) throw new RpcError(`HTTP ${status}: ${text.slice(0, 200)}`, status);
  const parsed = JSON.parse(text) as { id: number; result?: T; error?: { code: number; message: string } }[] | { error: { code: number; message: string } };
  if (!Array.isArray(parsed)) throw new RpcError(parsed.error.message, parsed.error.code);
  const results: T[] = new Array(calls.length);
  for (const item of parsed) {
    if (item.error) throw new RpcError(item.error.message, item.error.code);
    results[item.id] = item.result as T;
  }
  return results;
}
