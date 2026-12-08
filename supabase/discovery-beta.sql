
create table if not exists kafadengi_private.discovery_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 public_id uuid not null unique default gen_random_uuid(),
 active boolean not null default false,
 adult_confirmed boolean not null default false,
 purpose text not null check(purpose in ('friend','conversation','professional')),
 country text not null check(country in ('TR','GB','OTHER')),
 scope text not null check(scope in ('country','world')),
 updated_at timestamptz not null default now(),
 snapshot_at timestamptz,
 answers jsonb not null default '{}'::jsonb,
 check (jsonb_typeof(answers)='object')
);
create table if not exists kafadengi_private.discovery_blocks(
 blocker uuid references auth.users(id) on delete cascade, blocked uuid references auth.users(id) on delete cascade,
 created_at timestamptz default now(), primary key(blocker,blocked),check(blocker<>blocked)
);
create table if not exists kafadengi_private.discovery_reports(
 reporter uuid references auth.users(id) on delete cascade, reported uuid references auth.users(id) on delete cascade,
 reason text not null check(reason in ('underage','spam','abuse','privacy','other')),
 created_at timestamptz default now(), primary key(reporter,reported),check(reporter<>reported)
);
create table if not exists kafadengi_private.discovery_interests(
 sender uuid references auth.users(id) on delete cascade, recipient uuid references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(sender,recipient),check(sender<>recipient)
);
create index if not exists discovery_active_idx on kafadengi_private.discovery_profiles(purpose,country) where active;
create index if not exists discovery_interest_recipient_idx on kafadengi_private.discovery_interests(recipient);
create index if not exists discovery_block_blocked_idx on kafadengi_private.discovery_blocks(blocked);
create index if not exists discovery_report_reported_idx on kafadengi_private.discovery_reports(reported);
alter table kafadengi_private.discovery_profiles enable row level security;
alter table kafadengi_private.discovery_blocks enable row level security;
alter table kafadengi_private.discovery_reports enable row level security;
alter table kafadengi_private.discovery_interests enable row level security;
revoke all on kafadengi_private.discovery_profiles,kafadengi_private.discovery_blocks,kafadengi_private.discovery_reports,kafadengi_private.discovery_interests from public,anon,authenticated;
create or replace function kafadengi_private.discovery_eligible(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=p_user and not is_anonymous and email_confirmed_at is not null)
$$;
create or replace function kafadengi_private.discovery_settings() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p kafadengi_private.discovery_profiles%rowtype; n integer;
begin
 if u is null then raise exception 'Authentication required';end if;
 select * into p from kafadengi_private.discovery_profiles where user_id=u;
 select count(*) into n from public.secure_votes where voter_id=u;
 return jsonb_build_object('eligible',kafadengi_private.discovery_eligible(u),'active',coalesce(p.active,false),'purpose',coalesce(p.purpose,'friend'),'country',coalesce(p.country,'TR'),'scope',coalesce(p.scope,'world'),'answered',n,'snapshot_at',p.snapshot_at);
end;$$;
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
 if not found then return '[]'::jsonb;end if;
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
 and not exists(select 1 from kafadengi_private.discovery_reports r where r.reported=p.user_id and r.reason='underage')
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
revoke all on function kafadengi_private.discovery_eligible(uuid),kafadengi_private.discovery_settings(),kafadengi_private.discovery_save(boolean,boolean,text,text,text),kafadengi_private.discovery_candidates(),kafadengi_private.discovery_action(uuid,text,text) from public,anon,authenticated;
grant execute on function kafadengi_private.discovery_settings(),kafadengi_private.discovery_save(boolean,boolean,text,text,text),kafadengi_private.discovery_candidates(),kafadengi_private.discovery_action(uuid,text,text) to authenticated;
create or replace function public.kafa_discovery_settings() returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.discovery_settings();$$;
create or replace function public.kafa_discovery_save(p_active boolean,p_adult boolean,p_purpose text,p_country text,p_scope text) returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.discovery_save(p_active,p_adult,p_purpose,p_country,p_scope);$$;
create or replace function public.kafa_discovery_candidates() returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.discovery_candidates();$$;
create or replace function public.kafa_discovery_action(p_id uuid,p_action text,p_reason text default null) returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.discovery_action(p_id,p_action,p_reason);$$;
revoke all on function public.kafa_discovery_settings(),public.kafa_discovery_save(boolean,boolean,text,text,text),public.kafa_discovery_candidates(),public.kafa_discovery_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.kafa_discovery_settings(),public.kafa_discovery_save(boolean,boolean,text,text,text),public.kafa_discovery_candidates(),public.kafa_discovery_action(uuid,text,text) to authenticated;
