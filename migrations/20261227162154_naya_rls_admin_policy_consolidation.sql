-- Replace overlapping SELECT policies with one policy per table. Keep write scopes separate.
drop policy if exists "visible coin packages read" on public.coin_packages;
drop policy if exists "admin reads all coin packages" on public.coin_packages;
drop policy if exists "admin manages coin packages" on public.coin_packages;
create policy "coin packages read" on public.coin_packages for select to anon,authenticated using (not hidden or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.packages']::text[])));
create policy "admin inserts coin packages" on public.coin_packages for insert to authenticated with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.packages']::text[])));
create policy "admin updates coin packages" on public.coin_packages for update to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.packages']::text[]))) with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.packages']::text[])));
create policy "admin deletes coin packages" on public.coin_packages for delete to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.packages']::text[])));

drop policy if exists "visible payment methods read" on public.payment_methods;
drop policy if exists "admin reads all payment methods" on public.payment_methods;
drop policy if exists "admin manages payment methods" on public.payment_methods;
create policy "payment methods read" on public.payment_methods for select to anon,authenticated using (not hidden or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.methods']::text[])));
create policy "admin inserts payment methods" on public.payment_methods for insert to authenticated with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.methods']::text[])));
create policy "admin updates payment methods" on public.payment_methods for update to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.methods']::text[]))) with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.methods']::text[])));
create policy "admin deletes payment methods" on public.payment_methods for delete to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.methods']::text[])));

drop policy if exists "active gifts anon read" on public.gifts;
drop policy if exists "active gifts read" on public.gifts;
drop policy if exists "admin reads all gifts" on public.gifts;
drop policy if exists "admin manages gift catalog" on public.gifts;
create policy "gifts read" on public.gifts for select to anon,authenticated using (not hidden or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.view','gifts.edit','gifts.pricing','gifts.toggle','gifts.upload']::text[])));
create policy "admin inserts gifts" on public.gifts for insert to authenticated with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing','gifts.toggle','gifts.upload']::text[])));
create policy "admin updates gifts" on public.gifts for update to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing','gifts.toggle','gifts.upload']::text[]))) with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing','gifts.toggle','gifts.upload']::text[])));
create policy "admin deletes gifts" on public.gifts for delete to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['gifts.edit']::text[])));

drop policy if exists "visible gift categories read" on public.gift_categories;
drop policy if exists "admin reads all gift categories" on public.gift_categories;
drop policy if exists "admin manages gift categories" on public.gift_categories;
create policy "gift categories read" on public.gift_categories for select to anon,authenticated using (not hidden or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.view','gifts.edit','gifts.pricing']::text[])));
create policy "admin inserts gift categories" on public.gift_categories for insert to authenticated with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing']::text[])));
create policy "admin updates gift categories" on public.gift_categories for update to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing']::text[]))) with check (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing']::text[])));
create policy "admin deletes gift categories" on public.gift_categories for delete to authenticated using (exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.edit','gifts.pricing']::text[])));

drop policy if exists "call participants read" on public.calls;
drop policy if exists "admins read calls" on public.calls;
create policy "calls participants and admins read" on public.calls for select to authenticated using (caller_id=(select auth.uid()) or callee_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['wallet.reports','hosts.earnings','users.view']::text[])));

drop policy if exists "wallet owner reads own wallet" on public.wallets;
drop policy if exists "admins read wallets" on public.wallets;
create policy "wallet owners and admins read" on public.wallets for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms @> array['wallet.view']::text[])));

drop policy if exists "ledger owner reads own ledger" on public.ledger;
drop policy if exists "admins read ledger" on public.ledger;
create policy "ledger owners and admins read" on public.ledger for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['wallet.view','wallet.reports','hosts.earnings']::text[])));

drop policy if exists "own payments read" on public.payments;
drop policy if exists "admins read payments" on public.payments;
create policy "payment owners and admins read" on public.payments for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['wallet.view','wallet.reviewTopups','wallet.approveTopups','wallet.reports']::text[])));

drop policy if exists "gift participants read" on public.gift_transactions;
drop policy if exists "admins read gift transactions" on public.gift_transactions;
create policy "gift participants and admins read" on public.gift_transactions for select to authenticated using (from_id=(select auth.uid()) or to_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['gifts.view','wallet.reports','hosts.earnings']::text[])));

drop policy if exists "own host application read" on public.host_applications;
drop policy if exists "admins read host applications" on public.host_applications;
create policy "host applicants and admins read" on public.host_applications for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['hosts.view','hosts.decide','hosts.info']::text[])));

drop policy if exists "approved hosts public read" on public.host_profiles;
drop policy if exists "admins read host profiles" on public.host_profiles;
create policy "approved hosts public read" on public.host_profiles for select to anon using (not suspended and approved_at is not null);
create policy "approved hosts and admins read" on public.host_profiles for select to authenticated using ((not suspended and approved_at is not null) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['hosts.view','hosts.earnings','hosts.pricing','hosts.suspend']::text[])));

drop policy if exists "own withdrawal requests read" on public.withdrawal_requests;
drop policy if exists "admins read withdrawals" on public.withdrawal_requests;
create policy "withdrawal owners and admins read" on public.withdrawal_requests for select to authenticated using (host_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['hosts.reviewWithdraw','hosts.approveWithdraw','hosts.payout','hosts.earnings']::text[])));
