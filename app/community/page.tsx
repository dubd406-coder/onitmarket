import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Community Guidelines | ONIT Market",
  description: "How we treat each other on ONIT Market.",
};

export default function CommunityPage() {
  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Community</div>
          <h2>Community Guidelines</h2>
          <p className="muted">
            Profiles, posts, comments, and chat — your name or just
            your username, your choice. These rules keep everybody
            safe. They are part of our{" "}
            <Link href="/terms">Terms of Use</Link>.
          </p>
        </div>

        <div style={{ maxWidth: 720, display: "grid", gap: 24 }}>
          <div>
            <h3>Be real, be respectful</h3>
            <p>
              No harassment, threats, hate, stalking, or
              impersonation. No posting anyone&apos;s private
              information. Disagree all you want — attack ideas,
              not people.
            </p>
          </div>
          <div>
            <h3>Keep it legal and honest</h3>
            <p>
              No scams, fraud, stolen goods, illegal items or
              services, or deceptive listings. No spam, fake
              reviews, bid manipulation, or off-platform payment
              schemes designed to dodge buyer protection.
            </p>
          </div>
          <div>
            <h3>Protect kids and everyone else</h3>
            <p>
              No sexual content involving minors, ever. No graphic
              violence, self-harm encouragement, or dangerous
              instructions. Report anything that puts someone at
              risk.
            </p>
          </div>
          <div>
            <h3>Your content, your rights</h3>
            <p>
              Post only what you own or have permission to use. No
              copying other platforms&apos; branding, artwork, or
              content. ONIT Market is its own place — original
              profiles, original posts.
            </p>
          </div>
          <div>
            <h3>Report, block, move on</h3>
            <p>
              Use report and block instead of retaliating. We review
              reports, remove violating content, and warn, limit,
              suspend, or ban accounts. Serious or illegal conduct
              may be referred to law enforcement.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
