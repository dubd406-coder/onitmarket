"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import type { Message } from "@/lib/types";

interface Conversation {
  listingId: string;
  listingTitle: string;
  otherUsername: string;
  otherId: string;
  lastBody: string;
  lastAt: string;
  messages: Message[];
}

export default function MessagesPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [myId, setMyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet — see SETUP.md to connect it.");
      setLoading(false);
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }
    const me = userData.user.id;
    setMyId(me);

    const { data, error } = await supabase
      .from("messages")
      .select("*, sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), recipient:profiles!messages_recipient_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), listing:listings(*)")
      .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
      .order("created_at", { ascending: true });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    const grouped = new Map<string, Conversation>();
    for (const m of (data ?? []) as unknown as Message[]) {
      const otherId = m.sender_id === me ? m.recipient_id : m.sender_id;
      const other =
        m.sender_id === me ? m.recipient : m.sender;
      const key = `${m.listing_id}:${otherId}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.messages.push(m);
        existing.lastBody = m.body;
        existing.lastAt = m.created_at;
      } else {
        grouped.set(key, {
          listingId: m.listing_id,
          listingTitle: m.listing?.title ?? "Listing",
          otherUsername: other?.username ?? "user",
          otherId,
          lastBody: m.body,
          lastAt: m.created_at,
          messages: [m],
        });
      }
    }
    const list = [...grouped.values()].sort((a, b) =>
      b.lastAt.localeCompare(a.lastAt)
    );
    setConversations(list);
    if (!selected && list.length > 0) setSelected(`${list[0].listingId}:${list[0].otherId}`);
    setLoading(false);
  }, [router, selected]);

  useEffect(() => {
    load();
  }, [load]);

  const active = conversations.find(
    (c) => `${c.listingId}:${c.otherId}` === selected
  );

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !myId || !reply.trim()) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { error } = await supabase.from("messages").insert({
      listing_id: active.listingId,
      sender_id: myId,
      recipient_id: active.otherId,
      body: reply.trim(),
    });
    if (error) {
      setError(error.message);
      return;
    }
    setReply("");
    load();
  }

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Messages</div>
          <h2>Your conversations</h2>
        </div>
        {loading && <p className="muted">Loading messages…</p>}
        {error && <p className="form-error">{error}</p>}
        {!loading && !error && conversations.length === 0 && (
          <p className="muted">
            No messages yet. When you message a seller (or a buyer messages
            you), the conversation shows up here.
          </p>
        )}
        {conversations.length > 0 && (
          <div className="chat-layout">
            <div className="thread-list">
              {conversations.map((c) => {
                const key = `${c.listingId}:${c.otherId}`;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`thread-item${key === selected ? " active" : ""}`}
                    onClick={() => setSelected(key)}
                  >
                    <strong>{c.listingTitle}</strong>
                    <span>
                      @{c.otherUsername} · {c.lastBody.slice(0, 60)}
                    </span>
                  </button>
                );
              })}
            </div>
            {active && (
              <div className="card">
                <h3 style={{ margin: 0 }}>
                  {active.listingTitle} — @{active.otherUsername}
                </h3>
                <div className="message-list">
                  {active.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`msg${m.sender_id === myId ? " mine" : ""}`}
                    >
                      {m.body}
                      <small>
                        {new Date(m.created_at).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
                <form className="msg-form" onSubmit={sendReply}>
                  <input
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Write a reply…"
                    aria-label="Reply"
                  />
                  <button className="btn" type="submit">
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
