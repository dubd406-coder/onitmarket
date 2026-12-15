import Link from "next/link";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  let profile: {
    username: string;
    display_name: string | null;
    bio: string | null;
    location: string | null;
    avatar_url: string | null;
    show_real_name?: boolean | null;
    profile_public?: boolean | null;
  } | null = null;

  if (isSupabaseConfigured()) {
    const supabase = await getServerSupabase();
    if (supabase) {
      const { data } = await supabase
        .from("profiles")
        .select(
          "username, display_name, bio, location, avatar_url, show_real_name, profile_public"
        )
        .eq("username", username)
        .maybeSingle();
      if (data) {
        profile = data;
      } else {
        // Pre-migration fallback: identity columns may not exist yet.
        const { data: basic } = await supabase
          .from("profiles")
          .select("username, display_name, bio, location, avatar_url")
          .eq("username", username)
          .maybeSingle();
        profile = basic;
      }
    }
  }

  if (!profile || profile.profile_public === false) {
    return (
      <section className="section white">
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">Profile</div>
            <h2>@{username}</h2>
            <p className="muted">
              This profile is private or doesn&apos;t exist yet.
              On It Market profiles show a username by default —
              real names appear only when the person chooses.
            </p>
            <p>
              <Link href="/browse" className="btn">
                Browse listings
              </Link>
            </p>
          </div>
        </div>
      </section>
    );
  }

  const shownName =
    profile.show_real_name && profile.display_name
      ? profile.display_name
      : `@${profile.username}`;

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">On It Profile</div>
          <h2>{shownName}</h2>
          <p className="muted">
            @{profile.username}
            {profile.location ? ` · ${profile.location}` : ""}
          </p>
          {profile.bio && <p>{profile.bio}</p>}
          <p className="muted" style={{ fontSize: 13 }}>
            Posts, comments, followers, and listings from this
            member appear here. Real name shown only by their
            choice.
          </p>
        </div>
      </div>
    </section>
  );
}
