// Server-only database client. Uses the Supabase secret key, which bypasses Row Level Security:
// every table has RLS on with no policies, so this server is the only way in, and it must check
// ownership itself. Never import this file from a client component.

import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | undefined;

export class DatabaseNotConfiguredError extends Error {
  constructor(missing: string[]) {
    super(`Database not configured: missing ${missing.join(', ')}`);
    this.name = 'DatabaseNotConfiguredError';
  }
}

/** One client per Worker isolate. Settings come from .dev.vars locally and Worker secrets in the cloud. */
export function database(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const missing = [!url && 'SUPABASE_URL', !secretKey && 'SUPABASE_SECRET_KEY'].filter((name): name is string => Boolean(name));
  if (missing.length > 0) throw new DatabaseNotConfiguredError(missing);
  client = createClient(url!, secretKey!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
