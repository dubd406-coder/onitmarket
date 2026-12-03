import Link from "next/link";

/**
 * Sign-up page. The form POSTs to /api/auth/sign-up (a server route
 * handler) so the session cookie is set on the response and survives
 * navigation — see app/api/auth/sign-up/route.ts.
 */
export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string; email?: string }>;
}) {
  const { error, sent, email } = await searchParams;

  if (sent) {
    return (
      <section className="section white">
        <div className="wrap">
          <div className="card auth-card">
            <h2>Check your inbox</h2>
            <p className="muted">
              We sent a confirmation email to <strong>{email}</strong>. Click
              the link in it to finish creating your account, then sign in.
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
            <label>
              Username
              <input
                name="username"
                placeholder="your_username"
                required
                autoComplete="username"
                pattern="[a-z0-9_]{3,30}"
                title="3–30 characters: lowercase letters, numbers, and underscores only."
                style={{ textTransform: "lowercase" }}
              />
            </label>
            <label>
              Email
              <input type="email" name="email" required autoComplete="email" />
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
            </label>
            {error && <p className="form-error">{error}</p>}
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
