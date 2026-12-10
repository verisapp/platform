-- Checks for 0002_agent_functions.sql. Runs as one transaction and rolls back, so it leaves no data behind.

begin;

do $$
declare
  v_owner uuid;
  v_other uuid;
  v_result jsonb;
  v_agent uuid;
  blocked boolean;
begin
  insert into public.users (privy_user_id) values ('did:privy:check-a') returning id into v_owner;
  insert into public.users (privy_user_id) values ('did:privy:check-b') returning id into v_other;

  -- 1. Agent and first version are saved together, trimmed, with two audit entries.
  v_result := public.create_agent_with_version(v_owner, '  Momentum  ', 'desc', 'v1.0', '');
  v_agent := (v_result->>'agent_id')::uuid;
  if (select name from public.agents where id = v_agent) <> 'Momentum' then raise exception 'FAIL: name not trimmed'; end if;
  if (select count(*) from public.audit_log where user_id = v_owner) <> 2 then raise exception 'FAIL: audit entries'; end if;

  -- 2. Agent names are unique per owner, ignoring case; a refused save leaves nothing behind.
  blocked := false;
  begin perform public.create_agent_with_version(v_owner, 'MOMENTUM', '', 'v1.0', ''); exception when sqlstate 'VA001' then blocked := true; end;
  if not blocked then raise exception 'FAIL: duplicate name allowed'; end if;
  if (select count(*) from public.agents where user_id = v_owner) <> 1 then raise exception 'FAIL: half-saved agent'; end if;

  -- 3. Another owner may use the same name, but can't add versions to someone else's agent.
  perform public.create_agent_with_version(v_other, 'Momentum', '', 'v1.0', '');
  blocked := false;
  begin perform public.create_agent_version(v_other, v_agent, 'v2', ''); exception when sqlstate 'VA404' then blocked := true; end;
  if not blocked then raise exception 'FAIL: version added to another user''s agent'; end if;

  -- 4. Version labels are unique per agent, ignoring case and spaces.
  blocked := false;
  begin perform public.create_agent_version(v_owner, v_agent, ' V1.0 ', ''); exception when sqlstate 'VA002' then blocked := true; end;
  if not blocked then raise exception 'FAIL: duplicate label allowed'; end if;
  perform public.create_agent_version(v_owner, v_agent, 'v1.1', 'new prompt');
  if (select count(*) from public.agent_versions where agent_id = v_agent) <> 2 then raise exception 'FAIL: version count'; end if;

  -- 5. Only the server's key can call the functions.
  if has_function_privilege('anon', 'public.create_agent_version(uuid, uuid, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.create_agent_with_version(uuid, text, text, text, text)', 'execute') then
    raise exception 'FAIL: API role can call agent functions';
  end if;

  raise notice 'ALL CHECKS PASSED';
end;
$$;

rollback;
