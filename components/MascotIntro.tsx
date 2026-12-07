"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const SEEN_KEY = "onit-intro-seen";

const BODY_TEXT =
  "This is ONIT Market — a one-stop spot where you're in charge. Buy, sell, barter, trade, and bid on just about anything, your way.";
const WORDS = BODY_TEXT.split(" ");
const WORD_MS = 80;
const TYPE_DELAY_MS = 300;

// Flight timings (ms): fly in -> one full circle -> land with a boom.
const ENTER_MS = 700;
const CIRCLE_MS = 2400;
const LAND_MS = 550;
const EXIT_MS = 800;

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
  return Math.min(0.5, Math.max(0.12, 0.12 + 0.38 * hash01(i) + 0.1 * len));
};

type Phase = "enter" | "circle" | "land" | "talk" | "exit";

const PHASE_CLASS: Record<Phase, string> = {
  enter: "is-entering",
  circle: "is-circling",
  land: "is-landing",
  talk: "is-talking",
  exit: "is-exiting",
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutQuad = (t: number) =>
  t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeInQuad = (t: number) => t * t;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface FlightPos {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
}

interface Geom {
  vw: number;
  vh: number;
  figW: number;
  figH: number;
  cx: number;
  landCY: number;
  landX: number;
  landY: number;
  circleScale: number;
  R: number;
}

// Landing spot: figure center sits a little above the viewport middle so
// the greeting text fits below it. The circle is centered on the landing
// spot and clamped so the figure never leaves the screen.
const getGeom = (): Geom => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const figW = Math.min(300, vw * 0.64);
  const figH = figW;
  const cx = vw / 2;
  const landCY = vh / 2 - 120;
  const landX = cx - figW / 2;
  const landY = landCY - figH / 2;
  const circleScale = 0.8;
  const R = Math.max(
    40,
    Math.min(
      0.32 * Math.min(vw, vh),
      cx - (figW * circleScale) / 2 - 10,
      landCY - (figH * circleScale) / 2 - 10,
      vh - landCY - (figH * circleScale) / 2 - 10
    )
  );
  return { vw, vh, figW, figH, cx, landCY, landX, landY, circleScale, R };
};

