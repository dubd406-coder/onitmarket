import type { Bid, Listing } from "@/lib/types";
import { formatPrice } from "@/lib/demo-data";
import {
  bidSummary,
  bidTypeLabel,
  bidTypeOf,
  isJobAuction,
  isMixedAuction,
  lowestJobBid,
  topCashBid,
} from "@/lib/auction";

/**
 * Bid history for an auction listing.
 * - Money-only auctions: highest cash bid first, marked TOP BID.
 * - Mixed auctions: cash bids compete on price (TOP CASH BID), while
 *   item/work/combo bids are judged by the seller — each row shows
 *   what the bid actually is.
 * - Job auctions: lowest quote first, marked LOWEST QUOTE.
 */
export default function BidHistory({
  bids,
  listing,
}: {
  bids: Bid[];
  listing: Listing;
}) {
  if (bids.length === 0) {
    return <p className="muted">No bids yet — be the first.</p>;
  }
  const isJob = isJobAuction(listing);
  const mixed = isMixedAuction(listing);
  const highlight = isJob ? lowestJobBid(bids) : mixed ? topCashBid(bids) : bids[0];
  const highlightLabel = isJob
    ? "LOWEST QUOTE"
    : mixed
      ? "TOP CASH BID"
      : "TOP BID";

  return (
    <table className="table">
      <thead>
        <tr>
          <th>Bidder</th>
          <th>Bid</th>
          <th>When</th>
        </tr>
      </thead>
      <tbody>
        {bids.map((b) => (
          <tr key={b.id}>
            <td>
              @{b.bidder?.username ?? "bidder"}
              {highlight && b.id === highlight.id && (
                <span className="pill" style={{ marginLeft: 8 }}>
                  {highlightLabel}
                </span>
              )}
            </td>
            <td style={{ fontWeight: 800 }}>
              <span className="pill">{bidTypeLabel(bidTypeOf(b))}</span>{" "}
              {bidSummary(b, formatPrice)}
              {b.item_description && (
                <div className="muted" style={{ fontWeight: 400, fontSize: 13 }}>
                  {b.item_description}
                </div>
              )}
              {b.message && (
                <div className="muted" style={{ fontWeight: 400, fontSize: 13 }}>
                  &ldquo;{b.message}&rdquo;
                </div>
              )}
            </td>
            <td>{new Date(b.created_at).toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
