begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); t uuid; j jsonb;
begin
 insert into auth.users(id) values(a),(b),(c);
 perform set_config('request.jwt.claim.sub',a::text,true);
 j:=public.kafa_quiz_v1('create',null,'İpek','0000000000');
 t:=(j->>'id')::uuid;
 assert j->>'status'='owner' and not (j ? 'answers');
 begin perform public.kafa_quiz_v1('play',t,'A','1111111111');raise exception 'failed';exception when others then if sqlerrm<>'own_quiz' then raise; end if;end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert public.kafa_quiz_v1('get',t)->>'status'='ready';
 assert public.kafa_quiz_v1('play',t,'Ali','1100000000')->>'score'='8';
 assert public.kafa_quiz_v1('play',t,'Ali','0000000000')->>'score'='8';
 perform public.kafa_quiz_v1('close',t);
 perform set_config('request.jwt.claim.sub',c::text,true);
 assert public.kafa_quiz_v1('get',t)->>'board' is null;
 assert public.kafa_quiz_v1('play',t,'C','0000000000')->'board'->0->>'score'='10';
 assert not has_table_privilege('authenticated','kafa_quiz.games','SELECT');
 assert not has_function_privilege('anon','public.kafa_quiz_v1(text,uuid,text,text)','EXECUTE');
 delete from auth.users where id=a;
 assert public.kafa_quiz_v1('get',t)->>'status'='missing';
 assert not exists(select from kafa_quiz.scores where game=t);
end $$;
rollback;
