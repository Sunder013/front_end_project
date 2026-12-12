-- Run as the development database owner after applying the migration:
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
-- Fixture accounts are never emailed; everything rolls back, including on rerun.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values
 ('a1000000-0000-4000-8000-000000000001','rls-a@example.invalid',now(),'{"name":"User A","role":"admin"}'),
 ('a1000000-0000-4000-8000-000000000002','rls-b@example.invalid',now(),'{"name":"User B"}'),
 ('a1000000-0000-4000-8000-000000000003','rls-admin@example.invalid',now(),'{"name":"Test Admin"}');
update public.profiles set role='admin' where auth_user_id='a1000000-0000-4000-8000-000000000003';

insert into public.incidents(id,owner_id,scenario,title,severity,metrics,prediction,recommendation,impact,risk,rollback)
values
 ('b1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','traffic_spike','User A incident','high','{}','{}','Investigate','Synthetic only','None','Reset demo'),
 ('b1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','slow_endpoint','User B incident','high','{}','{}','Investigate','Synthetic only','None','Reset demo');
insert into public.notifications(id,user_id,incident_id,title,message)
values
 ('c1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001','A','Test'),
 ('c1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002','B','Test');
insert into public.audit_log(actor_id,event_type) values ('a1000000-0000-4000-8000-000000000003','rls.fixture');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$
declare v_count integer;
begin
  if (select role from public.profiles where auth_user_id='a1000000-0000-4000-8000-000000000001') <> 'user' then
    raise exception 'FAIL: untrusted signup metadata assigned Admin';
  end if;
  if exists(select 1 from public.profiles where auth_user_id='a1000000-0000-4000-8000-000000000002') then
    raise exception 'FAIL: User A can read User B profile';
  end if;
  update public.profiles set name='Edited A' where auth_user_id='a1000000-0000-4000-8000-000000000001';
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'FAIL: own name edit denied'; end if;
  update public.profiles set name='Hijacked B' where auth_user_id='a1000000-0000-4000-8000-000000000002';
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'FAIL: cross-account name edit succeeded'; end if;
  begin
    update public.profiles set role='admin' where auth_user_id='a1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL: role self-elevation succeeded';
  exception when insufficient_privilege then null;
  end;
  if exists(select 1 from public.incidents where id='b1000000-0000-4000-8000-000000000002') then
    raise exception 'FAIL: unrelated incident readable';
  end if;
  if not exists(select 1 from public.incidents where id='b1000000-0000-4000-8000-000000000001') then
    raise exception 'FAIL: own incident unreadable';
  end if;
  if exists(select 1 from public.audit_log) then raise exception 'FAIL: User can read admin audit'; end if;
  if exists(select 1 from public.notifications where id='c1000000-0000-4000-8000-000000000002') then
    raise exception 'FAIL: unrelated alert readable';
  end if;
  update public.notifications set read=true where id='c1000000-0000-4000-8000-000000000002';
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'FAIL: cross-user alert mutation succeeded'; end if;
  update public.notifications set read=true where id='c1000000-0000-4000-8000-000000000001';
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'FAIL: own alert cannot be marked read'; end if;
  begin
    update public.notifications set user_id='a1000000-0000-4000-8000-000000000001' where id='c1000000-0000-4000-8000-000000000002';
    raise exception 'FAIL: notification reassignment succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.decide_incident('b1000000-0000-4000-8000-000000000001','approved','Unauthorized');
    raise exception 'FAIL: User approval RPC succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_simulation('{}','{}');
    raise exception 'FAIL: User simulation RPC succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.request_incident_approval('b1000000-0000-4000-8000-000000000001', null, null);
    raise exception 'FAIL: User approval retry RPC succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.reset_demo();
    raise exception 'FAIL: User reset RPC succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.audit_log(actor_id,event_type) values('a1000000-0000-4000-8000-000000000001','forged');
    raise exception 'FAIL: User can forge audit';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: User isolation, own edits, metadata role denial and privileged mutation denial';
end;
$$;

select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
  if exists(select 1 from public.incidents where id='b1000000-0000-4000-8000-000000000001') then
    raise exception 'FAIL: User B can read User A incident';
  end if;
  raise notice 'PASS: reciprocal cross-account isolation';
end; $$;

select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$
declare
  v_result jsonb; v_created jsonb; v_repeat jsonb;
  v_incident uuid; v_original_denial uuid; v_pending uuid; v_reading uuid;
