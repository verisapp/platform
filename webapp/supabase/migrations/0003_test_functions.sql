-- Session 2.5: tests, uploads, runs and findings.
--
-- A test is run once, on the server, when it is created: the engine result, the encrypted trade
-- file and the findings are saved together by save_test_run(), so there is never a test without
-- its file or a finished run without its findings. Ownership is checked here, from the user id the
-- server takes from the signed session. Only the server's secret key may call these functions.

-- Short numbers for lists and the dashboard, so they don't load the whole result.
alter table public.runs add column summary jsonb check (summary is null or jsonb_typeof(summary) = 'object');
alter table public.runs add constraint runs_done_has_summary check (state <> 'done' or summary is not null);

-- Error codes the server maps to friendly messages:
--   VT404 version or test not found (or not yours).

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
  p_run jsonb,           -- { state: 'done' | 'failed', engineVersion?, dataHash?, result?, summary?, error? }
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

  insert into public.runs (test_id, state, engine_version, data_hash, result, summary, error, finished_at)
    values (
      p_test_id,
      p_run->>'state',
      p_run->>'engineVersion',
      p_run->>'dataHash',
      p_run->'result',
      p_run->'summary',
      p_run->>'error',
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

create or replace function public.delete_test(p_user_id uuid, p_test_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.tests test
    using public.agent_versions version, public.agents agent
    where test.id = p_test_id
      and version.id = test.version_id
      and agent.id = version.agent_id
      and agent.user_id = p_user_id;
  if not found then
    raise exception 'test not found' using errcode = 'VT404';
  end if;
  -- The file, runs and findings go with the test (on delete cascade).
  insert into public.audit_log (user_id, action, target_type, target_id)
    values (p_user_id, 'test.deleted', 'test', p_test_id);
end;
$$;

revoke all on function public.save_test_run(uuid, uuid, uuid, jsonb, text, jsonb, text, text, smallint, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.delete_test(uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_test_run(uuid, uuid, uuid, jsonb, text, jsonb, text, text, smallint, jsonb, jsonb) to service_role;
grant execute on function public.delete_test(uuid, uuid) to service_role;
