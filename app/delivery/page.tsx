import Link from "next/link";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { DEMO_PARTNERS } from "@/lib/delivery-demo-data";
import { PARTNER_CATEGORIES, categoryImage, categoryName } from "@/lib/delivery-types";
import type { DeliveryPartner } from "@/lib/delivery-types";

export const dynamic = "force-dynamic";

function filterDemo(category: string, query: string): DeliveryPartner[] {
  return DEMO_PARTNERS.filter((p) => {
    if (category && p.category !== category) return false;
    if (query) {
      const q = query.toLowerCase();
      const hay = `${p.name} ${p.description ?? ""} ${p.city ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

async function getPartners(
  category: string,
  query: string
): Promise<{ partners: DeliveryPartner[]; demo: boolean }> {
  if (!isSupabaseConfigured()) {
    return { partners: filterDemo(category, query), demo: true };
  }
  try {
    const supabase = await getServerSupabase();
    if (!supabase) return { partners: filterDemo(category, query), demo: true };
    let req = supabase
      .from("delivery_partners")
      .select("*, menu_items:delivery_menu_items(*)")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (category) req = req.eq("category", category);
    if (query) req = req.ilike("name", `%${query}%`);
    const { data, error } = await req;
    // The delivery tables don't exist until migration 010 is run —
    // fall back to the example places instead of an empty page.
    if (error) return { partners: filterDemo(category, query), demo: true };
    if (!data || data.length === 0) return { partners: [], demo: false };
    return { partners: data as unknown as DeliveryPartner[], demo: false };
  } catch {
    return { partners: filterDemo(category, query), demo: true };
  }
}

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const category = params.category ?? "";
  const q = params.q ?? "";
  const { partners, demo: demoMode } = await getPartners(category, q);

  return (
    <section className="section white">
      <div className="wrap">
        <div className="eyebrow">Browse</div>
        <h2>Places near you.</h2>
        <p className="muted">
          Local restaurants and stores that don&apos;t offer their own
          delivery — we bring it to you.
          {demoMode &&
            " The places below are examples until the backend is connected."}
        </p>

        <form className="tools" method="get" action="/delivery">
          <input
            type="search"
            name="q"
            placeholder="Search places…"
            defaultValue={q}
          />
          <select name="category" defaultValue={category}>
            <option value="">All categories</option>
            {PARTNER_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <button className="btn dark" type="submit">
            Search
          </button>
        </form>

        <div className="cat-row">
          <Link
            className={`cat-chip${category === "" ? " active" : ""}`}
            href="/delivery"
          >
            All
          </Link>
          {PARTNER_CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              className={`cat-chip${category === c.slug ? " active" : ""}`}
              href={`/delivery?category=${c.slug}`}
            >
              {c.emoji} {c.name}
            </Link>
          ))}
        </div>

        {partners.length === 0 ? (
          <div className="empty">
            <p className="muted">
              No places match that search yet.
              {demoMode
                ? " Try clearing the filters."
                : " Real partners are signing up — check back soon."}
            </p>
          </div>
        ) : (
          <div className="grid">
            {partners.map((partner) => (
              <article key={partner.id} className="listing">
                <Link href={`/delivery/places/${partner.id}`}>
                  <div className="art" aria-hidden>
                    <img src={categoryImage(partner.category)} alt="" />
                  </div>
                  <div className="listing-body">
                    {demoMode && <span className="pill example">EXAMPLE PLACE</span>}{" "}
                    <span className="pill">{categoryName(partner.category)}</span>
                    <h3>{partner.name}</h3>
                    <p className="muted">{partner.description}</p>
                    <p className="muted" style={{ fontSize: 13 }}>
                      {partner.city ?? "Columbia Falls, MT"}
                      {partner.hours ? ` · ${partner.hours}` : ""}
                    </p>
                    <div className="listing-bottom">
                      <span style={{ fontSize: 13, fontWeight: 800 }}>
                        {(partner.menu_items?.length ?? 0)} items
                      </span>
                      <span className="btn">View menu →</span>
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