begin
  if not exists(select 1 from public.profiles where auth_user_id='a1000000-0000-4000-8000-000000000002') then
    raise exception 'FAIL: trusted Admin cannot inspect profiles';
  end if;
  if not exists(select 1 from public.audit_log where event_type='rls.fixture') then
    raise exception 'FAIL: trusted Admin cannot read audit';
  end if;
  v_created := public.record_simulation(
    '{"id":"b1000000-0000-4000-8000-000000000003","owner_id":"a1000000-0000-4000-8000-000000000002","scenario":"failed_logins","title":"Login anomaly","severity":"high","metrics":{},"prediction":{},"recommendation":"Review","impact":"Synthetic","risk":"Low","rollback":"Reset"}',
    '{"request_rate":75,"latency_ms":130,"error_rate":1,"failed_logins":110}');
  v_repeat := public.record_simulation(
    '{"owner_id":"a1000000-0000-4000-8000-000000000002","scenario":"failed_logins","title":"Login anomaly","severity":"high","metrics":{},"prediction":{},"recommendation":"Review","impact":"Synthetic","risk":"Low","rollback":"Reset"}',
    '{"request_rate":75,"latency_ms":130,"error_rate":1,"failed_logins":110}');
  if v_created->>'id' <> v_repeat->>'id' then raise exception 'FAIL: duplicate scenario produced a second incident'; end if;
  if not exists(select 1 from public.notifications where incident_id=(v_created->>'id')::uuid and user_id=auth.uid()) then
    raise exception 'FAIL: initiating Admin did not receive notification';
  end if;
  v_incident := (v_created->>'id')::uuid;
  v_result := public.decide_incident(v_incident, 'denied', 'Original denial');
  v_original_denial := (v_result->'approval'->>'id')::uuid;
  select id into v_reading from public.metrics order by timestamp desc, id desc limit 1;
  v_result := public.request_incident_approval(v_incident, v_original_denial, v_reading);
  v_pending := (v_result->'approval'->>'id')::uuid;
  if v_pending is null or v_pending = v_original_denial
    or v_result->'incident'->>'status' <> 'pending' then
    raise exception 'FAIL: retry did not create a new approval on the incident';
  end if;
  if not exists(select 1 from public.audit_log where event_type = 'action.approval_requested'
    and details->>'previous_denial_id' = v_original_denial::text) then
    raise exception 'FAIL: new request audit is missing';
  end if;
  begin
    perform public.request_incident_approval(v_incident, v_original_denial, v_reading);
    raise exception 'FAIL: duplicate retry succeeded';
  exception when sqlstate 'P0003' then null;
  end;
  begin
    perform public.decide_incident(v_incident, 'approved', 'Stale decision form');
    raise exception 'FAIL: decision without the current approval ID succeeded';
  exception when unique_violation then null;
  end;
  v_result := public.decide_incident(v_incident, 'approved', 'Reverified', v_pending);
  if v_result->'incident'->>'status' <> 'resolved' or v_result->'approval'->>'id' <> v_pending::text
    or not exists(select 1 from public.approvals where id = v_original_denial and reason = 'Original denial') then
    raise exception 'FAIL: retry approval did not preserve the previous denial';
  end if;
  v_result := public.decide_incident('b1000000-0000-4000-8000-000000000002','denied','Normal readings');
  v_original_denial := (v_result->'approval'->>'id')::uuid;
  select id into v_reading from public.metrics order by timestamp desc, id desc limit 1;
  begin
    perform public.request_incident_approval('b1000000-0000-4000-8000-000000000002', v_original_denial, v_reading);
    raise exception 'FAIL: retry with a normal reading succeeded';
  exception when sqlstate 'P0003' then null;
  end;
  v_result := public.decide_incident('b1000000-0000-4000-8000-000000000001','approved','Reviewed synthetic finding');
  if v_result->'incident'->>'status' <> 'resolved' then raise exception 'FAIL: approval did not resolve incident'; end if;
  if v_result->'approval'->>'actor_id' <> 'a1000000-0000-4000-8000-000000000003' then raise exception 'FAIL: wrong actor'; end if;
  if not exists(select 1 from public.audit_log where event_type='action.approved' and details->>'incident_id'='b1000000-0000-4000-8000-000000000001') then
    raise exception 'FAIL: approval has no matching audit';
  end if;
  begin
    perform public.decide_incident('b1000000-0000-4000-8000-000000000001','denied','Replay');
    raise exception 'FAIL: duplicate decision accepted';
  exception when unique_violation then null;
  end;
  if (select count(*) from public.approvals where incident_id='b1000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'FAIL: duplicate changed approval count';
  end if;
  perform public.reset_demo();
  if not exists(select 1 from public.audit_log where event_type='demo.reset') then raise exception 'FAIL: reset unaudited'; end if;
  if not exists(select 1 from public.incidents where id='b1000000-0000-4000-8000-000000000001') then raise exception 'FAIL: reset deleted history'; end if;
  raise notice 'PASS: Admin decision, immutable actor, duplicate rejection and reset history';
end;
$$;

reset role;
set local role anon;
select set_config('request.jwt.claims','{}',true);
do $$ begin
  begin
    perform public.reset_demo();
    raise exception 'FAIL: anonymous caller can reset';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: anonymous profile access';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS: anonymous denial';
end; $$;

rollback;
