import Link from "next/link";
import UsernameField from "@/components/UsernameField";

/**
 * Sign-up page. The form POSTs to /api/auth/sign-up (a server route
 * handler) so the session cookie is set on the response and survives
 * navigation — see app/api/auth/sign-up/route.ts.
 *
 * No HTML pattern on the username: phone keyboards autocapitalize and
 * people type spaces/hyphens, and a pattern silently blocks submit
 * with no visible reason. The server normalizes instead, and the
 * rules + live availability show under the field.
 */
export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    sent?: string;
    email?: string;
    username?: string;
  }>;
}) {
  const { error, sent, email, username } = await searchParams;

  if (sent) {
    return (
      <section className="section white">
        <div className="wrap">
          <div className="card auth-card">
            <h2>Check your inbox</h2>
            <p className="muted">
              We sent a confirmation email to <strong>{email}</strong>. Tap
              the link in it to finish creating your account
              {username ? (
                <>
                  {" "}
                  as <strong>{username}</strong>
                </>
              ) : null}
              , then sign in. No email after a few minutes? Check spam, then
              sign up again with the same details to resend it.
            </p>
            <p>
              <Link className="btn" href="/auth/sign-in">
                Go to sign in
              </Link>
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section white">
      <div className="wrap">
        <div className="card auth-card">
          <h2>Create your account</h2>
          <p className="muted">
            Pick a username — it&apos;s the only name anyone will ever see
            on the site. Your real name and email stay private, so you can
            buy or sell without anyone knowing it&apos;s you.
          </p>
          <form className="form" method="post" action="/api/auth/sign-up">
            <UsernameField defaultValue={username ?? ""} />
            <label>
              Email
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                defaultValue={email ?? ""}
                placeholder="you@example.com"
              />
              <span
                className="muted"
                style={{ display: "block", fontSize: 13, fontWeight: 400, marginTop: 4 }}
              >
                Your confirmation link goes here. It stays private.
              </span>
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
              <span
                className="muted"
                style={{ display: "block", fontSize: 13, fontWeight: 400, marginTop: 4 }}
              >
                At least 8 characters.
              </span>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn" type="submit">
              Create account
            </button>
          </form>
          <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>
            Already have an account?{" "}
            <Link href="/auth/sign-in" style={{ fontWeight: 800, textDecoration: "underline" }}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
