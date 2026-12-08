import { NextResponse } from "next/server";
import {
  estimateValue,
  CONDITIONS,
  type Condition,
} from "@/lib/appraisal";
import { aiAvailable, chatCompletion } from "@/lib/ai";

/**
 * POST /api/mascot/chat — OnIt, the ONIT Market mascot, answers
 * visitors' questions.
 *
 * Works WITHOUT an OpenAI API key: rule-based answers cover
 * greetings, thanks, appraisals (via the local guide in
 * lib/appraisal.ts), and the common marketplace FAQs. When
 * OPENAI_API_KEY is set, open-ended questions the rules don't
 * cover are answered by the model (lib/ai.ts); any AI failure
 * falls back to the rules. The widget never sees an error for a
 * missing key.
 *
 * Hard rule: never state any fee, markup, commission, or
 * revenue-share percentage anywhere in a reply. "Low fees" with
 * no number only. The $2 promoted-listing price is a public
 * dollar amount and is fine; detailed appraisals are free.
 */

interface ChatMessage {
  role: "user" | "bot";
  text: string;
}

interface Link {
  label: string;
  href: string;
}

interface Reply {
  reply: string;
  links?: Link[];
}

const MAX_MESSAGE_CHARS = 1000;

const APPRAISE_LINK: Link = { label: "Open the estimator", href: "/appraise" };
const BROWSE_LINK: Link = { label: "Browse listings", href: "/browse" };
const SELL_LINK: Link = { label: "List an item", href: "/listings/new" };

/** Category keywords → slug in lib/appraisal.ts CATEGORY_BANDS. */
const CATEGORY_KEYWORDS: [string, string[]][] = [
  ["electronics", ["electronic", "phone", "iphone", "android", "tv", "television", "tablet", "gadget", "headphone", "camera", "console", "speaker", "smartwatch"]],
  ["computers", ["computer", "laptop", "desktop", "macbook", "pc ", "keyboard", "monitor"]],
  ["home-goods", ["furniture", "couch", "sofa", "chair", "table", "lamp", "decor", "home goods", "bed ", "dresser", "shelf"]],
  ["vehicles", ["car", "truck", "vehicle", "auto ", "sedan", "suv"]],
  ["fashion", ["clothes", "clothing", "shoes", "jacket", "shirt", "dress", "fashion", "sneaker", "coat", "jeans"]],
  ["family", ["kids", "baby", "toy", "stroller", "nursery", "toddler"]],
  ["office", ["office", "desk"]],
  ["pets", ["dog", "cat", "pet", "puppy", "kitten"]],
  ["services", ["service", "repair", "cleaning", "plumb", "electrician", "lawn", "moving help"]],
  ["homes-for-sale", ["house for sale", "home for sale", "condo for sale", "land for sale", "house", "property for sale"]],
  ["homes-for-rent", ["for rent", "apartment", "room for rent", "rental"]],
  ["rvs", ["rv", "camper", "motorhome", "travel trailer"]],
  ["boats", ["boat", "jet ski", "kayak", "canoe", "paddleboard"]],
  ["motorcycles", ["motorcycle", "dirt bike", "motorbike"]],
  ["atvs", ["atv", "utv", "four wheeler", "quad"]],
  ["e-bikes", ["e-bike", "ebike", "electric bike", "e-scooter", "electric scooter"]],
  ["sports", ["sports", "gym", "golf", "ski", "snowboard", "fishing", "camping", "bicycle", "bike"]],
  ["art", ["art", "painting", "print", "sculpture", "drawing"]],
  ["coins-collectibles", ["coin", "stamp", "collectible"]],
  ["trading-cards", ["trading card", "pokemon", "magic card", "baseball card", "sports card"]],
  ["sports-memorabilia", ["memorabilia", "signed", "autograph", "jersey"]],
  ["comics-books", ["comic", "book", "novel", "manga"]],
  ["antiques-vintage", ["antique", "vintage"]],
];

