# ONIT Market — Setup Guide (Phases 1–3)

The app builds and runs without any backend connected (it shows sample
listings in demo mode), but to use real accounts, listings, offers and
messages you need a free Supabase project. This guide walks through it.

## 1. Create a free Supabase project

1. Go to https://supabase.com and sign up / sign in.
2. **New project** → pick a name (e.g. `onitmarket`), a database password
   (save it somewhere safe), and a region close to your users.
3. Wait for the project to finish provisioning (a minute or two).

## 2. Run the database schema

1. In the Supabase dashboard, open the **SQL Editor**.
2. Open `supabase/schema.sql` from this repo, copy the whole file, paste it
   into the SQL Editor, and click **Run**.
3. Then do the same with `supabase/migrations/002_auctions_trades.sql`
   (Phase 3: auctions and trades). Run it **after** `schema.sql`.
4. Together they create:
   - Tables: `profiles`, `categories` (seeded with 8 categories),
     `listings`, `listing_photos`, `offers`, `messages`, `waitlist`.
   - Phase 3 tables: `bids`, `trade_proposals`, `notifications`, plus
     auction fields on `listings` (`auction_starts_at`,
     `auction_winner_id`, `current_bid_cents`).
   - A trigger that auto-creates a profile row (with the chosen username)
     whenever someone signs up.
   - A bid-validation trigger: bids must be on a live auction, from
     someone other than the seller, at least the starting bid (or $1
     over the current top bid).
   - Row Level Security policies: public listings are readable by everyone;
     only owners can edit their listings; offers and messages are visible
     only to the buyer and seller; bid history is public; trade proposals
     are visible to the proposer and the listing's seller; notifications
     are visible only to their recipient.
   - A public storage bucket `listing-photos` with upload policies
     (users upload into their own folder: `<user-id>/<listing-id>/…`).

If you already ran `schema.sql` earlier, just run the migration file —
it is safe to re-run and only adds the Phase 3 pieces.

## 3. Turn on Google sign-in (optional, but recommended)

1. In Supabase: **Authentication → Providers → Google** → enable it.
2. Create OAuth credentials in the Google Cloud Console
   (https://console.cloud.google.com/apis/credentials → Create OAuth client
   ID → Web application). Add the authorized redirect URI that Supabase
   shows you on that same provider page.
3. Paste the Google **Client ID** and **Client Secret** into the Supabase
   Google provider settings and save.

Email sign-up/sign-in works without this step. Google is an extra option.

## 4. Set the environment variables

1. Copy `.env.local.example` to `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```
2. In the Supabase dashboard, go to **Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable / anon key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **Service role key** → `SUPABASE_SERVICE_ROLE_KEY` (server-only;
     used only by the waitlist API route — never put it in client code
     and never commit `.env.local`)
3. Never commit `.env.local` — it is already in `.gitignore`.

## 5. Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. The demo-mode banner at the top of the page
disappears once Supabase is connected. Try it end to end:

1. Create an account (email + username) and confirm the email.
2. Create a listing with a photo.
3. In a second browser (or incognito window), create another account and
   make an offer / send a message on that listing.
4. Accept the offer from the first account's **Offers** page.
5. Auctions: create an auction listing with an end time a few minutes
   out, place a bid from the second account, and watch the countdown.
   After it ends, refresh the page — the winner is announced and
   notified (bell icon in the header, plus a message from the seller).
6. Trades: propose a trade on a listing from the second account, then
   accept, decline, or counter it from the first account's **Offers**
   page. An accepted trade can be marked completed by either side.

## 6. Deploy to Vercel

1. Push this folder to GitHub (new repo, or the `onitmarket` repo on a
   new branch — the current live site is a static page, so keep the
   deployment separate until you're ready to switch).
2. In Vercel: **Add New → Project** → import the repo.
3. Set the same three environment variables from step 4 in
   **Settings → Environment Variables**.
4. Deploy. Vercel gives you a preview URL like
   `onitmarket-xxx.vercel.app`. Test the full flow there first.
5. When you're happy, point the `onitmarket.com` domain at the new
   Vercel project (Vercel → **Settings → Domains** → add
   `onitmarket.com` and `www.onitmarket.com`, then update DNS as shown).

## 7. After launch

- **Google sign-in redirect:** after the custom domain is live, the OAuth
  redirect still goes through Supabase, so nothing changes — but double
  check the redirect URL in Supabase → Authentication → URL Configuration
  (Site URL should be `https://onitmarket.com`).
- **Email confirmations:** Supabase sends them from its default sender.
  For a production sender, set up a custom SMTP provider in
  Authentication → Settings.
- **Backups:** Supabase free tier includes daily backups on paid plans;
  on the free tier, export the database regularly
  (Database → Backups, or `pg_dump`).
- **Phase 2** (payments) needs a Stripe account and Stripe Connect —
  that's the next build step, not part of this setup.

## Troubleshooting

- **"Supabase isn't connected yet" banner:** `.env.local` is missing or
  the values are empty. Restart `npm run dev` after editing it —
  Next.js only reads env files at startup.
- **Sign-up says "User already registered":** the email is already an
  auth user — use sign-in, or delete the user in Supabase →
  Authentication → Users.
- **Photo upload fails:** make sure `supabase/schema.sql` ran fully —
  the `listing-photos` bucket and its storage policies are created there.
- **Bids or trade proposals fail:** make sure
  `supabase/migrations/002_auctions_trades.sql` ran — it creates the
  `bids`, `trade_proposals`, and `notifications` tables and their
  policies.
- **Google sign-in fails with `redirect_uri_mismatch`:** the redirect URI
  in Google Cloud Console must exactly match the one Supabase shows on
  the Google provider page.
