-- Session 2.6: hourly price candles in the database.
--
-- The veris-prices Worker reads swap events every hour and saves finished hours here; the app reads
-- them for every test. A candle is only written once its hour is over, so a test never sees a
-- half-built hour. The hour still in progress lives in price_index_state.pending until it ends.
-- Only the server's secret key may read or write (RLS on, no policies, functions for service_role).

create table public.price_candles (
  asset text not null check (asset ~ '^[A-Z0-9.]{1,12}$'),
  hour_start bigint not null check (hour_start % 3600 = 0),  -- unix seconds, UTC hour start
  open double precision not null check (open > 0),
  high double precision not null check (high > 0),
  low double precision not null check (low > 0),
  close double precision not null check (close > 0),
  volume double precision not null check (volume >= 0),     -- USDG side of the hour's swaps
  primary key (asset, hour_start)
);

-- Where the indexer stopped, per asset. pool is the decoded pool (kind, emitter, token order,
-- decimals, hook); last_block_time is the timestamp of last_block, used to time later swaps.
create table public.price_index_state (
  asset text primary key check (asset ~ '^[A-Z0-9.]{1,12}$'),
  pool jsonb not null check (jsonb_typeof(pool) = 'object'),
  last_block bigint not null check (last_block > 0),
  last_block_time double precision not null,
  last_price double precision,
  pending jsonb not null default '{}' check (jsonb_typeof(pending) = 'object'),  -- hour -> [o, h, l, c, v]
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.price_candles enable row level security;
alter table public.price_index_state enable row level security;
revoke all on table public.price_candles, public.price_index_state from public, anon, authenticated;

-- Every candle of one asset as [hour_start, open, high, low, close, volume] rows, oldest first.
-- json (not jsonb) keeps float8's shortest exact text, so the rows hash the same as the price files.
create or replace function public.price_rows(p_asset text)
returns json
language sql
stable
set search_path = ''
as $$
  select coalesce(json_agg(json_build_array(hour_start, open, high, low, close, volume) order by hour_start), '[]'::json)
  from public.price_candles
  where asset = p_asset;
$$;

-- Assets that have at least one candle, sorted.
create or replace function public.price_assets()
returns json
language sql
stable
set search_path = ''
as $$
  select coalesce(json_agg(asset order by asset), '[]'::json)
  from (select distinct asset from public.price_candles) assets;
$$;

-- All indexer states, for the Worker's hourly run.
create or replace function public.price_index_states()
returns json
language sql
stable
set search_path = ''
as $$
  select coalesce(json_agg(row_to_json(state) order by state.asset), '[]'::json)
  from (select asset, pool, last_block, last_block_time, last_price, pending from public.price_index_state) state;
$$;

-- Saves one asset's progress and its finished hours in one transaction. Refuses to move backwards,
-- so a late or repeated run can't undo a newer one.
create or replace function public.save_price_index(
  p_asset text,
  p_pool jsonb,
  p_last_block bigint,
  p_last_block_time double precision,
  p_last_price double precision,
  p_pending jsonb,
  p_candles jsonb  -- [[hour_start, open, high, low, close, volume], ...]
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_saved integer;
begin
  perform 1 from public.price_index_state where asset = p_asset and last_block > p_last_block;
  if found then
    raise exception 'price index for % is already past block %', p_asset, p_last_block using errcode = 'VP409';
  end if;

  insert into public.price_candles (asset, hour_start, open, high, low, close, volume)
  select p_asset, (candle->>0)::bigint, (candle->>1)::float8, (candle->>2)::float8, (candle->>3)::float8, (candle->>4)::float8, (candle->>5)::float8
  from jsonb_array_elements(p_candles) candle
  on conflict (asset, hour_start) do update
    set open = excluded.open, high = excluded.high, low = excluded.low, close = excluded.close, volume = excluded.volume;
  get diagnostics v_saved = row_count;

  insert into public.price_index_state (asset, pool, last_block, last_block_time, last_price, pending, last_error, updated_at)
  values (p_asset, p_pool, p_last_block, p_last_block_time, p_last_price, p_pending, null, now())
  on conflict (asset) do update
    set pool = excluded.pool, last_block = excluded.last_block, last_block_time = excluded.last_block_time,
        last_price = excluded.last_price, pending = excluded.pending, last_error = null, updated_at = now();
  return v_saved;
end;
$$;

-- Notes a failed run for one asset without touching its progress.
create or replace function public.record_price_error(p_asset text, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.price_index_state set last_error = left(p_error, 500), updated_at = now() where asset = p_asset;
$$;

revoke all on function public.price_rows(text) from public, anon, authenticated;
revoke all on function public.price_assets() from public, anon, authenticated;
revoke all on function public.price_index_states() from public, anon, authenticated;
revoke all on function public.save_price_index(text, jsonb, bigint, double precision, double precision, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.record_price_error(text, text) from public, anon, authenticated;
grant execute on function public.price_rows(text) to service_role;
grant execute on function public.price_assets() to service_role;
grant execute on function public.price_index_states() to service_role;
grant execute on function public.save_price_index(text, jsonb, bigint, double precision, double precision, jsonb, jsonb) to service_role;
grant execute on function public.record_price_error(text, text) to service_role;
