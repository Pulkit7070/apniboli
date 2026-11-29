create table if not exists public.worker_data (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('profile', 'form', 'person', 'entry', 'submission')),
  item_id text not null check (char_length(item_id) between 1 and 120),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

alter table public.worker_data enable row level security;

drop policy if exists "workers read their own data" on public.worker_data;
create policy "workers read their own data" on public.worker_data for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "workers add their own data" on public.worker_data;
create policy "workers add their own data" on public.worker_data for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "workers change their own data" on public.worker_data;
create policy "workers change their own data" on public.worker_data for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "workers remove their own data" on public.worker_data;
create policy "workers remove their own data" on public.worker_data for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.worker_data from anon;
grant select, insert, update, delete on public.worker_data to authenticated;
