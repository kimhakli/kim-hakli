
alter table public.kafa_invites add column if not exists story_opt_in boolean not null default false;
alter table public.kafa_invites add column if not exists story_summary jsonb;
create table if not exists kafadengi_private.match_themes(story_id integer primary key,theme text not null check(theme in ('people','fairness','daily')));
alter table kafadengi_private.match_themes enable row level security;
revoke all on kafadengi_private.match_themes from public,anon,authenticated;
insert into kafadengi_private.match_themes(story_id,theme) values (50,'daily'),
(51,'people'),
(52,'people'),
(53,'daily'),
(54,'daily'),
(45,'people'),
(46,'fairness'),
(47,'daily'),
(48,'people'),
(49,'daily'),
(40,'fairness'),
(41,'daily'),
(42,'fairness'),
(43,'fairness'),
(44,'daily'),
(35,'daily'),
(36,'daily'),
(37,'daily'),
(38,'people'),
(39,'daily'),
(30,'people'),
(31,'fairness'),
(32,'daily'),
(33,'fairness'),
(34,'fairness'),
(25,'fairness'),
(26,'fairness'),
(27,'people'),
(28,'daily'),
(29,'people'),
(20,'people'),
(21,'fairness'),
(22,'daily'),
(23,'people'),
(24,'daily'),
(15,'people'),
(16,'fairness'),
(17,'daily'),
(18,'daily'),
(19,'daily'),
(10,'people'),
(11,'fairness'),
(12,'people'),
(13,'fairness'),
(14,'daily'),
(1,'daily'),
(2,'people'),
(3,'fairness'),
(4,'daily'),
(5,'people'),
(6,'people'),
(7,'fairness'),
(8,'fairness'),
(9,'daily') on conflict(story_id) do nothing;
create or replace function kafadengi_private.match_story_create() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 result:=public.kafa_create_invite();
 update public.kafa_invites set story_opt_in=true where id=(result->>'id')::uuid and owner_id=auth.uid();
 return result;
end;$$;
create or replace function kafadengi_private.match_story_result(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); i public.kafa_invites%rowtype;
begin
 if u is null then raise exception 'Authentication required';end if;
 select * into i from public.kafa_invites where id=p_id and not revoked and completed_at is not null and (owner_id=u or recipient_id=u);
 if not found then return jsonb_build_object('status','unavailable');end if;
 return jsonb_build_object('status','completed','same_count',i.same_count,'total',10,'owner',u=i.owner_id,'insights',i.story_summary);
end;$$;
create or replace function kafadengi_private.match_story_finish(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();i public.kafa_invites%rowtype; result jsonb; summary jsonb;
begin
 if u is null then raise exception 'Authentication required';end if;
 -- Lock the invitation and recipient vote rows in the same transaction as the score and summary.
 select * into i from public.kafa_invites where id=p_id for update;
 if not found or i.revoked or i.owner_id=u or i.recipient_id is not null or i.expires_at<=now() then raise exception 'Invitation unavailable';end if;
 perform 1 from public.secure_votes where voter_id=u and story_id=any(i.question_ids) order by story_id for share;
 result:=public.kafa_finish_invite(p_id);
 select * into i from public.kafa_invites where id=p_id and recipient_id=u and not revoked;
 if not found then raise exception 'Invitation unavailable';end if;
 if i.story_opt_in then
   with paired as (
    select t.theme,v.choice,i.owner_choices[q.pos::integer] as owner_choice
    from unnest(i.question_ids) with ordinality q(story_id,pos)
    join public.secure_votes v on v.story_id=q.story_id and v.voter_id=u
    left join kafadengi_private.match_themes t on t.story_id=q.story_id
   ), grouped as (
    select theme,count(*) n,count(*) filter(where choice=owner_choice) same
    from paired where theme is not null group by theme having count(*)>=3
   ), highs as (
    select theme from grouped where same>=3 and same*4>=n*3 order by same::numeric/n desc,n desc,theme limit 1
   ), lows as (
    select theme from grouped where n-same>=3 and same*2<=n order by same::numeric/n,n desc,theme limit 1
   )
   select jsonb_strip_nulls(jsonb_build_object('common_theme',(select theme from highs),'different_theme',(select theme from lows),
   'shared_style',case when (select count(*) from paired where choice=owner_choice and choice=3)>=3 then 'nuance' when (select count(*) from paired where choice=owner_choice and choice=2)>=3 then 'critical' when (select count(*) from paired where choice=owner_choice and choice in (0,1))>=6 then 'decisive' else null end)) into summary;
   update public.kafa_invites set story_summary=summary where id=p_id;
 end if;
 return kafadengi_private.match_story_result(p_id);
end;$$;
revoke all on function kafadengi_private.match_story_create(),kafadengi_private.match_story_result(uuid),kafadengi_private.match_story_finish(uuid) from public,anon,authenticated;
grant execute on function kafadengi_private.match_story_create(),kafadengi_private.match_story_result(uuid),kafadengi_private.match_story_finish(uuid) to authenticated;
create or replace function public.kafa_story_create() returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.match_story_create();$$;
create or replace function public.kafa_story_result(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.match_story_result(p_id);$$;
create or replace function public.kafa_story_finish(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.match_story_finish(p_id);$$;
revoke all on function public.kafa_story_create(),public.kafa_story_result(uuid),public.kafa_story_finish(uuid) from public,anon,authenticated;
grant execute on function public.kafa_story_create(),public.kafa_story_result(uuid),public.kafa_story_finish(uuid) to authenticated;
