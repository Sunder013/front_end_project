-- Apply to a development Supabase project before enabling cloud mode.
-- Public users never receive table INSERT/DELETE privileges or a role setter.
begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(auth_user_id, name, role)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'New user'), 80), 'user');
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger sentriova_profile_after_signup after insert on auth.users
for each row execute function private.handle_new_user();

-- Backfill existing identities as User; elevation remains an owner-only operation.
insert into public.profiles(auth_user_id,name)
select id,left(coalesce(nullif(trim(raw_user_meta_data->>'name'),''),'New user'),80)
from auth.users on conflict (auth_user_id) do nothing;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where auth_user_id = (select auth.uid()) and role = 'admin');
$$;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

create table public.metrics (
  id uuid primary key default gen_random_uuid(),
  timestamp timestamptz not null default now(),
  request_rate double precision not null check (request_rate between 0 and 1000000),
  latency_ms double precision not null check (latency_ms between 0 and 300000),
  error_rate double precision not null check (error_rate between 0 and 100),
  failed_logins integer not null check (failed_logins between 0 and 1000000)
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  timestamp timestamptz not null default now(),
  owner_id uuid references public.profiles(auth_user_id) on delete set null,
  scenario text not null check (scenario in ('traffic_spike','slow_endpoint','failed_logins')),
  title text not null check (length(title) between 1 and 200),
  severity text not null check (lower(severity) in ('low','medium','high')),
  status text not null default 'pending' check (status in ('pending','resolved','denied')),
  metrics jsonb not null check (jsonb_typeof(metrics) = 'object'),
  prediction jsonb not null check (jsonb_typeof(prediction) = 'object'),
  recommendation text not null,
  impact text not null,
  risk text not null,
  rollback text not null
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null unique references public.incidents(id),
  decision text not null check (decision in ('approved','denied')),
  actor_id uuid not null references public.profiles(auth_user_id),
  reason text not null check (length(trim(reason)) between 1 and 1000),
  timestamp timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(auth_user_id) on delete set null,
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  timestamp timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(auth_user_id) on delete cascade,
  incident_id uuid references public.incidents(id),
  title text not null,
  message text not null,
  timestamp timestamptz not null default now(),
  read boolean not null default false,
  unique(user_id, incident_id)
);

create index on public.incidents(owner_id,timestamp desc);
create index on public.incidents(timestamp desc);
create index on public.metrics(timestamp desc);
create index on public.audit_log(timestamp desc);
create index on public.notifications(user_id,timestamp desc);

alter table public.profiles enable row level security;
alter table public.metrics enable row level security;
alter table public.incidents enable row level security;
alter table public.approvals enable row level security;
alter table public.audit_log enable row level security;
alter table public.notifications enable row level security;

revoke all on public.profiles,public.metrics,public.incidents,public.approvals,public.audit_log,public.notifications from anon,authenticated;
grant select on public.profiles,public.metrics,public.incidents,public.approvals,public.audit_log,public.notifications to authenticated;
grant update(name) on public.profiles to authenticated;
grant update(read) on public.notifications to authenticated;

