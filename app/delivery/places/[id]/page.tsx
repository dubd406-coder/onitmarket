import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { demoPartnerById, demoItemsForPartner } from "@/lib/delivery-demo-data";
import { categoryImage, categoryName } from "@/lib/delivery-types";
import { formatPrice } from "@/lib/delivery-pricing";
import DeliveryAddToCartButton from "@/components/DeliveryAddToCartButton";
import type { DeliveryMenuItem, DeliveryPartner } from "@/lib/delivery-types";

export const dynamic = "force-dynamic";

async function getPlace(
  id: string
): Promise<{ partner: DeliveryPartner; items: DeliveryMenuItem[]; demo: boolean } | null> {
  const demoPlace = (): { partner: DeliveryPartner; items: DeliveryMenuItem[]; demo: boolean } | null => {
    const partner = demoPartnerById(id);
    if (!partner) return null;
    return { partner, items: demoItemsForPartner(id), demo: true };
  };
  if (!isSupabaseConfigured()) return demoPlace();
  try {
    const supabase = await getServerSupabase();
    if (!supabase) return demoPlace();
    const { data, error } = await supabase
      .from("delivery_partners")
      .select("*, menu_items:delivery_menu_items(*)")
      .eq("id", id)
      .single();
    // The delivery tables don't exist until migration 010 is run —
    // fall back to the example place instead of a 404.
    if (error) return demoPlace();
    if (!data) return null;
    const partner = data as unknown as DeliveryPartner;
    const items = ((partner.menu_items ?? []) as DeliveryMenuItem[]).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return { partner, items, demo: false };
  } catch {
    return demoPlace();
  }
}

export default async function PlacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const place = await getPlace(id);
  if (!place) notFound();
  const { partner, items, demo: demoMode } = place;
  const available = items.filter((i) => i.is_available);

  return (
    <section className="section white">
      <div className="wrap">
        <p>
          <Link href="/delivery" style={{ fontWeight: 800 }}>
            ← Back to browse
          </Link>
        </p>
        <div className="detail">
          <div>
            <div className="detail-photo" aria-hidden>
              <img src={categoryImage(partner.category)} alt="" />
            </div>
            <div style={{ marginTop: 16 }}>
              <div className="meta-row">
                {demoMode && <span className="pill example">EXAMPLE PLACE</span>}
                <span className="pill">{categoryName(partner.category)}</span>
                {partner.city && <span className="tag">{partner.city}</span>}
                {partner.hours && <span className="tag">🕐 {partner.hours}</span>}
                {partner.delivery_radius_miles && (
                  <span className="tag">
                    Delivers within {partner.delivery_radius_miles} miles
                  </span>
                )}
              </div>
              <h2 style={{ margin: "8px 0" }}>{partner.name}</h2>
              <p className="muted">{partner.description}</p>
              {partner.address && (
                <p className="muted" style={{ fontSize: 13 }}>
                  {partner.address}
                  {partner.city ? `, ${partner.city}` : ""}
                </p>
              )}
              <p className="muted" style={{ fontSize: 13 }}>
                This place doesn&apos;t offer its own delivery — OnIt
                Express delivers for them.
              </p>
            </div>
          </div>

          <div className="card">
            <h3>Menu</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Prices are the menu prices. A service fee and a delivery
              fee are added at checkout — you set the delivery fee
              for each place (from $10), and couriers can take it
              or bid lower to win the delivery — bidding runs for
              15 minutes after you order, lowest bid wins. If no
              courier bites, one may offer to do it for a little
              more — you decide, and you only pay the extra if you
              accept.
            </p>
            {available.length === 0 ? (
              <p className="muted">No items available right now.</p>
            ) : (
              available.map((item) => (
                <div key={item.id} className="menu-row">
                  <div>
                    <h4>{item.name}</h4>
                    {item.description && <p>{item.description}</p>}
                    {item.category && (
                      <p style={{ fontSize: 12 }}>{item.category}</p>
                    )}
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div className="price" style={{ fontSize: 16 }}>
                      {formatPrice(item.price_cents)}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      <DeliveryAddToCartButton item={{ ...item, partner }} />
                    </div>
                  </div>
                </div>
              ))
            )}
            <p style={{ marginTop: 16 }}>
              <Link className="btn dark" href="/delivery/cart">
                View cart →
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
