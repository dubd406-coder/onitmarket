import type { DeliveryMenuItem, DeliveryPartner } from "./delivery-types";

/**
 * Demo content shown when Supabase isn't configured yet.
 *
 * ALL of these are EXAMPLES — fictional places and prices in
 * Columbia Falls, MT, invented for the demo. No real restaurant or
 * store menus were scraped or copied; real partners list their own
 * menus when they sign up. Every example is labeled "EXAMPLE" in the UI.
 */

function examplePartner(
  id: string,
  name: string,
  category: string,
  emoji: string,
  description: string,
  address: string,
  hours: string,
  items: { name: string; description: string; price_cents: number; category: string }[]
): { partner: DeliveryPartner; items: DeliveryMenuItem[] } {
  const partner: DeliveryPartner = {
    id,
    owner_id: `demo-owner-${id}`,
    name,
    category,
    description,
    address,
    city: "Columbia Falls, MT",
    hours,
    delivery_radius_miles: 8,
    is_active: true,
    no_own_delivery: true,
    stripe_account_id: null,
    stripe_onboarding_complete: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  // Emoji rides on the partner object only in demo mode (not a DB column).
  (partner as unknown as { emoji: string }).emoji = emoji;
  return {
    partner,
    items: items.map((item, i) => ({
      id: `${id}-item-${i + 1}`,
      partner_id: id,
      name: item.name,
      description: item.description,
      price_cents: item.price_cents,
      category: item.category,
      is_available: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      partner,
    })),
  };
}

const DINER = examplePartner(
  "demo-diner",
  "Glacier View Diner",
  "restaurants",
  "🍔",
  "Example diner — classic American breakfast and burgers, served all day.",
  "123 Example Ave",
  "6:00 AM – 9:00 PM",
  [
    { name: "Huckleberry Pancakes", description: "Example item — three pancakes with huckleberry syrup.", price_cents: 1199, category: "Breakfast" },
    { name: "Glacier Burger", description: "Example item — half-pound burger with cheddar and fries.", price_cents: 1499, category: "Burgers" },
    { name: "Chicken Fried Steak", description: "Example item — with mashed potatoes and gravy.", price_cents: 1699, category: "Dinners" },
    { name: "Garden Salad", description: "Example item — mixed greens, tomato, cucumber, ranch.", price_cents: 899, category: "Salads" },
    { name: "Milkshake", description: "Example item — vanilla, chocolate, or huckleberry.", price_cents: 599, category: "Drinks" },
  ]
);

const GROCERY = examplePartner(
  "demo-grocery",
  "Flathead Corner Market",
  "groceries",
  "🛒",
  "Example neighborhood grocery — produce, pantry staples, and local goods.",
  "456 Example St",
  "7:00 AM – 10:00 PM",
  [
    { name: "Fresh Produce Box", description: "Example item — seasonal fruits and vegetables, about 8 lbs.", price_cents: 2499, category: "Produce" },
    { name: "Whole Milk, 1 gallon", description: "Example item — local dairy, whole milk.", price_cents: 499, category: "Dairy" },
    { name: "Sourdough Loaf", description: "Example item — baked this morning.", price_cents: 699, category: "Bakery" },
    { name: "Ground Coffee, 12 oz", description: "Example item — Montana-roasted medium roast.", price_cents: 1299, category: "Pantry" },
    { name: "Free-Range Eggs, dozen", description: "Example item — local free-range eggs.", price_cents: 599, category: "Dairy" },
  ]
);

const HARDWARE = examplePartner(
  "demo-hardware",
  "Columbia Falls Hardware",
  "hardware",
  "🔧",
  "Example hardware store — tools, fasteners, paint, and garden supplies.",
  "789 Example Blvd",
  "7:30 AM – 6:00 PM",
  [
    { name: "Cordless Drill Kit, 20V", description: "Example item — drill, two batteries, charger, and case.", price_cents: 8999, category: "Tools" },
    { name: "Exterior Paint, 1 gallon", description: "Example item — white, satin finish.", price_cents: 4299, category: "Paint" },
    { name: "Garden Hose, 50 ft", description: "Example item — heavy-duty, kink-resistant.", price_cents: 3499, category: "Garden" },
    { name: "Screwdriver Set, 8-piece", description: "Example item — magnetic tips, comfort grip.", price_cents: 1999, category: "Tools" },
    { name: "Work Gloves, Large", description: "Example item — leather palm, reinforced fingertips.", price_cents: 1499, category: "Safety" },
  ]
);

const AUTO = examplePartner(
  "demo-auto",
  "Glacier Auto Parts",
  "auto-parts",
  "🚗",
  "Example auto parts store — filters, fluids, brakes, and batteries.",
  "321 Example Rd",
  "8:00 AM – 6:00 PM",
  [
    { name: "Oil Filter", description: "Example item — spin-on filter, most cars and trucks.", price_cents: 899, category: "Filters" },
    { name: "Synthetic Motor Oil, 5 qt", description: "Example item — 5W-30 full synthetic.", price_cents: 3499, category: "Fluids" },
    { name: "Brake Pads, Front Set", description: "Example item — ceramic, most sedans.", price_cents: 4999, category: "Brakes" },
    { name: "Car Battery, 12V", description: "Example item — 650 cold-cranking amps.", price_cents: 12999, category: "Batteries" },
  ]
);

const HOUSEHOLD = examplePartner(
  "demo-household",
  "Riverbend Home Goods",
  "household",
  "🏠",
  "Example home store — cleaning supplies, paper goods, and kitchen basics.",
  "654 Example Ln",
  "9:00 AM – 8:00 PM",
  [
    { name: "Laundry Detergent, 100 oz", description: "Example item — fresh scent, 64 loads.", price_cents: 1499, category: "Cleaning" },
    { name: "Paper Towels, 6-pack", description: "Example item — 2-ply, full sheets.", price_cents: 999, category: "Paper Goods" },
    { name: "Dish Soap, 19 oz", description: "Example item — cuts grease, gentle on hands.", price_cents: 399, category: "Cleaning" },
    { name: "LED Light Bulbs, 4-pack", description: "Example item — 60W equivalent, warm white.", price_cents: 899, category: "Home" },
  ]
);

export const DEMO_PLACES: { partner: DeliveryPartner; items: DeliveryMenuItem[] }[] = [
  DINER,
  GROCERY,
  HARDWARE,
  AUTO,
  HOUSEHOLD,
];

export const DEMO_PARTNERS: DeliveryPartner[] = DEMO_PLACES.map((p) => ({
  ...p.partner,
  menu_items: p.items,
}));

export const DEMO_MENU_ITEMS: DeliveryMenuItem[] = DEMO_PLACES.flatMap((p) => p.items);

export function demoPartnerById(id: string): DeliveryPartner | undefined {
  return DEMO_PARTNERS.find((p) => p.id === id);
}

export function demoItemsForPartner(partnerId: string): DeliveryMenuItem[] {
  return DEMO_MENU_ITEMS.filter((item) => item.partner_id === partnerId);
}

/** Emoji for a demo partner (demo-only; not stored in the DB). */
export function demoEmoji(partner: DeliveryPartner): string {
  return (partner as unknown as { emoji?: string }).emoji ?? "📦";
}
