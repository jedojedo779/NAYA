create or replace function naya_private.request_withdrawal(p_amount bigint, p_method text, p_account text, p_op_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
 uid uuid:=auth.uid();
 w public.wallets;
 h public.host_profiles;
 r public.withdrawal_requests;
 op text;
 payout_rate numeric;
 min_coins bigint;
 max_coins bigint;
 cash numeric;
 method_clean text:=lower(trim(coalesce(p_method,'')));
 account_clean text:=left(trim(coalesce(p_account,'')),200);
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_amount<=0 then raise exception 'BAD_AMOUNT'; end if;
 if method_clean not in ('instapay','vodafone','vodafone_cash','bank') then raise exception 'BAD_METHOD'; end if;
 if coalesce(account_clean,'')='' then raise exception 'ACCOUNT_REQUIRED'; end if;
 if coalesce(length(trim(p_op_key)),0)<8 or length(p_op_key)>120 then raise exception 'BAD_IDEMPOTENCY_KEY'; end if;
 op:=uid::text||':withdraw:'||p_op_key;
 perform pg_advisory_xact_lock(hashtextextended(op,0));
 select * into r from public.withdrawal_requests where op_key=op;
 if found then return to_jsonb(r); end if;
 select * into h from public.host_profiles where user_id=uid and approved_at is not null and not suspended;
 if not found then raise exception 'NOT_ELIGIBLE'; end if;
 select coalesce(nullif(settings->>'payoutRate','')::numeric,0),
        coalesce(nullif(settings->>'minConvertCoins','')::bigint,0),
        coalesce(nullif(settings->>'maxConvertCoins','')::bigint,0)
 into payout_rate,min_coins,max_coins
 from public.platform_settings where id=true;
 if payout_rate<=0 then raise exception 'RATE_MISSING'; end if;
 if min_coins>0 and p_amount<min_coins then raise exception 'BELOW_MIN'; end if;
 if max_coins>0 and p_amount>max_coins then raise exception 'ABOVE_MAX'; end if;
 select * into w from public.wallets where user_id=uid for update;
 if not found or w.earnings<p_amount then raise exception 'NOT_ENOUGH_EARNINGS'; end if;
 cash:=round(p_amount*payout_rate,2);
 update public.wallets set earnings=earnings-p_amount,updated_at=clock_timestamp()
 where user_id=uid returning * into w;
 insert into public.withdrawal_requests(host_id,amount,status,refunded,method,account,money,rate,op_key)
 values(uid,p_amount,'pending',false,method_clean,account_clean,cash,payout_rate,op)
 returning * into r;
 insert into public.ledger(user_id,kind,amount,balance_after,note,ref_id,actor_id,op_key)
 values(uid,'withdraw_request',-p_amount,w.earnings,'طلب تحويل أرباح',r.id::text,uid,op||':debit');
 return to_jsonb(r);
end
$function$;
