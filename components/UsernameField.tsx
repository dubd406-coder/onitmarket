"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeUsername, usernameError, USERNAME_RULES } from "@/lib/username";

type Status =
  | { kind: "idle" }
  | { kind: "checking"; normalized: string }
  | { kind: "available"; normalized: string }
  | { kind: "taken"; normalized: string }
  | { kind: "invalid"; message: string };

/**
 * Username input with live normalization + availability feedback.
 * The form still POSTs to the server route, which re-normalizes and
 * re-checks — this is guidance, not the gate. Works without JS too:
 * the plain input submits and the server handles it.
 */
export default function UsernameField({
  defaultValue = "",
}: {
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const requestSeq = useRef(0);

  useEffect(() => {
    const normalized = normalizeUsername(value);
    if (!value.trim()) {
      setStatus({ kind: "idle" });
      return;
    }
    const error = usernameError(normalized);
    if (error) {
      setStatus({ kind: "invalid", message: error });
      return;
    }
    setStatus({ kind: "checking", normalized });
    const seq = ++requestSeq.current;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/username-available?username=${encodeURIComponent(normalized)}`
        );
        const body = (await res.json()) as { available?: boolean };
        if (requestSeq.current !== seq) return; // stale response
        setStatus(
          body.available
            ? { kind: "available", normalized }
            : { kind: "taken", normalized }
        );
      } catch {
        if (requestSeq.current === seq) setStatus({ kind: "idle" });
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [value]);

  return (
    <label>
      Username
      <input
        name="username"
        placeholder="your_username"
        required
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-describedby="username-help username-status"
      />
      <span
        id="username-help"
        className="muted"
        style={{ display: "block", fontSize: 13, fontWeight: 400, marginTop: 4 }}
      >
        {USERNAME_RULES}
      </span>
      <span
        id="username-status"
        role="status"
        aria-live="polite"
        style={{
          display: "block",
          fontSize: 13,
          fontWeight: 700,
          marginTop: 4,
          minHeight: 18,
          color:
            status.kind === "available"
              ? "var(--green-dark)"
              : status.kind === "taken" || status.kind === "invalid"
                ? "var(--danger)"
                : undefined,
        }}
      >
        {status.kind === "checking" && `Checking “${status.normalized}”…`}
        {status.kind === "available" &&
          `✓ “${status.normalized}” is available — that's the name people will see.`}
        {status.kind === "taken" &&
          `That username is taken — try another, like “${status.normalized}_406”.`}
        {status.kind === "invalid" && status.message}
      </span>
    </label>
  );
}
