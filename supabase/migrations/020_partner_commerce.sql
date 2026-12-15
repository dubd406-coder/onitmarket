-- Partner commerce: any local business lists products on ONIT,
-- ONIT acts as salesman, one cart/one checkout splits by item code.
-- Apply in Supabase SQL editor.

alter table public.delivery_partners
  add column if not exists delivery_mode text not null default 'onit_courier'
    check (delivery_mode in
      ('own_drivers','onit_courier','pickup_only','carrier','mixed')),
  add column if not exists agreement_version text,
  add column if not exists agreement_accepted_at timestamptz,
  add column if not exists contact_email text,
  add column if not exists contact_phone text;

-- Widen partner categories beyond food/household.
alter table public.delivery_partners
  drop constraint if exists delivery_partners_category_check;
alter table public.delivery_partners
  add constraint delivery_partners_category_check check (category in
    ('restaurants','groceries','household','hardware','auto-parts',
     'sports','powersports','marine','vehicles','toys','lawn-garden',
     'fishing-outdoor','daily-necessities','other'));

create table if not exists public.partner_products (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.delivery_partners(id)
    on delete cascade,
  sku_code text not null unique,
  name text not null,
  description text,
  price_cents int not null check (price_cents >= 0),
  category text,
  weight_lb numeric,
  is_available boolean not null default true,
  warranty_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists partner_products_partner_idx
  on public.partner_products (partner_id, is_available);
create index if not exists partner_products_sku_idx
  on public.partner_products (sku_code);

alter table public.partner_products enable row level security;
create policy "partner products public read" on public.partner_products
  for select using (is_available = true);
create policy "partner products owner write" on public.partner_products
  for all using (
    exists (select 1 from public.delivery_partners p
            where p.id = partner_id and p.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.delivery_partners p
            where p.id = partner_id and p.owner_id = auth.uid())
  );