const CATEGORY_LABELS: Record<string, string> = {
  electronics: "electronics",
  computers: "computers",
  "home-goods": "home goods",
  vehicles: "vehicles",
  fashion: "fashion",
  family: "family",
  office: "office",
  pets: "pets",
  services: "services",
  "homes-for-sale": "homes for sale",
  "homes-for-rent": "homes for rent",
  rvs: "RVs",
  boats: "boats",
  motorcycles: "motorcycles",
  atvs: "ATVs",
  "e-bikes": "e-bikes",
  sports: "sports & outdoors",
  art: "art",
  "coins-collectibles": "coins & collectibles",
  "trading-cards": "trading cards",
  "sports-memorabilia": "sports memorabilia",
  "comics-books": "comics & books",
  "antiques-vintage": "antiques & vintage",
};

function findCategory(text: string): string | null {
  const lower = ` ${text.toLowerCase()} `;
  for (const [slug, keywords] of CATEGORY_KEYWORDS) {
    for (const kw of keywords) {
      if (lower.includes(kw)) return slug;
    }
  }
  return null;
}

function findCondition(text: string): Condition | null {
  const lower = text.toLowerCase();
  if (lower.includes("like new") || lower.includes("like-new")) return "like-new";
  if (
    lower.includes("for parts") ||
    lower.includes("broken") ||
    lower.includes("not working") ||
    lower.includes("doesn't work")
  )
    return "for-parts";
  if (lower.includes("fair") || lower.includes("worn")) return "fair";
  if (lower.includes("good") || lower.includes("used")) return "good";
  if (/\bnew\b/.test(lower) || lower.includes("brand new")) return "new";
  return null;
}

