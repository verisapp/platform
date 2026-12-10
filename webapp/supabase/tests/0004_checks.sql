-- Rollback-only checks for 0004_price_candles. Run inside a transaction; nothing is kept.
do $$
declare
  v_rows json;
  v_saved integer;
begin
  v_saved := public.save_price_index('ZZTEST', '{"kind":"v3"}', 100, 1796752800, 131.2,
    '{"1796756400":[1,1,1,1,0]}', '[[1796745600,131.5193079,131.6094439,131.1055503,131.2143057,21671.19916],[1796749200,0.1,0.3,0.1,0.2,0]]');
  if v_saved <> 2 then raise exception 'expected 2 candles saved, got %', v_saved; end if;

  -- Floats come back with the same digits as the price files.
  v_rows := public.price_rows('ZZTEST');
  if v_rows::text <> '[[1796745600, 131.5193079, 131.6094439, 131.1055503, 131.2143057, 21671.19916], [1796749200, 0.1, 0.3, 0.1, 0.2, 0]]' then
    raise exception 'price_rows text: %', v_rows::text;
  end if;
  if (public.price_assets())::text not like '%"ZZTEST"%' then raise exception 'price_assets missing ZZTEST'; end if;

  -- Same block again is allowed (idempotent re-run); an older block is refused.
  perform public.save_price_index('ZZTEST', '{"kind":"v3"}', 100, 1796752800, 131.2, '{}', '[]');
  begin
    perform public.save_price_index('ZZTEST', '{"kind":"v3"}', 99, 1796752700, 131.2, '{}', '[]');
    raise exception 'older block was accepted';
  exception when sqlstate 'VP409' then null;
  end;

  -- Bad candles are refused by the table checks.
  begin
    perform public.save_price_index('ZZTEST', '{"kind":"v3"}', 101, 1796752900, 1, '{}', '[[1796749201,1,1,1,1,0]]');
    raise exception 'off-hour candle was accepted';
  exception when check_violation then null;
  end;

  perform public.record_price_error('ZZTEST', 'boom');
  if (select last_error from public.price_index_state where asset = 'ZZTEST') <> 'boom' then raise exception 'error not recorded'; end if;

  -- Only service_role may call the functions or read the tables.
  if has_function_privilege('anon', 'public.price_rows(text)', 'execute') or has_function_privilege('authenticated', 'public.save_price_index(text, jsonb, bigint, double precision, double precision, jsonb, jsonb)', 'execute') then
    raise exception 'anon/authenticated can execute price functions';
  end if;
  if has_table_privilege('anon', 'public.price_candles', 'select') or has_table_privilege('authenticated', 'public.price_index_state', 'select') then
    raise exception 'anon/authenticated can read price tables';
  end if;

  raise notice 'ALL CHECKS PASSED';
end;
$$;
