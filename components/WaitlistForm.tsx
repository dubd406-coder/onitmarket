"use client";

import { useState } from "react";

/** Email capture form — saves to the `waitlist` table via /api/waitlist. */
export default function WaitlistForm({
  source = "landing",
  buttonLabel = "Notify Me",
}: {
  source?: string;
  buttonLabel?: string;
} = {}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    setMessage("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save your email.");
      setStatus("done");
      setMessage("You're on the list — we'll email you at launch.");
      setEmail("");
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      );
    }
  }

  return (
    <form className="signup" onSubmit={onSubmit}>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Your email address"
        required
        aria-label="Email address"
      />
      <button className="btn" type="submit" disabled={status === "saving"}>
        {status === "saving" ? "Saving…" : buttonLabel}
      </button>
      {message && (
        <div id="status" className={status === "error" ? "form-error" : "form-ok"}>
          {message}
        </div>
      )}
    </form>
  );
}
