"use client";

import { useState } from "react";
import Link from "next/link";
import { getBrowserSupabase } from "@/lib/supabase-client";

export default function SignUpPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet — see SETUP.md to connect it.");
      return;
    }
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      setError("Username must be 3–30 characters: lowercase letters, numbers, and underscores only.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username } },
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    // If email confirmation is on, there is no session yet — the profile
    // row is created by the database trigger when the user confirms.
    if (!data.session) {
      setSent(true);
      return;
    }
    window.location.href = "/dashboard";
  }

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
            Your username stays private — buyers and sellers only see what you
            choose to show.
          </p>
          <form className="form" onSubmit={onSubmit}>
            <label>
              Username
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="your_username"
                required
                autoComplete="username"
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Creating account…" : "Create account"}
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
