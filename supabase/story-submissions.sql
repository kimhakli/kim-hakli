
create table if not exists kafadengi_private.story_submissions(
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(char_length(title) between 5 and 120),
 body text not null check(char_length(body) between 25 and 2000),
 source_url text check(source_url is null or (char_length(source_url)<=500 and source_url ~ '^https?://[^[:space:]]+$')),
 status text not null default 'pending' check(status in ('pending','accepted','rejected')),
 created_at timestamptz not null default now()
);
alter table kafadengi_private.story_submissions enable row level security;
revoke all on kafadengi_private.story_submissions from public,anon,authenticated;
create index if not exists story_submissions_author_idx on kafadengi_private.story_submissions(author_id,created_at desc);
create index if not exists story_submissions_queue_idx on kafadengi_private.story_submissions(status,created_at);
create or replace function kafadengi_private.submit_story(p_title text,p_body text,p_source text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t text:=btrim(coalesce(p_title,'')); b text:=btrim(coalesce(p_body,'')); src text:=nullif(btrim(coalesce(p_source,'')),''); sid uuid;
begin
 if u is null or not kafadengi_private.discovery_eligible(u) then raise exception 'Verified membership required';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,31));
 if (select count(*) from kafadengi_private.story_submissions where author_id=u and created_at>=now()-interval '24 hours')>=3 then raise exception 'Daily submission limit';end if;
 if char_length(t) not between 5 and 120 or char_length(b) not between 25 and 2000 then raise exception 'Invalid length';end if;
 if src is not null and (char_length(src)>500 or src !~ '^https?://[^[:space:]]+$') then raise exception 'Invalid URL';end if;
 insert into kafadengi_private.story_submissions(author_id,title,body,source_url) values(u,t,b,src) returning id into sid;
 return jsonb_build_object('id',sid,'status','pending');
end;$$;
revoke all on function kafadengi_private.submit_story(text,text,text) from public,anon,authenticated;
grant execute on function kafadengi_private.submit_story(text,text,text) to authenticated;
create or replace function public.kafa_submit_story(p_title text,p_body text,p_source text default null)
returns jsonb language sql security invoker set search_path='' as $$ select kafadengi_private.submit_story(p_title,p_body,p_source); $$;
revoke all on function public.kafa_submit_story(text,text,text) from public,anon,authenticated;
grant execute on function public.kafa_submit_story(text,text,text) to authenticated;
