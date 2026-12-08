
alter table kafadengi_private.discovery_reports add column if not exists review_status text not null default 'pending' check(review_status in ('pending','dismissed','upheld'));
alter table kafadengi_private.discovery_reports add column if not exists reviewed_at timestamptz;
create table if not exists kafadengi_private.discovery_suspensions(
 user_id uuid primary key references auth.users(id) on delete cascade,
 reason text not null check(reason in ('underage','spam','abuse','privacy','other')),
 created_at timestamptz not null default now()
);
create table if not exists kafadengi_private.moderation_log(
 id bigint generated always as identity primary key,
 item_type text not null check(item_type in ('story','report','profile')),
 item_id text not null,
 action text not null,
 created_at timestamptz not null default now()
);
alter table kafadengi_private.discovery_suspensions enable row level security;
alter table kafadengi_private.moderation_log enable row level security;
revoke all on kafadengi_private.discovery_suspensions,kafadengi_private.moderation_log from public,anon,authenticated;
create or replace function kafadengi_private.discovery_on_hold(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kafadengi_private.discovery_suspensions where user_id=p_user)
 or exists(select 1 from kafadengi_private.discovery_reports where reported=p_user and reason='underage' and review_status in ('pending','upheld'))
$$;
revoke all on function kafadengi_private.discovery_on_hold(uuid) from public,anon,authenticated;
create or replace function kafadengi_private.discovery_save(p_active boolean,p_adult boolean,p_purpose text,p_country text,p_scope text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p kafadengi_private.discovery_profiles%rowtype; a jsonb; n integer;
begin
 if u is null then raise exception 'Authentication required';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,11));
 if not coalesce(p_active,false) then
   update kafadengi_private.discovery_profiles set active=false,adult_confirmed=false,updated_at=now() where user_id=u;
   delete from kafadengi_private.discovery_interests where sender=u or recipient=u;
   return kafadengi_private.discovery_settings();
 end if;
 if not kafadengi_private.discovery_eligible(u) or not coalesce(p_adult,false) then raise exception 'Adult verified email membership required';end if;
 if kafadengi_private.discovery_on_hold(u) then raise exception 'Profile under moderation';end if;
 if p_purpose not in ('friend','conversation','professional') or p_country not in ('TR','GB','OTHER') or p_scope not in ('country','world') or (p_country='OTHER' and p_scope='country') then raise exception 'Invalid preferences';end if;
 select * into p from kafadengi_private.discovery_profiles where user_id=u;
 if p.snapshot_at is not null and p.snapshot_at>now()-interval '7 days' then a:=p.answers;
 else
  select coalesce(jsonb_object_agg(story_id::text,choice),'{}'::jsonb),count(*) into a,n from (select story_id,choice from public.secure_votes where voter_id=u order by story_id limit 250) v;
  if n<20 then raise exception 'Twenty answers required';end if;
 end if;
 insert into kafadengi_private.discovery_profiles(user_id,active,adult_confirmed,purpose,country,scope,snapshot_at,answers) values(u,true,true,p_purpose,p_country,p_scope,now(),a)
 on conflict(user_id) do update set active=true,adult_confirmed=true,purpose=excluded.purpose,country=excluded.country,scope=excluded.scope,updated_at=now(),answers=excluded.answers,snapshot_at=case when discovery_profiles.snapshot_at>now()-interval '7 days' then discovery_profiles.snapshot_at else now() end;
 return kafadengi_private.discovery_settings();
end;$$;
create or replace function kafadengi_private.discovery_candidates() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); own kafadengi_private.discovery_profiles%rowtype; result jsonb;
begin
 if u is null or not kafadengi_private.discovery_eligible(u) then return '[]'::jsonb;end if;
 select * into own from kafadengi_private.discovery_profiles where user_id=u and active and adult_confirmed;
 if not found or kafadengi_private.discovery_on_hold(u) then return '[]'::jsonb;end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',q.public_id,'score',q.score,'shared',q.shared_band,'interest',q.interest,'mutual',q.mutual,'incoming',q.incoming) order by q.mutual desc,q.incoming desc,q.score desc,q.public_id),'[]'::jsonb) into result from (
 select p.public_id, (round(10.0*m.same/m.n)*10)::int score,case when m.n>=50 then '50+' when m.n>=30 then '30+' else '20+' end shared_band,
 exists(select 1 from kafadengi_private.discovery_interests where sender=u and recipient=p.user_id) interest,
 (exists(select 1 from kafadengi_private.discovery_interests where sender=u and recipient=p.user_id) and exists(select 1 from kafadengi_private.discovery_interests where sender=p.user_id and recipient=u)) mutual,
 exists(select 1 from kafadengi_private.discovery_interests where sender=p.user_id and recipient=u) incoming
 from kafadengi_private.discovery_profiles p
 cross join lateral (select count(*) n,count(*) filter(where e.value=p.answers->e.key) same from jsonb_each(own.answers) e where p.answers ? e.key) m
 where p.user_id<>u and p.active and p.adult_confirmed and kafadengi_private.discovery_eligible(p.user_id)
 and p.purpose=own.purpose and (own.scope='world' or p.country=own.country) and (p.scope='world' or p.country=own.country)
 and m.n>=20 and m.same*100>=m.n*50
 and not exists(select 1 from kafadengi_private.discovery_blocks b where (b.blocker=u and b.blocked=p.user_id) or (b.blocker=p.user_id and b.blocked=u))
 and not kafadengi_private.discovery_on_hold(p.user_id)
 order by mutual desc,incoming desc,score desc,p.public_id limit 12
 ) q;
 return result;
