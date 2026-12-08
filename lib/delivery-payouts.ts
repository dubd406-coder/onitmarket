import type { SupabaseClient } from "@supabase/supabase-js";
import { courierDeliveryEarningsCents } from "./delivery-pricing";

/**
 * Delivery payouts.
 *
 * When a delivery leg is delivered, the money owed is recorded in
 * the `delivery_payouts` table — nothing is faked:
 *   * the partner is owed the leg's menu-price subtotal,
 *   * the courier is owed their share of the leg's TOTAL on the
 *     delivery — the AGREED delivery amount (the amount the leg
 *     was won at — the offered fee, or a lower winning bid) PLUS
 *     any tip the customer left. Dollar amounts only — the split
 *     lives in config, never in the UI.
 * Tipping isn't built in the app yet, so tip_cents is 0 for now —
 * the split is written as fee + tip so it is correct the day a
 * tip flow is added.
 *
 * Paying out uses Stripe Connect transfers: the platform is the
 * merchant of record (it collected the payment at checkout), so it
 * transfers each recipient's share to their Connect account
 * (POST /api/delivery/payouts/[id]/release). The recipient must have finished
 * Connect onboarding first — otherwise the release returns a clear
 * error and the payout stays "owed". Transfers are idempotent by
 * payout id: a payout already marked paid is never sent twice.
 */

export interface LegPayoutInput {
  leg_id: string;
  order_id: string;
  partner_id: string;
  partner_owner_id: string;
  partner_subtotal_cents: number;
  courier_id: string | null;
  /** The leg's agreed delivery amount (offered fee, or winning bid). */
  agreed_fee_cents: number;
  /** Tip the customer left for this delivery, in cents. 0 until a
      tip flow is built — the platform's share applies to fee + tip,
      so the split is already correct when tips arrive. */
  tip_cents?: number;
}

/**
 * Record the two payouts owed for a delivered leg. Safe to call
 * twice — rows are keyed off the leg, so a second call finds the
 * existing rows and does nothing.
 */
export async function recordLegPayouts(
  service: SupabaseClient,
  input: LegPayoutInput
): Promise<void> {
  const { data: existing } = await service
    .from("delivery_payouts")
    .select("id, role")
    .eq("leg_id", input.leg_id);
  const have = new Set(
    ((existing as { role: string }[] | null) ?? []).map((r) => r.role)
  );

  const rows: {
    recipient_id: string;
    role: string;
    order_id: string;
    leg_id: string;
    amount_cents: number;
    currency: string;
    status: string;
  }[] = [];
  if (!have.has("partner") && input.partner_subtotal_cents > 0) {
    rows.push({
      recipient_id: input.partner_owner_id,
      role: "partner",
      order_id: input.order_id,
      leg_id: input.leg_id,
      amount_cents: input.partner_subtotal_cents,
      currency: "USD",
      status: "owed",
    });
  }
  if (!have.has("courier") && input.courier_id && input.agreed_fee_cents > 0) {
    rows.push({
      recipient_id: input.courier_id,
      role: "courier",
      order_id: input.order_id,
      leg_id: input.leg_id,
      amount_cents: courierDeliveryEarningsCents(
        input.agreed_fee_cents,
        input.tip_cents ?? 0
      ),
      currency: "USD",
      status: "owed",
    });
  }
  if (rows.length === 0) return;
  const { error } = await service.from("delivery_payouts").insert(rows);
  if (error) {
    console.error(
      "[delivery payouts] couldn't record payouts for leg",
      input.leg_id,
      error.message
    );
  }
}
