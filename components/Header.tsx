import Link from "next/link";
import { getCurrentProfile, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import DeliveryCartLink from "@/components/DeliveryCartLink";

export default async function Header() {
  const profile = await getCurrentProfile();

  let unreadNotifications = 0;
  if (profile && isSupabaseConfigured()) {
    const supabase = await getServerSupabase();
    if (supabase) {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id)
        .is("read_at", null);
      unreadNotifications = count ?? 0;
    }
  }

  return (
    <header>
      <div className="wrap nav">
        <Link className="brand" href="/">
          ONIT<span>MARKET</span><span className="tm">™</span>
        </Link>
        <nav className="navlinks">
          <Link href="/browse">Browse</Link>
          <Link href="/browse?free=1">🎁 Free stuff</Link>
          <Link href="/delivery">Delivery</Link>
          <Link href="/deals">Partner Deals</Link>
          <Link href="/catalog">Catalog</Link>
          <Link href="/pass">OnIt Pass</Link>
          <Link href="/giveaway">Giveaway</Link>
          <Link href="/partners">For Businesses</Link>
          <Link href="/appraise">Appraise</Link>
          <Link href="/#trade">Barter &amp; Trade</Link>
          <Link href="/#auctions">Auctions</Link>
          <Link href="/#payments">Payments</Link>
        </nav>
        <div className="nav-actions">
          <DeliveryCartLink />
          {profile ? (
            <>
              <Link className="btn ghost small" href="/notifications">
                🔔{unreadNotifications > 0 ? ` (${unreadNotifications})` : ""}
              </Link>
              <span className="user-chip">@{profile.username}</span>
              <Link className="btn small" href="/listings/new">
                + List an item
              </Link>
              <Link className="btn dark small" href="/dashboard">
                Dashboard
              </Link>
              <Link className="btn ghost small" href="/orders">
                Orders
              </Link>
            </>
          ) : (
            <>
              <Link className="btn ghost small" href="/auth/sign-in">
                Sign in
              </Link>
              <Link className="btn small" href="/auth/sign-up">
                Get Started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
