import Link from "next/link";

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer>
      <div className="wrap foot">
        <div>
          <Link className="brand" href="/">
            ONIT<span>MARKET</span>
          </Link>
          <p>Buy · Sell · Barter · Trade · Work · Auctions</p>
        </div>
        <div>
          <Link href="/browse">Browse</Link> ·{" "}
          <Link href="/#trade">Trade</Link> ·{" "}
          <Link href="/#payments">Payments</Link>
          <p>© {year} ONIT Market</p>
        </div>
      </div>
    </footer>
  );
}
