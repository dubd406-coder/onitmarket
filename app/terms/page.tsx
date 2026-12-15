import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Use | ONIT Market",
  description: "The rules for using ONIT Market.",
};

export default function TermsPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Legal</div>
          <h2>Terms of Use</h2>
          <p className="muted">Last updated: December 15, 2026</p>
        </div>

        <div style={{ maxWidth: 720, display: "grid", gap: 24 }}>
          <div>
            <h3>1. What ONIT Market is</h3>
            <p>
              ONIT Market (onitmarket.com), operated by ONIT Market
              LLC, is a marketplace and community platform where
              people buy, sell, trade, barter, offer work, bid in
              auctions, arrange local delivery, and connect through
              profiles, posts, comments, and messages. ONIT Market
              is the platform, not the seller of user listings, and
              not a party to deals between users except where a
              feature expressly says otherwise. By using the site
              you agree to these terms and our{" "}
              <Link href="/privacy">Privacy Policy</Link> and{" "}
              <Link href="/community">Community Guidelines</Link>.
            </p>
          </div>

          <div>
            <h3>2. Your identity, your choice</h3>
            <p>
              Your username is your public identity by default. Your
              real name is shown publicly only if you turn that
              setting on yourself. Your email, payment details, and
              exact address are never shown publicly. Do not post
              personal information — yours or anyone else&apos;s —
              including addresses, phone numbers, financial details,
              or identification numbers. Impersonating another
              person or business is prohibited.
            </p>
          </div>

          <div>
            <h3>3. Accounts</h3>
            <p>
              You must be at least 18 to buy, sell, work, or courier
              through ONIT Market, and at least 13 to hold an
              account where permitted by law. Keep your login
              secure; you are responsible for activity on your
              account. One person, one account, unless we approve
              otherwise. We may suspend or close accounts that
              break these terms.
            </p>
          </div>

          <div>
            <h3>4. Listings, auctions, trades, and work</h3>
            <p>
              List only what you have the right to sell, trade, or
              offer. Descriptions and photos must be honest.
              Prohibited items include anything illegal, stolen,
              unsafe, recalled, or restricted by law, and anything
              that infringes another person&apos;s rights. A bid,
              offer, or accepted trade is a commitment. Courier
              jobs are not processed until both sides accept within
              the acceptance window.
            </p>
          </div>

          <div>
            <h3>5. Payments, fees, and payouts</h3>
            <p>
              Card payments and payouts are processed by Stripe
              under Stripe&apos;s terms. ONIT Market never stores
              full card numbers. Fees that apply to a transaction
              are shown before you confirm it. Payout timing
              depends on verification, shipment/delivery
              confirmation, and Stripe&apos;s processing. Chargebacks,
              fraud, and reversed payments may be recovered from
              the responsible account.
            </p>
          </div>

          <div>
            <h3>6. Delivery and couriers</h3>
            <p>
              Couriers are independent users, not ONIT Market
              employees. Both sides must accept a courier job
              before it is processed. Heavy or oversize items are
              priced by real cost through bidding and are excluded
              from membership free-delivery benefits. Do not ask a
              courier to transport anything illegal, dangerous, or
              different from what was agreed.
            </p>
          </div>

          <div>
            <h3>7. Membership, wallet, and cards</h3>
            <p>
              OnIt Pass, OnIt Money, and any virtual or physical
              card are offered only when launched and only under
              the terms shown at signup. Membership benefits have
              minimums and caps stated at signup. Any card is
              issued by a licensed banking partner, not by ONIT
              Market, and is subject to that partner&apos;s terms
              and eligibility checks. Preview pages marked
              &quot;coming soon&quot; or &quot;example&quot; are not
              offers and cannot be purchased or spent.
            </p>
          </div>

          <div>
            <h3>8. Content you post</h3>
            <p>
              You own your posts, comments, photos, and listings.
              You give ONIT Market a license to display and
              distribute them on the platform so it can operate and
              promote the marketplace. Only post content you have
              the rights to. We may remove content that breaks
              these terms or the Community Guidelines. To report
              copyright infringement, contact us through the site
              with the work, the infringing material, and your
              contact details; repeat infringers lose their
              accounts.
            </p>
          </div>

          <div>
            <h3>9. Partner deals and giveaways</h3>
            <p>
              Partner deals are sold by the partner store under its
              terms; ONIT Market may earn a commission at no extra
              cost to you. Giveaways require no purchase, follow
              the official rules posted for that giveaway, and
              prizes are announced only when confirmed. Example or
              preview deals and prizes are not live offers.
            </p>
          </div>

          <div>
            <h3>10. Safety and enforcement</h3>
            <p>
              Use report and block tools. We may warn, limit,
              suspend, or ban accounts, remove content, cancel
              transactions, and cooperate with law enforcement where
              required. Meet in safe public places for local
              exchanges. ONIT Market does not guarantee any user,
              listing, item, or outcome.
            </p>
          </div>

          <div>
            <h3>11. Liability</h3>
            <p>
              The platform is provided &quot;as is.&quot; To the
              fullest extent allowed by law, ONIT Market LLC is not
              liable for indirect or consequential damages, or for
              losses from deals between users, beyond amounts you
              paid ONIT Market for the transaction at issue. Nothing
              in these terms limits liability that cannot be limited
              by law.
            </p>
          </div>

          <div>
            <h3>12. Changes and governing law</h3>
            <p>
              We may update these terms; the version posted here
              applies, with the date above. Montana law governs,
              and disputes belong in the state or federal courts
              serving Flathead County, Montana, unless law requires
              otherwise. Questions: contact ONIT Market through
              onitmarket.com.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
