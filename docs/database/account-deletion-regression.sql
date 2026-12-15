-- Manual operator regression. The entire fixture is rolled back even on success.
-- Database only. Checks stored sessions and refresh tokens, not Auth API behavior or email delivery.
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); u uuid;
 ga uuid:=gen_random_uuid(); gb uuid:=gen_random_uuid();
 sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); fixture_session_id uuid;
 token_a text:=gen_random_uuid()::text; token_b text:=gen_random_uuid()::text;
 -- Explicit negative IDs keep the production sequence untouched.
 refresh_a bigint:=-1-(hashtextextended(token_a,0) & 9223372036854775807);
 refresh_b bigint:=-1-(hashtextextended(token_b,0) & 9223372036854775807);
 marker jsonb:=jsonb_build_object('kd_deletion_fixture',gen_random_uuid());
 request_id uuid; story integer; expected uuid[];
begin
 begin
  insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data)
   select x,'authenticated','authenticated',true,marker from unnest(array[a,b]) x;
  insert into auth.sessions(id,user_id) values(sa,a),(sb,b);
  insert into auth.refresh_tokens(id,user_id,session_id,token,revoked)
   values(refresh_a,a::text,sa,token_a,false),(refresh_b,b::text,sb,token_b,false);
  select story_id into strict story from (
   select distinct on(story_id) story_id,content from kafadengi_private.question_versions
   order by story_id,version desc
  ) latest where content->>'publishedAt'<=to_char(now() at time zone 'Europe/Istanbul','YYYY-MM-DD')
  order by story_id limit 1;
  foreach u in array array[a,b] loop
   perform set_config('request.jwt.claim.sub',u::text,true);
   perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','is_anonymous',true)::text,true);
   execute 'set local role authenticated';
   insert into public.secure_votes(voter_id,story_id,choice) values(u,story,0);
   insert into public.optional_usage_days(event_kind) values('visit');
   insert into public.privacy_requests(request_kind) values('delete_account') returning id into request_id;
   if (select count(id) from public.privacy_requests)<>1
    or not exists(select from public.privacy_requests where id=request_id and status='pending')
   then raise exception 'request isolation failed'; end if;
   execute 'reset role';
  end loop;
  insert into kafa_group_private.groups(id,owner_id,label) values(ga,a,'Fixture A'),(gb,b,'Fixture B');
  insert into kafa_group_private.members(group_id,user_id,nickname,answers)
   select g,x,case when x=a then 'Test A' else 'Test B' end,array_fill(0::smallint,array[10])
   from unnest(array[ga,gb]) g cross join unnest(array[a,b]) x;
  insert into kafadengi_private.discovery_interests(sender,recipient) values(a,b),(b,a);
  insert into kafadengi_private.discovery_greetings(sender,recipient,greeting) values(b,a,'hello');
  for phase in 1..2 loop
   if phase=2 then
    delete from auth.users where id=a and raw_app_meta_data=marker;
    if not found then raise exception 'fixture guard failed'; end if;
   end if;
   expected:=case when phase=1 then array[a,b] else array[b] end;
   foreach u in array array[a,b] loop
    fixture_session_id:=case when u=a then sa else sb end;
    if exists(select from auth.users where id=u)<>(u=any(expected))
     or exists(select from auth.sessions s where s.id=fixture_session_id and s.user_id=u)<>(u=any(expected))
     or exists(select from auth.refresh_tokens rt where rt.id in(refresh_a,refresh_b) and rt.user_id=u::text)<>(u=any(expected))
     or exists(select from public.privacy_requests where user_id=u)<>(u=any(expected))
     or exists(select from public.secure_votes where voter_id=u)<>(u=any(expected))
     or exists(select from kafadengi_private.vote_history where voter_id=u)<>(u=any(expected))
     or exists(select from public.optional_usage_days where user_id=u)<>(u=any(expected))
     or exists(select from kafa_group_private.groups where owner_id=u)<>(u=any(expected))
    then raise exception 'account dependency mismatch, phase %',phase; end if;
   end loop;
   if (select count(*) from kafa_group_private.members where group_id in(ga,gb))<>cardinality(expected)^2
    or not exists(select from kafa_group_private.members where group_id=gb and user_id=b)
    or (select count(*) from kafadengi_private.discovery_interests where a in(sender,recipient))<>(case when phase=1 then 2 else 0 end)
    or exists(select from kafadengi_private.discovery_greetings where sender=b and recipient=a)<>(phase=1)
   then raise exception 'shared data mismatch, phase %',phase; end if;
  end loop;
  raise sqlstate 'KD001' using message='intentional fixture rollback';
 exception when sqlstate 'KD001' then
  if sqlerrm<>'intentional fixture rollback' then raise; end if;
 end;
 if exists(select from auth.users where id in(a,b)) or exists(select from kafa_group_private.groups where id in(ga,gb))
    or exists(select from auth.sessions where id in(sa,sb))
    or exists(select from auth.refresh_tokens where id in(refresh_a,refresh_b))
 then raise exception 'rollback failed'; end if;
end
$test$;
