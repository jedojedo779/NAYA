-- One-time 80-coin welcome credit for every existing non-admin profile,
-- plus the same idempotent grant for future profiles. Admin-team accounts are excluded.
create or replace function public.naya_grant_welcome_coins(p_user uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_balance bigint; v_key text := 'welcome-bonus-80:' || p_user::text;
begin
  if p_user is null then return; end if;
  if exists (select 1 from public.admin_team a where a.user_id=p_user and a.active=true
             and (a.expires_at is null or a.expires_at > clock_timestamp())) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_key,0));
  if exists (select 1 from public.ledger l where l.op_key=v_key) then return; end if;
  insert into public.wallets(user_id,balance,earnings,updated_at)
  values(p_user,0,0,clock_timestamp()) on conflict(user_id) do nothing;
  update public.wallets set balance=coalesce(balance,0)+80, updated_at=clock_timestamp()
  where user_id=p_user returning balance into v_balance;
  insert into public.ledger(user_id,kind,amount,balance_after,note,ref_id,actor_id,op_key)
  values(p_user,'welcome_bonus',80,v_balance,'هدية ترحيبية لاختبار نايا',null,null,v_key)
  on conflict(op_key) do nothing;
end $$;
revoke all on function public.naya_grant_welcome_coins(uuid) from public,anon,authenticated;

create or replace function public.naya_profile_welcome_bonus_trigger()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$ begin perform public.naya_grant_welcome_coins(new.id); return new; end $$;
revoke all on function public.naya_profile_welcome_bonus_trigger() from public,anon,authenticated;
drop trigger if exists naya_profile_welcome_bonus on public.profiles;
create trigger naya_profile_welcome_bonus after insert on public.profiles
for each row execute function public.naya_profile_welcome_bonus_trigger();

do $$ declare r record; begin
  for r in select id from public.profiles loop perform public.naya_grant_welcome_coins(r.id); end loop;
end $$;

-- Every new DM message also creates a durable in-app notification for its peers.
create or replace function public.naya_notify_new_chat_message()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_sender_name text; v_preview text;
begin
  select coalesce(p.display_name,'NAYA') into v_sender_name
  from public.profiles p where p.id=new.sender_id;
  v_preview := left(coalesce(nullif(new.content,''),'أرسل مرفقًا جديدًا'),120);
  insert into public.notifications(user_id,type,title_ar,title_en,body_ar,body_en,link)
  select m.user_id,'message','رسالة جديدة','New message',
         coalesce(v_sender_name,'مستخدم') || ': ' || v_preview,
         coalesce(v_sender_name,'A user') || ': ' || v_preview,
         '/messages/' || new.channel_id::text
  from public.app_channel_members m
  left join public.profiles recipient on recipient.id=m.user_id
  where m.channel_id=new.channel_id and m.user_id<>new.sender_id
    and coalesce(recipient.allow_messages,true)=true;
  return new;
end $$;
revoke all on function public.naya_notify_new_chat_message() from public,anon,authenticated;
drop trigger if exists naya_notify_new_chat_message on public.app_messages;
create trigger naya_notify_new_chat_message after insert on public.app_messages
for each row execute function public.naya_notify_new_chat_message();
