import Link from "next/link";
import type { Listing } from "@/lib/types";
import { isPromoted } from "@/lib/promotions";
import { DEMO_ART, DEMO_PHOTOS, isFreeListing, priceLabel, typePill } from "@/lib/demo-data";
import AcceptedOfferBadges from "@/components/AcceptedOfferBadges";

export default function ListingCard({ listing }: { listing: Listing }) {
  const photo = listing.photos?.[0];
  const demoPhoto = DEMO_PHOTOS[listing.id];
  const art = DEMO_ART[listing.id] ?? "📦";
  const isFree = isFreeListing(listing);
  const action = isFree
    ? "Get it free"
    : listing.listing_type === "sale"
      ? "Buy Now"
      : listing.listing_type === "auction"
        ? "Place Bid"
        : listing.listing_type === "trade"
          ? "Make Offer"
          : "Contact";

  return (
    <article className="listing">
      <Link href={`/listings/${listing.id}`}>
        <div className="art">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt={listing.title} />
          ) : demoPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={demoPhoto} alt={listing.title} />
          ) : (
            art
          )}
        </div>
        <div className="listing-body">
          <span className="pill">{typePill(listing)}</span>{" "}
          {isFree && <span className="pill">🎁 Free</span>}{" "}
          {isPromoted(listing) && (
            <span className="pill promoted">⭐ Promoted</span>
          )}{" "}
          <AcceptedOfferBadges listing={listing} />
          <h3>{listing.title}</h3>
          <p className="muted">
            {listing.description ?? ""}
            {listing.location ? ` · ${listing.location}` : ""}
          </p>
          <div className="listing-bottom">
            <span className="price">{priceLabel(listing)}</span>
            <span className="btn">{action}</span>
          </div>
          {listing.listing_type === "auction" && listing.auction_ends_at && (
            <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
              ⏳ Ends {new Date(listing.auction_ends_at).toLocaleString()}
            </p>
          )}
        </div>
      </Link>
    </article>
  );
}
