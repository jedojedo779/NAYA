
-- NAYA launch hardening: final call settlement and admin/payment access controls.
create or replace function naya_private.end_call(p_call uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  c public.calls;
  hp public.host_profiles;
  cw public.wallets;
  hw public.wallets;
  secs int;
  mins int;
  required_cost bigint := 0;
  cost bigint := 0;
  hc bigint := 0;
  pc bigint := 0;
  pct numeric := 60;
  billable boolean := false;
  partial_settlement boolean := false;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into c from public.calls where id = p_call for update;
  if not found then raise exception 'CALL_NOT_FOUND'; end if;
  if uid not in (c.caller_id, c.callee_id) then raise exception 'NOT_CALL_PARTICIPANT'; end if;
  if c.status = 'completed' then return to_jsonb(c); end if;
  if c.status <> 'active' then raise exception 'CALL_NOT_ACTIVE'; end if;

  secs := greatest(0, floor(extract(epoch from (clock_timestamp() - coalesce(c.started_at, clock_timestamp()))))::int);
  billable := c.caller_connected_at is not null and c.callee_connected_at is not null and secs > 0;

  if billable then
    mins := greatest(1, ceil(secs / 60.0)::int);
    required_cost := mins * c.rate;
    select * into hp from public.host_profiles
      where user_id = c.callee_id and approved_at is not null and not suspended;
    if not found then
      required_cost := 0;
      billable := false;
    end if;
  end if;

  if required_cost > 0 then
    perform 1 from public.wallets
      where user_id in (c.caller_id, c.callee_id)
      order by user_id for update;
    select * into cw from public.wallets where user_id = c.caller_id;
    select * into hw from public.wallets where user_id = c.callee_id;

    if cw.user_id is null or hw.user_id is null then
      cost := 0;
      partial_settlement := true;
    else
      cost := least(required_cost, greatest(0, coalesce(cw.balance, 0)));
      partial_settlement := cost < required_cost;
    end if;

    if cost > 0 then
      pct := greatest(0, least(100, coalesce(
        (select nullif(settings->>'hostShare', '')::numeric
         from public.platform_settings where id = true), 60
      )));
      hc := round(cost * pct / 100.0);
      pc := cost - hc;

      update public.wallets
        set balance = balance - cost, updated_at = clock_timestamp()
        where user_id = c.caller_id returning * into cw;
      update public.wallets
        set earnings = earnings + hc, updated_at = clock_timestamp()
        where user_id = c.callee_id returning * into hw;

      insert into public.ledger(user_id, kind, amount, balance_after, note, ref_id, actor_id, op_key)
      values(c.caller_id, 'call_spend', -cost, cw.balance, 'مكالمة فيديو',
        c.id::text, c.caller_id, 'call:' || c.id::text || ':debit')
      on conflict(op_key) do nothing;

      insert into public.ledger(user_id, kind, amount, balance_after, note, ref_id, actor_id, op_key)
      values(c.callee_id, 'call_earning', hc, hw.earnings, 'أرباح مكالمة فيديو',
        c.id::text, c.caller_id, 'call:' || c.id::text || ':credit')
      on conflict(op_key) do nothing;
    end if;
  end if;

  update public.calls
    set status = 'completed',
        ended_at = clock_timestamp(),
        duration_sec = secs,
        billed_minutes = case when cost > 0 then least(mins, greatest(1, ceil(cost / greatest(c.rate, 1)::numeric)::int)) else 0 end,
        coins_spent = cost,
        host_earnings = hc,
        platform_fee = pc,
        settlement_state = case
          when partial_settlement then 'partial'
          when cost = 0 and billable and c.rate > 0 then 'insufficient'
          else 'settled'
        end
    where id = p_call returning * into c;

  if cost > 0 then
    insert into public.notifications(user_id, type, title_ar, title_en, body_ar, body_en, link)
    values
      (c.caller_id, 'call', 'انتهت المكالمة', 'Call ended',
        'تم خصم ' || cost || ' كوينز', 'Charged ' || cost || ' coins', '/wallet'),
      (c.callee_id, 'earning', 'أرباح جديدة', 'New earnings',
        'أضيف ' || hc || ' إلى أرباحك', 'Added ' || hc || ' to your earnings', '/host');
  end if;
  return to_jsonb(c);
end
$function$;

drop policy if exists "admins read audit logs" on public.admin_audit_logs;
drop policy if exists "owner reads audit logs" on public.admin_audit_logs;
create policy "owner reads audit logs"
on public.admin_audit_logs
for select
to authenticated
using ((select public.naya_is_owner()));

revoke all on function public.naya_is_owner() from public, anon;
grant execute on function public.naya_is_owner() to authenticated;

revoke execute on function public.naya_submit_topup(text, text, text, text, text, text) from anon;
grant execute on function public.naya_submit_topup(text, text, text, text, text, text) to authenticated;

update public.payment_methods
set hidden = true
where coalesce(trim(account), '') = '';
