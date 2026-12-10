-- Session 2.4: agents and versions.
--
-- supabase-js has no transactions, so the two writes that must succeed together (an agent and its
-- first version, plus their audit entries) happen inside database functions. The functions take the
-- caller's user id from the server (the signed session) and check ownership themselves; only the
-- server's secret key (service_role) may call them.

-- Names and labels are unique per owner regardless of case and surrounding spaces, as the
-- prototype promised ("You already have an agent called ...").
create unique index agents_user_name_key on public.agents (user_id, lower(btrim(name)));
create unique index agent_versions_agent_label_key on public.agent_versions (agent_id, lower(btrim(label)));

-- Error codes the server maps to friendly messages:
--   VA001 agent name taken, VA002 version label taken, VA404 agent not found (or not yours).

create or replace function public.create_agent_with_version(
  p_user_id uuid,
  p_name text,
  p_description text,
  p_label text,
  p_notes text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_agent_id uuid;
  v_version_id uuid;
begin
  begin
    insert into public.agents (user_id, name, description)
      values (p_user_id, btrim(p_name), btrim(coalesce(p_description, '')))
      returning id into v_agent_id;
  exception when unique_violation then
    raise exception 'agent name taken' using errcode = 'VA001';
  end;

  insert into public.agent_versions (agent_id, label, notes)
    values (v_agent_id, btrim(p_label), btrim(coalesce(p_notes, '')))
    returning id into v_version_id;

  insert into public.audit_log (user_id, action, target_type, target_id)
    values (p_user_id, 'agent.created', 'agent', v_agent_id),
           (p_user_id, 'version.created', 'agent_version', v_version_id);

  return jsonb_build_object('agent_id', v_agent_id, 'version_id', v_version_id);
end;
$$;

create or replace function public.create_agent_version(
  p_user_id uuid,
  p_agent_id uuid,
  p_label text,
  p_notes text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_version_id uuid;
begin
  -- Lock the agent row so two saves at once can't both pass the ownership check and race.
  perform 1 from public.agents where id = p_agent_id and user_id = p_user_id for update;
  if not found then
    raise exception 'agent not found' using errcode = 'VA404';
  end if;

  begin
    insert into public.agent_versions (agent_id, label, notes)
      values (p_agent_id, btrim(p_label), btrim(coalesce(p_notes, '')))
      returning id into v_version_id;
  exception when unique_violation then
    raise exception 'version label taken' using errcode = 'VA002';
  end;

  insert into public.audit_log (user_id, action, target_type, target_id)
    values (p_user_id, 'version.created', 'agent_version', v_version_id);

  return jsonb_build_object('agent_id', p_agent_id, 'version_id', v_version_id);
end;
$$;

revoke all on function public.create_agent_with_version(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.create_agent_version(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_agent_with_version(uuid, text, text, text, text) to service_role;
grant execute on function public.create_agent_version(uuid, uuid, text, text) to service_role;
