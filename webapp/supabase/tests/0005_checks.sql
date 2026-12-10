-- Rollback-only checks for 0005_coaching. Run inside a transaction; nothing is kept.
do $$
declare
  v_owner uuid := '00000000-0000-4000-8000-0000000000c1';
  v_other uuid := '00000000-0000-4000-8000-0000000000c2';
  v_saved jsonb;
  v_test uuid := gen_random_uuid();
  v_test_off uuid := gen_random_uuid();
  v_run uuid;
  v_run_off uuid;
  v_start jsonb;
  v_second jsonb;
  v_file jsonb := '{"name":"t.csv","sizeBytes":10,"rowCount":1,"sha256":"0000000000000000000000000000000000000000000000000000000000000000"}';
begin
  insert into public.users (id, privy_user_id) values (v_owner, 'did:privy:c1'), (v_other, 'did:privy:c2');
  v_saved := public.create_agent_with_version(v_owner, 'Coach check', '', 'v1', '');

  v_run := (public.save_test_run(v_owner, v_test, (v_saved->>'version_id')::uuid, '{}', 'upload', v_file, 'AA==', 'AAAAAAAAAAAAAAAA', 1::smallint,
    '{"state":"done","engineVersion":"0.2.1","dataHash":"0000000000000000000000000000000000000000000000000000000000000000","result":{},"summary":{},"coachingRequested":true}', '[]')->>'run_id')::uuid;
  v_run_off := (public.save_test_run(v_owner, v_test_off, (v_saved->>'version_id')::uuid, '{}', 'upload', v_file, 'AA==', 'AAAAAAAAAAAAAAAA', 1::smallint,
    '{"state":"done","engineVersion":"0.2.1","dataHash":"0000000000000000000000000000000000000000000000000000000000000000","result":{},"summary":{}}', '[]')->>'run_id')::uuid;
  if not (select coaching_requested from public.runs where id = v_run) then raise exception 'flag not saved'; end if;
  if (select coaching_requested from public.runs where id = v_run_off) then raise exception 'flag defaulted to true'; end if;

  -- Not requested, or not yours: refused.
  begin perform public.start_coaching(v_owner, v_run_off, 'm', 5, 5); raise exception 'unrequested run accepted';
  exception when sqlstate 'VC404' then null; end;
  begin perform public.start_coaching(v_other, v_run, 'm', 5, 5); raise exception 'other user accepted';
  exception when sqlstate 'VC404' then null; end;

  -- Limit 1 per user: the first starts, the second is recorded as failed with the reason.
  v_start := public.start_coaching(v_owner, v_run, 'm', 1, 300);
  if v_start->>'state' <> 'pending' then raise exception 'first attempt: %', v_start; end if;
  v_second := public.start_coaching(v_owner, v_run, 'm', 1, 300);
  if v_second->>'state' <> 'failed' or v_second->>'reason' not like 'You reached the daily limit of 1%' then raise exception 'second attempt: %', v_second; end if;
  -- Global limit wins over the user limit.
  if public.start_coaching(v_owner, v_run, 'm', 99, 1)->>'reason' not like 'Veris reached its daily limit%' then raise exception 'global limit not applied'; end if;

  -- Verified needs the evidence (table check); finishing twice is refused.
  begin
    perform public.finish_coaching(v_owner, (v_start->>'attemptId')::uuid, '{"state":"verified","paid":true}');
    raise exception 'verified without evidence accepted';
  exception when check_violation then null; end;
  perform public.mark_coaching_paid((v_start->>'attemptId')::uuid);
  perform public.finish_coaching(v_owner, (v_start->>'attemptId')::uuid,
    '{"state":"verified","attestation":{"nonce":"n"},"receipt":{"r":1},"text":"{}","checks":[],"paid":true,"chargeUsd":0.0005,"replyProven":false}');
  if (select charge_usd from public.coaching_attempts where id = (v_start->>'attemptId')::uuid) <> 0.0005 then raise exception 'charge not saved'; end if;
  begin perform public.finish_coaching(v_owner, (v_start->>'attemptId')::uuid, '{"state":"failed","reason":"x"}'); raise exception 'finished twice';
  exception when sqlstate 'VC404' then null; end;

  -- A paid attempt still counts after it finished.
  if public.start_coaching(v_owner, v_run, 'm', 1, 300)->>'state' <> 'failed' then raise exception 'paid attempt not counted'; end if;

  if (select count(*) from public.audit_log where user_id = v_owner and action like 'coaching.%') < 3 then raise exception 'audit entries missing'; end if;
  if has_function_privilege('anon', 'public.start_coaching(uuid, uuid, text, integer, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.finish_coaching(uuid, uuid, jsonb)', 'execute') then
    raise exception 'anon/authenticated can execute coaching functions';
  end if;
  raise notice 'ALL CHECKS PASSED';
end;
$$;
