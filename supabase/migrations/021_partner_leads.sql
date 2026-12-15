create table if not exists public.partner_leads (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  category text,
  delivery_mode text,
  contact_name text,
  email text not null,
  phone text,
  city text,
  message text,
  created_at timestamptz not null default now()
);
alter table public.partner_leads enable row level security;
create policy "partner leads insert" on public.partner_leads
  for insert with check (true);
