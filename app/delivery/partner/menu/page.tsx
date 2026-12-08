import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import DeliveryMenuManager from "@/components/DeliveryMenuManager";
import type { DeliveryMenuItem, DeliveryPartner } from "@/lib/delivery-types";

export const dynamic = "force-dynamic";

/** Partner menu management — add/edit menu & catalog items. */
export default async function PartnerMenuPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in?next=/delivery/partner/menu");

  const service = getServiceSupabase();
  if (!service) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Manage menu</h2>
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
          <h2>Manage menu</h2>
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
  const { data: partners } = await service!
    .from("delivery_partners")
    .select("*, menu_items:delivery_menu_items(*)")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });
  const myPartners = (partners as unknown as DeliveryPartner[] | null) ?? [];
  if (myPartners.length === 0) redirect("/delivery/partner/onboard");
  const partner = myPartners[0];
  const items = ((partner.menu_items ?? []) as DeliveryMenuItem[]).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return (
    <section className="section white">
      <div className="wrap">
        <p>
          <Link href="/delivery/partner" style={{ fontWeight: 800 }}>
            ← Partner dashboard
          </Link>
        </p>
        <h2>Menu — {partner.name}</h2>
        <p className="muted" style={{ maxWidth: 640 }}>
          Prices are the menu prices customers see. A service fee and the
          delivery fee are added at checkout — you keep the full menu
          price on every order.
        </p>
        <DeliveryMenuManager partner={partner} items={items} />
      </div>
    </section>
  );
}
