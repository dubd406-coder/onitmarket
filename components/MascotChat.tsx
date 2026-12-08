"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface ChatLink {
  label: string;
  href: string;
}

interface ChatMsg {
  role: "user" | "bot";
  text: string;
  links?: ChatLink[];
}

interface FlyRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// A mascot image flying between the chat button and the panel header
// (FLIP: measured rects, transform animates between them).
interface FlyImg {
  from: FlyRect;
  to: FlyRect;
  toOpacity: number;
  started: boolean;
}

const GREETING: ChatMsg = {
  role: "bot",
  text: "Hi, I'm On It, the super guide for your super one-stop shop. Come get On It at onitmarket.com. I can tell you what something's worth, help you buy, sell, auction, or trade, sort out shipping, delivery, and payouts, find you a deal — or draft a note to support. What's on your mind?",
  links: [
    { label: "What's my item worth?", href: "/appraise" },
    { label: "Browse listings", href: "/browse" },
    { label: "See Partner Deals", href: "/deals" },
  ],
};

const QUICK_REPLIES = [
  "What's my item worth?",
  "How do I sell?",
  "How do auctions work?",
  "How do trades work?",
  "How does delivery work?",
  "Contact support",
];

const rectOf = (el: Element): FlyRect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

export default function MascotChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // Flying mascot image (button <-> panel header). Null when not flying.
  const [flyImg, setFlyImg] = useState<FlyImg | null>(null);
  // Header avatar hidden while the mascot is flying up into it, so it
  // never flashes in place before the flight lands.
  const [headHidden, setHeadHidden] = useState(false);
  const [pendingFlyUp, setPendingFlyUp] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open, sending]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open ]);

  // Fly up from the chat button into the panel header once the panel
  // has mounted and the header avatar can be measured.
  useEffect(() => {
    if (!open || !pendingFlyUp) return;
    setPendingFlyUp(false);
    const reducedMotion =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fab = document.querySelector(".mascot-fab");
    const headImg = document.querySelector(".mascot-head img");
    if (reducedMotion || !fab || !headImg) {
      setHeadHidden(false);
      return;
    }
    setFlyImg({
      from: rectOf(fab),
      to: rectOf(headImg),
      toOpacity: 1,
      started: false,
    });
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setFlyImg((f) => (f ? { ...f, started: true } : f))
      )
    );
  }, [open, pendingFlyUp]);

  const openChat = useCallback(() => {
    setFlyImg(null);
    setHeadHidden(true);
    setOpen(true);
    setPendingFlyUp(true);
  }, []);

  // Fly back down into the chat button, then close the panel.
  const closeChat = useCallback(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const headImg = document.querySelector(".mascot-head img");
    const fab = document.querySelector(".mascot-fab");
    if (!reducedMotion && headImg && fab) {
      setFlyImg({
        from: rectOf(headImg),
        to: rectOf(fab),
        toOpacity: 0,
        started: false,
      });
      setOpen(false);
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setFlyImg((f) => (f ? { ...f, started: true } : f))
        )
      );
    } else {
      setOpen(false);
    }
  }, []);

  const toggleChat = useCallback(() => {
    if (open) closeChat();
    else openChat();
  }, [open, closeChat, openChat]);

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
        onClick={toggleChat}
      >
        {/* Face crop (head + shoulders) so the button shows his face,
            not the whole tiny body — the full-body image in a 64px
            circle reads as a speck. Same video-match mascot, cropped. */}
        <img src="/images/onit-mascot-face.webp?v=1" alt="" aria-hidden />
        {open ? <span className="mascot-fab-close">×</span> : null}
      </button>

      {flyImg ? (
        <img
          src="/images/onit-mascot-face.webp?v=1"
          alt=""
          aria-hidden
          className="mascot-fly-img"
          style={{
            left: flyImg.from.left,
            top: flyImg.from.top,
            width: flyImg.from.width,
            height: flyImg.from.height,
            transform: flyImg.started
              ? `translate(${flyImg.to.left - flyImg.from.left}px, ${flyImg.to.top - flyImg.from.top}px) scale(${flyImg.to.width / flyImg.from.width})`
              : "translate(0px, 0px) scale(1)",
            transformOrigin: "top left",
            opacity: flyImg.started ? flyImg.toOpacity : 1,
          }}
          onTransitionEnd={(e) => {
            // transform and opacity both transition; only act once, on transform.
            if (e.propertyName !== "transform") return;
            setFlyImg(null);
            setHeadHidden(false);
          }}
        />
      ) : null}

      {open ? (
        <div className="mascot-panel" role="dialog" aria-label="Chat with OnIt">
          <div className="mascot-head">
            <img
              src="/images/onit-mascot-face.webp?v=1"
              alt="OnIt, the ONIT Market mascot"
              style={headHidden ? { opacity: 0 } : undefined}
            />
            <div>
              <strong>OnIt</strong>
              <small>Your marketplace mascot</small>
            </div>
            <button
              type="button"
              className="mascot-x"
              aria-label="Close chat"
              onClick={closeChat}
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
