begin;

alter table public.approvals
  drop constraint approvals_incident_id_key,
  drop constraint approvals_decision_check,
  alter column reason drop not null,
  add constraint approvals_decision_check
    check (decision in ('pending', 'approved', 'denied', 'cancelled')),
  add constraint approvals_pending_reason_check
    check ((decision = 'pending') = (reason is null));
create unique index approvals_one_pending_per_incident
  on public.approvals(incident_id) where decision = 'pending';
create index approvals_incident_history on public.approvals(incident_id, timestamp desc, id desc);

alter table public.incidents add column pending_approval_id uuid references public.approvals(id),
  add constraint incidents_pending_approval_check
    check (pending_approval_id is null or status = 'pending');

create function public.request_incident_approval(p_incident_id uuid, p_denial_id uuid, p_reading_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_incident public.incidents;
  v_approval public.approvals;
  v_metric public.metrics;
  v_checked timestamptz;
  v_denial_id uuid;
  v_scenario text;
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  select scenario into v_scenario from public.incidents where id = p_incident_id;
  if not found then raise exception 'Incident not found' using errcode = 'P0002'; end if;
  -- Match the lock used by record_simulation so retries cannot race a new finding.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sentriova:' || v_scenario, 0));
  select * into v_incident from public.incidents where id = p_incident_id for update;
  if v_incident.status <> 'denied' or exists (
    select 1 from public.incidents where scenario = v_scenario and status = 'pending'
  ) then
    raise exception 'Incident or scenario already awaiting review' using errcode = 'P0003';
  end if;
  select id into v_denial_id from public.approvals
  where incident_id = p_incident_id and decision = 'denied'
  order by timestamp desc, id desc limit 1;
  if v_denial_id is null or p_denial_id is distinct from v_denial_id then
    raise exception 'Denial changed' using errcode = 'P0003';
  end if;
  select * into v_metric from public.metrics order by timestamp desc, id desc limit 1;
  v_checked := clock_timestamp();
  -- FastAPI runs Isolation Forest. The RPC independently requires the same
  -- latest, fresh reading and an above-baseline signal for the target scenario.
  if v_metric.id is null or p_reading_id is distinct from v_metric.id
    or v_metric.timestamp not between greatest(
      coalesce((v_incident.metrics->>'timestamp')::timestamptz, v_incident.timestamp),
      v_checked - interval '5 minutes'
    ) and v_checked
    or not (case v_scenario
      when 'traffic_spike' then v_metric.request_rate > 115
      when 'slow_endpoint' then v_metric.latency_ms > 205 or v_metric.error_rate > 3
      when 'failed_logins' then v_metric.failed_logins > 7
      else false
    end) then
    raise exception 'Current reading changed or no longer supports the incident' using errcode = 'P0003';
  end if;

  insert into public.approvals(incident_id, decision, actor_id, timestamp)
  values (p_incident_id, 'pending', auth.uid(), v_checked) returning * into v_approval;
  update public.incidents set status = 'pending', pending_approval_id = v_approval.id
  where id = p_incident_id returning * into v_incident;
  insert into public.audit_log(actor_id, event_type, details)
  values (auth.uid(), 'action.approval_requested', jsonb_build_object(
    'incident_id', p_incident_id, 'approval_id', v_approval.id,
    'previous_denial_id', v_denial_id, 'reading_id', v_metric.id,
    'checked_at', v_checked, 'simulated', true
  ));
  return jsonb_build_object('incident', to_jsonb(v_incident), 'approval', to_jsonb(v_approval));
end;
$$;

drop function public.decide_incident(uuid,text,text);
create function public.decide_incident(
  p_incident_id uuid, p_decision text, p_reason text, p_approval_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_incident public.incidents;
  v_approval public.approvals;
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('approved','denied') or p_reason is null or length(trim(p_reason)) not between 1 and 1000 then
    raise exception 'Invalid decision or reason' using errcode = '22023';
  end if;
  select * into v_incident from public.incidents where id = p_incident_id for update;
  if not found then raise exception 'Incident not found' using errcode = 'P0002'; end if;
  if v_incident.status <> 'pending' or v_incident.pending_approval_id is distinct from p_approval_id then
    raise exception 'Incident already decided or approval request changed' using errcode = '23505';
  end if;
  if p_approval_id is null then
    insert into public.approvals(incident_id, decision, actor_id, reason, timestamp)
    values (p_incident_id, p_decision, auth.uid(), trim(p_reason), clock_timestamp()) returning * into v_approval;
  else
    update public.approvals set decision = p_decision, actor_id = auth.uid(),
      reason = trim(p_reason), timestamp = clock_timestamp()
    where id = p_approval_id and incident_id = p_incident_id and decision = 'pending'
    returning * into v_approval;
    if not found then raise exception 'Approval request changed' using errcode = '23505'; end if;
  end if;
  update public.incidents set status = case when p_decision = 'approved' then 'resolved' else 'denied' end,
    pending_approval_id = null
  where id = p_incident_id returning * into v_incident;
  if p_decision = 'approved' then
    insert into public.metrics(timestamp, request_rate, latency_ms, error_rate, failed_logins)
    values (clock_timestamp(), 75, 130, 1, 2);
  end if;
  insert into public.audit_log(actor_id, event_type, details)
  values (auth.uid(), 'action.' || p_decision, jsonb_build_object(
    'incident_id', p_incident_id, 'approval_id', v_approval.id, 'reason', trim(p_reason), 'simulated', true
  ));
  return jsonb_build_object('incident', to_jsonb(v_incident), 'approval', to_jsonb(v_approval));
end;
$$;

create or replace function public.reset_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  with resolved as (
    update public.incidents set status = 'resolved', pending_approval_id = null
    where status = 'pending' returning id
  )
  update public.approvals set decision = 'cancelled', reason = 'Simulation reset',
    actor_id = auth.uid(), timestamp = clock_timestamp()
  where decision = 'pending' and incident_id in (select id from resolved);
  insert into public.metrics(timestamp, request_rate, latency_ms, error_rate, failed_logins)
  values (clock_timestamp(), 75, 130, 1, 2);
  insert into public.audit_log(actor_id, event_type, details)
  values (auth.uid(), 'demo.reset', '{"history_retained":true,"simulated":true}'::jsonb);
  return jsonb_build_object('message', 'Synthetic baseline restored. Incident and audit history retained.');
end;
$$;

revoke all on function public.request_incident_approval(uuid,uuid,uuid),
  public.decide_incident(uuid,text,text,uuid) from public, anon;
grant execute on function public.request_incident_approval(uuid,uuid,uuid),
  public.decide_incident(uuid,text,text,uuid) to authenticated;

commit;
