"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DeliveryOrderTotals } from "@/lib/delivery-pricing";
import type { DeliveryCartLine } from "@/lib/delivery-types";

const STORAGE_KEY = "onit-delivery-cart";
const FEES_STORAGE_KEY = "onit-delivery-fees";

const ZERO_TOTALS: DeliveryOrderTotals = {
  subtotal_cents: 0,
  markup_cents: 0,
  delivery_fees_cents: 0,
  total_cents: 0,
  legs: [],
  demo: true,
};

interface CartContextValue {
  lines: DeliveryCartLine[];
  totals: DeliveryOrderTotals;
  /** True once totals match the current lines (false while fetching). */
  totalsReady: boolean;
  /** True while delivery pricing isn't configured — demo totals,
      checkout disabled. */
  demo: boolean;
  count: number;
  /** The customer's offered delivery fee per place, in cents. */
  offeredFees: Record<string, number>;
  setOfferedFee: (partnerId: string, cents: number) => void;
  addLine: (line: Omit<DeliveryCartLine, "quantity">, quantity?: number) => void;
  setQuantity: (menuItemId: string, quantity: number) => void;
  removeLine: (menuItemId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadCart(): DeliveryCartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DeliveryCartLine[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l) =>
        l &&
        typeof l.menu_item_id === "string" &&
        typeof l.partner_id === "string" &&
        typeof l.name === "string" &&
        Number.isFinite(l.price_cents) &&
        Number.isFinite(l.quantity)
    );
  } catch {
    return [];
  }
}

function loadOfferedFees(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FEES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};
    const fees: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value)) {
        fees[key] = Math.round(value);
      }
    }
    return fees;
  } catch {
    return {};
  }
}

/**
 * Client-side cart, persisted in localStorage.
 * Multi-place by design: at checkout the cart splits into one
 * delivery leg per place, each with its own delivery fee
 * (see lib/pricing.ts). The customer offers the fee for each leg
 * — the offer lives here too, so the cart page can let them raise
 * it for faster service.
 */
export function DeliveryCartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<DeliveryCartLine[]>([]);
  const [offeredFees, setOfferedFees] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [totals, setTotals] = useState<DeliveryOrderTotals>(ZERO_TOTALS);
  const [totalsReady, setTotalsReady] = useState(false);

  useEffect(() => {
    setLines(loadCart());
    setOfferedFees(loadOfferedFees());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Storage full/blocked — the cart still works in memory.
    }
  }, [lines, loaded]);

  // Keep the offered fees in step with the cart: drop fees for
  // places no longer in the cart, persist the rest.
  useEffect(() => {
    if (!loaded) return;
    const partnerIds = new Set(lines.map((l) => l.partner_id));
    setOfferedFees((prev) => {
      const next: Record<string, number> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (partnerIds.has(key)) next[key] = value;
      }
      return next;
    });
  }, [lines, loaded]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(FEES_STORAGE_KEY, JSON.stringify(offeredFees));
    } catch {
      // Storage full/blocked — the fees still work in memory.
    }
  }, [offeredFees, loaded]);

  // Totals are priced on the server (POST /api/delivery/cart-totals): the markup
  // lives in a server-only env var, and reading it in the browser threw
  // on every page load. Only dollar amounts come back — never the rate.
  useEffect(() => {
    if (!loaded) return;
    if (lines.length === 0) {
      setTotals(ZERO_TOTALS);
      setTotalsReady(true);
      return;
    }
    let cancelled = false;
    setTotalsReady(false);
    fetch("/api/delivery/cart-totals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines, offered_fees: offeredFees }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("pricing failed"))))
      .then((data: { totals?: DeliveryOrderTotals }) => {
        if (!cancelled && data?.totals) {
          setTotals(data.totals);
          setTotalsReady(true);
        }
      })
      .catch(() => {
        // Keep the last totals; totalsReady stays false so the cart page
        // shows "calculating" instead of wrong numbers. Never throws.
      });
    return () => {
      cancelled = true;
    };
  }, [lines, offeredFees, loaded]);

  const value = useMemo<CartContextValue>(() => {
    return {
      lines,
      totals,
      totalsReady,
      demo: totals.demo,
      count: lines.reduce((sum, l) => sum + l.quantity, 0),
      offeredFees,
      setOfferedFee: (partnerId, cents) => {
        setOfferedFees((prev) => ({ ...prev, [partnerId]: cents }));
      },
      addLine: (line, quantity = 1) => {
        setLines((prev) => {
          const existing = prev.find(
            (l) => l.menu_item_id === line.menu_item_id
          );
          if (existing) {
            return prev.map((l) =>
              l.menu_item_id === line.menu_item_id
                ? { ...l, quantity: l.quantity + quantity }
                : l
            );
          }
          return [...prev, { ...line, quantity }];
        });
      },
      setQuantity: (menuItemId, quantity) => {
        setLines((prev) =>
          quantity <= 0
            ? prev.filter((l) => l.menu_item_id !== menuItemId)
            : prev.map((l) =>
                l.menu_item_id === menuItemId ? { ...l, quantity } : l
              )
        );
      },
      removeLine: (menuItemId) => {
        setLines((prev) =>
          prev.filter((l) => l.menu_item_id !== menuItemId)
        );
      },
      clear: () => {
        setLines([]);
        setOfferedFees({});
      },
    };
  }, [lines, totals, totalsReady, offeredFees]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside DeliveryCartProvider");
  return ctx;
}