create policy profile_read on public.profiles for select to authenticated
using (auth_user_id = (select auth.uid()) or (select private.is_admin()));
create policy profile_edit_name on public.profiles for update to authenticated
using (auth_user_id = (select auth.uid())) with check (auth_user_id = (select auth.uid()));
create policy synthetic_health_read on public.metrics for select to authenticated using (true);
create policy incident_read on public.incidents for select to authenticated
using (owner_id = (select auth.uid()) or (select private.is_admin()));
create policy approval_admin_read on public.approvals for select to authenticated using ((select private.is_admin()));
create policy audit_admin_read on public.audit_log for select to authenticated using ((select private.is_admin()));
create policy own_notifications_read on public.notifications for select to authenticated
using (user_id = (select auth.uid()));
create policy own_notifications_mark_read on public.notifications for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.record_simulation(p_incident jsonb,p_metric jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_incident public.incidents;
  v_owner uuid;
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  if p_incident->>'scenario' is null or p_incident->>'scenario' not in ('traffic_spike','slow_endpoint','failed_logins') then
    raise exception 'Invalid scenario' using errcode = '22023';
  end if;
  -- Serialize same-scenario requests, then reuse pending findings to avoid alert floods.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sentriova:'||(p_incident->>'scenario'),0));
  select * into v_incident from public.incidents
  where scenario=p_incident->>'scenario' and status='pending' order by timestamp desc limit 1;
  if found then return to_jsonb(v_incident); end if;
  v_owner := nullif(p_incident->>'owner_id','')::uuid;
  insert into public.metrics(id,timestamp,request_rate,latency_ms,error_rate,failed_logins)
  values (coalesce((p_metric->>'id')::uuid,gen_random_uuid()),coalesce((p_metric->>'timestamp')::timestamptz,now()),
    (p_metric->>'request_rate')::double precision,(p_metric->>'latency_ms')::double precision,
    (p_metric->>'error_rate')::double precision,(p_metric->>'failed_logins')::integer);
  insert into public.incidents(id,timestamp,owner_id,scenario,title,severity,status,metrics,prediction,recommendation,impact,risk,rollback)
  values (coalesce((p_incident->>'id')::uuid,gen_random_uuid()),coalesce((p_incident->>'timestamp')::timestamptz,now()),v_owner,
    p_incident->>'scenario',p_incident->>'title',p_incident->>'severity','pending',p_incident->'metrics',
    p_incident->'prediction',p_incident->>'recommendation',p_incident->>'impact',p_incident->>'risk',p_incident->>'rollback')
  returning * into v_incident;
  insert into public.audit_log(actor_id,event_type,details)
  values (auth.uid(),'simulation.started',jsonb_build_object('incident_id',v_incident.id,'scenario',v_incident.scenario,'synthetic',true));
  insert into public.notifications(user_id,incident_id,title,message)
  select auth_user_id,v_incident.id,v_incident.title,'Synthetic anomaly detected. Review the incident details.'
  from public.profiles where role='admin' or auth_user_id=v_owner;
  return to_jsonb(v_incident);
end;
$$;

create function public.decide_incident(p_incident_id uuid,p_decision text,p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_incident public.incidents;
  v_approval public.approvals;
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('approved','denied') or p_reason is null or length(trim(p_reason)) not between 1 and 1000 then
    raise exception 'Invalid decision or reason' using errcode = '22023';
  end if;
  select * into v_incident from public.incidents where id=p_incident_id for update;
  if not found then raise exception 'Incident not found' using errcode = 'P0002'; end if;
  if v_incident.status <> 'pending' then raise exception 'Incident already decided' using errcode = '23505'; end if;
  insert into public.approvals(incident_id,decision,actor_id,reason)
  values(p_incident_id,p_decision,auth.uid(),trim(p_reason)) returning * into v_approval;
  update public.incidents set status = case when p_decision='approved' then 'resolved' else 'denied' end
  where id=p_incident_id returning * into v_incident;
  if p_decision='approved' then
    insert into public.metrics(request_rate,latency_ms,error_rate,failed_logins) values(75,130,1,2);
  end if;
  insert into public.audit_log(actor_id,event_type,details)
  values(auth.uid(),'action.'||p_decision,jsonb_build_object('incident_id',p_incident_id,'reason',trim(p_reason),'simulated',true));
  return jsonb_build_object('incident',to_jsonb(v_incident),'approval',to_jsonb(v_approval));
end;
$$;

create function public.reset_demo() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  -- All state changes are synthetic. History and decisions remain available.
  update public.incidents set status='resolved' where status='pending';
  insert into public.metrics(request_rate,latency_ms,error_rate,failed_logins) values(75,130,1,2);
  insert into public.audit_log(actor_id,event_type,details)
  values(auth.uid(),'demo.reset','{"history_retained":true,"simulated":true}'::jsonb);
  return jsonb_build_object('message','Synthetic baseline restored. Incident and audit history retained.');
end;
$$;

revoke all on function public.record_simulation(jsonb,jsonb),public.decide_incident(uuid,text,text),public.reset_demo() from public,anon;
grant execute on function public.record_simulation(jsonb,jsonb),public.decide_incident(uuid,text,text),public.reset_demo() to authenticated;

insert into public.metrics(request_rate,latency_ms,error_rate,failed_logins) values(75,130,1,2);
commit;
