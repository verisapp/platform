-- Checks for 0001_init.sql. Runs as one transaction and rolls back, so it leaves no data behind.
-- Every rule the database must enforce is tried; the script fails loudly on the first broken one.

begin;

do $$
declare
  v_user_id uuid;
  v_agent_id uuid;
  v_version_id uuid;
  v_test_id uuid;
  v_run_id uuid;
  blocked boolean;
begin
  insert into public.users (privy_user_id, email) values ('did:privy:check', 'check@example.com') returning id into v_user_id;
  insert into public.agents (user_id, name) values (v_user_id, 'Check agent') returning id into v_agent_id;
  insert into public.agent_versions (agent_id, label) values (v_agent_id, 'v1.0') returning id into v_version_id;
  insert into public.tests (version_id, config, source)
    values (v_version_id, '{"startingBalance": 10000, "rules": {"maxPositionPct": 25}}', 'sample') returning id into v_test_id;

  -- 1. A saved version is read-only.
  blocked := false;
  begin update public.agent_versions set notes = 'edited' where id = v_version_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: version could be edited'; end if;

  -- 2. The rules snapshot is frozen.
  blocked := false;
  begin update public.tests set config = '{"startingBalance": 1}' where id = v_test_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: test rules could be edited'; end if;

  -- 3. Retention can be shortened but never extended.
  update public.tests set expires_at = now() + interval '1 day' where id = v_test_id;
  blocked := false;
  begin update public.tests set expires_at = now() + interval '365 days' where id = v_test_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: retention could be extended'; end if;

  -- 4. A run cannot be marked done without its proof, and is locked once done.
  insert into public.runs (test_id) values (v_test_id) returning id into v_run_id;
  blocked := false;
  begin update public.runs set state = 'done' where id = v_run_id; exception when check_violation then blocked := true; end;
  if not blocked then raise exception 'FAIL: run marked done without engine version, hash and result'; end if;
  update public.runs set state = 'done', engine_version = '0.2.0', data_hash = repeat('a', 64), result = '{}', summary = '{}', finished_at = now() where id = v_run_id;
  blocked := false;
  begin update public.runs set result = '{"edited": true}' where id = v_run_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: finished run could be edited'; end if;

  -- 5. Findings are written once.
  insert into public.findings (run_id, check_key, status, title, trade_ids) values (v_run_id, 'max_position', 'over', 'Position 30%', '{S-0008}');
  blocked := false;
  begin update public.findings set status = 'ok' where run_id = v_run_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: finding could be edited'; end if;

  -- 6. Verified coaching needs attestation, receipt and text.
  blocked := false;
  begin insert into public.coaching_attempts (run_id, state) values (v_run_id, 'verified'); exception when check_violation then blocked := true; end;
  if not blocked then raise exception 'FAIL: coaching marked verified without proof'; end if;

  -- 7. The audit log is append-only.
  insert into public.audit_log (user_id, action, target_type, target_id) values (v_user_id, 'test.created', 'test', v_test_id);
  blocked := false;
  begin update public.audit_log set action = 'x.edited' where target_id = v_test_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: audit log could be edited'; end if;
  blocked := false;
  begin delete from public.audit_log where target_id = v_test_id; exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: audit log row could be deleted'; end if;

  -- 8. Deleting the user removes all of their data (the audit log stays).
  delete from public.users where id = v_user_id;
  if exists (select 1 from public.agents where id = v_agent_id) or exists (select 1 from public.runs where id = v_run_id) then
    raise exception 'FAIL: user deletion did not cascade';
  end if;
  if not exists (select 1 from public.audit_log where target_id = v_test_id) then
    raise exception 'FAIL: audit entry was removed with the user';
  end if;

  -- 9. The public API roles can read nothing.
  if has_table_privilege('anon', 'public.tests', 'select') or has_table_privilege('authenticated', 'public.uploads', 'select')
     or has_function_privilege('anon', 'public.table_counts()', 'execute') then
    raise exception 'FAIL: public API role has access';
  end if;

  raise notice 'ALL CHECKS PASSED';
end;
$$;

rollback;
