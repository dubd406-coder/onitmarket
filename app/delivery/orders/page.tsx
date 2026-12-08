import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { ORDER_STATUS_LABELS, type DeliveryOrder } from "@/lib/delivery-types";
import { formatPrice } from "@/lib/delivery-pricing";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in?next=/delivery/orders");

  const service = getServiceSupabase();
  if (!service) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>My orders</h2>
          <p className="muted">
            Delivery is setting up — check back soon. Orders, courier
            work, and partner tools open once the delivery backend is
            connected.
          </p>
          <p>
            <a className="btn" href="/delivery">
              See example places →
            </a>
          </p>
        </div>
      </section>
    );
  }
  // The delivery tables don't exist until migration 010 is run —
  // show a setup notice instead of crashing or a 500.
  const { error: deliveryProbeError } = await service
    .from("delivery_partners")
    .select("id", { count: "exact", head: true })
    .limit(1);
  if (deliveryProbeError) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>My orders</h2>
          <p className="muted">
            Delivery is setting up — check back soon. Orders, courier
            work, and partner tools open once the delivery backend is
            connected.
          </p>
          <p>
            <a className="btn" href="/delivery">
              See example places →
            </a>
          </p>
        </div>
      </section>
    );
  }
  const { data } = await service!
    .from("delivery_orders")
    .select("*, order_items:delivery_order_items(*), delivery_legs(*, partner:delivery_partners(*))")
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false });
  const orders = (data as unknown as DeliveryOrder[] | null) ?? [];

  return (
    <section className="section white">
      <div className="wrap">
        <h2>My orders</h2>
        {orders.length === 0 ? (
          <div className="empty">
            <p className="muted">No orders yet.</p>
            <Link className="btn" href="/delivery">
              Order something →
            </Link>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            {orders.map((order) => (
              <article key={order.id} className="card">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <Link href={`/delivery/orders/${order.id}`} style={{ fontWeight: 800 }}>
                      Order #{order.id.slice(0, 8)}
                    </Link>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {new Date(order.created_at).toLocaleString()} ·{" "}
                      {(order.order_items ?? []).length} items ·{" "}
                      {(order.delivery_legs ?? []).length}{" "}
                      {(order.delivery_legs ?? []).length === 1
                        ? "delivery"
                        : "deliveries"}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      <span className="pill">
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="price" style={{ fontSize: 18 }}>
                      {formatPrice(order.total_cents)}
                    </div>
                    <Link className="btn ghost small" href={`/delivery/orders/${order.id}`}>
                      Track →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
