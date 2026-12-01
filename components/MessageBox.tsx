"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";

/** Send the seller a message about a listing. */
export default function MessageBox({
  listingId,
  sellerId,
}: {
  listingId: string;
  sellerId: string;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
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
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }
    if (userData.user.id === sellerId) {
      setError("This is your own listing.");
      return;
    }
    setSending(true);
    const { error } = await supabase.from("messages").insert({
      listing_id: listingId,
      sender_id: userData.user.id,
      recipient_id: sellerId,
      body: body.trim(),
    });
    setSending(false);
    if (error) {
      setError(error.message);
      return;
    }
    setSent(true);
    setBody("");
    router.refresh();
  }

  if (sent) {
    return (
      <p className="form-ok">
        Message sent. You can follow the conversation on your{" "}
        <a href="/messages" style={{ textDecoration: "underline" }}>
          Messages
        </a>{" "}
        page.
      </p>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Message the seller
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Hi! Is this still available?"
          required
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={sending}>
        {sending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
