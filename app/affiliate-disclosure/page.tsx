import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Affiliate Disclosure | ONIT Market",
  description:
    "How ONIT Market's Partner Deals work: affiliate links, commissions, and what is live today.",
};

export default function AffiliateDisclosurePage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Legal</div>
          <h2>Affiliate Disclosure</h2>
          <p className="muted">Last updated: December 1, 2026</p>
        </div>

        <div style={{ maxWidth: 720, display: "grid", gap: 24 }}>
          <div>
            <h3>What affiliate links are</h3>
            <p>
              ONIT Market&apos;s Partner Deals feed shows products from
              other stores — Amazon, eBay, AliExpress, Temu, and TikTok
              Shop. When a deal is live, its link is an{" "}
              <strong>affiliate link</strong>: if you click it and buy
              something on that store&apos;s site, ONIT Market may earn
              a commission from the store. The commission costs you
              nothing extra — you pay the store&apos;s own price.
            </p>
          </div>

          <div>
            <h3>Current status: no affiliate links are live yet</h3>
            <p>
              As of today, ONIT Market has not joined any affiliate
              program and <strong>no deal on this site earns a
              commission</strong>. Every deal on the{" "}
              <Link
                href="/deals"
                style={{ fontWeight: 800, textDecoration: "underline" }}
              >
                Partner Deals
              </Link>{" "}
              page is clearly marked as an example: the prices are
              examples, not live prices, and example deals have no
              outbound link at all. This page will be updated the day
              the first program goes live.
            </p>
          </div>

          <div>
            <h3>Programs ONIT plans to join</h3>
            <p>
              ONIT Market plans to apply to these affiliate programs.
              Joining each one is a separate application, made with
              the business&apos;s own information:
            </p>
            <ul>
              <li>
                <strong>Amazon Associates</strong> — Amazon&apos;s
                affiliate program.
              </li>
              <li>
                <strong>eBay Partner Network</strong> — eBay&apos;s
                affiliate program.
              </li>
              <li>
                <strong>AliExpress Portals</strong> — AliExpress&apos;s
                affiliate program.
              </li>
              <li>
                <strong>Temu Affiliate</strong> — Temu&apos;s affiliate
                program (run through Impact).
              </li>
              <li>
                <strong>TikTok Shop Affiliate</strong> — TikTok
                Shop&apos;s affiliate program.
              </li>
            </ul>
            <p>
              ONIT Market is not currently a member of any of these
              programs. When it joins the Amazon Associates Program,
              this disclosure will apply:{" "}
              <em>
                As an Amazon Associate, ONIT Market earns from
                qualifying purchases.
              </em>
            </p>
          </div>

          <div>
            <h3>Prices and checkout</h3>
            <p>
              Once a partner is connected, deal prices are pulled live
              from that partner&apos;s own system — ONIT does not set
              partner prices, and a price shown here can change or a
              deal can sell out on the partner&apos;s site. Partner
              purchases are completed on the partner&apos;s own
              website, under that store&apos;s terms, shipping, returns,
              and privacy policy — never as an ONIT Market checkout.
              The 6% platform fee and the payout-on-shipment rule
              apply only to peer-to-peer sales between ONIT users, not
              to Partner Deals.
            </p>
          </div>

          <div>
            <h3>Your privacy</h3>
            <p>
              Clicking a live partner link takes you to that
              store&apos;s website, where their privacy policy applies.
              See ONIT Market&apos;s own{" "}
              <Link
                href="/privacy"
                style={{ fontWeight: 800, textDecoration: "underline" }}
              >
                privacy policy
              </Link>{" "}
              for what ONIT collects and how it is used.
            </p>
          </div>

          <div>
            <h3>Questions</h3>
            <p>
              Questions about Partner Deals or this disclosure? Reach
              ONIT Market through the site at onitmarket.com.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
