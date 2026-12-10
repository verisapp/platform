-- Session 2.8: retention and deletion (spec: "download and delete records and reports",
-- "deletion follows the published retention period").
--
-- purge_expired        daily (pg_cron, 03:15 UTC): deletes tests past expires_at (90 days); the
--                      encrypted file, runs, findings and coaching attempts go with them (cascade)
-- delete_all_data      the owner's agents, versions and tests; the account stays
-- delete_account       everything above plus the user row
-- account_summary      what the Settings page shows
--
-- The audit log is append-only by design: its rows keep ids and action names, never file contents.
-- Only the server's secret key may call these functions (the cron job runs as postgres).

create or replace function public.purge_expired()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.tests where expires_at <= now();
  get diagnostics v_count = row_count;
  insert into public.audit_log (action, detail)
    values ('retention.purged', jsonb_build_object('tests', v_count));
  return v_count;
end;
$$;

create or replace function public.delete_all_data(p_user_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_agents integer;
  v_tests integer;
begin
  select count(distinct agent.id), count(test.id)
    into v_agents, v_tests
    from public.agents agent
    left join public.agent_versions version on version.agent_id = agent.id
    left join public.tests test on test.version_id = version.id
    where agent.user_id = p_user_id;
  delete from public.agents where user_id = p_user_id;
  insert into public.audit_log (user_id, action, target_type, target_id, detail)
    values (p_user_id, 'data.deleted', 'user', p_user_id, jsonb_build_object('agents', v_agents, 'tests', v_tests));
  return jsonb_build_object('agents', v_agents, 'tests', v_tests);
end;
$$;

create or replace function public.delete_account(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.users where id = p_user_id;
  if not found then
    raise exception 'user not found' using errcode = 'VU404';
  end if;
  -- Agents, versions, tests, files, runs, findings and coaching go with the user (cascade).
  insert into public.audit_log (user_id, action, target_type, target_id)
    values (p_user_id, 'account.deleted', 'user', p_user_id);
end;
$$;

-- Counts for Settings. Coaching counts the same way start_coaching does (last 24 h, pending or paid).
create or replace function public.account_summary(p_user_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'agents', (select count(*) from public.agents where user_id = p_user_id),
    'versions', (select count(*) from public.agent_versions version join public.agents agent on agent.id = version.agent_id where agent.user_id = p_user_id),
    'tests', (select count(*) from public.tests test join public.agent_versions version on version.id = test.version_id join public.agents agent on agent.id = version.agent_id where agent.user_id = p_user_id),
    'nextExpiry', (select min(test.expires_at) from public.tests test join public.agent_versions version on version.id = test.version_id join public.agents agent on agent.id = version.agent_id where agent.user_id = p_user_id),
    'coachingToday', (
      select count(*) from public.coaching_attempts attempt
        join public.runs run on run.id = attempt.run_id
        join public.tests test on test.id = run.test_id
        join public.agent_versions version on version.id = test.version_id
        join public.agents agent on agent.id = version.agent_id
        where agent.user_id = p_user_id
          and attempt.created_at > now() - interval '24 hours'
          and (attempt.state = 'pending' or attempt.paid)
    )
  );
$$;

revoke all on function public.purge_expired() from public, anon, authenticated;
revoke all on function public.delete_all_data(uuid) from public, anon, authenticated;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;
revoke all on function public.account_summary(uuid) from public, anon, authenticated;
grant execute on function public.purge_expired() to service_role;
grant execute on function public.delete_all_data(uuid) to service_role;
grant execute on function public.delete_account(uuid) to service_role;
grant execute on function public.account_summary(uuid) to service_role;

-- Daily retention job.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('veris-retention', '15 3 * * *', 'select public.purge_expired()');
