import Link from "next/link";
import GoogleSignInButton from "@/components/GoogleSignInButton";

/**
 * Sign-in page. The email/password form POSTs to /api/auth/sign-in (a
 * server route handler) so the session cookie is set on the response
 * and survives navigation — see app/api/auth/sign-in/route.ts.
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <section className="section white">
      <div className="wrap">
        <div className="card auth-card">
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your ONIT Market account.</p>
          <form className="form" method="post" action="/api/auth/sign-in">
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
                autoComplete="current-password"
              />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn" type="submit">
              Sign in
            </button>
          </form>
          <div className="divider">or</div>
          <GoogleSignInButton />
          <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>
            Don&apos;t have an account?{" "}
            <Link href="/auth/sign-up" style={{ fontWeight: 800, textDecoration: "underline" }}>
              Create one
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
