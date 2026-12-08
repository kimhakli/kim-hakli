create or replace function kafadengi_private.discovery_settings() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); p kafadengi_private.discovery_profiles%rowtype; n integer;
begin
 if u is null then raise exception 'Authentication required';end if;
 select * into p from kafadengi_private.discovery_profiles where user_id=u;
 select count(*) into n from public.secure_votes where voter_id=u;
 return jsonb_build_object('eligible',kafadengi_private.discovery_eligible(u),'active',coalesce(p.active,false),'on_hold',kafadengi_private.discovery_on_hold(u),'purpose',coalesce(p.purpose,'friend'),'country',coalesce(p.country,'TR'),'scope',coalesce(p.scope,'world'),'answered',n,'snapshot_at',p.snapshot_at);
end;$$;
