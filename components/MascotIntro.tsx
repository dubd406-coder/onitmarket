"use client";

import { useCallback, useEffect, useState } from "react";

const SEEN_KEY = "onit-intro-seen";

const BODY_TEXT =
  "I’m the Bigfoot of ONIT Market — the all-in-one marketplace to buy, sell, barter, trade, and bid on just about anything. Lowest fees, fastest payouts, deals done your way.";
const WORDS = BODY_TEXT.split(" ");
const TYPE_START_MS = 1100;
const WORD_MS = 80;

// Deterministic pseudo-random 0..1 so the mouth varies the same way each visit.
const hash01 = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
// Varied openness per word so the mouth moves like speech, not a metronome:
// some words open wide, some barely, longer words open a touch wider.
const openFor = (i: number) => {
  const w = WORDS[i] ?? "";
  const len = Math.min(w.length, 7) / 7;
  return Math.min(1, Math.max(0.3, 0.3 + 0.55 * hash01(i) + 0.15 * len));
};

export default function MascotIntro() {
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(0);
  // Mouth openness 0 (closed) to 1 (wide open), driven word by word.
  const [mouth, setMouth] = useState(0);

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

  // Typewriter: reveal the greeting word by word; the mouth opens for each
  // word (varied amount) and eases nearly closed between words, like real
  // talking. Under reduced motion, show the full text at once with no
  // mouth animation.
  useEffect(() => {
    if (!show) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setTyped(WORDS.length);
      setMouth(0);
      return;
    }
    let count = 0;
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    let dip: ReturnType<typeof setTimeout> | undefined;
    const clearDip = () => {
      if (dip) {
        clearTimeout(dip);
        dip = undefined;
      }
    };
    const start = setTimeout(() => {
      const step = () => {
        if (stopped) return;
        count += 1;
        setTyped(count);
        setMouth(openFor(count - 1));
        clearDip();
        if (count >= WORDS.length) {
          // Last word: linger open a beat, then ease the mouth closed.
          dip = setTimeout(() => {
            if (!stopped) setMouth(0);
          }, 240);
          return;
        }
        // Ease nearly closed between words; the next word opens it again.
        dip = setTimeout(() => {
          if (!stopped) setMouth(0.12);
        }, 50);
        next = setTimeout(step, WORD_MS);
      };
      next = setTimeout(step, WORD_MS);
    }, TYPE_START_MS);
    return () => {
      stopped = true;
      clearTimeout(start);
      if (next) clearTimeout(next);
      clearDip();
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
              className="mascot-intro-mouth"
              aria-hidden
              style={{
                transform: `translate(-50%, calc(-50% + ${(mouth * 2).toFixed(1)}px)) scale(${(0.95 + mouth * 0.07).toFixed(3)}, ${(0.14 + mouth * 0.86).toFixed(3)})`,
              }}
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
