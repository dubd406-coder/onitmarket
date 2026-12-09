import type { Listing } from "@/lib/types";
import {
  acceptedOfferTypes,
  isJobAuction,
  offerKindLabel,
} from "@/lib/auction";

/**
 * "Accepts:" badges for a listing — the offer types the seller will
 * take. Shown on browse cards and the listing detail page so bidders
 * see what's accepted before they bid.
 *
 * - Job auctions don't take these badges (the type pill already says
 *   JOB AUCTION, and the detail page explains the quoting).
 * - A money-only Buy It Now listing shows nothing: "Buy Now" already
 *   says it takes money.
 */
export default function AcceptedOfferBadges({
  listing,
  prefix = false,
}: {
  listing: Listing;
  /** Show an "Accepts:" label in front (detail page). */
  prefix?: boolean;
}) {
  if (isJobAuction(listing)) return null;
  if (listing.listing_type !== "auction" && listing.listing_type !== "sale")
    return null;
  const accepted = acceptedOfferTypes(listing);
  if (listing.listing_type === "sale" && accepted.length === 1 && accepted[0] === "money")
    return null;

  return (
    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      {prefix && <span className="muted" style={{ fontSize: 13 }}>Accepts:</span>}
      {accepted.map((kind) => (
        <span key={kind} className="tag">
          {offerKindLabel(kind)}
        </span>
      ))}
    </span>
  );
}
