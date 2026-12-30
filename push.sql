-- AceME: phone reminders (web push). Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.push_subs (
  endpoint   text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  sub        jsonb not null,
  tz         text,
  created_at timestamptz not null default now()
);

alter table public.push_subs enable row level security;

drop policy if exists "own subs" on public.push_subs;
create policy "own subs" on public.push_subs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
