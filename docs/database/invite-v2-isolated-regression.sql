-- Manual isolated production regression: use an authorized database operator.
-- All synthetic writes are rolled back inside a subtransaction, even on success.
-- No real user rows are read or altered; no emails are sent.
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 invitation uuid; stories integer[]; r jsonb; denied boolean;
begin
 begin
  insert into auth.users(id,aud,role,is_anonymous,raw_app_meta_data)
    select x,'authenticated','authenticated',true,'{"kd_isolated_rollback_test":"invite-v2-regression"}'::jsonb from unnest(array[a,b,c]) x;
  select array_agg(story_id order by story_id) into stories from (
   select distinct on (story_id) story_id from kafadengi_private.question_versions
   where content->>'publishedAt'<=to_char(now() at time zone 'Europe/Istanbul','YYYY-MM-DD')
   order by story_id,version desc limit 10
  ) s;
  if cardinality(stories) is distinct from 10 then raise exception 'fixture requires ten published questions'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',true)::text,true);
  execute 'set local role authenticated';
  insert into public.secure_votes(story_id,voter_id,choice) select x,a,0 from unnest(stories[1:9]) x;
  denied:=false;
  begin perform public.kafa_story_create_v2(); exception when raise_exception then if sqlerrm='Ten answers required' then denied:=true; else raise; end if; end;
  if not denied then raise exception 'early invite creation'; end if;
  insert into public.secure_votes(story_id,voter_id,choice) values(stories[10],a,0);
  invitation:=(public.kafa_story_create_v2()->>'id')::uuid;
  if invitation is null then raise exception 'invite creation failed'; end if;
  denied:=false;
  begin perform public.kafa_story_finish(invitation); exception when raise_exception then if sqlerrm='Invitation unavailable' then denied:=true; else raise; end if; end;
  if not denied then raise exception 'owner completed own invite'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated','is_anonymous',true)::text,true);
  r:=public.kafa_get_invite(invitation);
  if r->>'status' is distinct from 'pending' or (r->>'answered')::int is distinct from 0 or r ? 'owner_choices' then raise exception 'pending invite response'; end if;
  insert into public.secure_votes(story_id,voter_id,choice) select x,b,case when i<=8 then 0 else 1 end from unnest(stories[1:9]) with ordinality t(x,i);
  denied:=false;
  begin perform public.kafa_story_finish(invitation); exception when raise_exception then if sqlerrm='Ten common answers required' then denied:=true; else raise; end if; end;
  if not denied then raise exception 'early invitation completion'; end if;
  insert into public.secure_votes(story_id,voter_id,choice) values(stories[10],b,1);
  r:=public.kafa_story_finish(invitation);
  if r->>'status' is distinct from 'completed' or (r->>'same_count')::int is distinct from 8 or r ? 'owner_choices' then raise exception 'incorrect aggregate result'; end if;
  denied:=false;
  begin perform public.kafa_story_finish(invitation); exception when raise_exception then if sqlerrm='Invitation unavailable' then denied:=true; else raise; end if; end;
  if not denied then raise exception 'repeated completion'; end if;
  if public.kafa_revoke_invite(invitation) then raise exception 'recipient revoked owner invite'; end if;
  perform set_config('request.jwt.claim.sub',c::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated','is_anonymous',true)::text,true);
  if public.kafa_story_result(invitation)->>'status' is distinct from 'unavailable' then raise exception 'outsider result leak'; end if;
  if public.kafa_my_invites() is distinct from '[]'::jsonb then raise exception 'outsider history leak'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','is_anonymous',true)::text,true);
  r:=public.kafa_story_result(invitation);
  if r->>'status' is distinct from 'completed' or (r->>'same_count')::int is distinct from 8 then raise exception 'owner result unavailable'; end if;
  if not public.kafa_revoke_invite(invitation) then raise exception 'owner revocation failed'; end if;
  if public.kafa_story_result(invitation)->>'status' is distinct from 'unavailable' then raise exception 'revoked result exposed'; end if;
  execute 'reset role';
  raise exception using errcode='ZK001',message='all isolated assertions passed; rollback fixtures';
 exception when sqlstate 'ZK001' then
  raise notice 'PASS: v2 invitation lifecycle; fixtures rolled back';
 end;
 if exists(select 1 from auth.users where id=any(array[a,b,c])) or exists(select 1 from public.kafa_invites where id=invitation) then raise exception 'fixture rollback failed'; end if;
end
$test$;
