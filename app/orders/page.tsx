import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { formatPrice } from "@/lib/demo-data";
import { ORDER_STATUS_LABELS } from "@/lib/types";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  if (!isSupabaseConfigured()) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Orders</h2>
          <div className="notice">
            Supabase isn&apos;t connected yet. Follow SETUP.md to connect the
            backend.
          </div>
        </div>
      </section>
    );
  }
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  const supabase = (await getServerSupabase())!;

  // If migration 003 hasn't run yet there is no orders table — show a
  // setup hint instead of crashing.
  const { data, error } = await supabase
    .from("orders")
    .select("*, listing:listings(*), buyer:profiles!orders_buyer_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), seller:profiles!orders_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete)")
    .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
    .order("created_at", { ascending: false });
  if (error) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Orders</h2>
          <div className="notice">
            Payments aren&apos;t set up yet — run
            supabase/migrations/003_payments.sql in Supabase (see SETUP.md)
            and add your Stripe keys.
          </div>
        </div>
      </section>
    );
  }

  const orders = (data ?? []) as unknown as Order[];
  const placed = orders.filter((o) => o.buyer_id === user.id);
  const received = orders.filter((o) => o.seller_id === user.id);

  function orderRow(o: Order, role: "buyer" | "seller") {
    return (
      <tr key={o.id}>
        <td>
          <Link href={`/orders/${o.id}`} style={{ fontWeight: 700 }}>
            {o.listing?.title ?? "—"}
          </Link>
        </td>
        <td>
          {role === "buyer"
            ? `@${o.seller?.username ?? "seller"}`
            : `@${o.buyer?.username ?? "buyer"}`}
        </td>
        <td>{formatPrice(o.amount_cents, o.currency)}</td>
        <td>{ORDER_STATUS_LABELS[o.status]}</td>
        <td>{new Date(o.created_at).toLocaleDateString()}</td>
      </tr>
    );
  }

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Payments</div>
          <h2>Orders</h2>
          <p className="muted">
            Track what you bought and what you sold — from payment to
            delivery.
          </p>
        </div>

        <h3>Orders you placed</h3>
        {placed.length === 0 ? (
          <p className="muted">
            You haven&apos;t bought anything yet.{" "}
            <Link href="/browse" style={{ fontWeight: 800, textDecoration: "underline" }}>
              Browse listings
            </Link>
            .
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Seller</th>
                <th>Amount</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>{placed.map((o) => orderRow(o, "buyer"))}</tbody>
          </table>
        )}

        <h3 style={{ marginTop: 32 }}>Orders on your listings</h3>
        {received.length === 0 ? (
          <p className="muted">No one has paid for your listings yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Buyer</th>
                <th>Amount</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>{received.map((o) => orderRow(o, "seller"))}</tbody>
          </table>
        )}
      </div>
    </section>
  );
}
