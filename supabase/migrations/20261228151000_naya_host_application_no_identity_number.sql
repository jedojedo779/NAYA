-- Host applications must not request or retain government identity numbers.
create or replace function naya_private.submit_host_application(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare uid uuid:=auth.uid(); p public.profiles; a public.host_applications;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into p from public.profiles where id=uid and not suspended;
 if not found then raise exception 'ACCOUNT_SUSPENDED'; end if;
 if coalesce(nullif(p_payload->>'fullName',''),'')='' then raise exception 'NAME_REQUIRED'; end if;
 if coalesce(nullif(p_payload->>'age','')::int,0)<18 then raise exception 'AGE_RESTRICTED'; end if;
 if coalesce((p_payload->>'termsAccepted')::boolean,false) is not true then raise exception 'TERMS_REQUIRED'; end if;
 select * into a from public.host_applications where user_id=uid for update;
 if found and a.status not in ('rejected','info') then raise exception 'APPLICATION_ALREADY_PENDING'; end if;
 insert into public.host_applications(user_id,status,full_name,country,age,id_number,payout_method,payout_account,bio,terms_accepted,created_at)
 values(uid,'pending',left(p_payload->>'fullName',120),left(coalesce(p_payload->>'country',''),80),(p_payload->>'age')::int,null,left(coalesce(p_payload->>'payoutMethod',''),40),left(coalesce(p_payload->>'payoutAccount',''),200),left(coalesce(p_payload->>'bio',''),1000),true,clock_timestamp())
 on conflict(user_id) do update set status='pending',full_name=excluded.full_name,country=excluded.country,age=excluded.age,id_number=null,payout_method=excluded.payout_method,payout_account=excluded.payout_account,bio=excluded.bio,terms_accepted=true,admin_note=null,reviewed_at=null,decided_by=null
 returning * into a;
 return to_jsonb(a);
end $function$;
