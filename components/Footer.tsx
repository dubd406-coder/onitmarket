import Link from "next/link";

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer>
      <div className="wrap foot">
        <div>
          <Link className="brand" href="/">
            ONIT<span>MARKET</span><span className="tm">™</span>
          </Link>
          <p>Buy · Sell · Barter · Trade · Work · Auctions</p>
          <p>Founder and CEO — D. Downing</p>
        </div>
        <div>
          <Link href="/browse">Browse</Link> ·{" "}
          <Link href="/deals">Partner Deals</Link> ·{" "}
          <Link href="/#trade">Trade</Link> ·{" "}
          <Link href="/#payments">Payments</Link>
          <p>
            <Link href="/affiliate-disclosure">Affiliate Disclosure</Link>{" "}
            · <Link href="/privacy">Privacy</Link> ·{" "}
            <Link href="/terms">Terms</Link> ·{" "}
            <Link href="/community">Community</Link>
          </p>
          <p>© {year} ONIT Market</p>
        </div>
      </div>
    </footer>
  );
}
