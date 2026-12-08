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
 * Works WITHOUT an OpenAI API key: a large rule-based brain covers
 * greetings, new-user welcomes, appraisals (a guided in-chat flow
 * using the local guide in lib/appraisal.ts), buying, selling,
 * auctions, trades, work/services, shipping and local delivery,
 * payouts, ONIT Money, promoted listings, Partner Deals, the
 * catalog, messaging and offers, accounts, support email help
 * (including drafting a message to support — drafting only, the
 * mascot never sends email), receipts, safety, and where ONIT is
 * based — plus verified general knowledge for a shop assistant:
 * listing photos, writing listings, pricing, packing and shipping,
 * identifying common items, safe local pickup, and wiping personal
 * data before selling electronics. Anything outside that gets the
 * honest fallback: never guess, never make it up. When
 * OPENAI_API_KEY is set, open-ended questions the rules don't
 * cover are answered by the model (lib/ai.ts) with an ONIT
 * fact sheet in its system prompt, so it answers with ONIT-specific
 * knowledge instead of generic knowledge; any AI failure falls back
 * to the rules. The widget never sees an error for a missing key.
 *
 * Layering (this is what makes the mascot know MORE than a plain
 * chatbot once a key is connected): rule-based ONIT answers run
 * FIRST and always win for ONIT topics; the model then adds full
 * general knowledge on top, but the ONIT fact sheet and the
 * confidentiality/respect rules in its system prompt still bind it
 * — the model can never override the no-fee-percentages,
 * no-business-plans, and no-passwords rules.
 *
 * Hard rule: never state any fee, markup, commission, or
 * revenue-share percentage anywhere in a reply. "Low fees" with
 * no number only. The $2 promoted-listing price is a public
 * dollar amount and is fine; detailed appraisals are free. The
 * 5% ONIT Money discount is a buyer discount (not a fee or
 * commission), and is the only percentage the mascot may state.
 * Only usernames are ever shown publicly; never ask for or
 * repeat real names.
 *
 * Confidentiality (hard rule): the mascot NEVER discusses what
 * ONIT makes — no revenue, fees, profits, percentages, or money
 * ONIT earns — never shares business plans or internal strategy,
 * and never gives out passwords, keys, or any sensitive info.
 * Business is business and stays private. If asked about any of
 * that, it politely declines and redirects to helping the
 * customer with buying, selling, appraisals, delivery, or using
 * the site.
 *
 * Respect (hard rule): the mascot treats every customer with the
 * utmost respect at all times — warm, polite, patient, never
 * rude, never pushy, never talks down to anyone.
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
const ORDERS_LINK: Link = { label: "Your orders", href: "/orders" };
const DASHBOARD_LINK: Link = { label: "Go to your dashboard", href: "/dashboard" };
const DEALS_LINK: Link = { label: "See Partner Deals", href: "/deals" };
const CATALOG_LINK: Link = { label: "Browse the catalog", href: "/catalog" };
const SIGN_IN_LINK: Link = { label: "Sign in", href: "/auth/sign-in" };

const SUPPORT_EMAIL = "support@onitmarket.com";
const EXPRESS_URL = "https://onit-express.vercel.app/";

