import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | ONIT Market",
  description:
    "How ONIT Market collects, uses, and protects your information.",
};

export default function PrivacyPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Legal</div>
          <h2>Privacy Policy</h2>
          <p className="muted">Last updated: December 15, 2026</p>
        </div>

        <div style={{ maxWidth: 720, display: "grid", gap: 24 }}>
          <div>
            <h3>What ONIT Market is</h3>
            <p>
              ONIT Market (onitmarket.com) is a peer-to-peer
              marketplace for buying, selling, bartering, trading, and
              auctions — with a Partner Deals feed that points to
              products on other stores. This policy explains what
              information we collect and what we do with it.
            </p>
          </div>

          <div>
            <h3>What we collect</h3>
            <ul>
              <li>
                <strong>Account information</strong> — your email
                address and the username you choose when you sign up.
                If you sign in with Google, we receive the basic
                profile information Google shares for sign-in. Your
                username is your public identity by default. Your
                real name is shown publicly only if you turn that
                setting on yourself, and you can turn it off again.
                Your email is never shown publicly.
              </li>
              <li>
                <strong>Listings and photos</strong> — the items,
                services, prices, descriptions, and photos you post,
                and the categories and locations you attach to them.
              </li>
              <li>
                <strong>Messages, offers, bids, and trades</strong> —
                the messages and offers you send to other users, bids
                you place, and trade proposals you make, so the
                marketplace can work.
              </li>
              <li>
                <strong>Orders and payments</strong> — order details
                (item, amount, shipping address, tracking) so buyers
                and sellers can complete a sale. Card payments are
                processed by Stripe; ONIT never sees or stores your
                full card number.
              </li>
              <li>
                <strong>Waitlist signups</strong> — the email address
                you give us if you join the waitlist.
              </li>
              <li>
                <strong>Usage information</strong> — basic technical
                data such as pages visited and browser type, used to
                keep the site running and improve it.
              </li>
            </ul>
          </div>

          <div>
            <h3>How we use it</h3>
            <p>
              We use your information to run the marketplace: to show
              your listings, deliver messages and offers, process
              orders and payouts, keep accounts secure, and send
              notices about your own activity (for example, when you
              win an auction). We do not sell your personal
              information.
            </p>
          </div>

          <div>
            <h3>Who we share it with</h3>
            <ul>
              <li>
                <strong>Other users, as the marketplace requires</strong>{" "}
                — your public username, listings, and photos are
                visible to other users. Your email address is not
                shown publicly.
              </li>
              <li>
                <strong>Supabase</strong> — hosts our database, login
                system, and photo storage.
              </li>
              <li>
                <strong>Stripe</strong> — processes card payments and
                seller payouts. Stripe&apos;s own privacy policy
                applies to the payment information you give Stripe.
              </li>
              <li>
                <strong>Vercel</strong> — hosts the website.
              </li>
              <li>
                <strong>Partner stores</strong> — once Partner Deals
                go live, clicking a partner deal takes you to that
                store&apos;s website, where their privacy policy
                applies. See the{" "}
                <Link
                  href="/affiliate-disclosure"
                  style={{ fontWeight: 800, textDecoration: "underline" }}
                >
                  affiliate disclosure
                </Link>{" "}
                for details. No affiliate program is connected yet.
              </li>
            </ul>
            <p>
              We also share information when the law requires it, or
              to protect the safety of users and the site.
            </p>
          </div>

          <div>
            <h3>Cookies</h3>
            <p>
              We use cookies and similar browser storage to keep you
              signed in and to remember your session. We do not use
              advertising cookies today. If that changes, this policy
              will be updated first.
            </p>
          </div>

          <div>
            <h3>Your choices</h3>
            <p>
              You can edit or delete your listings from your
              dashboard, and you can sign out at any time. To ask for
              a copy of your data, or for your account and data to be
              deleted, contact ONIT Market through the site at
              onitmarket.com. Deleting your account also removes your
              listings and messages from other users&apos; view as far
              as the system allows; completed order records are kept
              as required for payment and tax records.
            </p>
          </div>

          <div>
            <h3>Children</h3>
            <p>
              ONIT Market is not directed at children under 13, and
              we do not knowingly collect personal information from
              children under 13. If you believe a child has given us
              personal information, contact us and we will delete it.
            </p>
          </div>

          <div>
            <h3>Changes to this policy</h3>
            <p>
              If we change this policy in a way that affects how your
              information is used, we will update the date above and
              post the new version here. The version posted here is
              the one that applies.
            </p>
          </div>

          <div>
            <h3>Questions</h3>
            <p>
              Questions about this policy? Reach ONIT Market through
              the site at onitmarket.com.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
