grant select,insert,update on public.chat_reads to authenticated;
drop policy if exists "chat members read conversation read states" on public.chat_reads;
drop policy if exists "users write own chat read state" on public.chat_reads;
drop policy if exists "users update own chat read state" on public.chat_reads;
create policy "chat members read conversation read states" on public.chat_reads for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.app_channel_members m where m.channel_id::text=chat_reads.channel_id and m.user_id=(select auth.uid())));
create policy "users write own chat read state" on public.chat_reads for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.app_channel_members m where m.channel_id::text=chat_reads.channel_id and m.user_id=(select auth.uid())));
create policy "users update own chat read state" on public.chat_reads for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and exists(select 1 from public.app_channel_members m where m.channel_id::text=chat_reads.channel_id and m.user_id=(select auth.uid())));
