-- Letters to the Stars · shared sky (Supabase)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.letters (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('star', 'card')),
  to_name     text not null default '' check (char_length(to_name) <= 40),
  body        text not null check (char_length(body) between 1 and 1200),
  from_name   text not null default '' check (char_length(from_name) <= 30),
  tint        text not null default '#ffe3a3' check (tint ~ '^#[0-9a-fA-F]{6}$'),
  u           real check (u between 0 and 1),
  v           real check (v between 0 and 1),
  slot        int  check (slot between 0 and 9999),
  hidden      boolean not null default false,   -- set true in the Table Editor to remove a letter for everyone
  created_at  timestamptz not null default now()
);
create index if not exists letters_kind_created on public.letters (kind, created_at desc);

alter table public.letters enable row level security;

-- visitors (anon key) may READ visible letters and ADD new ones. Nothing else.
drop policy if exists "read visible letters" on public.letters;
create policy "read visible letters" on public.letters
  for select to anon using (hidden = false);

drop policy if exists "send a letter" on public.letters;
create policy "send a letter" on public.letters
  for insert to anon with check (hidden = false);

grant select, insert on public.letters to anon;
