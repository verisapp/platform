-- Session 2.7: AI coaching.
--
-- The owner ticks "Get AI coaching" on the New test page; the choice is saved on the run. After the
-- test is saved, the server starts a coaching attempt (start_coaching: ownership and daily limits
-- checked here, in one transaction), sends the findings through the verified private channel and
-- records the outcome (finish_coaching). A finished attempt can't be changed (trigger from 0001).
-- Only the server's secret key may call these functions.
--
-- Error codes: VC404 run or attempt not found (or not yours).

alter table public.runs add column coaching_requested boolean not null default false;

-- paid: the model request was sent (the only step that costs money); counts toward the limits.
alter table public.coaching_attempts add column paid boolean not null default false;
alter table public.coaching_attempts add column charge_usd numeric(12, 6) check (charge_usd is null or charge_usd >= 0);
-- reply_proven: the signed receipt covers the exact reply bytes (false through OffRouter, known gap).
alter table public.coaching_attempts add column reply_proven boolean;
alter table public.coaching_attempts add column checks jsonb check (checks is null or jsonb_typeof(checks) = 'array');

create index coaching_attempts_created_at_idx on public.coaching_attempts (created_at desc);

create or replace function public.save_test_run(
  p_user_id uuid,
  p_test_id uuid,
  p_version_id uuid,
  p_config jsonb,
  p_source text,
  p_file jsonb,          -- { name, sizeBytes, rowCount, sha256 }
  p_ciphertext text,     -- base64
  p_iv text,             -- base64
  p_key_version smallint,
  p_run jsonb,           -- { state, engineVersion?, dataHash?, result?, summary?, error?, coachingRequested? }
  p_findings jsonb       -- [{ checkKey, status, title, detail, tradeIds }]
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_run_id uuid;
begin
  perform 1
    from public.agent_versions version
    join public.agents agent on agent.id = version.agent_id
    where version.id = p_version_id and agent.user_id = p_user_id;
  if not found then
    raise exception 'version not found' using errcode = 'VT404';
  end if;

  insert into public.tests (id, version_id, config, source)
    values (p_test_id, p_version_id, p_config, p_source);

  insert into public.uploads (test_id, file_name, size_bytes, row_count, sha256, ciphertext, iv, key_version)
    values (
      p_test_id,
      p_file->>'name',
      (p_file->>'sizeBytes')::integer,
      (p_file->>'rowCount')::integer,
      p_file->>'sha256',
      decode(p_ciphertext, 'base64'),
      decode(p_iv, 'base64'),
      p_key_version
    );

  insert into public.runs (test_id, state, engine_version, data_hash, result, summary, error, coaching_requested, finished_at)
    values (
      p_test_id,
      p_run->>'state',
      p_run->>'engineVersion',
      p_run->>'dataHash',
      p_run->'result',
      p_run->'summary',
      p_run->>'error',
      coalesce((p_run->>'coachingRequested')::boolean, false),
      now()
    )
    returning id into v_run_id;

  insert into public.findings (run_id, check_key, status, title, detail, trade_ids, position)
    select
      v_run_id,
      finding->>'checkKey',
      finding->>'status',
      finding->>'title',
      coalesce(finding->'detail', '{}'::jsonb),
      coalesce(array(select jsonb_array_elements_text(finding->'tradeIds')), '{}'),
      (ordinality - 1)::smallint
    from jsonb_array_elements(coalesce(p_findings, '[]'::jsonb)) with ordinality as item(finding, ordinality);

  insert into public.audit_log (user_id, action, target_type, target_id, detail)
    values
      (p_user_id, 'test.created', 'test', p_test_id, jsonb_build_object('source', p_source)),
      (p_user_id, 'run.' || (p_run->>'state'), 'run', v_run_id, jsonb_build_object('engine_version', p_run->>'engineVersion'));

  return jsonb_build_object('test_id', p_test_id, 'run_id', v_run_id);
end;
$$;

-- Starts one coaching attempt for a finished run of the owner's. Counts the last 24 hours of
-- attempts that are still running or reached the paid step, for this user and for the whole app;
-- over a limit it records a failed attempt with the reason and returns it instead.
-- Returns { attemptId, state: 'pending' | 'failed', reason? }.
create or replace function public.start_coaching(
  p_user_id uuid,
  p_run_id uuid,
  p_model text,
  p_user_limit integer,
  p_global_limit integer
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_attempt_id uuid;
  v_user_count integer;
  v_global_count integer;
  v_reason text;
begin
  perform 1
    from public.runs run
    join public.tests test on test.id = run.test_id
    join public.agent_versions version on version.id = test.version_id
    join public.agents agent on agent.id = version.agent_id
    where run.id = p_run_id and agent.user_id = p_user_id and run.state = 'done' and run.coaching_requested;
  if not found then
    raise exception 'run not found' using errcode = 'VC404';
  end if;

  -- One counter at a time, so two tests started together can't both slip under a limit.
  perform pg_advisory_xact_lock(hashtext('veris.coaching.limits'));

  select count(*) filter (where agent.user_id = p_user_id), count(*)
    into v_user_count, v_global_count
    from public.coaching_attempts attempt
    join public.runs run on run.id = attempt.run_id
    join public.tests test on test.id = run.test_id
    join public.agent_versions version on version.id = test.version_id
    join public.agents agent on agent.id = version.agent_id
    where attempt.created_at > now() - interval '24 hours'
      and (attempt.state = 'pending' or attempt.paid);

  if v_global_count >= p_global_limit then
    v_reason := 'Veris reached its daily limit for AI coaching. Try again tomorrow.';
  elsif v_user_count >= p_user_limit then
    v_reason := format('You reached the daily limit of %s coached tests. Try again tomorrow.', p_user_limit);
  end if;

  if v_reason is not null then
    insert into public.coaching_attempts (run_id, state, reason, model, finished_at)
      values (p_run_id, 'failed', v_reason, p_model, now())
      returning id into v_attempt_id;
    insert into public.audit_log (user_id, action, target_type, target_id, detail)
      values (p_user_id, 'coaching.failed', 'coaching_attempt', v_attempt_id, jsonb_build_object('reason', 'limit'));
    return jsonb_build_object('attemptId', v_attempt_id, 'state', 'failed', 'reason', v_reason);
  end if;

  insert into public.coaching_attempts (run_id, state, model)
    values (p_run_id, 'pending', p_model)
    returning id into v_attempt_id;
  return jsonb_build_object('attemptId', v_attempt_id, 'state', 'pending');
end;
$$;

-- Marks that the paid model request is about to be sent, so it counts toward the limits even if
-- the Worker stops before finishing.
create or replace function public.mark_coaching_paid(p_attempt_id uuid)
returns void
language sql
set search_path = ''
as $$
  update public.coaching_attempts set paid = true where id = p_attempt_id and state = 'pending';
$$;

-- Records the outcome of a pending attempt. p_outcome:
-- { state: 'verified' | 'failed', reason?, attestation?, receipt?, text?, checks?, paid, chargeUsd?, replyProven? }
create or replace function public.finish_coaching(p_user_id uuid, p_attempt_id uuid, p_outcome jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.coaching_attempts
    set state = p_outcome->>'state',
        reason = p_outcome->>'reason',
        attestation = p_outcome->'attestation',
        receipt = p_outcome->'receipt',
        coaching_text = p_outcome->>'text',
        checks = p_outcome->'checks',
        paid = coalesce((p_outcome->>'paid')::boolean, paid),
        charge_usd = (p_outcome->>'chargeUsd')::numeric,
        reply_proven = (p_outcome->>'replyProven')::boolean,
        finished_at = now()
    where id = p_attempt_id and state = 'pending';
  if not found then
    raise exception 'attempt not found' using errcode = 'VC404';
  end if;
  insert into public.audit_log (user_id, action, target_type, target_id, detail)
    values (p_user_id, 'coaching.' || (p_outcome->>'state'), 'coaching_attempt', p_attempt_id,
            jsonb_build_object('paid', coalesce((p_outcome->>'paid')::boolean, false)));
end;
$$;

revoke all on function public.start_coaching(uuid, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.mark_coaching_paid(uuid) from public, anon, authenticated;
revoke all on function public.finish_coaching(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.start_coaching(uuid, uuid, text, integer, integer) to service_role;
grant execute on function public.mark_coaching_paid(uuid) to service_role;
grant execute on function public.finish_coaching(uuid, uuid, jsonb) to service_role;
