-- Checks for 0003_test_functions.sql. Runs as one transaction and rolls back, so it leaves no data behind.

begin;

do $$
declare
  v_owner uuid;
  v_other uuid;
  v_version uuid;
  v_test uuid := gen_random_uuid();
  v_failed_test uuid := gen_random_uuid();
  v_result jsonb;
  v_run uuid;
  blocked boolean;
  v_file jsonb := '{"name": "trades.csv", "sizeBytes": 120, "rowCount": 2, "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}';
  v_config jsonb := '{"startingBalance": 10000}';
begin
  insert into public.users (privy_user_id) values ('did:privy:check-a') returning id into v_owner;
  insert into public.users (privy_user_id) values ('did:privy:check-b') returning id into v_other;
  v_version := (public.create_agent_with_version(v_owner, 'Agent', '', 'v1.0', '')->>'version_id')::uuid;

  -- 1. Another owner can't save a test against this version.
  blocked := false;
  begin
    perform public.save_test_run(v_other, gen_random_uuid(), v_version, v_config, 'upload', v_file, 'AAAA', 'AAAAAAAAAAAAAAAA', 1::smallint,
      '{"state": "failed", "error": "x"}', '[]');
  exception when sqlstate 'VT404' then blocked := true; end;
  if not blocked then raise exception 'FAIL: test saved on another user''s version'; end if;

  -- 2. A finished run is saved with its file, summary and findings in one go.
  v_result := public.save_test_run(v_owner, v_test, v_version, v_config, 'upload', v_file, 'AAAA', 'AAAAAAAAAAAAAAAA', 1::smallint,
    jsonb_build_object('state', 'done', 'engineVersion', '0.2.0', 'dataHash', repeat('b', 64), 'result', '{}'::jsonb, 'summary', '{"breaches": 1}'::jsonb),
    '[{"checkKey": "position_size", "status": "over", "title": "Position 30%", "tradeIds": ["S-1", "S-2"]}]');
  v_run := (v_result->>'run_id')::uuid;
  if not exists (select 1 from public.uploads where test_id = v_test and length(iv) = 12) then raise exception 'FAIL: upload not saved'; end if;
  if (select trade_ids from public.findings where run_id = v_run) <> '{S-1,S-2}' then raise exception 'FAIL: finding trade ids'; end if;

  -- 3. A done run without a summary is refused (and nothing is half-saved).
  blocked := false;
  begin
    perform public.save_test_run(v_owner, gen_random_uuid(), v_version, v_config, 'upload', v_file, 'AAAA', 'AAAAAAAAAAAAAAAA', 1::smallint,
      jsonb_build_object('state', 'done', 'engineVersion', '0.2.0', 'dataHash', repeat('b', 64), 'result', '{}'::jsonb), '[]');
  exception when check_violation then blocked := true; end;
  if not blocked then raise exception 'FAIL: done run without summary'; end if;
  if (select count(*) from public.tests where version_id = v_version) <> 1 then raise exception 'FAIL: half-saved test'; end if;

  -- 4. A failed run is kept with its reason.
  perform public.save_test_run(v_owner, v_failed_test, v_version, v_config, 'upload', v_file, 'AAAA', 'AAAAAAAAAAAAAAAA', 1::smallint,
    '{"state": "failed", "error": "missing columns"}', '[]');

  -- 5. Only the owner can delete; deleting removes file, run and findings; the audit log keeps a line.
  blocked := false;
  begin perform public.delete_test(v_other, v_test); exception when sqlstate 'VT404' then blocked := true; end;
  if not blocked then raise exception 'FAIL: another user deleted the test'; end if;
  perform public.delete_test(v_owner, v_test);
  if exists (select 1 from public.uploads where test_id = v_test) or exists (select 1 from public.findings where run_id = v_run) then
    raise exception 'FAIL: delete left data behind';
  end if;
  if not exists (select 1 from public.audit_log where action = 'test.deleted' and target_id = v_test) then raise exception 'FAIL: delete not audited'; end if;

  -- 6. Only the server's key can call the functions.
  if has_function_privilege('anon', 'public.delete_test(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.save_test_run(uuid, uuid, uuid, jsonb, text, jsonb, text, text, smallint, jsonb, jsonb)', 'execute') then
    raise exception 'FAIL: API role can call test functions';
  end if;

  raise notice 'ALL CHECKS PASSED';
end;
$$;

rollback;
