/**
 * Stablecoin checkout (lib/stablecoin.ts) — SERVER ONLY, flag OFF.
 *
 * Stripe stablecoin payments: buyer pays USDC (or USDP/USDG) via
 * crypto.stripe.com; Stripe settles USD into the platform balance
 * (1.5% fee, $10,000 per-transaction limit, US except New York).
 * This fits Derrick's treasury rule ONLY through the USDC→USD
 * exception: ONIT's share lands in USD, the seller share is paid
 * in USD through the existing Connect destination charge. It does
 * NOT keep USDC as USDC and does nothing for BTC/ETH/DOGE — that
 * lane stays blocked until a processor (CoinPayments/BitPay/etc.)
 * confirms the keep-as-paid split in writing.
 *
 * The flag stays OFF until ALL of these are verified:
 *   1. Stripe approves `crypto_payments` on the platform account
 *      (absent as of Dec 25, 2026 — Derrick requests it in his own
 *      Stripe Dashboard → Settings → Payment methods).
 *   2. Each seller's connected account has crypto_payments active
 *      (checked per-checkout in the checkout route).
 *   3. Card checkout/payout proven by the approved test purchase.
 * Set STABLECOIN_CHECKOUT_ENABLED=true in Vercel to enable.
 * Never add a NEXT_PUBLIC_ copy — server pages pass a boolean.
 */

export function isStablecoinCheckoutEnabled(): boolean {
  return process.env.STABLECOIN_CHECKOUT_ENABLED?.trim() === "true";
}

/** Stripe's per-transaction stablecoin limit: $10,000. */
export const STABLECOIN_MAX_AMOUNT_CENTS = 1_000_000;

/**
 * Params that keep crypto OUT of a Checkout Session. Without this,
 * Stripe dynamic payment methods auto-show Crypto everywhere the
 * moment the capability is approved — including promotions,
 * delivery, and card checkout — before anyone decides that.
 */
export const CRYPTO_EXCLUDED = {
  excluded_payment_method_types: ["crypto" as const],
};
