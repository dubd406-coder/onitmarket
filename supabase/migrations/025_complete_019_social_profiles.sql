-- 025: Complete migration 019 (social profiles).
-- Dec 25, 2026 verification after running 018-021, 024, 023 found
-- post_comments and follows present, but posts, blocks, reports and
-- the profiles show_real_name/profile_public/cover_url columns
-- missing. This idempotent completion adds only the missing pieces
-- exactly as specified in 019, plus the 024 grants for them.

alter table public.profiles
  add column if not exists show_real_name boolean not null default false,
  add column if not exists profile_public boolean not null default true,
  add column if not exists cover_url text;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  image_url text,
  listing_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in
    ('profile','post','comment','listing','message')),
  target_id text not null,
  reason text not null,
  status text not null default 'open'
    check (status in ('open','reviewed','actioned','dismissed')),
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

drop policy if exists "posts public read" on public.posts;
create policy "posts public read" on public.posts for select using (true);
drop policy if exists "posts own write" on public.posts;
create policy "posts own write" on public.posts
  for insert with check (auth.uid() = user_id);
drop policy if exists "posts own delete" on public.posts;
create policy "posts own delete" on public.posts
  for delete using (auth.uid() = user_id);
drop policy if exists "blocks own" on public.blocks;
create policy "blocks own" on public.blocks
  for all using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);
drop policy if exists "reports own insert" on public.reports;
create policy "reports own insert" on public.reports
  for insert with check (auth.uid() = reporter_id);

grant select, insert, update, delete
  on public.posts, public.blocks, public.reports
  to authenticated, service_role;
grant select, insert
  on public.posts, public.blocks, public.reports
  to anon;

notify pgrst, 'reload schema';
