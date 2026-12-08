-- Kafadengi: private, single-recipient friend comparison invitations.
-- Run in the Supabase SQL Editor as project owner. No existing votes are changed.
begin;
create table if not exists public.kafa_invites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid references auth.users(id) on delete cascade,
  question_ids integer[] not null check (cardinality(question_ids)=10),
  owner_choices integer[] not null check (cardinality(owner_choices)=10),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  completed_at timestamptz,
  same_count integer check (same_count between 0 and 10),
  revoked boolean not null default false
);
alter table public.kafa_invites enable row level security;
revoke all on public.kafa_invites from public, anon, authenticated;
create index if not exists kafa_invites_owner_idx on public.kafa_invites(owner_id,created_at desc);

create or replace function public.kafa_create_invite()
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := auth.uid(); ids integer[]; choices integer[]; invitation uuid;
begin
  if u is null then raise exception 'Authentication required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
  if (select count(*) from public.kafa_invites where owner_id=u and created_at>now()-interval '24 hours')>=10 then
    raise exception 'Daily invite limit';
  end if;
  select array_agg(v.story_id order by v.story_id), array_agg(v.choice order by v.story_id)
    into ids,choices
    from (select story_id,choice from public.secure_votes where voter_id=u order by created_at desc nulls last,story_id desc limit 10) v;
  if coalesce(cardinality(ids),0)<10 then raise exception 'Ten answers required'; end if;
  insert into public.kafa_invites(owner_id,question_ids,owner_choices)
    values(u,ids,choices) returning id into invitation;
  return jsonb_build_object('id',invitation);
end; $$;

create or replace function public.kafa_get_invite(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); i public.kafa_invites%rowtype; n integer;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into i from public.kafa_invites where id=p_id;
  if not found or i.revoked or (i.recipient_id is not null and u<>i.owner_id and u<>i.recipient_id)
     or (i.completed_at is null and i.expires_at<=now()) then
    return jsonb_build_object('status','unavailable');
  end if;
  if i.completed_at is not null then
    return jsonb_build_object('status','completed','same_count',i.same_count,'total',10,'owner',u=i.owner_id);
  end if;
  select count(*) into n from public.secure_votes where voter_id=u and story_id=any(i.question_ids);
  return jsonb_build_object('status','pending','question_ids',i.question_ids,'answered',n,'owner',u=i.owner_id,'expires_at',i.expires_at);
end; $$;

create or replace function public.kafa_finish_invite(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); i public.kafa_invites%rowtype; n integer; matches integer;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into i from public.kafa_invites where id=p_id for update;
  if not found or i.revoked or i.owner_id=u or i.recipient_id is not null or i.expires_at<=now() then
    raise exception 'Invitation unavailable';
  end if;
  select count(*),count(*) filter(where v.choice=i.owner_choices[q.pos::integer]) into n,matches
  from unnest(i.question_ids) with ordinality as q(story_id,pos)
  join public.secure_votes v on v.story_id=q.story_id and v.voter_id=u;
  if n<>10 then raise exception 'Ten common answers required'; end if;
  update public.kafa_invites set recipient_id=u,completed_at=now(),same_count=matches where id=p_id;
  return jsonb_build_object('status','completed','same_count',matches,'total',10,'owner',false);
end; $$;

create or replace function public.kafa_my_invites()
returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',x.id,'created_at',x.created_at,'expires_at',x.expires_at,
 'status',case when x.completed_at is not null then 'completed' when x.expires_at<=now() then 'expired' else 'pending' end,
 'same_count',x.same_count) order by x.created_at desc),'[]'::jsonb)
 from (select * from public.kafa_invites where owner_id=auth.uid() and not revoked order by created_at desc limit 20) x;
$$;

create or replace function public.kafa_revoke_invite(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.kafa_invites set revoked=true where id=p_id and owner_id=auth.uid();
  return found;
end; $$;
revoke all on function public.kafa_create_invite() from public,anon,authenticated;
revoke all on function public.kafa_get_invite(uuid) from public,anon,authenticated;
revoke all on function public.kafa_finish_invite(uuid) from public,anon,authenticated;
revoke all on function public.kafa_my_invites() from public,anon,authenticated;
revoke all on function public.kafa_revoke_invite(uuid) from public,anon,authenticated;
grant execute on function public.kafa_create_invite() to authenticated;
grant execute on function public.kafa_get_invite(uuid) to authenticated;
grant execute on function public.kafa_finish_invite(uuid) to authenticated;
grant execute on function public.kafa_my_invites() to authenticated;
grant execute on function public.kafa_revoke_invite(uuid) to authenticated;
commit;