export default function MascotIntro() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState<Phase>("enter");
  const [typed, setTyped] = useState(0);
  // Lip parting 0 (lips together) to ~0.6 (a slight part), driven word by
  // word. Small on purpose: real lips talking part subtly, they do not
  // flap wide open for every word.
  const [mouth, setMouth] = useState(0);
  const [reduced, setReduced] = useState(false);
  const flightRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<FlightPos>({ x: 0, y: 0, scale: 0.45, rotate: 12, opacity: 0 });
  const phaseRef = useRef<Phase>("enter");
  const rafRef = useRef(0);
  const doneRef = useRef(false);
  const exitingRef = useRef(false);
  const afterExitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    try {
      if (!window.sessionStorage.getItem(SEEN_KEY)) setShow(true);
    } catch {
      // Storage unavailable (e.g. private mode): stay hidden rather than
      // flashing an intro the visitor can never dismiss for the session.
    }
  }, []);

  const applyPos = useCallback((p: FlightPos) => {
    posRef.current = p;
    const el = flightRef.current;
    if (el) {
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${p.scale.toFixed(3)}) rotate(${p.rotate.toFixed(2)}deg)`;
      el.style.opacity = String(clamp(p.opacity, 0, 1));
    }
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      window.sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Ignore storage errors; hiding the overlay is what matters.
    }
    setShow(false);
    const next = afterExitRef.current;
    afterExitRef.current = null;
    if (next) next();
  }, []);

  // Fly down to the chat button at bottom-right and shrink into it, then
  // close. Used for Skip, X, backdrop, Escape, and "Start exploring"
  // (which navigates after the flight).
  const runExit = useCallback(
    (after?: () => void) => {
      if (doneRef.current || exitingRef.current) return;
      exitingRef.current = true;
      afterExitRef.current = after ?? null;
      cancelAnimationFrame(rafRef.current);
      if (reduced) {
        finish();
        return;
      }
      const g = getGeom();
      const fab = document.querySelector(".mascot-fab");
      let tx = g.vw - 52;
      let ty = g.vh - 52;
      if (fab) {
        const r = fab.getBoundingClientRect();
        tx = r.left + r.width / 2 - (g.figW * 0.15) / 2;
        ty = r.top + r.height / 2 - (g.figH * 0.15) / 2;
      }
      const from = { ...posRef.current };
      phaseRef.current = "exit";
      setPhase("exit");
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / EXIT_MS);
        const k = easeInQuad(t);
        // Fade out only in the last quarter, as he shrinks into the button.
        const fade = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
        applyPos({
          x: lerp(from.x, tx, k),
          y: lerp(from.y, ty, k),
          scale: lerp(from.scale, 0.15, k),
          rotate: lerp(from.rotate, 0, k),
          opacity: fade,
        });
        if (t < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          finish();
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [applyPos, finish, reduced]
  );

  const dismiss = useCallback(() => runExit(), [runExit]);

  const explore = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      runExit(() => router.push("/browse"));
    },
    [runExit, router]
  );

  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, dismiss]);

  // Flight sequence: fly in from bottom-right, one full circle around the
  // screen, then land in the middle with a boom. Driven by rAF so the
  // circle is a true circular path, not a CSS approximation.
  useEffect(() => {
    if (!show) return;
    if (reduced) {
      const g = getGeom();
      phaseRef.current = "talk";
      setPhase("talk");
      setTyped(WORDS.length);
      setMouth(0);
      applyPos({ x: g.landX, y: g.landY, scale: 1, rotate: 0, opacity: 1 });
      return;
    }
    const g = getGeom();
    // Park him off-screen bottom-right before the first frame so he never
    // flashes at the landing spot. Rotate matches the enter start (16deg).
    applyPos({ x: g.vw + 80, y: g.vh + 80, scale: 0.45, rotate: 16, opacity: 0 });
    const startTop = {
      x: g.cx - (g.figW * g.circleScale) / 2,
      y: g.landCY - g.R - (g.figH * g.circleScale) / 2,
    };
    const fromOff = { x: g.vw + 80, y: g.vh + 80 };
    let lastPhase: Phase = "enter";
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = now - t0;
      let p: FlightPos;
      let ph: Phase;
      if (t < ENTER_MS) {
        const k = easeOutCubic(t / ENTER_MS);
        ph = "enter";
        p = {
          x: lerp(fromOff.x, startTop.x, k),
          y: lerp(fromOff.y, startTop.y, k),
          scale: lerp(0.45, g.circleScale, k),
          // End tilted +12deg, matching the bank at the top of the loop
          // so there is no snap when the circle starts.
          rotate: lerp(16, 12, k),
          opacity: Math.min(1, (t / ENTER_MS) * 1.6),
        };
      } else if (t < ENTER_MS + CIRCLE_MS) {
        const k = easeInOutQuad((t - ENTER_MS) / CIRCLE_MS);
        const theta = -Math.PI / 2 + k * Math.PI * 2;
        ph = "circle";
        const cxp = g.cx + g.R * Math.cos(theta);
        const cyp = g.landCY + g.R * Math.sin(theta);
        p = {
          x: cxp - (g.figW * g.circleScale) / 2,
          y: cyp - (g.figH * g.circleScale) / 2,
          scale: g.circleScale,
          // Bank into the turn: lean right while moving right (top of the
          // loop), lean left while moving left (bottom).
          rotate: -12 * Math.sin(theta),
          opacity: 1,
        };
      } else if (t < ENTER_MS + CIRCLE_MS + LAND_MS) {
        const k = (t - ENTER_MS - CIRCLE_MS) / LAND_MS;
        ph = "land";
        const y0 = g.landCY - g.R - (g.figH * g.circleScale) / 2;
        const x0 = g.cx - (g.figW * g.circleScale) / 2;
        p = {
          x: lerp(x0, g.landX, easeInQuad(k)),
          y: lerp(y0, g.landY, easeInQuad(k)),
          scale: lerp(g.circleScale, 1, easeOutCubic(k)),
          // Start banked +12deg (as at the end of the loop) and level out
          // for the landing, so there is no snap when the loop ends.
          rotate: lerp(12, 0, easeOutCubic(k)),
          opacity: 1,
        };
      } else {
        ph = "talk";
        p = { x: g.landX, y: g.landY, scale: 1, rotate: 0, opacity: 1 };
      }
      if (ph !== lastPhase) {
        lastPhase = ph;
        phaseRef.current = ph;
        setPhase(ph);
      }
      applyPos(p);
      if (ph !== "talk") {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [show, reduced, applyPos]);

  // Keep him on the landing spot if the window resizes mid-greeting.
  useEffect(() => {
    if (!show) return;
    const onResize = () => {
      if (phaseRef.current === "talk") {
        const g = getGeom();
        applyPos({ x: g.landX, y: g.landY, scale: 1, rotate: 0, opacity: 1 });
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [show, applyPos]);

  // Typewriter greeting + talking mouth, only once he has landed. Under
  // reduced motion the full text shows at once with no lip animation.
  useEffect(() => {
    if (!show || phase !== "talk" || reduced) return;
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
        // Lips close fully between words; the next word parts them again.
        // The 30ms mouth transition is much shorter than the 50ms hold,
        // so each open actually lands instead of smearing into the next.
        dip = setTimeout(() => {
          if (!stopped) setMouth(0);
        }, 50);
        next = setTimeout(step, WORD_MS);
      };
      next = setTimeout(step, WORD_MS);
    }, TYPE_DELAY_MS);
    return () => {
      stopped = true;
      clearTimeout(start);
      if (next) clearTimeout(next);
      clearDip();
    };
  }, [show, phase, reduced]);

  if (!show) return null;

  // The mouth is an SVG that traces the mascot's actual smile, measured
  // on the current image: corners at (43%, 28.3%) and (65%, 28.3%) of the
  // figure, seam dipping to (54%, 29.6%) at the center. Two layers:
  //  - a static lip-seam stroke that always follows the smile curve (the
  //    closed mouth is just this thin lip line, never a grin);
  //  - a dark interior lens that drops the jaw (scaleY anchored at the
  //    upper lip) and fades in as it opens, so it reads as a real mouth
  //    opening. It is fully transparent when closed, so no straight
  //    flattened edge ever shows above the smile.
  const mouthScaleY = 0.12 + mouth * 1.0;
  const mouthScaleX = 1 + mouth * 0.05;
  const mouthOpacity = Math.min(1, mouth * 2.5);
  const phaseClass = PHASE_CLASS[phase];

  return (
    <div
      className={`mascot-intro-overlay ${phaseClass}`}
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

      <div className="mascot-intro-beam" aria-hidden />
      <div className="mascot-intro-rays" aria-hidden />

      <div ref={flightRef} className={`mascot-intro-flight ${phaseClass}`}>
        <div className="mascot-intro-aura" aria-hidden />
        <div className="mascot-intro-aura-core" aria-hidden />
        <div className="mascot-intro-boom" aria-hidden />
        <div className="mascot-intro-idle">
          <img
            className="mascot-intro-img"
            src="/images/onit-mascot.webp?v=4"
            alt="OnIt, the ONIT Market mascot"
          />
          <svg
            className="mascot-intro-mouth"
            aria-hidden="true"
            viewBox="0 0 250 55"
            focusable="false"
          >
            <defs>
              <linearGradient id="onitMouthGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6b2a20" />
                <stop offset="55%" stopColor="#3d1712" />
                <stop offset="100%" stopColor="#220c08" />
              </linearGradient>
            </defs>
            <g
              style={{
                transform: `scale(${mouthScaleX.toFixed(3)}, ${mouthScaleY.toFixed(3)})`,
                transformOrigin: "125px 7px",
                transformBox: "view-box",
                transition: "transform 30ms ease-out, opacity 30ms ease-out",
                opacity: mouthOpacity.toFixed(3),
              }}
            >
              <path
                d="M 15 7 Q 125 33 235 7 Q 125 72 15 7 Z"
                fill="url(#onitMouthGrad)"
              />
            </g>
            <path
              d="M 15 7 Q 125 33 235 7"
              fill="none"
              stroke="#33120e"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <div
        className={`mascot-intro-text${phase === "talk" ? " is-visible" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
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
          <a href="/browse" className="btn" onClick={explore}>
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
  );
}
