import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import type { AppNotification } from "@/lib/types";
import MarkAllReadButton from "@/components/MarkAllReadButton";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Notifications</h2>
          <div className="notice">
            Supabase isn&apos;t connected yet. Follow SETUP.md to connect the
            backend.
          </div>
        </div>
      </section>
    );
  }
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-in");
  const supabase = (await getServerSupabase())!;

  const { data } = await supabase
    .from("notifications")
    .select("*, listing:listings(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const notifications = (data ?? []) as unknown as AppNotification[];
  const unread = notifications.filter((n) => !n.read_at).length;

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Notifications</div>
          <h2>
            Notifications {unread > 0 && `(${unread} unread)`}
          </h2>
          <p className="muted">
            Auction results and other updates, all in one place.
          </p>
        </div>

        {notifications.length > 0 && unread > 0 && (
          <div className="row-actions" style={{ marginBottom: 16 }}>
            <MarkAllReadButton />
          </div>
        )}

        {notifications.length === 0 ? (
          <p className="muted">
            Nothing yet. When you win an auction, you&apos;ll hear about it
            here.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                className="card"
                style={
                  n.read_at
                    ? { opacity: 0.75 }
                    : { borderColor: "#65a30d", boxShadow: "0 0 0 1px #65a30d" }
                }
              >
                <p style={{ margin: 0 }}>
                  <strong>{n.title}</strong>
                  {!n.read_at && (
                    <span className="pill" style={{ marginLeft: 8 }}>NEW</span>
                  )}
                </p>
                {n.body && <p className="muted">{n.body}</p>}
                <p className="muted" style={{ fontSize: 13 }}>
                  {new Date(n.created_at).toLocaleString()}
                  {n.link && (
                    <>
                      {" · "}
                      <Link href={n.link} style={{ fontWeight: 800, textDecoration: "underline" }}>
                        View
                      </Link>
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
