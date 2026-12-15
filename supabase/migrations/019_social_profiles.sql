-- Social profiles: user chooses real name public or username only.
-- Default is username only (identity protection). Posts, comments,
-- follows, blocks, reports. Apply in Supabase SQL editor.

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

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx
  on public.post_comments (post_id, created_at);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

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
alter table public.post_comments enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

create policy "posts public read" on public.posts for select using (true);
create policy "posts own write" on public.posts
  for insert with check (auth.uid() = user_id);
create policy "posts own delete" on public.posts
  for delete using (auth.uid() = user_id);
create policy "comments public read" on public.post_comments
  for select using (true);
create policy "comments own write" on public.post_comments
  for insert with check (auth.uid() = user_id);
create policy "comments own delete" on public.post_comments
  for delete using (auth.uid() = user_id);
create policy "follows public read" on public.follows for select using (true);
create policy "follows own write" on public.follows
  for insert with check (auth.uid() = follower_id);
create policy "follows own delete" on public.follows
  for delete using (auth.uid() = follower_id);
create policy "blocks own" on public.blocks
  for all using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);
create policy "reports own insert" on public.reports
  for insert with check (auth.uid() = reporter_id);
