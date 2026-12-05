-- Migration 007: collectibles categories (Dec 4, 2026).
-- Adds the categories buyers and sellers asked for: art, coins and
-- collectibles, trading cards, sports memorabilia, comics and books,
-- and antiques and vintage. These are also the categories where the
-- AI appraisal guide is most useful — collectibles vary widely in
-- value by condition, rarity, and authenticity. Safe to re-run:
-- on conflict (slug) do nothing.
insert into public.categories (slug, name, emoji, description) values
  ('art', 'Art', '🎨', 'Paintings, prints, sculpture, and handmade art.'),
  ('coins-collectibles', 'Coins & Collectibles', '🪙', 'Coins, stamps, and other collectibles.'),
  ('trading-cards', 'Trading Cards', '🃏', 'Sports cards, trading card games, and collectible cards.'),
  ('sports-memorabilia', 'Sports Memorabilia', '🏆', 'Signed gear, jerseys, and sports collectibles.'),
  ('comics-books', 'Comics & Books', '📚', 'Comic books, graphic novels, and books.'),
  ('antiques-vintage', 'Antiques & Vintage', '🏺', 'Antiques, vintage finds, and retro items.')
on conflict (slug) do nothing;
