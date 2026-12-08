
create schema if not exists kafadengi_private;
revoke all on schema kafadengi_private from public,anon,authenticated;
grant usage on schema kafadengi_private to authenticated;
create table if not exists kafadengi_private.region_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 country text not null check(country in ('TR','GB','OTHER')),
 city text not null default '',
 updated_at timestamptz not null default now(),
 check ((country='TR' and city in ('','Istanbul','Ankara','Izmir','Bursa','Antalya','Adana','Konya','Gaziantep','Eskisehir')) or (country='GB' and city in ('','London','Manchester','Birmingham','Leeds','Glasgow','Edinburgh','Bristol','Liverpool')) or (country='OTHER' and city=''))
);
alter table kafadengi_private.region_profiles enable row level security;
revoke all on kafadengi_private.region_profiles from public,anon,authenticated;
create table if not exists kafadengi_private.region_snapshot_days(day date primary key);
create table if not exists kafadengi_private.region_snapshots(
 day date not null, country text not null, city text not null,
 story_id integer not null, choice integer not null, pct integer not null check(pct between 0 and 100),
 primary key(day,country,city,story_id,choice)
);
alter table kafadengi_private.region_snapshot_days enable row level security;
alter table kafadengi_private.region_snapshots enable row level security;
revoke all on kafadengi_private.region_snapshot_days,kafadengi_private.region_snapshots from public,anon,authenticated;
create or replace function kafadengi_private.region_settings()
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r kafadengi_private.region_profiles%rowtype; verified boolean;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select (not is_anonymous and email_confirmed_at is not null) into verified from auth.users where id=u;
 select * into r from kafadengi_private.region_profiles where user_id=u;
 return jsonb_build_object('eligible',coalesce(verified,false),'country',r.country,'city',r.city,'opted_in',r.user_id is not null);
end; $$;
create or replace function kafadengi_private.region_save(p_country text,p_city text,p_opt_in boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'Authentication required'; end if;
 if not coalesce(p_opt_in,false) then
   delete from kafadengi_private.region_profiles where user_id=u;
 else
   if not exists(select 1 from auth.users where id=u and not is_anonymous and email_confirmed_at is not null) then raise exception 'Verified membership required'; end if;
   insert into kafadengi_private.region_profiles(user_id,country,city) values(u,p_country,coalesce(p_city,''))
     on conflict(user_id) do update set country=excluded.country,city=excluded.city,updated_at=now();
 end if;
 return kafadengi_private.region_settings();
end; $$;
create or replace function kafadengi_private.region_refresh(p_day date)
returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from kafadengi_private.region_snapshot_days where day=p_day) then return; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('kafadengi_region_daily_snapshot',0));
 if exists(select 1 from kafadengi_private.region_snapshot_days where day=p_day) then return; end if;
 insert into kafadengi_private.region_snapshots(day,country,city,story_id,choice,pct)
 with eligible as (
 select p.user_id,p.country,p.city from kafadengi_private.region_profiles p join auth.users u on u.id=p.user_id where not u.is_anonymous and u.email_confirmed_at is not null
 ), base as (
 select v.story_id,v.choice,e.country,e.city from public.secure_votes v join eligible e on e.user_id=v.voter_id
 ), groups as (
 select story_id,choice,'WORLD'::text as country,''::text as city from base
 union all select story_id,choice,country,'' from base
 union all select story_id,choice,country,city from base where city<>''
 ), totals as (
 select country,city,story_id,count(*) as n from groups group by country,city,story_id having count(*)>=30
 ), counts as (
 select country,city,story_id,choice,count(*) as n from groups group by country,city,story_id,choice
 )
 select p_day,t.country,t.city,t.story_id,k.choice,(round(coalesce(c.n,0)*10.0/t.n)*10)::int
 from totals t cross join generate_series(0,3) as k(choice)
 left join counts c on c.country=t.country and c.city=t.city and c.story_id=t.story_id and c.choice=k.choice;
 insert into kafadengi_private.region_snapshot_days(day) values(p_day);
 delete from kafadengi_private.region_snapshots where day<p_day-1;
 delete from kafadengi_private.region_snapshot_days where day<p_day-1;
end; $$;
create or replace function kafadengi_private.region_compare()
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Europe/Istanbul')::date; r kafadengi_private.region_profiles%rowtype; result jsonb;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from kafadengi_private.region_profiles where user_id=u) then return jsonb_build_object('status','not_opted_in'); end if;
 select * into r from kafadengi_private.region_profiles where user_id=u;
 perform kafadengi_private.region_refresh(d);
 with targets as (
 select 'world'::text as scope,'WORLD'::text as country,''::text as city
 union all select 'country',r.country,'' where r.country<>'OTHER'
 union all select 'city',r.country,r.city where r.city<>''
 ), scores as (
 select t.scope,count(s.story_id) as n,avg(s.pct) as mean
 from targets t left join (kafadengi_private.region_snapshots s join public.secure_votes v on v.story_id=s.story_id and v.choice=s.choice and v.voter_id=u) on s.day=d and s.country=t.country and s.city=t.city
 group by t.scope
 )
 select jsonb_object_agg(scope,case when n>=10 then jsonb_build_object('status','ready','score',(round(mean/5)*5)::int,'questions',n) else jsonb_build_object('status','insufficient') end) into result from scores;
 return jsonb_build_object('status','ok','day',d,'scopes',result);
end; $$;
revoke all on function kafadengi_private.region_settings(),kafadengi_private.region_save(text,text,boolean),kafadengi_private.region_refresh(date),kafadengi_private.region_compare() from public,anon,authenticated;
grant execute on function kafadengi_private.region_settings(),kafadengi_private.region_save(text,text,boolean),kafadengi_private.region_compare() to authenticated;
create or replace function public.kafa_region_settings() returns jsonb language sql security invoker set search_path='' as $$ select kafadengi_private.region_settings(); $$;
create or replace function public.kafa_region_save(p_country text,p_city text,p_opt_in boolean) returns jsonb language sql security invoker set search_path='' as $$ select kafadengi_private.region_save(p_country,p_city,p_opt_in); $$;
create or replace function public.kafa_region_compare() returns jsonb language sql security invoker set search_path='' as $$ select kafadengi_private.region_compare(); $$;
revoke all on function public.kafa_region_settings(),public.kafa_region_save(text,text,boolean),public.kafa_region_compare() from public,anon,authenticated;
grant execute on function public.kafa_region_settings(),public.kafa_region_save(text,text,boolean),public.kafa_region_compare() to authenticated;
