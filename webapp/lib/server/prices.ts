// Hourly prices for the engine, read from the database (price_candles), which the veris-prices
// Worker fills every hour with finished hours only. The rows are the same shape and digits as the
// old price files ([hour s, open, high, low, close, volume]), so a test hashes the same either way.
//
// readAsset() reads other files shipped with the app (the invented sample) through the ASSETS binding.

import 'server-only';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { database } from '@/lib/server/database';
import type { PriceRows, PriceSource } from '@/lib/server/engine';

type AssetsBinding = { fetch: (request: Request | string) => Promise<Response> };

/** A file from the app's own public/ folder, read through the ASSETS binding. */
export async function readAsset(path: string): Promise<Response> {
  const { env } = await getCloudflareContext({ async: true });
  const assets = (env as unknown as { ASSETS?: AssetsBinding }).ASSETS;
  if (!assets) throw new Error('The ASSETS binding is missing; static files can only be read on the Workers runtime.');
  // The host is ignored by the assets binding; only the path counts.
  const response = await assets.fetch(new Request(`https://assets.local${path}`));
  if (!response.ok) throw new Error(`Static file ${path} answered ${response.status}`);
  return response;
}

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await database().rpc(fn, args);
  if (error) throw new Error(`Prices could not be loaded (${fn}): ${error.message}`);
  return data as T;
}

/** A price source for one request. Each asset is read at most once. */
export function databasePrices(): PriceSource {
  let available: Promise<string[]> | undefined;
  const rows = new Map<string, Promise<PriceRows>>();
  return {
    available: () => (available ??= call<string[]>('price_assets')),
    rows: (asset) => {
      if (!rows.has(asset)) rows.set(asset, call<PriceRows>('price_rows', { p_asset: asset }));
      return rows.get(asset)!;
    },
  };
}
