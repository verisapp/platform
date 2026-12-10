-- Rollback-only checks for 0006_retention_and_deletion. Nothing is kept.
do $$
declare
  v_a uuid := '00000000-0000-4000-8000-0000000000d1';
  v_b uuid := '00000000-0000-4000-8000-0000000000d2';
  v_va uuid;
  v_vb uuid;
  v_old uuid := gen_random_uuid();
  v_new uuid := gen_random_uuid();
  v_b_test uuid := gen_random_uuid();
  v_summary jsonb;
  v_purged integer;
begin
  insert into public.users (id, privy_user_id) values (v_a, 'did:privy:d1'), (v_b, 'did:privy:d2');
  v_va := (public.create_agent_with_version(v_a, 'Retention A', '', 'v1', '')->>'version_id')::uuid;
  v_vb := (public.create_agent_with_version(v_b, 'Retention B', '', 'v1', '')->>'version_id')::uuid;
  insert into public.tests (id, version_id, config, source, created_at, expires_at)
    values (v_old, v_va, '{}', 'sample', now() - interval '91 days', now() - interval '1 day'),
           (v_new, v_va, '{}', 'sample', now(), now() + interval '90 days'),
           (v_b_test, v_vb, '{}', 'sample', now(), now() + interval '90 days');
  insert into public.uploads (test_id, file_name, size_bytes, row_count, sha256, ciphertext, iv, key_version)
    values (v_old, 'old.csv', 1, 1, repeat('0', 64), '\x00', '\x000000000000000000000000', 1);

  -- Retention: only the expired test (and its file) goes.
  v_purged := public.purge_expired();
  if v_purged < 1 or exists (select 1 from public.tests where id = v_old) or exists (select 1 from public.uploads where test_id = v_old) then
    raise exception 'expired test not purged (%)', v_purged;
  end if;
  if not exists (select 1 from public.tests where id = v_new) then raise exception 'current test purged'; end if;

  v_summary := public.account_summary(v_a);
  if (v_summary->>'agents')::int <> 1 or (v_summary->>'tests')::int <> 1 or (v_summary->>'coachingToday')::int <> 0 then
    raise exception 'summary wrong: %', v_summary;
  end if;

  -- Delete all data: A's agents and tests go, A's account and B's data stay.
  perform public.delete_all_data(v_a);
  if exists (select 1 from public.agents where user_id = v_a) or exists (select 1 from public.tests where id = v_new) then raise exception 'data left'; end if;
  if not exists (select 1 from public.users where id = v_a) then raise exception 'account deleted with data'; end if;
  if not exists (select 1 from public.tests where id = v_b_test) then raise exception 'other user''s data deleted'; end if;

  -- Delete account: B's user row and everything under it go; a second delete is refused.
  perform public.delete_account(v_b);
  if exists (select 1 from public.users where id = v_b) or exists (select 1 from public.tests where id = v_b_test) then raise exception 'account not fully deleted'; end if;
  begin perform public.delete_account(v_b); raise exception 'deleted twice';
  exception when sqlstate 'VU404' then null; end;

  if (select count(*) from public.audit_log where action in ('retention.purged', 'data.deleted', 'account.deleted') and created_at = now()) < 3 then
    raise exception 'audit entries missing';
  end if;
  if has_function_privilege('anon', 'public.delete_account(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.purge_expired()', 'execute') then
    raise exception 'anon/authenticated can execute deletion functions';
  end if;
  if not exists (select 1 from cron.job where jobname = 'veris-retention' and schedule = '15 3 * * *') then raise exception 'cron job missing'; end if;
  raise exception 'ALL CHECKS PASSED (rolled back on purpose)';
end;
$$;
