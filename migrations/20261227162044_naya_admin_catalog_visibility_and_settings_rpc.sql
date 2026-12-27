create policy "admin reads all coin packages" on public.coin_packages for select to authenticated using (exists (select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.packages']::text[])));
create policy "admin reads all payment methods" on public.payment_methods for select to authenticated using (exists (select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.methods']::text[])));
create policy "admin reads all gifts" on public.gifts for select to authenticated using (exists (select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.view','gifts.edit','gifts.pricing','gifts.toggle','gifts.upload']::text[])));
create policy "admin reads all gift categories" on public.gift_categories for select to authenticated using (exists (select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.view','gifts.edit','gifts.pricing']::text[])));

create or replace function naya_private.admin_update_settings(p_patch jsonb) returns jsonb language plpgsql security definer set search_path='' as $function$
declare actor uuid; current_settings jsonb;
begin
 if p_patch is null or jsonb_typeof(p_patch)<>'object' then raise exception 'BAD_SETTINGS_PATCH'; end if;
 begin actor:=naya_private.require_admin('settings.edit'); exception when others then actor:=naya_private.require_admin('settings.app'); end;
 update public.platform_settings set settings=coalesce(settings,'{}'::jsonb)||p_patch,updated_at=clock_timestamp() where id=true returning settings into current_settings;
 if not found then raise exception 'SETTINGS_NOT_FOUND'; end if;
 insert into public.admin_audit_logs(actor_id,action,details) values(actor,'settings.update',jsonb_build_object('keys',(select coalesce(jsonb_agg(k),'[]'::jsonb) from jsonb_object_keys(p_patch) k)));
 return current_settings;
end $function$;
create or replace function public.naya_admin_update_settings(p_patch jsonb) returns jsonb language sql set search_path='' as $function$ select naya_private.admin_update_settings(p_patch) $function$;
revoke all on function public.naya_admin_update_settings(jsonb) from public,anon;
grant execute on function public.naya_admin_update_settings(jsonb) to authenticated;