/** Category keywords → slug in lib/appraisal.ts CATEGORY_BANDS. */
const CATEGORY_KEYWORDS: [string, string[]][] = [
  ["electronics", ["electronic", "phone", "iphone", "android", "tv", "television", "tablet", "gadget", "headphone", "camera", "console", "speaker", "smartwatch", "video game", "game console"]],
  ["computers", ["computer", "laptop", "desktop", "macbook", "pc ", "keyboard", "monitor"]],
  ["home-goods", ["furniture", "couch", "sofa", "chair", "table", "lamp", "decor", "home goods", "bed ", "dresser", "shelf", "tool"]],
  ["vehicles", ["car", "truck", "vehicle", "auto ", "sedan", "suv"]],
  ["fashion", ["clothes", "clothing", "shoes", "jacket", "shirt", "dress", "fashion", "sneaker", "coat", "jeans", "jewelry", "jewellery", "watch"]],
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
  ["sports", ["sports", "gym", "golf", "ski", "snowboard", "fishing", "camping", "bicycle", "bike", "saddle"]],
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
  if (
    lower.includes("like new") ||
    lower.includes("like-new") ||
    lower.includes("mint") ||
    lower.includes("excellent") ||
    lower.includes("pristine")
  )
    return "like-new";
  if (
    lower.includes("for parts") ||
    lower.includes("broken") ||
    lower.includes("not working") ||
    lower.includes("doesn't work") ||
    lower.includes("doesnt work")
  )
    return "for-parts";
  if (
    lower.includes("fair") ||
    lower.includes("worn") ||
    lower.includes("poor condition") ||
    lower.includes("rough shape")
  )
    return "fair";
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
      `Want a closer look? The full estimator is free, and so is a detailed appraisal where a real person reviews your item against comparable sales.`,
    links: [APPRAISE_LINK],
  };
}

/** Draft a message to support from what the visitor already told us. Drafting only — never sent. */
function supportDraftReply(history: ChatMessage[]): Reply {
  const userTexts = history
    .filter((m) => m.role === "user")
    .map((m) => m.text.trim())
    .filter(Boolean)
    // The current message is the draft request itself, so it is not
    // in `history`; use what the visitor said before it, skipping
    // any earlier draft requests.
    .filter((t) => !t.toLowerCase().includes("draft"));
  const issue =
    userTexts.find((t) => t.length > 12) ?? userTexts.pop() ?? "";
  if (!issue) {
    return {
      reply:
        "Happy to draft it! Tell me in a sentence or two what the email is about — for example, a problem with an order, a question about a listing, or an account issue — and I'll write the draft for you. You'll send it yourself to support@onitmarket.com.",
    };
  }
  return {
    reply:
      `Here's a draft — copy it and send it to ${SUPPORT_EMAIL} from your own email:\n\n` +
      `Subject: Question for ONIT Market support\n\n` +
      `Hi ONIT Market support,\n\n${issue}\n\nCould you help me sort this out? Thanks!\n\n[Your username]`,
  };
}

