"use client";

import { useEffect, useRef, useState } from "react";

interface ChatLink {
  label: string;
  href: string;
}

interface ChatMsg {
  role: "user" | "bot";
  text: string;
  links?: ChatLink[];
}

const GREETING: ChatMsg = {
  role: "bot",
  text: "Hi, I'm OnIt! I'm the Bigfoot of ONIT Market. I can help you figure out what something's worth, how to buy or sell, auctions, trades, and more. What can I do for you?",
  links: [
    { label: "What's my item worth?", href: "/appraise" },
    { label: "Browse listings", href: "/browse" },
  ],
};

const QUICK_REPLIES = [
  "What's my item worth?",
  "How do I sell?",
  "How do auctions work?",
  "How do trades work?",
];

export default function MascotChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, sending]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open ]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const userMsg: ChatMsg = { role: "user", text: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setSending(true);
    try {
      const res = await fetch("/api/mascot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      const replyText =
        typeof data?.reply === "string" && data.reply.trim()
          ? data.reply.trim()
          : "Sorry, I had a hiccup — could you try that again?";
      const links: ChatLink[] | undefined = Array.isArray(data?.links)
        ? data.links.filter(
            (l: unknown): l is ChatLink =>
              !!l &&
              typeof l === "object" &&
              typeof (l as ChatLink).label === "string" &&
              typeof (l as ChatLink).href === "string"
          )
        : undefined;
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: replyText, links },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: "Sorry, I had a hiccup — could you try that again?",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="mascot-fab"
        aria-label={open ? "Close chat with OnIt" : "Chat with OnIt"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <img src="/images/onit-mascot.webp?v=4" alt="" aria-hidden />
        {open ? <span className="mascot-fab-close">×</span> : null}
      </button>

      {open ? (
        <div className="mascot-panel" role="dialog" aria-label="Chat with OnIt">
          <div className="mascot-head">
            <img src="/images/onit-mascot.webp?v=4" alt="OnIt, the ONIT Market mascot" />
            <div>
              <strong>OnIt</strong>
              <small>Your marketplace mascot</small>
            </div>
            <button
              type="button"
              className="mascot-x"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>

          <div className="mascot-body" ref={bodyRef}>
            {messages.map((m, i) => (
              <div key={i} className={`mascot-msg ${m.role}`}>
                <p>{m.text}</p>
                {m.links && m.links.length > 0 ? (
                  <span className="mascot-links">
                    {m.links.map((l) => (
                      <a key={l.href + l.label} href={l.href}>
                        {l.label} →
                      </a>
                    ))}
                  </span>
                ) : null}
              </div>
            ))}
            {sending ? (
              <div className="mascot-msg bot">
                <p className="mascot-typing">OnIt is thinking…</p>
              </div>
            ) : null}
          </div>

          <div className="mascot-chips">
            {QUICK_REPLIES.map((q) => (
              <button
                key={q}
                type="button"
                className="mascot-chip"
                disabled={sending}
                onClick={() => send(q)}
              >
                {q}
              </button>
            ))}
          </div>

          <form
            className="mascot-input"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={1000}
              placeholder="Ask OnIt anything…"
              aria-label="Message OnIt"
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="btn" disabled={sending || !input.trim()}>
              Send
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}
