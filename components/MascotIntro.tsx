"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const SEEN_KEY = "onit-intro-seen";

const BODY_TEXT =
  "Welcome to ONIT Market — buy, sell, barter, trade, and bid on just about anything, your way. I'm OnIt, your Bigfoot guide: I can tell you what something's worth, find you a deal, or help with buying, selling, and more. Just ask!";
const WORDS = BODY_TEXT.split(" ");
const WORD_MS = 80;
const TYPE_DELAY_MS = 300;

// Flight timings (ms): burst through the page -> fly in -> one full
// circle with swoops -> land with a boom. Total flight ~3.55s.
const BURST_MS = 350;
const ENTER_MS = 600;
const CIRCLE_MS = 2100;
const LAND_MS = 500;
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

type Phase = "burst" | "enter" | "circle" | "land" | "talk" | "exit";

const PHASE_CLASS: Record<Phase, string> = {
  burst: "is-bursting",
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
// Overshoot easing for the pop-through: he bursts out past full size and
// settles back, like punching through the page.
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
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
  const [phase, setPhase] = useState<Phase>("burst");
  const [typed, setTyped] = useState(0);
  // Lip parting 0 (lips together) to ~0.6 (a slight part), driven word by
  // word. Small on purpose: real lips talking part subtly, they do not
  // flap wide open for every word.
  const [mouth, setMouth] = useState(0);
  const [reduced, setReduced] = useState(false);
  // Geometry of the cartoon rip (torn hole he bursts through), set when
  // the flight starts; the rip renders only during burst/enter.
  const [ripGeom, setRipGeom] = useState<{
    left: number;
    top: number;
    size: number;
  } | null>(null);
  const flightRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<FlightPos>({ x: 0, y: 0, scale: 0.45, rotate: 12, opacity: 0 });
  const phaseRef = useRef<Phase>("burst");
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

  // While the intro is playing, hide the floating chat-button mascot so
  // only ONE mascot is ever on screen. He comes back as the intro flies
  // down into him (exit phase), so the landing target is still there.
  useEffect(() => {
    const b = document.body;
    b.classList.toggle("onit-intro-active", show);
    b.classList.toggle("onit-intro-exiting", show && phase === "exit");
    return () => {
      b.classList.remove("onit-intro-active", "onit-intro-exiting");
    };
  }, [show, phase]);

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

  // Flight sequence: burst through the page at the bottom-right corner,
  // fly in, one full circle around the screen with superhero swoops,
  // then land in the middle with a boom. Driven by rAF so the circle is
  // a true circular path, not a CSS approximation.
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
    // flashes at the landing spot. Rotate matches the burst start (16deg).
    applyPos({ x: g.vw + 80, y: g.vh + 80, scale: 0.45, rotate: 16, opacity: 0 });
    // Pop-through point: bottom-right corner, on screen, where he bursts
    // through the page before flying in.
    const burstTL = {
      x: g.vw - g.figW * 0.75,
      y: g.vh - g.figH * 0.75,
    };
    // Cartoon rip: the jagged torn hole he rips through, centered on the
    // burst point. It renders only during burst/enter and heals shut as
    // he flies away, so the page is clean for reading afterwards.
    const ripSize = g.figW * 1.7;
    setRipGeom({
      left: burstTL.x + g.figW / 2 - ripSize / 2,
      top: burstTL.y + g.figH / 2 - ripSize / 2,
      size: ripSize,
    });
    const startTop = {
      x: g.cx - (g.figW * g.circleScale) / 2,
      y: g.landCY - g.R - (g.figH * g.circleScale) / 2,
    };
    const T_BURST = BURST_MS;
    const T_ENTER = T_BURST + ENTER_MS;
    const T_CIRCLE = T_ENTER + CIRCLE_MS;
    const T_LAND = T_CIRCLE + LAND_MS;
    let lastPhase: Phase = "burst";
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = now - t0;
      let p: FlightPos;
      let ph: Phase;
      if (t < T_BURST) {
        // Pop-through: he punches through the page and pops out at the
        // corner, scaling up fast from a point with an overshoot settle.
        const k = t / BURST_MS;
        ph = "burst";
        p = {
          x: burstTL.x,
          y: burstTL.y,
          scale: 0.05 + (0.55 - 0.05) * easeOutBack(k),
          rotate: lerp(16, 12, easeOutCubic(k)),
          opacity: Math.min(1, k * 2.5),
        };
      } else if (t < T_ENTER) {
        const k = easeOutCubic((t - T_BURST) / ENTER_MS);
        ph = "enter";
        p = {
          x: lerp(burstTL.x, startTop.x, k),
          y: lerp(burstTL.y, startTop.y, k),
          scale: lerp(0.55, g.circleScale, k),
          // End tilted +12deg, matching the bank at the top of the loop
          // so there is no snap when the circle starts.
          rotate: lerp(16, 12, k),
          opacity: 1,
        };
      } else if (t < T_CIRCLE) {
        const k = easeInOutQuad((t - T_ENTER) / CIRCLE_MS);
        const theta = -Math.PI / 2 + k * Math.PI * 2;
        ph = "circle";
        // Superhero swoops: two up/down dives per loop and a breathing
        // radius, so the circle feels like flying, not a carousel ride.
        // All offsets are zero at k = 0 and k = 1, so the loop closes
        // cleanly into the landing with no snap.
        const swoop = Math.sin(k * Math.PI * 4) * 34;
        const rPulse = 1 + 0.1 * Math.sin(k * Math.PI * 2);
        const cxp = g.cx + g.R * rPulse * Math.cos(theta);
        const cyp = g.landCY + g.R * rPulse * Math.sin(theta) + swoop;
        p = {
          x: cxp - (g.figW * g.circleScale) / 2,
          y: cyp - (g.figH * g.circleScale) / 2,
          scale: g.circleScale * (1 + 0.05 * Math.sin(k * Math.PI * 4)),
          // Bank into the turn: lean right while moving right (top of the
          // loop), lean left while moving left (bottom).
          rotate: -12 * Math.sin(theta),
          opacity: 1,
        };
      } else if (t < T_LAND) {
        const k = (t - T_CIRCLE) / LAND_MS;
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
    return () => {
      cancelAnimationFrame(rafRef.current);
      setRipGeom(null);
    };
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

  // The mouth is a small soft oval over the mascot's real mouth,
  // measured on the current image (visual grounding): mouth x 46-61%,
  // y 27-31.5%; teeth x 50-59%, y 28.5-30.5%. The oval is much narrower
  // than the full smile and only a few pixels tall when open. It grows
  // downward from the lip line (transform origin at the top), so the
  // upper lip never moves, the jaw never drops, and the mouth never
  // stretches wider — only the lips part, the way Gizmo's did. Closed
  // it is fully transparent, so the resting face is just the image.
  const mouthScaleY = 0.1 + mouth * 1.3;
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

      {/* Cartoon rip: he tears through the page surface at the burst
          point, then the tear heals shut as he flies away. Only visible
          during burst/enter; the page is completely normal afterwards. */}
      {ripGeom && (phase === "burst" || phase === "enter") ? (
        <div
          className={`mascot-intro-rip${phase === "enter" ? " is-healing" : ""}`}
          aria-hidden
          style={{
            left: ripGeom.left,
            top: ripGeom.top,
            width: ripGeom.size,
            height: ripGeom.size,
          }}
        >
          <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
            <polygon
              points="184,100 184,122 183,148 159,159 143,174 123,184 100,177 78,182 56,177 35,165 36,137 23,121 26,100 10,76 22,55 48,48 51,16 75,6 100,11 123,15 138,34 151,49 174,57 171,81"
              fill="#f8fafc"
              stroke="#0b1220"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <polygon
              points="148,100 147,113 139,122 138,138 126,146 116,159 100,154 85,155 73,147 60,140 54,127 52,113 36,100 38,83 47,70 59,59 75,56 87,53 100,50 112,56 130,49 137,63 153,70 150,87"
              fill="#a3e635"
            />
          </svg>
          <span className="mascot-intro-shred s1" aria-hidden />
          <span className="mascot-intro-shred s2" aria-hidden />
          <span className="mascot-intro-shred s3" aria-hidden />
          <span className="mascot-intro-shred s4" aria-hidden />
        </div>
      ) : null}

      <div ref={flightRef} className={`mascot-intro-flight ${phaseClass}`}>
        <div className="mascot-intro-aura" aria-hidden />
        <div className="mascot-intro-aura-core" aria-hidden />
        <div className="mascot-intro-burst" aria-hidden />
        <div className="mascot-intro-boom" aria-hidden />
        <div className="mascot-intro-boom-ring" aria-hidden />
        <div className="mascot-intro-idle">
          <img
            className="mascot-intro-img mascot-stand-img"
            src="/images/onit-mascot.webp?v=4"
            alt="OnIt, the ONIT Market mascot"
          />
          <img
            className="mascot-intro-img mascot-fly-img"
            src="/images/onit-mascot-flying.webp?v=1"
            alt=""
            aria-hidden="true"
          />
          <svg
            className="mascot-intro-mouth"
            aria-hidden="true"
            viewBox="0 0 180 55"
            focusable="false"
          >
            <defs>
              <radialGradient
                id="onitMouthGrad"
                cx="0.5"
                cy="0.45"
                r="0.65"
              >
                <stop offset="0%" stopColor="#5c241c" />
                <stop offset="70%" stopColor="#33120e" />
                <stop offset="100%" stopColor="#1f0b08" />
              </radialGradient>
            </defs>
            <ellipse
              cx="90"
              cy="35"
              rx="24"
              ry="7"
              fill="url(#onitMouthGrad)"
              style={{
                transform: `scale(1, ${mouthScaleY.toFixed(3)})`,
                transformOrigin: "90px 28px",
                transformBox: "view-box",
                transition: "transform 30ms ease-out, opacity 30ms ease-out",
                opacity: mouthOpacity.toFixed(3),
              }}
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
