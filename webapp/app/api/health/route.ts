// Health check: confirms the Worker can reach the database and shows how many rows each table holds.
// Counts only, never row contents.

import { database, DatabaseNotConfiguredError } from '@/lib/server/database';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'cache-control': 'no-store' };
  try {
    const { data, error } = await database().rpc('table_counts');
    if (error) {
      console.error('health: table_counts failed', error.message);
      return Response.json({ ok: false, database: 'error' }, { status: 503, headers });
    }
    return Response.json({ ok: true, database: 'connected', tables: data }, { headers });
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) {
      return Response.json({ ok: false, database: 'not configured' }, { status: 503, headers });
    }
    console.error('health: unexpected error', error);
    return Response.json({ ok: false, database: 'error' }, { status: 503, headers });
  }
}
