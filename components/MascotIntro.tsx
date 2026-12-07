"use client";

import { useCallback, useEffect, useState } from "react";

const SEEN_KEY = "onit-intro-seen";

export default function MascotIntro() {
  const [show, setShow] = useState(false);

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
        <div className="mascot-intro-aura" aria-hidden />
        <img
          className="mascot-intro-img"
          src="/images/onit-mascot.webp"
          alt="OnIt, the ONIT Market mascot"
        />
        <div className="mascot-intro-text">
          <h2 className="mascot-intro-title">Hi, I&rsquo;m OnIt!</h2>
          <p className="mascot-intro-body">
            I&rsquo;m the Bigfoot of ONIT Market — the all-in-one marketplace
            to buy, sell, barter, trade, and bid on just about anything.
            Lowest fees, fastest payouts, deals done your way.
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
