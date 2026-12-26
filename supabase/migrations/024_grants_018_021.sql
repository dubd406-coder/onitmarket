-- 024: Grants for tables created by migrations 018-021.
-- Those migrations created tables with RLS but no GRANT statements;
-- Postgres checks table privileges before RLS, so inserts can fail
-- with "permission denied" even for service_role depending on
-- default privileges. Run AFTER 018-021 are applied.
--
-- NOT APPLIED as of Dec 25, 2026. Apply order in SQL editor:
-- 018, 019, 020, 021, then this file, then 023 (any order vs 023).
-- Verify: GET /rest/v1/partner_leads?select=id&limit=0 → 200 [].

do $$
declare t text;
begin
  foreach t in array array[
    'pass_memberships','wallet_ledger','giveaway_entries',
    'posts','post_comments','follows','blocks','reports',
    'partner_products','partner_leads'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'grant select, insert, update, delete on public.%I to authenticated, service_role', t);
      execute format(
        'grant select, insert on public.%I to anon', t);
    end if;
  end loop;
end $$;
