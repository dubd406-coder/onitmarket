import type { Bid } from "@/lib/types";
import { formatPrice } from "@/lib/demo-data";

/** Bid history for an auction listing (highest first). */
export default function BidHistory({ bids }: { bids: Bid[] }) {
  if (bids.length === 0) {
    return <p className="muted">No bids yet — be the first.</p>;
  }
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Bidder</th>
          <th>Amount</th>
          <th>When</th>
        </tr>
      </thead>
      <tbody>
        {bids.map((b, i) => (
          <tr key={b.id}>
            <td>
              @{b.bidder?.username ?? "bidder"}
              {i === 0 && <span className="pill" style={{ marginLeft: 8 }}>TOP BID</span>}
            </td>
            <td style={{ fontWeight: 800 }}>{formatPrice(b.amount_cents)}</td>
            <td>{new Date(b.created_at).toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
