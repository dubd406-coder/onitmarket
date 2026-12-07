"use client";

import { useCallback, useEffect, useState } from "react";

const SEEN_KEY = "onit-intro-seen";

const BODY_TEXT =
  "I’m the Bigfoot of ONIT Market — the all-in-one marketplace to buy, sell, barter, trade, and bid on just about anything. Lowest fees, fastest payouts, deals done your way.";
const WORDS = BODY_TEXT.split(" ");
const TYPE_START_MS = 1100;
const WORD_MS = 80;

export default function MascotIntro() {
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(0);
  const [talking, setTalking] = useState(false);

  useEffect(() => {
    try {
      if (!window.sessionStorage.getItem(SEEN_KEY)) setShow(true);
    } catch {
      // Storage unavailable (e.g. private mode): stay hidden rather than
      // flashing an intro the visitor can never dismiss for the session.
    }
  }, []);

  const dismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Ignore storage errors; hiding the overlay is what matters.
    }
    setShow(false);
  }, []);

  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, dismiss]);

  // Typewriter: reveal the greeting word by word; the mouth talks while
  // the words are appearing. Under reduced motion, show the full text
  // at once with no talking animation.
  useEffect(() => {
    if (!show) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setTyped(WORDS.length);
      return;
    }
    let count = 0;
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const start = setTimeout(() => {
      setTalking(true);
      const step = () => {
        if (stopped) return;
        count += 1;
        setTyped(count);
        if (count >= WORDS.length) {
          setTalking(false);
          return;
        }
        next = setTimeout(step, WORD_MS);
      };
      next = setTimeout(step, WORD_MS);
    }, TYPE_START_MS);
    return () => {
      stopped = true;
      clearTimeout(start);
      if (next) clearTimeout(next);
    };
  }, [show]);

  if (!show) return null;

  return (
    <div
      className="mascot-intro-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome from OnIt"
      onClick={dismiss}
    >
      <button
        type="button"
        className="mascot-intro-close"
        aria-label="Skip intro"
        onClick={dismiss}
      >
        ×
      </button>

      <div className="mascot-intro-stage" onClick={(e) => e.stopPropagation()}>
        <div className="mascot-intro-beam" aria-hidden />
        <div className="mascot-intro-rays" aria-hidden />
        <div className="mascot-intro-aura" aria-hidden />
        <div className="mascot-intro-aura-core" aria-hidden />
        <div className="mascot-intro-figure">
          <div className="mascot-intro-idle">
            <img
              className="mascot-intro-img"
              src="/images/onit-mascot.webp"
              alt="OnIt, the ONIT Market mascot"
            />
            <div
              className={`mascot-intro-mouth${talking ? " is-talking" : ""}`}
              aria-hidden
            />
          </div>
        </div>
        <div className="mascot-intro-text">
          <h2 className="mascot-intro-title">Hi, I&rsquo;m OnIt!</h2>
          <p className="mascot-intro-body">
            {WORDS.map((w, i) => (
              <span
                key={i}
                className={
                  i < typed
                    ? "mascot-intro-word"
                    : "mascot-intro-word is-hidden"
                }
              >
                {w}{" "}
              </span>
            ))}
          </p>
          <div className="mascot-intro-actions">
            <a href="/browse" className="btn" onClick={dismiss}>
              Start exploring
            </a>
            <button
              type="button"
              className="btn outline mascot-intro-skip"
              onClick={dismiss}
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
