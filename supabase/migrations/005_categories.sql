-- Migration 005: more categories (Dec 1, 2026).
-- Adds the big-ticket categories so ONIT shows it does it all:
-- homes for sale and rent, RVs, boats, motorcycles, four wheelers,
-- e-bikes, sports, and computers. Barter/trade is already a listing
-- type (listing_type = 'trade' / 'work'), not a category, so it needs
-- no row here. Safe to re-run: on conflict (slug) do nothing.
insert into public.categories (slug, name, emoji, description) values
  ('homes-for-sale', 'Homes for Sale', '🏡', 'Houses, condos, and land for sale.'),
  ('homes-for-rent', 'Homes for Rent', '🔑', 'Houses, apartments, and rooms for rent.'),
  ('rvs', 'RVs & Campers', '🚐', 'Motorhomes, travel trailers, and campers.'),
  ('boats', 'Boats & Watercraft', '⛵', 'Boats, jet skis, and watercraft.'),
  ('motorcycles', 'Motorcycles', '🏍️', 'Motorcycles, dirt bikes, and parts.'),
  ('atvs', 'ATVs & Four Wheelers', '🛻', 'ATVs, UTVs, and four wheelers.'),
  ('e-bikes', 'E-Bikes', '⚡', 'Electric bikes and e-scooters.'),
  ('sports', 'Sports & Outdoors', '⚽', 'Sports gear, fitness, and outdoor equipment.'),
  ('computers', 'Computers', '💻', 'Laptops, desktops, parts, and accessories.')
on conflict (slug) do nothing;

-- Tighten the broad ones now that the new categories cover their old scope.
update public.categories
  set description = 'Cars, trucks, and auto parts.'
  where slug = 'vehicles';
update public.categories
  set description = 'Phones, gadgets, TVs, and accessories.'
  where slug = 'electronics';