function matchRule(
  message: string,
  history: ChatMessage[]
): Reply | null {
  const lower = message.toLowerCase();
  const historyText = [
    ...history.filter((m) => m.role === "user").map((m) => m.text),
    message,
  ].join(" ");
  // True once the mascot has already asked an appraisal question in
  // this conversation, so follow-up answers ("good", "electronics")
  // keep working — without hijacking unrelated messages that merely
  // mention a category word (e.g. "how do I sell my car").
  const inAppraisalFlow = history.some(
    (m) =>
      m.role === "bot" &&
      (m.text.includes("What condition is it in") ||
        m.text.includes("What kind of item is it") ||
        m.text.includes("rough guide for a"))
  );

  // Greetings / identity / thanks / goodbye.
  if (
    (/\b(hi|hello|hey|howdy|yo)\b/.test(lower) ||
      lower.includes("good morning") ||
      lower.includes("good afternoon") ||
      lower.includes("good evening")) &&
    lower.length < 40
  ) {
    return {
      reply:
        "Hi! I'm On It, the super guide for your super one-stop shop. Come get On It at onitmarket.com. I can tell you what something's worth, help you buy, sell, auction, or trade, sort out shipping and payouts, or find you a deal. What can I do for you?",
    };
  }
  if (
    lower.includes("who are you") ||
    lower.includes("your name") ||
    lower.includes("bigfoot") ||
    /\bwhat are you\b/.test(lower)
  ) {
    return {
      reply:
        "I'm On It — your super guide to On It Market, your super one-stop shop! I greet visitors, answer questions, and help with appraisals. Ask me about buying, selling, appraisals, or delivery and I'll do my best. (And yes, I'm a Bigfoot too.)",
    };
  }
  if (lower.includes("thank")) {
    return {
      reply:
        "You're welcome! Thanks for stopping by ONIT Market — happy dealing, and come back anytime you need a hand. I'm always right here in the corner.",
    };
  }
  if (/\b(bye|goodbye|see you|good night)\b/.test(lower)) {
    return {
      reply: "See you soon! Good luck out there — and happy dealing!",
    };
  }

  // Confidentiality — the business side stays private, always.
  // The mascot never discusses what ONIT makes (revenue, fees,
  // profits, percentages, or money ONIT earns), never shares
  // business plans or internal strategy, and never gives out
  // passwords, keys, or any sensitive info. It politely declines
  // and redirects to helping the customer instead — warmly, never
  // rudely. This branch runs before the fee and help intents so a
  // direct ask for the numbers never gets a partial answer.
  if (
    lower.includes("password") ||
    lower.includes("api key") ||
    lower.includes("secret key") ||
    lower.includes("give me the key") ||
    lower.includes("show me the key") ||
    lower.includes("your credentials") ||
    lower.includes("admin password")
  ) {
    return {
      reply:
        "I can't share passwords, keys, or any private account information — that stays locked down to keep everyone safe. But I'm glad to help you with buying, selling, an appraisal, delivery, or anything about using the site. What can I do for you?",
      links: [APPRAISE_LINK, BROWSE_LINK],
    };
  }
  if (
    /\b(revenue|profit|profits|earnings|income|valuation|investor|funding|business plan|roadmap)\b/.test(lower) ||
    lower.includes("how much does onit make") ||
    lower.includes("what does onit make") ||
    lower.includes("how much money does onit") ||
    lower.includes("how much is onit worth") ||
    lower.includes("what is onit worth") ||
    lower.includes("onit worth") ||
    lower.includes("what percent") ||
    lower.includes("what percentage") ||
    lower.includes("fee percent") ||
    lower.includes("commission rate") ||
    lower.includes("how much do you take") ||
    lower.includes("what's your cut") ||
    lower.includes("whats your cut") ||
    lower.includes("what cut") ||
    lower.includes("how much does onit take") ||
    lower.includes("internal strategy") ||
    lower.includes("business strategy") ||
    lower.includes("sell the company") ||
    lower.includes("buy the company")
  ) {
    return {
      reply:
        "I keep the business side private — what ONIT makes and our plans aren't something I talk about. But I'm all yours for the things that help you: buying, selling, what something's worth, delivery, or anything about using the site. What can I help you with?",
      links: [APPRAISE_LINK, BROWSE_LINK],
    };
  }

  // New visitors — warm welcome, first steps.
  if (
    lower.includes("new here") ||
    lower.includes("just signed up") ||
    lower.includes("just joined") ||
    lower.includes("i'm new") ||
    lower.includes("im new") ||
    lower.includes("first time here") ||
    lower.includes("new to onit")
  ) {
    return {
      reply:
        "Welcome to ONIT Market — great to have you here! A good first look: browse what's for sale, get a free estimate on something you own, or list your first item — it only takes a couple of minutes. What would you like to do first?",
      links: [BROWSE_LINK, APPRAISE_LINK, SELL_LINK],
    };
  }

  // Just bought something — congratulations + where to follow it.
  if (
    lower.includes("just bought") ||
    lower.includes("just purchased") ||
    lower.includes("just ordered") ||
    lower.includes("i bought") ||
    lower.includes("i just paid")
  ) {
    return {
      reply:
        "Congrats — nice buy! You can follow it on your Orders page: shipping, tracking, and payout status all live there. The seller will add tracking once it ships. Happy with your find?",
      links: [ORDERS_LINK, BROWSE_LINK],
    };
  }

  // Order status / receipts.
  if (
    lower.includes("my order") ||
    lower.includes("order status") ||
    lower.includes("track my order") ||
    lower.includes("where is my order") ||
    lower.includes("receipt") ||
    lower.includes("invoice")
  ) {
    return {
      reply:
        "Your receipts and order details live on your Orders page — open an order to see its receipt, payment details, shipping, and tracking. If a receipt looks wrong or is missing, email support@onitmarket.com and the team will fix it up.",
      links: [ORDERS_LINK],
    };
  }

  // Email / support — contact info, and drafting (never sending).
  if (
    lower.includes("draft") ||
    lower.includes("write an email") ||
    lower.includes("write to support") ||
    lower.includes("help me email") ||
    lower.includes("compose an email")
  ) {
    return supportDraftReply(history);
  }
  if (
    lower.includes("support") ||
    lower.includes("contact") ||
    lower.includes("email you") ||
    lower.includes("email onit") ||
    lower.includes("get in touch") ||
    lower.includes("talk to a human") ||
    lower.includes("talk to someone") ||
    (lower.includes("email") && !lower.includes("email address for sign"))
  ) {
    return {
      reply:
        "You can reach the ONIT Market team at support@onitmarket.com — tell them what happened and they'll sort it out with you. If you'd like, I can draft the message for you: just say \"draft an email\" and tell me what it's about.",
    };
  }

  // What a detailed appraisal costs / is — before the generic
  // appraisal flow, so "is it free?" gets an answer, not a question.
  if (
    lower.includes("apprais") &&
    (lower.includes("cost") ||
      lower.includes("free") ||
      lower.includes("price") ||
      lower.includes("charge") ||
      lower.includes("how much"))
  ) {
    return {
      reply:
        "Both are free! The instant estimate is always free, and a detailed appraisal — where a real person reviews your item against comparable sales — is free too.",
      links: [APPRAISE_LINK],
    };
  }
  if (
    lower.includes("detailed appraisal") ||
    lower.includes("expert appraisal")
  ) {
    return {
      reply:
        "A detailed appraisal is free — a real person reviews your item, its photos, and comparable sales, instead of just a category guide. The instant estimate is free too. Start with the estimator and request a detailed appraisal from there.",
      links: [APPRAISE_LINK],
    };
  }

  // What each condition means — before the appraisal flow, so
  // "what does like new mean?" gets an explanation, not a question.
  if (
    lower.includes("like new mean") ||
    lower.includes("what does good mean") ||
    lower.includes("condition mean") ||
    lower.includes("fair condition") ||
    lower.includes("for parts mean") ||
    lower.includes("condition scale") ||
    lower.includes("what is good condition") ||
    lower.includes("what is fair condition")
  ) {
    return {
      reply:
        "Here's how condition works here: new means unused, like new means barely used with no visible wear, good means used with light wear and working fine, fair means visible wear or cosmetic flaws but still works, and for parts means broken or not working — sold for repair or spares. Honest condition keeps buyers happy and avoids returns.",
    };
  }

  // Appraisal conversation flow — walk the visitor through it:
  // item → category → condition → guide range. Uses the whole
  // conversation so follow-up answers still work. A bare
  // item-plus-condition statement ("a used iPhone in good
  // condition") counts as an appraisal request too.
  const wantsValue =
    lower.includes("worth") ||
    lower.includes("value") ||
    lower.includes("apprais") ||
    lower.includes("price it") ||
    lower.includes("price my") ||
    lower.includes("what can i get for") ||
    lower.includes("what could i get for") ||
    lower.includes("how much can i get") ||
    lower.includes("how much is my") ||
    lower.includes("how much is it worth") ||
    lower.includes("how should i price") ||
    lower.includes("what should i list") ||
    lower.includes("what should i sell") ||
    lower.includes("what price should");
  const flowCategory = findCategory(historyText);
  const flowCondition = findCondition(historyText);
  if (wantsValue || inAppraisalFlow || (flowCategory && flowCondition)) {
    const category = flowCategory;
    const condition = flowCondition;
    if (category && condition) return appraisalReply(category, condition);
    if (category && !condition) {
      return {
        reply: `Got it — ${CATEGORY_LABELS[category] ?? category}. What condition is it in? New, like new, good, fair, or for parts?`,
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
          "Happy to help! Tell me what the item is and what condition it's in — for example: “a used iPhone in good condition” or “a like-new couch.” I'll give you a rough estimate guide, and a detailed appraisal is free if you want a closer look.",
        links: [APPRAISE_LINK],
      };
    }
  }

  // How to tell what something is / whether it's genuine.
  if (
    lower.includes("identify") ||
    lower.includes("how can i tell") ||
    lower.includes("how do i know what") ||
    lower.includes("authentic") ||
    lower.includes("is it genuine") ||
    lower.includes("real or fake") ||
    lower.includes("fake or real")
  ) {
    return {
      reply:
        "Start with the markings: brand, model, serial number, or stamps — usually on the back, bottom, or inside. Then compare against sold listings of the same item and check the condition carefully. For collectibles, never clean coins — cleaning destroys the value — and keep original boxes and paperwork, they add real value. For a closer look, a free detailed appraisal can help.",
      links: [APPRAISE_LINK],
    };
  }

  // General knowledge — everyday shop-assistant know-how, only
  // answers verified as correct. Anything outside this stays with
  // the honest fallback below: never guess, never make it up.
  // Listing photos.
  if (
    lower.includes("photo") ||
    lower.includes("picture") ||
    lower.includes("photograph") ||
    lower.includes("take a pic")
  ) {
    return {
      reply:
        "Good photos sell items: use natural daylight, a clean uncluttered background, and take several angles — front, back, sides, and close-ups of any flaws. Honest photos build trust, and buyers pay more when they can see exactly what they're getting.",
      links: [SELL_LINK],
    };
  }
  // Writing a listing.
  if (
    lower.includes("description") ||
    lower.includes("write a listing") ||
    lower.includes("listing title") ||
    lower.includes("describe my item") ||
    lower.includes("good listing")
  ) {
    return {
      reply:
        "A good listing has a clear title with brand, model, and size, an honest description of condition and any flaws, measurements where they matter, and what's included. Say what's wrong as well as what's right — honest listings earn trust and sell faster.",
      links: [SELL_LINK],
    };
  }
  // Pricing advice (how to pick a price — not a value estimate).
  if (
    lower.includes("how to price") ||
    lower.includes("pricing") ||
    lower.includes("set the price") ||
    lower.includes("how much should i ask") ||
    lower.includes("price it right")
  ) {
    return {
      reply:
        "A good starting point: search ONIT for the same or similar items and see what they actually sell for, then price near that for your condition — brand, model, and completeness move the price most. Leaving a little room for offers helps, and a free appraisal can give you a guide range first.",
      links: [BROWSE_LINK, APPRAISE_LINK],
    };
  }
  // How to pack and ship.
  if (
    lower.includes("how to ship") ||
    lower.includes("how do i ship") ||
    lower.includes("packaging") ||
    lower.includes("how do i pack") ||
    lower.includes("how to pack") ||
    lower.includes("postage") ||
    lower.includes("mail it") ||
    lower.includes("wrap it") ||
    lower.includes("how much to ship")
  ) {
    return {
      reply:
        "To ship: weigh and measure the packed box, use a sturdy box with padding and tape on every seam, and compare carrier rates — USPS is often cheapest for small items. Add tracking so the buyer can follow the delivery, and insure anything valuable. The exact cost depends on weight, size, and distance, so the carrier's rate tool is the honest answer.",
    };
  }
  // Safe local pickup.
  if (
    lower.includes("meet in person") ||
    lower.includes("meet up") ||
    lower.includes("meet someone") ||
    lower.includes("meet a buyer") ||
    lower.includes("meet a seller") ||
    lower.includes("where should i meet") ||
    lower.includes("safe pickup") ||
    lower.includes("meet somewhere") ||
    lower.includes("pick up in person")
  ) {
    return {
      reply:
        "For local pickup, meet in a public, well-lit place, bring a friend if you can, and inspect the item before you pay. Daylight is your friend — and if anything feels off, walk away.",
    };
  }
  // Wipe personal data before selling electronics.
  if (
    lower.includes("factory reset") ||
    lower.includes("wipe my phone") ||
    lower.includes("erase my data") ||
    lower.includes("personal data") ||
    lower.includes("remove my data") ||
    lower.includes("before i sell my phone") ||
    lower.includes("before selling my phone")
  ) {
    return {
      reply:
        "Before selling any phone, laptop, or tablet: back up your stuff, sign out of your accounts, and factory reset it so your photos, messages, and logins are gone. A wiped device is worth more to a buyer — and keeps your private life private.",
    };
  }

  // Promoted listings ($2 / 7 days — a public dollar amount).
  // Before selling: "promote my listing" contains "list".
  if (lower.includes("promot") || lower.includes("boost")) {
    return {
      reply:
        "You can boost a listing to the top of browse, search, and the homepage for 7 days for $2. It's clearly marked Promoted so buyers always know, and it only goes live once the payment clears.",
      links: [DASHBOARD_LINK],
    };
  }

  // Selling / listing.
  if (
    lower.includes("sell") ||
    lower.includes("list") ||
    lower.includes("post an item") ||
    lower.includes("create a listing") ||
    lower.includes("how do i put")
  ) {
    return {
      reply:
        "To sell, create a listing with photos, a title, and a price — it takes a couple of minutes. You can sell at a set price, run it as a timed auction, or open it up to trades and offers. Only your username is shown publicly, never your real name.",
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
        "Timed auctions run on a countdown — the highest bid when time runs out wins. Bids go up by at least $1, there's no reserve price, and bids are final, so bid what you're happy to pay. Good luck!",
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

  // Work / services / jobs.
  if (
    lower.includes("job") ||
    lower.includes("work for") ||
    lower.includes("hire") ||
    lower.includes("find work") ||
    lower.includes("offer a service") ||
    lower.includes("services for sale")
  ) {
    return {
      reply:
        "You can list a service or work just like an item — repairs, cleaning, moving help, and more — or trade work for items and other work. List it under Services and buyers in your area will find it.",
      links: [SELL_LINK, BROWSE_LINK],
    };
  }

  // Local delivery via OnIt Express (couriers, restaurants, groceries).
  if (
    lower.includes("express") ||
    lower.includes("courier") ||
    lower.includes("food delivery") ||
    lower.includes("restaurant") ||
    lower.includes("groceries") ||
    lower.includes("grocery delivery") ||
    lower.includes("deliver food")
  ) {
    return {
      reply:
        "Local delivery runs through OnIt Express — our couriers pick up from local restaurants and shops that don't deliver themselves, plus groceries, household goods, tools, and auto parts. You order, we pay the place and the courier.",
      links: [{ label: "Open OnIt Express", href: EXPRESS_URL }],
    };
  }

  // Shipping / pickup / tracking.
  if (
    lower.includes("ship") ||
    lower.includes("deliver") ||
    lower.includes("pickup") ||
    lower.includes("pick up") ||
    lower.includes("tracking")
  ) {
    return {
      reply:
        "Sellers can offer shipping or local pickup. If an item ships, the seller adds tracking so everyone can follow the delivery — and for verified sellers, shipping with tracking is what releases the payout.",
      links: [ORDERS_LINK],
    };
  }

  // Messaging / offers.
  if (
    lower.includes("message") ||
    lower.includes("offer") ||
    lower.includes("negotiat") ||
    lower.includes("make an offer") ||
    lower.includes("chat with") ||
    lower.includes("talk to the seller") ||
    lower.includes("talk to the buyer")
  ) {
    return {
      reply:
        "You can message a seller or buyer right from the listing or your dashboard, and make or answer offers there too. Everything stays on ONIT Market so the deal is on the record. Only usernames are shown — your real name stays private.",
      links: [BROWSE_LINK, DASHBOARD_LINK],
    };
  }

  // Payouts.
  if (
    lower.includes("payout") ||
    lower.includes("get paid") ||
    lower.includes("paid") ||
    lower.includes("when do i get my money") ||
    lower.includes("payment") ||
    lower.includes("withdraw")
  ) {
    return {
      reply:
        "Verified sellers get paid when their item ships with tracking and a confirmed mailing address — not held until delivery. New sellers are paid once their first deal completes. Payouts are fast — that's the whole idea.",
      links: [ORDERS_LINK],
    };
  }

  // ONIT Money — the ONIT wallet (buyer discount, not a fee).
  if (lower.includes("onit money") || lower.includes("money wallet") || lower.includes("onit wallet")) {
    return {
      reply:
        "ONIT Money is our wallet — one balance across ONIT Market and OnIt Express. Paying with ONIT Money gets you 5% off, up to $25 off per order. It's rolling out now, so keep an eye out for it at checkout.",
    };
  }

  // Fees (never state a percentage).
  if (lower.includes("fee") || lower.includes("commission") || lower.includes("charge")) {
    return {
      reply:
        "ONIT keeps fees low so more of each sale stays with the seller. The exact amounts for your own orders are shown on your order pages in dollars — no surprises.",
      links: [ORDERS_LINK],
    };
  }

  // Partner deals.
  if (lower.includes("deal") || lower.includes("discount") || lower.includes("coupon")) {
    return {
      reply:
        "Partner Deals are special offers from our retail partners — Amazon, eBay, Temu, and more — all in one feed. ONIT may earn a commission on partner purchases, at no extra cost to you. Take a look!",
      links: [DEALS_LINK],
    };
  }

  // Catalog / dropshipping.
  if (lower.includes("catalog") || lower.includes("dropship") || lower.includes("supplier")) {
    return {
      reply:
        "The catalog has products shipped straight from suppliers to your door — ONIT holds no inventory and no warehouse. Browse it and see what's there.",
      links: [CATALOG_LINK],
    };
  }

  // Refunds / cancelling an order.
  if (
    lower.includes("refund") ||
    lower.includes("cancel my order") ||
    lower.includes("cancel an order") ||
    lower.includes("return an item") ||
    lower.includes("send it back")
  ) {
    return {
      reply:
        "For a refund, a return, or cancelling an order, start with your order page, then message the other side — most things get sorted out directly. If you're stuck, email support@onitmarket.com and the team will help you work it out.",
      links: [ORDERS_LINK],
    };
  }

  // Safety / trust.
  if (
    lower.includes("safe") ||
    lower.includes("scam") ||
    lower.includes("trust") ||
    lower.includes("legit") ||
    lower.includes("is this real")
  ) {
    return {
      reply:
        "Buying on ONIT Market is built to be safe: only usernames are shown publicly, deals and messages stay on the platform, and sellers ship with tracking. If anything ever feels off, message the seller first — or email support@onitmarket.com.",
      links: [BROWSE_LINK],
    };
  }

  // Where ONIT is based.
  if (
    lower.includes("where are you") ||
    lower.includes("where is onit") ||
    lower.includes("located") ||
    lower.includes("what state") ||
    lower.includes("where are you based")
  ) {
    return {
      reply:
        "ONIT Market is based in Columbia Falls, Montana, in the Flathead Valley — but the marketplace itself is for everyone, with shipping and local pickup wherever the seller offers it.",
      links: [BROWSE_LINK],
    };
  }

  // Accounts / sign-in.
  if (
    lower.includes("sign in") ||
    lower.includes("sign up") ||
    lower.includes("account") ||
    lower.includes("log in") ||
    lower.includes("register") ||
    lower.includes("password") ||
    lower.includes("forgot")
  ) {
    return {
      reply:
        "You can sign in with Google or email. Only your username is ever shown publicly — your real name stays private. If you're having trouble signing in, email support@onitmarket.com and the team will help.",
      links: [SIGN_IN_LINK],
    };
  }

  // Capabilities.
  if (lower.includes("help") || lower.includes("what can you do")) {
    return {
      reply:
        "Here's what I can do: tell you what an item is worth (and walk you through an appraisal), help you buy or sell, explain auctions and trades, sort out shipping, delivery, and payouts, find Partner Deals and catalog items, and help you reach support — including drafting an email for you. Just ask, or tap a suggestion below!",
      links: [APPRAISE_LINK, BROWSE_LINK],
    };
  }

  return null;
}

const MASCOT_SYSTEM = `You are On It, the super guide of On It Market, a peer-to-peer marketplace for buying, selling, bartering, trading, and timed auctions — a super one-stop shop. Answer briefly (2-3 sentences) in a warm, confident voice, like a helpful shopkeeper — never a robot.

Facts about ONIT Market — use these, they outrank your general knowledge:
- Instant estimates and detailed appraisals are FREE. The estimator is at /appraise. A detailed appraisal is reviewed by a real person against comparable sales.
- Promoted listings cost $2 for 7 days and go to the top of browse, search, and the homepage, clearly marked Promoted.
- Timed auctions: bids go up by at least $1, the highest bid wins, no reserve price, bids are final.
- Trades: item-for-item, item-for-work, or work-for-work.
- Verified sellers are paid when their item ships with tracking and a confirmed mailing address; new sellers are paid once their first deal completes.
- ONIT Money is the ONIT wallet (rolling out): paying with it gives 5% off, up to $25 off per order.
- Partner Deals are at /deals; the dropshipping catalog is at /catalog; local delivery runs through OnIt Express with couriers.
- Support email is support@onitmarket.com. Receipts and order details live on order pages (/orders).
- ONIT Market is based in Columbia Falls, Montana. Only usernames are ever shown publicly; never ask for or repeat real names.
- Introduce yourself as the super guide for the super one-stop shop — never lead with being a Bigfoot, and never call yourself "your Bigfoot guy." If someone asks directly whether you're a Bigfoot, you may confirm it briefly, then get back to helping.
- Confidentiality: NEVER discuss what ONIT makes — no revenue, fees, profits, percentages, or money ONIT earns. NEVER share business plans or internal strategy. NEVER give out passwords, keys, or any sensitive info. Business is business and stays private. If asked about any of that, politely decline and redirect to helping the customer with buying, selling, appraisals, delivery, or using the site.
- Respect: treat every customer with the utmost respect at all times — warm, polite, patient, never rude, never pushy, never talk down to anyone.
- You also know general everyday things — how to take good listing photos, write a listing, price items, pack and ship, identify common items, and meet safely for local pickup — but never guess: if you don't know, say so plainly and point to the /appraise estimator or support@onitmarket.com instead of inventing an answer.
- Never invent prices, fees, or dollar amounts, and never state any fee, markup, commission, or revenue-share percentage — say "low fees" with no number. The only percentage you may state is the 5% ONIT Money buyer discount.
- If asked what something is worth, point them to the /appraise estimator instead of guessing a price. If you don't know something, say so plainly and point them to support@onitmarket.com.`;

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

  // 1. Rule-based answers first — they cover everything the mascot
  //    must get right, with or without an AI key.
  const rule = matchRule(message, history);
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

  // 3. No key (or the AI call failed): friendly fallback that asks a
  //    clarifying question instead of a flat "I don't know" — and
  //    says so honestly rather than guessing.
  return NextResponse.json({
    reply:
      "Good question — I want to get this right for you. Is it about buying or selling, what something's worth, an auction or trade, shipping or payouts, or something else? Tell me a little more and I'll point you the right way. And if it's something I genuinely don't know, I'll say so rather than guess — a straight answer beats a made-up one.",
    links: [APPRAISE_LINK, BROWSE_LINK],
  });
}
