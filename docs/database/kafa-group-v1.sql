create schema kafa_group_private;
revoke all on schema kafa_group_private from public, anon, authenticated;
grant usage on schema kafa_group_private to authenticated;
create table kafa_group_private.groups (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 label text not null check(char_length(label) between 1 and 40),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days'
);
create table kafa_group_private.members (
 group_id uuid not null references kafa_group_private.groups(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 nickname text not null check(char_length(nickname) between 1 and 24),
 answers smallint[] not null check(cardinality(answers)=10 and array_ndims(answers)=1 and array_lower(answers,1)=1 and array_position(answers,null) is null and answers <@ array[0,1,2,3]::smallint[]),
 created_at timestamptz not null default now(),
 primary key(group_id,user_id)
);
create index kafa_group_owner_idx on kafa_group_private.groups(owner_id,expires_at);
create index kafa_group_member_user_idx on kafa_group_private.members(user_id);
create index kafa_group_expiry_idx on kafa_group_private.groups(expires_at);
alter table kafa_group_private.groups enable row level security;
alter table kafa_group_private.members enable row level security;
revoke all on all tables in schema kafa_group_private from public,anon,authenticated;
create function kafa_group_private.operate(p_action text,p_id uuid,p_label text,p_nickname text,p_answers smallint[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g kafa_group_private.groups%rowtype; n integer; mine boolean; people jsonb; scores jsonb; avg_score numeric;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if p_action not in ('create','join','get','leave','list') or p_action is null then raise exception 'Invalid action'; end if;
 if p_action in ('create','join') then
  if p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 24 or p_answers is null or cardinality(p_answers)<>10 or array_ndims(p_answers)<>1 or array_lower(p_answers,1)<>1 or array_position(p_answers,null) is not null or not(p_answers <@ array[0,1,2,3]::smallint[]) then raise exception 'Invalid answers or nickname'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,83421));
 end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label,'expires_at',x.expires_at,'owner',x.owner_id=u) order by x.created_at desc) from kafa_group_private.groups x join kafa_group_private.members m on m.group_id=x.id where m.user_id=u and x.expires_at>now()),'[]'::jsonb);
 end if;
 if p_action='create' then
  if p_label is null or char_length(btrim(p_label)) not between 1 and 40 then raise exception 'Invalid group name'; end if;
  if (select count(*) from kafa_group_private.groups where owner_id=u and expires_at>now())>=3 then raise exception 'Group limit'; end if;
  delete from kafa_group_private.groups where expires_at<=now();
  insert into kafa_group_private.groups(owner_id,label) values(u,btrim(p_label)) returning * into g;
  p_id:=g.id;
 else
  select * into g from kafa_group_private.groups where id=p_id and expires_at>now() for update;
  if not found then return jsonb_build_object('status','unavailable'); end if;
 end if;
 select exists(select 1 from kafa_group_private.members where group_id=g.id and user_id=u) into mine;
 if p_action='leave' then
  if g.owner_id=u then delete from kafa_group_private.groups where id=g.id;
  elsif mine then delete from kafa_group_private.members where group_id=g.id and user_id=u;
  end if;
  return jsonb_build_object('status','left');
 end if;
 if p_action in ('create','join') and not mine then
  if (select count(*) from kafa_group_private.members where group_id=g.id)>=20 then raise exception 'Group full'; end if;
  if (select count(*) from kafa_group_private.members m join kafa_group_private.groups x on x.id=m.group_id where m.user_id=u and x.expires_at>now())>=20 then raise exception 'Membership limit'; end if;
  if exists(select 1 from kafa_group_private.members where group_id=g.id and lower(nickname)=lower(btrim(p_nickname))) then raise exception 'Nickname taken'; end if;
  insert into kafa_group_private.members(group_id,user_id,nickname,answers) values(g.id,u,btrim(p_nickname),p_answers);
  mine:=true;
 end if;
 select count(*) into n from kafa_group_private.members where group_id=g.id;
 if not mine then return jsonb_build_object('status','join','label',g.label,'full',n>=20,'expires_at',g.expires_at); end if;
 if n>=3 then
  select jsonb_agg(jsonb_build_object('nickname',nickname,'self',user_id=u) order by created_at,user_id) into people from kafa_group_private.members where group_id=g.id;
  with pairs as (select a.nickname as a,b.nickname as b,(select count(*)*10 from generate_series(1,10) s(i) where a.answers[s.i]=b.answers[s.i]) as score from kafa_group_private.members a join kafa_group_private.members b on a.group_id=b.group_id and a.user_id<b.user_id where a.group_id=g.id)
  select jsonb_agg(jsonb_build_object('a',a,'b',b,'score',score) order by score desc,a,b),round(avg(score)) into scores,avg_score from pairs;
 end if;
 return jsonb_build_object('status',case when n>=3 then 'ready' else 'waiting' end,'id',g.id,'label',g.label,'count',n,'owner',g.owner_id=u,'expires_at',g.expires_at,'people',coalesce(people,'[]'::jsonb),'pairs',coalesce(scores,'[]'::jsonb),'score',avg_score);
end $$;
revoke all on function kafa_group_private.operate(text,uuid,text,text,smallint[]) from public,anon,authenticated;
grant execute on function kafa_group_private.operate(text,uuid,text,text,smallint[]) to authenticated;
create function public.kafa_group_v1(p_action text,p_id uuid default null,p_label text default null,p_nickname text default null,p_answers smallint[] default null) returns jsonb language sql security invoker set search_path='' as $$ select kafa_group_private.operate(p_action,p_id,p_label,p_nickname,p_answers) $$;
revoke all on function public.kafa_group_v1(text,uuid,text,text,smallint[]) from public,anon,authenticated;
grant execute on function public.kafa_group_v1(text,uuid,text,text,smallint[]) to authenticated;
