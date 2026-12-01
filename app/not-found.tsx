import Link from "next/link";

export default function NotFound() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">404</div>
          <h2>That deal isn&apos;t here.</h2>
          <p className="muted">
            The page you&apos;re looking for doesn&apos;t exist or the listing
            was removed.
          </p>
          <Link className="btn" href="/browse">
            Browse listings
          </Link>
        </div>
      </div>
    </section>
  );
}