end;$$;
create or replace function kafadengi_private.discovery_action(p_id uuid,p_action text,p_reason text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); target uuid;
begin
 if u is null or not kafadengi_private.discovery_eligible(u) then raise exception 'Membership required';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,12));
 select user_id into target from kafadengi_private.discovery_profiles where public_id=p_id;
 if target is null or target=u then raise exception 'Profile unavailable';end if;
 if p_action='withdraw' then
   delete from kafadengi_private.discovery_interests where sender=u and recipient=target;
 elsif p_action in ('block','report') then
   if p_action='report' then
     if not exists(select 1 from jsonb_array_elements(kafadengi_private.discovery_candidates()) e where e->>'id'=p_id::text) then raise exception 'Profile unavailable';end if;
     if p_reason not in ('underage','spam','abuse','privacy','other') or p_reason is null then raise exception 'Invalid report';end if;
     insert into kafadengi_private.discovery_reports(reporter,reported,reason) values(u,target,p_reason) on conflict do nothing;
   end if;
   insert into kafadengi_private.discovery_blocks(blocker,blocked) values(u,target) on conflict do nothing;
   delete from kafadengi_private.discovery_interests where (sender=u and recipient=target) or (sender=target and recipient=u);
 elsif p_action='interest' then
   if not exists(select 1 from jsonb_array_elements(kafadengi_private.discovery_candidates()) e where e->>'id'=p_id::text) then raise exception 'Profile unavailable';end if;
   if (select count(*) from kafadengi_private.discovery_interests where sender=u)>=20 then raise exception 'Interest limit';end if;
   insert into kafadengi_private.discovery_interests(sender,recipient) values(u,target) on conflict do nothing;
 else raise exception 'Invalid action';end if;
 return jsonb_build_object('ok',true);
end;$$;
create or replace view kafadengi_private.operator_metrics with (security_invoker=true) as
select now() as measured_at,
 (select count(*) from public.secure_votes) as answers,
 (select count(distinct voter_id) from public.secure_votes) as voters,
 (select count(*) from auth.users where not is_anonymous and email_confirmed_at is not null) as verified_members,
 (select count(distinct voter_id) from public.secure_votes where created_at>=now()-interval '7 days') as recent_voters,
 (select count(*) from public.secure_votes where created_at>=now()-interval '7 days') as recent_new_answers,
 (select count(*) from (select voter_id from public.secure_votes group by voter_id having count(*)>=4) x) as first_portraits,
 (select count(*) from (select voter_id from public.secure_votes group by voter_id having count(*)>=10) x) as invite_eligible,
 (select count(*) from public.kafa_invites where not revoked) as invites,
 (select count(*) from public.kafa_invites where completed_at is not null and not revoked) as completed_invites,
 (select count(*) from kafadengi_private.region_profiles) as region_participants,
 (select count(*) from kafadengi_private.discovery_profiles where active) as discovery_active,
 (select count(*) from kafadengi_private.story_submissions where status='pending') as pending_stories,
 (select count(*) from kafadengi_private.discovery_reports where review_status='pending') as pending_reports;
revoke all on kafadengi_private.operator_metrics from public,anon,authenticated;
create or replace view kafadengi_private.operator_story_queue with (security_invoker=true) as
 select id,title,body,source_url,status,created_at from kafadengi_private.story_submissions where status='pending';
revoke all on kafadengi_private.operator_story_queue from public,anon,authenticated;
create or replace view kafadengi_private.operator_report_queue with (security_invoker=true) as
 select r.reporter,r.reported,p.public_id,r.reason,r.review_status,r.created_at from kafadengi_private.discovery_reports r left join kafadengi_private.discovery_profiles p on p.user_id=r.reported where r.review_status='pending';
revoke all on kafadengi_private.operator_report_queue from public,anon,authenticated;
create or replace function kafadengi_private.operator_review_story(p_id uuid,p_status text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_status not in ('accepted','rejected') then raise exception 'Invalid decision';end if;
 update kafadengi_private.story_submissions set status=p_status where id=p_id and status='pending';
 if not found then return false;end if;
 insert into kafadengi_private.moderation_log(item_type,item_id,action) values('story',p_id::text,p_status);
 return true;
end;$$;
create or replace function kafadengi_private.operator_review_report(p_reporter uuid,p_reported uuid,p_decision text) returns boolean language plpgsql security invoker set search_path='' as $$
declare r text;
begin
 if p_decision not in ('dismissed','upheld') then raise exception 'Invalid decision';end if;
 update kafadengi_private.discovery_reports set review_status=p_decision,reviewed_at=now() where reporter=p_reporter and reported=p_reported and review_status='pending' returning reason into r;
 if not found then return false;end if;
 if p_decision='upheld' then
   insert into kafadengi_private.discovery_suspensions(user_id,reason) values(p_reported,r) on conflict(user_id) do nothing;
   update kafadengi_private.discovery_profiles set active=false where user_id=p_reported;
   delete from kafadengi_private.discovery_interests where sender=p_reported or recipient=p_reported;
 end if;
 insert into kafadengi_private.moderation_log(item_type,item_id,action) values('report',p_reporter::text||':'||p_reported::text,p_decision);
 return true;
end;$$;
revoke all on function kafadengi_private.operator_review_story(uuid,text),kafadengi_private.operator_review_report(uuid,uuid,text) from public,anon,authenticated;
