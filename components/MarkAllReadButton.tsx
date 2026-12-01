"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";

/** Mark all of the signed-in user's notifications as read. */
export default function MarkAllReadButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    setBusy(true);
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", userData.user.id)
      .is("read_at", null);
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn ghost small" onClick={onClick} disabled={busy}>
      {busy ? "Marking…" : "Mark all as read"}
    </button>
  );
}
