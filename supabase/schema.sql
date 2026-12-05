-- ============================================================
-- ONIT Market — Phase 1 schema
-- Run this in the Supabase SQL Editor (see SETUP.md).
-- Safe to re-run: uses IF NOT EXISTS / ON CONFLICT where possible.
-- ============================================================

-- ---------- Extensions ----------
create extension if not exists "pgcrypto";

-- ---------- Profiles ----------
-- One row per auth user. Username is private-facing (never an email)
-- and unique across the marketplace.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text,
  avatar_url text,
  bio text,
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_username_idx on public.profiles (username);

-- Auto-create a profile row when a user signs up.
-- The username comes from the sign-up metadata (or the email prefix).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chosen_username text;
begin
  chosen_username := coalesce(
    nullif(new.raw_user_meta_data ->> 'username', ''),
    split_part(new.email, '@', 1)
  );
  -- Guarantee uniqueness by appending a short suffix on conflict.
  loop
    begin
      insert into public.profiles (id, username, display_name)
      values (new.id, chosen_username, coalesce(new.raw_user_meta_data ->> 'display_name', chosen_username));
      exit;
    exception when unique_violation then
      chosen_username := chosen_username || '-' || substr(md5(random()::text), 1, 4);
    end;
  end loop;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Categories ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  emoji text not null default '📦',
  description text,
  created_at timestamptz not null default now()
);

insert into public.categories (slug, name, emoji, description) values
  ('electronics', 'Electronics', '📱', 'Phones, gadgets, TVs, and accessories.'),
  ('home-goods', 'Home Goods', '🏠', 'Furniture, decor, and everyday essentials.'),
  ('vehicles', 'Vehicles', '🚗', 'Cars, trucks, and auto parts.'),
  ('fashion', 'Fashion', '👕', 'Clothing, shoes, and personal style.'),
  ('family', 'Family', '🧸', 'Kids, nursery, and everyday family needs.'),
  ('office', 'Office', '💼', 'Work gear, desks, and productivity picks.'),
  ('pets', 'Pets', '🐾', 'Pet supplies, care, and accessories.'),
  ('services', 'Services', '🛠️', 'Local help, repairs, and skilled work.'),
  ('homes-for-sale', 'Homes for Sale', '🏡', 'Houses, condos, and land for sale.'),
  ('homes-for-rent', 'Homes for Rent', '🔑', 'Houses, apartments, and rooms for rent.'),
  ('rvs', 'RVs & Campers', '🚐', 'Motorhomes, travel trailers, and campers.'),
  ('boats', 'Boats & Watercraft', '⛵', 'Boats, jet skis, and watercraft.'),
  ('motorcycles', 'Motorcycles', '🏍️', 'Motorcycles, dirt bikes, and parts.'),
  ('atvs', 'ATVs & Four Wheelers', '🛻', 'ATVs, UTVs, and four wheelers.'),
  ('e-bikes', 'E-Bikes', '⚡', 'Electric bikes and e-scooters.'),
  ('sports', 'Sports & Outdoors', '⚽', 'Sports gear, fitness, and outdoor equipment.'),
  ('computers', 'Computers', '💻', 'Laptops, desktops, parts, and accessories.'),
  ('art', 'Art', '🎨', 'Paintings, prints, sculpture, and handmade art.'),
  ('coins-collectibles', 'Coins & Collectibles', '🪙', 'Coins, stamps, and other collectibles.'),
  ('trading-cards', 'Trading Cards', '🃏', 'Sports cards, trading card games, and collectible cards.'),
  ('sports-memorabilia', 'Sports Memorabilia', '🏆', 'Signed gear, jerseys, and sports collectibles.'),
  ('comics-books', 'Comics & Books', '📚', 'Comic books, graphic novels, and books.'),
  ('antiques-vintage', 'Antiques & Vintage', '🏺', 'Antiques, vintage finds, and retro items.')
on conflict (slug) do nothing;

-- ---------- Listings ----------
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  title text not null,
  description text,
  price_cents integer, -- null for trade / work listings
  currency text not null default 'USD',
  listing_type text not null default 'sale'
    check (listing_type in ('sale', 'auction', 'trade', 'work')),
  condition text,
  location text,
  delivery_pickup boolean not null default true,
  delivery_shipping boolean not null default false,
  status text not null default 'active'
    check (status in ('active', 'sold', 'paused', 'archived')),
  trade_wanted text,
  auction_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listings_seller_idx on public.listings (seller_id);
create index if not exists listings_category_idx on public.listings (category_id);
create index if not exists listings_status_created_idx on public.listings (status, created_at desc);
create index if not exists listings_type_idx on public.listings (listing_type);
-- Simple text search across title + description.
create index if not exists listings_search_idx
  on public.listings using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '')));

-- Keep updated_at fresh.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists listings_updated_at on public.listings;
create trigger listings_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

-- ---------- Listing photos ----------
create table if not exists public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text not null,
  url text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists listing_photos_listing_idx on public.listing_photos (listing_id, position);

-- ---------- Offers ----------
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer, -- null for trade / work offers
  message text,
  offer_type text not null default 'cash'
    check (offer_type in ('cash', 'trade', 'work')),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'countered', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists offers_listing_idx on public.offers (listing_id, created_at desc);
create index if not exists offers_buyer_idx on public.offers (buyer_id, created_at desc);
drop trigger if exists offers_updated_at on public.offers;
create trigger offers_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

