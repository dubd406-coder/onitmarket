import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import DeliveryPartnerForm from "@/components/DeliveryPartnerForm";
import type { DeliveryPartner } from "@/lib/delivery-types";

export const dynamic = "force-dynamic";

/** Partner onboarding — create (or edit) your place. */
export default async function PartnerOnboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-up?role=partner");

  const service = getServiceSupabase();
  if (!service) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>List your place</h2>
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
          <h2>List your place</h2>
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
    .from("delivery_partners")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1);
  const existing = (data as unknown as DeliveryPartner[] | null)?.[0] ?? null;

  return (
    <section className="section white">
      <div className="wrap">
        <h2>{existing ? "Edit your place" : "List your place"}</h2>
        <p className="muted" style={{ maxWidth: 640 }}>
          {existing
            ? "Update how your place shows up to customers."
            : "Tell customers about your place. Once it's listed, add your menu — and set up payouts so you get paid the full menu price on every order."}
        </p>
        <DeliveryPartnerForm existing={existing} />
        {existing && (
          <p style={{ marginTop: 16 }}>
            <Link className="btn dark" href="/delivery/partner/menu">
              Manage menu →
            </Link>{" "}
            <Link className="btn ghost" href="/delivery/partner">
              Partner dashboard
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
