alter table public.reports add column if not exists reporter_name text, add column if not exists target_name text, add column if not exists resolved_at timestamptz;
alter table public.support_tickets add column if not exists user_name text, add column if not exists replied_at timestamptz, add column if not exists replied_by uuid references public.profiles(id);
create table if not exists public.blocks (id text primary key, owner_id uuid not null references public.profiles(id) on delete cascade, target_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), constraint blocks_not_self check(owner_id<>target_id), constraint blocks_owner_target_unique unique(owner_id,target_id));
alter table public.blocks enable row level security;
grant select,insert,delete on public.blocks to authenticated;
create policy "users read own blocks" on public.blocks for select to authenticated using(owner_id=(select auth.uid()));
create policy "users create own blocks" on public.blocks for insert to authenticated with check(owner_id=(select auth.uid()));
create policy "users remove own blocks" on public.blocks for delete to authenticated using(owner_id=(select auth.uid()));

grant select,insert,update on public.reports to authenticated;
create policy "reporters and admins read reports" on public.reports for select to authenticated using(reporter_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['users.reports','content.reports']::text[])));
create policy "users submit own reports" on public.reports for insert to authenticated with check(reporter_id=(select auth.uid()) and target_id<>(select auth.uid()));
create policy "admins resolve reports" on public.reports for update to authenticated using(exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['users.reports','content.reports']::text[]))) with check(exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['users.reports','content.reports']::text[])));

grant select,insert,update on public.support_tickets to authenticated;
create policy "ticket owners and admins read" on public.support_tickets for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['users.support','content.support']::text[])));
create policy "users create own support tickets" on public.support_tickets for insert to authenticated with check(user_id=(select auth.uid()));
create policy "admins answer support tickets" on public.support_tickets for update to authenticated using(exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['users.support','content.support']::text[]))) with check(exists(select 1 from public.admin_team a where a.user_id=(select auth.uid()) and a.active and (a.expires_at is null or a.expires_at>now()) and (a.role_key='owner' or a.perms && array['users.support','content.support']::text[])));