-- ---------- Messages ----------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists messages_listing_idx on public.messages (listing_id, created_at);
create index if not exists messages_recipient_idx on public.messages (recipient_id, created_at desc);

-- ---------- Waitlist ----------
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  source text not null default 'landing',
  created_at timestamptz not null default now()
);
create index if not exists waitlist_email_idx on public.waitlist (email);

-- ============================================================
-- Storage bucket for listing photos (public read)
-- ============================================================
insert into storage.buckets (id, name, public)
values ('listing-photos', 'listing-photos', true)
on conflict (id) do nothing;

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_photos enable row level security;
alter table public.offers enable row level security;
alter table public.messages enable row level security;
alter table public.waitlist enable row level security;

-- Profiles: anyone can read; a user manages only their own row.
drop policy if exists "profiles_read_all" on public.profiles;
create policy "profiles_read_all" on public.profiles
  for select using (true);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

-- Categories: public read; only the service role can write.
drop policy if exists "categories_read_all" on public.categories;
create policy "categories_read_all" on public.categories
  for select using (true);

-- Listings: anyone can read active listings; sellers manage their own.
drop policy if exists "listings_read_active" on public.listings;
create policy "listings_read_active" on public.listings
  for select using (status = 'active' or seller_id = auth.uid());
drop policy if exists "listings_insert_own" on public.listings;
create policy "listings_insert_own" on public.listings
  for insert with check (seller_id = auth.uid());
drop policy if exists "listings_update_own" on public.listings;
create policy "listings_update_own" on public.listings
  for update using (seller_id = auth.uid()) with check (seller_id = auth.uid());
drop policy if exists "listings_delete_own" on public.listings;
create policy "listings_delete_own" on public.listings
  for delete using (seller_id = auth.uid());

-- Listing photos: public read; only the listing owner can add/remove.
drop policy if exists "listing_photos_read_all" on public.listing_photos;
create policy "listing_photos_read_all" on public.listing_photos
  for select using (true);
drop policy if exists "listing_photos_insert_owner" on public.listing_photos;
create policy "listing_photos_insert_owner" on public.listing_photos
  for insert with check (
    exists (select 1 from public.listings l
            where l.id = listing_id and l.seller_id = auth.uid())
  );
drop policy if exists "listing_photos_delete_owner" on public.listing_photos;
create policy "listing_photos_delete_owner" on public.listing_photos
  for delete using (
    exists (select 1 from public.listings l
            where l.id = listing_id and l.seller_id = auth.uid())
  );

-- Offers: visible to the buyer and the listing's seller.
-- Buyers create offers on listings they don't own.
drop policy if exists "offers_read_participants" on public.offers;
create policy "offers_read_participants" on public.offers
  for select using (
    buyer_id = auth.uid()
    or exists (select 1 from public.listings l
               where l.id = listing_id and l.seller_id = auth.uid())
  );
drop policy if exists "offers_insert_buyer" on public.offers;
create policy "offers_insert_buyer" on public.offers
  for insert with check (
    buyer_id = auth.uid()
    and exists (select 1 from public.listings l
                where l.id = listing_id and l.seller_id <> auth.uid())
  );
drop policy if exists "offers_update_participants" on public.offers;
create policy "offers_update_participants" on public.offers
  for update using (
    buyer_id = auth.uid()
    or exists (select 1 from public.listings l
               where l.id = listing_id and l.seller_id = auth.uid())
  );

-- Messages: only sender and recipient can read/send.
drop policy if exists "messages_read_participants" on public.messages;
create policy "messages_read_participants" on public.messages
  for select using (sender_id = auth.uid() or recipient_id = auth.uid());
drop policy if exists "messages_insert_sender" on public.messages;
create policy "messages_insert_sender" on public.messages
  for insert with check (sender_id = auth.uid());
drop policy if exists "messages_update_recipient" on public.messages;
create policy "messages_update_recipient" on public.messages
  for update using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- Waitlist: anyone can sign up; nobody reads it from the client.
drop policy if exists "waitlist_insert_all" on public.waitlist;
create policy "waitlist_insert_all" on public.waitlist
  for insert with check (true);

-- Storage: public read of listing photos; owners upload into their own folder.
drop policy if exists "listing_photos_storage_read" on storage.objects;
create policy "listing_photos_storage_read" on storage.objects
  for select using (bucket_id = 'listing-photos');
drop policy if exists "listing_photos_storage_upload" on storage.objects;
create policy "listing_photos_storage_upload" on storage.objects
  for insert with check (
    bucket_id = 'listing-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
drop policy if exists "listing_photos_storage_delete" on storage.objects;
create policy "listing_photos_storage_delete" on storage.objects
  for delete using (
    bucket_id = 'listing-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- ============================================================
-- Grants
-- Row Level Security is enabled on every table above, and the
-- policies are the real access control. But Postgres checks table
-- privileges before RLS, so without these grants every query fails
-- with "permission denied for table ..." — even for service_role.
-- ============================================================
grant select, insert, update on public.profiles to anon, authenticated, service_role;
grant select on public.categories to anon, authenticated, service_role;
grant select, insert, update, delete on public.listings to anon, authenticated, service_role;
grant select, insert, delete on public.listing_photos to anon, authenticated, service_role;
grant select, insert, update on public.offers to anon, authenticated, service_role;
grant select, insert, update on public.messages to anon, authenticated, service_role;
grant select, insert, update on public.waitlist to anon, authenticated, service_role; -- upsert needs SELECT + UPDATE, not just INSERT
