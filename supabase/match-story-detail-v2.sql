
alter table public.kafa_invites add column if not exists story_detail_version smallint not null default 1 check(story_detail_version in (1,2));
create table if not exists kafadengi_private.match_value_map(story_id integer not null,choice integer not null check(choice in (0,1)),trait text not null check(trait in ('empathy','autonomy','fairness','boundaries','trust','harmony','nuance','critical')),primary key(story_id,choice));
alter table kafadengi_private.match_value_map enable row level security;
revoke all on kafadengi_private.match_value_map from public,anon,authenticated;
insert into kafadengi_private.match_value_map(story_id,choice,trait) values (1,0,'empathy'),
(1,1,'autonomy'),
(2,0,'autonomy'),
(2,1,'empathy'),
(3,0,'fairness'),
(3,1,'empathy'),
(4,0,'autonomy'),
(4,1,'empathy'),
(5,0,'boundaries'),
(5,1,'trust'),
(6,0,'empathy'),
(6,1,'autonomy'),
(7,0,'fairness'),
(7,1,'harmony'),
(8,0,'autonomy'),
(8,1,'fairness'),
(9,0,'autonomy'),
(9,1,'empathy'),
(10,0,'autonomy'),
(10,1,'boundaries'),
(11,0,'fairness'),
(11,1,'nuance'),
(12,0,'harmony'),
(12,1,'autonomy'),
(13,0,'critical'),
(13,1,'empathy'),
(14,0,'empathy'),
(14,1,'fairness'),
(15,0,'harmony'),
(15,1,'fairness'),
(16,0,'fairness'),
(16,1,'nuance'),
(17,0,'empathy'),
(17,1,'fairness'),
(18,0,'critical'),
(18,1,'empathy'),
(19,0,'empathy'),
(19,1,'boundaries'),
(20,0,'autonomy'),
(20,1,'harmony'),
(21,0,'autonomy'),
(21,1,'fairness'),
(22,0,'harmony'),
(22,1,'autonomy'),
(23,0,'boundaries'),
(23,1,'empathy'),
(24,0,'critical'),
(24,1,'boundaries'),
(25,0,'autonomy'),
(25,1,'fairness'),
(26,0,'empathy'),
(26,1,'fairness'),
(27,0,'empathy'),
(27,1,'boundaries'),
(28,0,'nuance'),
(28,1,'critical'),
(29,0,'empathy'),
(29,1,'autonomy'),
(30,0,'harmony'),
(30,1,'autonomy'),
(31,0,'fairness'),
(31,1,'nuance'),
(32,0,'fairness'),
(32,1,'nuance'),
(33,0,'fairness'),
(33,1,'nuance'),
(34,0,'autonomy'),
(34,1,'harmony'),
(35,0,'harmony'),
(35,1,'fairness'),
(36,0,'autonomy'),
(36,1,'boundaries'),
(37,0,'empathy'),
(37,1,'fairness'),
(38,0,'autonomy'),
(38,1,'harmony'),
(39,0,'empathy'),
(39,1,'boundaries'),
(40,0,'empathy'),
(40,1,'fairness'),
(41,0,'harmony'),
(41,1,'autonomy'),
(42,0,'harmony'),
(42,1,'autonomy'),
(43,0,'harmony'),
(43,1,'fairness'),
(44,0,'harmony'),
(44,1,'fairness'),
(45,0,'empathy'),
(45,1,'nuance'),
(46,0,'empathy'),
(46,1,'fairness'),
(47,0,'harmony'),
(47,1,'nuance'),
(48,0,'boundaries'),
(48,1,'harmony'),
(49,0,'boundaries'),
(49,1,'autonomy'),
(50,0,'fairness'),
(50,1,'nuance'),
(51,0,'fairness'),
(51,1,'harmony'),
(52,0,'harmony'),
(52,1,'autonomy'),
(53,0,'autonomy'),
(53,1,'nuance'),
(54,0,'harmony'),
(54,1,'boundaries') on conflict(story_id,choice) do nothing;
create or replace function kafadengi_private.match_story_create_v2() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 result:=kafadengi_private.match_story_create();
 update public.kafa_invites set story_detail_version=2 where id=(result->>'id')::uuid and owner_id=auth.uid();
 return result;
end;$$;
revoke all on function kafadengi_private.match_story_create_v2() from public,anon,authenticated;
grant execute on function kafadengi_private.match_story_create_v2() to authenticated;
create or replace function public.kafa_story_create_v2() returns jsonb language sql security invoker set search_path='' as $$select kafadengi_private.match_story_create_v2();$$;
revoke all on function public.kafa_story_create_v2() from public,anon,authenticated;
grant execute on function public.kafa_story_create_v2() to authenticated;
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
   if i.story_detail_version=2 then
     with paired as (
       select t.theme,v.choice,i.owner_choices[q.pos::integer] as owner_choice,
       case when v.choice=2 then 'critical' when v.choice=3 then 'nuance' else mv.trait end as trait
       from unnest(i.question_ids) with ordinality q(story_id,pos)
       join public.secure_votes v on v.story_id=q.story_id and v.voter_id=u
       left join kafadengi_private.match_themes t on t.story_id=q.story_id
       left join kafadengi_private.match_value_map mv on mv.story_id=q.story_id and mv.choice=v.choice
     ), groups as (
       select theme,count(*) n,count(*) filter(where choice=owner_choice) same
       from paired where theme is not null group by theme having count(*)>=3
     ), values_shared as (
       select trait,count(*) n from paired where choice=owner_choice and trait is not null group by trait having count(*)>=3
     )
     select summary || jsonb_build_object('version',2,'topics',coalesce((select jsonb_agg(jsonb_build_object('theme',theme,'total',n,'same',same) order by n desc,theme) from groups),'[]'::jsonb),'values',coalesce((select jsonb_agg(jsonb_build_object('trait',trait,'count',n) order by n desc,trait) from values_shared),'[]'::jsonb)) into summary;
   end if;
   update public.kafa_invites set story_summary=summary where id=p_id;
 end if;
 return kafadengi_private.match_story_result(p_id);
end;$$;