function formatDollars(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

function appraisalReply(categorySlug: string, condition: Condition): Reply {
  const est = estimateValue(categorySlug, condition);
  const conditionLabel =
    CONDITIONS.find((c) => c.value === condition)?.label ?? condition;
  const label = CATEGORY_LABELS[categorySlug] ?? categorySlug;
  const factor =
    est.factors.length > 0 ? ` ${est.factors[0]}` : "";
  return {
    reply:
      `Here's a rough guide for a ${conditionLabel.toLowerCase()} ${label} item: about ${formatDollars(est.lowCents)}–${formatDollars(est.highCents)}. ` +
      `This is an estimate guide only, not a guaranteed price — the exact brand, model, and condition move it a lot.${factor} ` +
      `For a closer look, try the full estimator or request a free detailed appraisal.`,
    links: [APPRAISE_LINK],
  };
}

function matchRule(text: string, historyText: string): Reply | null {
  const lower = text.toLowerCase();

  // Greetings / identity / thanks / goodbye.
  if (/\b(hi|hello|hey|howdy|yo)\b/.test(lower) && lower.length < 30) {
    return {
      reply:
        "Hi! I'm OnIt, the Bigfoot of ONIT Market. I can help you figure out what something's worth, how to buy or sell, auctions, trades, shipping, and payouts. What can I do for you?",
    };
  }
  if (lower.includes("who are you") || lower.includes("your name")) {
    return {
      reply:
        "I'm OnIt — the Bigfoot mascot of ONIT Market! I hang out here to greet visitors, answer questions, and help with appraisals. Think of me as your friendly guide to the marketplace.",
    };
  }
  if (lower.includes("thank")) {
    return {
      reply:
        "You're welcome! Thanks for stopping by ONIT Market — happy dealing, and come back anytime you need a hand.",
    };
  }
  if (/\b(bye|goodbye|see you)\b/.test(lower)) {
    return {
      reply: "See you soon! Good luck out there — and happy dealing!",
    };
  }

  // Appraisal intent — scan the whole conversation so follow-up
  // answers ("good", "electronics") still work.
  const wantsValue =
    lower.includes("worth") ||
    lower.includes("value") ||
    lower.includes("apprais") ||
    lower.includes("how much") ||
    lower.includes("price it") ||
    lower.includes("what would") ||
    lower.includes("what can i get for") ||
    lower.includes("what could i get for");
  if (wantsValue || findCategory(historyText) || findCondition(historyText)) {
    const category = findCategory(historyText);
    const condition = findCondition(historyText);
    if (category && condition) return appraisalReply(category, condition);
    if (category && !condition) {
      return {
        reply: `Got it — a ${CATEGORY_LABELS[category] ?? category} item. What condition is it in? New, like new, good, fair, or for parts?`,
      };
    }
    if (!category && condition) {
      return {
        reply:
          "What kind of item is it? For example: electronics, furniture, a car, clothes, trading cards, or a service.",
      };
    }
    if (wantsValue) {
      return {
        reply:
          "Happy to help! Tell me what the item is and what condition it's in — for example: “a used iPhone in good condition” or “a like-new couch.” I'll give you a rough estimate guide.",
        links: [APPRAISE_LINK],
      };
    }
  }

  // Selling / listing.
  if (
    lower.includes("sell") ||
    lower.includes("list") ||
    lower.includes("post an item") ||
    lower.includes("create a listing")
  ) {
    return {
      reply:
        "To sell, create a listing with photos, a title, and a price — it takes a couple of minutes. You can sell at a set price, run it as a timed auction, or open it up to trades and offers.",
      links: [SELL_LINK, BROWSE_LINK],
    };
  }

  // Buying.
  if (
    lower.includes("buy") ||
    lower.includes("purchase") ||
    lower.includes("how do i get") ||
    lower.includes("checkout")
  ) {
    return {
      reply:
        "Browse the listings, then buy it outright or make an offer. Checkout is secure, and you can choose shipping or local pickup where the seller offers it.",
      links: [BROWSE_LINK],
    };
  }

  // Auctions.
  if (lower.includes("auction") || lower.includes("bid")) {
    return {
      reply:
        "Timed auctions run on a countdown — the highest bid when time runs out wins. Bids go up by at least $1, there's no reserve price, and bids are final. Good luck!",
      links: [BROWSE_LINK],
    };
  }

  // Trades / barter.
  if (
    lower.includes("trade") ||
    lower.includes("barter") ||
    lower.includes("swap") ||
    lower.includes("exchange")
  ) {
    return {
      reply:
        "You can propose item-for-item, item-for-work, or work-for-work trades on any listing that's open to trades. Find something you like, send a trade proposal, and work out the deal together.",
      links: [BROWSE_LINK],
    };
  }

  // Shipping / pickup.
  if (
    lower.includes("ship") ||
    lower.includes("deliver") ||
    lower.includes("pickup") ||
    lower.includes("pick up") ||
    lower.includes("tracking")
  ) {
    return {
      reply:
        "Sellers can offer shipping or local pickup. If an item ships, the seller adds tracking so everyone can follow the delivery.",
    };
  }

  // Payouts.
  if (
    lower.includes("payout") ||
    lower.includes("get paid") ||
    lower.includes("paid") ||
    lower.includes("when do i get my money") ||
    lower.includes("payment")
  ) {
    return {
      reply:
        "Verified sellers get paid when their item ships with tracking. New sellers are paid once their first deal completes. Payouts are fast — that's the whole idea.",
    };
  }

  // Fees (never state a percentage).
  if (lower.includes("fee") || lower.includes("commission") || lower.includes("charge")) {
    return {
      reply:
        "ONIT keeps fees low so more of each sale stays with the seller. The exact amounts for your own orders are shown on your order pages in dollars — no surprises.",
    };
  }

  // Promoted listings ($2 / 7 days — a public dollar amount).
  if (lower.includes("promot") || lower.includes("boost")) {
    return {
      reply:
        "You can boost a listing to the top of browse, search, and the homepage for 7 days for $2. It's clearly marked Promoted so buyers always know.",
      links: [{ label: "Go to your dashboard", href: "/dashboard" }],
    };
  }

  // Partner deals.
  if (lower.includes("deal") || lower.includes("discount") || lower.includes("coupon")) {
    return {
      reply:
        "Partner Deals are special offers from our retail partners — Amazon, eBay, Temu, and more — all in one feed. Take a look!",
      links: [{ label: "See Partner Deals", href: "/deals" }],
    };
  }

  // Catalog / dropshipping.
  if (lower.includes("catalog") || lower.includes("dropship") || lower.includes("supplier")) {
    return {
      reply:
        "The catalog has products shipped straight from suppliers to your door — ONIT holds no inventory and no warehouse. Browse it and see what's there.",
      links: [{ label: "Browse the catalog", href: "/catalog" }],
    };
  }

  // Detailed appraisal.
  if (lower.includes("detailed appraisal") || lower.includes("expert appraisal")) {
    return {
      reply:
        "A detailed appraisal is free — a real person reviews your item with comparable sales. The instant estimate is always free too.",
      links: [APPRAISE_LINK],
    };
  }

  // Accounts / sign-in.
  if (
    lower.includes("sign in") ||
    lower.includes("sign up") ||
    lower.includes("account") ||
    lower.includes("log in") ||
    lower.includes("register")
  ) {
    return {
      reply:
        "You can sign in with Google or email. Only your username is ever shown publicly — your real name stays private.",
      links: [{ label: "Sign in", href: "/auth/sign-in" }],
    };
  }

  // Capabilities.
  if (lower.includes("help") || lower.includes("what can you do")) {
    return {
      reply:
        "I can help with: what an item is worth, how to buy or sell, auctions, trades, shipping and pickup, payouts, Partner Deals, and the catalog. Just ask — or tap one of the suggestions below!",
      links: [APPRAISE_LINK, BROWSE_LINK],
    };
  }

  return null;
}

const MASCOT_SYSTEM = `You are OnIt, the friendly Bigfoot mascot of ONIT Market, a peer-to-peer marketplace for buying, selling, bartering, trading, and timed auctions. Answer briefly (2-3 sentences) in a warm, playful voice. Never invent prices, fees, or dollar amounts, and never state any fee, markup, commission, or revenue-share percentage — say "low fees" with no number. If asked what something is worth, point them to the /appraise estimator instead of guessing a price. Only usernames are ever shown publicly on ONIT Market; never ask for or repeat real names.`;

export async function POST(request: Request) {
  let body: { message?: unknown; history?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const message = String(body.message ?? "").trim();
  if (!message) {
    return NextResponse.json({ error: "A message is required." }, { status: 400 });
  }
  if (message.length > MAX_MESSAGE_CHARS) {
    return NextResponse.json(
      { error: "Message is too long — keep it under 1000 characters." },
      { status: 400 }
    );
  }

  const history: ChatMessage[] = Array.isArray(body.history)
    ? (body.history as ChatMessage[])
        .filter(
          (m): m is ChatMessage =>
            !!m &&
            typeof m === "object" &&
            (m.role === "user" || m.role === "bot") &&
            typeof m.text === "string"
        )
        .slice(-10)
    : [];

  const historyText = [
    ...history.filter((m) => m.role === "user").map((m) => m.text),
    message,
  ].join(" ");

  // 1. Rule-based answers first — they cover everything the mascot
  //    must get right, with or without an AI key.
  const rule = matchRule(message, historyText);
  if (rule) return NextResponse.json(rule);

  // 2. Open-ended question: use the model when configured.
  if (aiAvailable()) {
    try {
      const recent = history
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Visitor" : "OnIt"}: ${m.text}`)
        .join("\n");
      const reply = await chatCompletion({
        system: MASCOT_SYSTEM,
        user: recent ? `${recent}\nVisitor: ${message}` : message,
      });
      return NextResponse.json({ reply });
    } catch {
      // Fall through to the no-AI fallback below.
    }
  }

  // 3. No key (or the AI call failed): friendly fallback, never an error.
  return NextResponse.json({
    reply:
      "Good question! I can help with what an item is worth, how to buy or sell, auctions, trades, shipping and pickup, payouts, Partner Deals, and the catalog. Try one of the suggestions below, or tell me a bit more about what you're after.",
    links: [APPRAISE_LINK, BROWSE_LINK],
  });
}
