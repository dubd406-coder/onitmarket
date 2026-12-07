"use client";

import { useCallback, useEffect, useState } from "react";

const SEEN_KEY = "onit-intro-seen";

const BODY_TEXT =
  "This is ONIT Market — a one-stop spot where you're in charge. Buy, sell, barter, trade, and bid on just about anything, your way.";
const WORDS = BODY_TEXT.split(" ");
const TYPE_START_MS = 1100;
const WORD_MS = 80;

// Deterministic pseudo-random 0..1 so the mouth varies the same way each visit.
const hash01 = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
// Varied lip parting per word so the lips move like speech, not a metronome:
// most words barely part the lips, a few a touch more, longer words a
// touch wider. Values stay small — real lips part subtly, they never gape.
const openFor = (i: number) => {
  const w = WORDS[i] ?? "";
  const len = Math.min(w.length, 7) / 7;
  return Math.min(0.6, Math.max(0.12, 0.12 + 0.38 * hash01(i) + 0.1 * len));
};

export default function MascotIntro() {
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(0);
  // Lip parting 0 (lips together) to ~0.6 (a slight part), driven word by
  // word. Small on purpose: real lips talking part subtly, they do not
  // flap wide open for every word.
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

  // Typewriter: reveal the greeting word by word; the lips part slightly
  // for each word (varied amount) and relax nearly closed between words,
  // like real talking. Under reduced motion, show the full text at once
  // with no lip animation.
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
          // Last word: linger a beat, then let the lips settle closed.
          dip = setTimeout(() => {
            if (!stopped) setMouth(0);
          }, 240);
          return;
        }
        // Relax nearly closed between words; the next word parts them again.
        dip = setTimeout(() => {
          if (!stopped) setMouth(0.05);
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
              src="/images/onit-mascot.webp?v=4"
              alt="OnIt, the ONIT Market mascot"
            />
            <div
              className="mascot-intro-mouth"
              aria-hidden
              style={{
                // Lip parting that reads as talking: the slit opens from
                // ~4px (lips nearly together) to ~13px (clearly parted)
                // on each word, widens a touch, and drops up to 2px —
                // lips opening and closing with the words, never a big
                // mouth flapping open.
                transform: `translate(-50%, calc(-50% + ${(mouth * 2).toFixed(1)}px)) scale(${(1 + mouth * 0.1).toFixed(3)}, ${(0.45 + mouth * 1.75).toFixed(3)})`,
              }}
            />
          </div>
        </div>
        <div className="mascot-intro-text">
          <h2 className="mascot-intro-title">Hi there, I&rsquo;m OnIt!</h2>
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
