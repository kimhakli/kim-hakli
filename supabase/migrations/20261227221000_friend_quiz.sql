create schema kafa_quiz;
revoke all on schema kafa_quiz from public, anon, authenticated;
create table kafa_quiz.games (
 id uuid primary key default gen_random_uuid(),
 creator uuid not null unique references auth.users(id) on delete cascade,
 nickname text not null,
 answers text not null check(answers ~ '^[01]{10}$'),
 expires timestamptz not null default now()+interval '7 days'
);
create table kafa_quiz.scores (
 game uuid references kafa_quiz.games on delete cascade,
 player uuid references auth.users(id) on delete cascade,
 nickname text not null,
 points smallint not null check(points between 0 and 10),
 primary key(game,player)
);
alter table kafa_quiz.games enable row level security;
alter table kafa_quiz.scores enable row level security;
revoke all on all tables in schema kafa_quiz from public, anon, authenticated;

-- v1 fixes the order of the 10 choices. Never return the answer key.
create function public.kafa_quiz_v1(op text, token uuid default null, nick text default null, picks text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid();
 g kafa_quiz.games%rowtype;
 mine int;
 board jsonb;
begin
 if u is null then raise exception 'auth_required'; end if;
 if op in ('create','play') then
   nick := btrim(nick);
   if nick is null or nick !~ '^[a-zA-ZçÇğĞıİöÖşŞüÜ0-9_ -]{1,16}$' or picks is null or picks !~ '^[01]{10}$'
     then raise exception 'invalid_entry'; end if;
 end if;
 if op='create' then
   delete from kafa_quiz.games where creator=u and expires<=now();
   insert into kafa_quiz.games(creator,nickname,answers) values(u,nick,picks)
     on conflict (creator) do nothing;
   token := null;
 elsif op='close' then
   delete from kafa_quiz.games where creator=u and id=token;
   return jsonb_build_object('status','closed');
 elsif op not in ('play','get') or op is null then raise exception 'bad_action';
 end if;
 if token is null and op in ('get','create') then
   select * into g from kafa_quiz.games where creator=u and expires>now();
 else
   select * into g from kafa_quiz.games where id=token and expires>now() for update;
 end if;
 if g.id is null then return jsonb_build_object('status','missing'); end if;
 if op='play' then
   if u=g.creator then raise exception 'own_quiz'; end if;
   if (select count(*) from kafa_quiz.scores where game=g.id)>=100 and
     not exists(select from kafa_quiz.scores where game=g.id and player=u) then
     return jsonb_build_object('status','full');
   end if;
   insert into kafa_quiz.scores(game,player,nickname,points)
     select g.id,u,nick,count(*) from generate_series(1,10) i
     where substr(g.answers,i,1)=substr(picks,i,1)
     on conflict(game,player) do nothing;
 end if;
 select points into mine from kafa_quiz.scores where game=g.id and player=u;
 if u=g.creator or mine is not null then
   select coalesce(jsonb_agg(jsonb_build_object('name',nickname,'score',points,'me',player=u)
     order by points desc,nickname,player),'[]'::jsonb) into board from kafa_quiz.scores where game=g.id;
 end if;
 return jsonb_build_object('status',case when u=g.creator then 'owner' when mine is null then 'ready' else 'done' end,
    'name',g.nickname,'id',g.id,'expires',g.expires,'score',mine,'board',board);
end $$;
revoke all on function public.kafa_quiz_v1(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.kafa_quiz_v1(text,uuid,text,text) to authenticated;
select cron.schedule('kafa-quiz-expiry','17 * * * *','delete from kafa_quiz.games where expires<=now()');
