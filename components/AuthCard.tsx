"use client";
import { useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SignIn, SignUp } from "./Forms";
import { W, H, G, cardPath, shardPath } from "@/lib/geometry";
import { T } from "@/lib/motion-config";

gsap.registerPlugin(useGSAP);
type Mode = "signin" | "signup";
const clip = (p: string) => ({ clipPath: `path('${p}')`, WebkitClipPath: `path('${p}')` });

/** Glass notch-piece. `flip` rotates it 180° for the bottom-right corner. */
function Shard({ id, flip, style }: { id: string; flip?: boolean; style: React.CSSProperties }) {
  return (
    <div id={id} className="absolute" style={{ width: G, height: G, transformOrigin: "0 0", ...style }}>
      <div className="absolute inset-0" style={flip ? { transform: "rotate(180deg)" } : undefined}>
        <div className="glass absolute inset-0" style={clip(shardPath)} />
        <svg width={G} height={G} className="absolute inset-0 overflow-visible"><path d={shardPath} fill="none" stroke="rgba(186,230,253,.55)" strokeWidth="1.2" /></svg>
        <div className="blue absolute inset-0 opacity-0" style={{ filter: "drop-shadow(0 0 10px rgba(56,189,248,.95))" }}>
          <div className="absolute inset-0" style={{ ...clip(shardPath), background: "linear-gradient(135deg,#7dd3fc,#0284c7)" }} />
        </div>
      </div>
    </div>
  );
}

export default function AuthCard() {
  const root = useRef<HTMLDivElement>(null);
  const mode = useRef<Mode>("signin");
  const busy = useRef(false);
  const [scale, setScale] = useState(1);
  const reduced = useReducedMotion();

  // Pointer-driven 3D parallax & specular card shine
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 160, damping: 22, mass: 0.5 });
  const sy = useSpring(my, { stiffness: 160, damping: 22, mass: 0.5 });
  const rotateY = useTransform(sx, [-0.5, 0.5], [-6, 6]);
  const rotateX = useTransform(sy, [-0.5, 0.5], [6, -6]);
  const shineX = useTransform(sx, [-0.5, 0.5], ["12%", "88%"]);
  const shineY = useTransform(sy, [-0.5, 0.5], ["12%", "88%"]);
  const shineBg = useMotionTemplate`radial-gradient(360px circle at ${shineX} ${shineY}, rgba(186, 230, 253, 0.16), rgba(56, 189, 248, 0.05) 42%, transparent 72%)`;

  useEffect(() => {
    if (reduced) return;
    const onMove = (e: PointerEvent) => {
      const el = root.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
      const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
      mx.set(nx);
      my.set(ny);
    };
    const onLeave = () => {
      mx.set(0);
      my.set(0);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [mx, my, reduced]);

  useEffect(() => {
    const MAX_SCALE = 1.28;
    const MIN_SCALE = 0.52;
    const fit = () => {
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const padX = vw < 640 ? 24 : vw < 1024 ? 48 : 80;
      const padY = vh < 640 ? 24 : vh < 900 ? 48 : 72;
      const next = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, (vw - padX) / W, (vh - padY) / H)
      );
      setScale(next);
    };
    fit();
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("resize", fit);
    };
  }, []);

  // Start with the sign-up form hidden.
  useGSAP(() => { gsap.set("[data-form=signup]", { autoAlpha: 0 }); gsap.set("[data-form=signup] [data-reveal]", { opacity: 0 }); }, { scope: root });

  const { contextSafe } = useGSAP({ scope: root });
  const swap = contextSafe(() => {
    if (busy.current) return;
    busy.current = true;
    const from = mode.current, to: Mode = from === "signin" ? "signup" : "signin";
    const cur = `[data-form=${from}]`, nxt = `[data-form=${to}]`;
    const s = G * T.mergeScale, cx = W / 2 - s / 2, cy = H / 2 - s / 2;

    const tl = gsap.timeline({ defaults: { ease: "power3.inOut" }, onComplete: () => { mode.current = to; busy.current = false; } });
    tl.to(`${cur} [data-reveal]`, { opacity: 0, y: -8, filter: "blur(6px)", duration: T.contentOut, stagger: 0.015, ease: "power2.in" }, 0)
      .set(cur, { autoAlpha: 0 }, T.contentOut + 0.2)
      // shards glide to the centre, turn solid blue and merge into one square
      .to("#sh-tl", { x: cx - 1, y: cy - 1, scale: T.mergeScale, duration: T.shardsIn }, T.shardsInAt)
      .to("#sh-br", { x: cx + 1 - (W - G), y: cy + 1 - (H - G), scale: T.mergeScale, duration: T.shardsIn }, T.shardsInAt)
      .to(".blue", { opacity: 1, duration: 0.45, ease: "power2.out" }, T.shardsInAt)
      // core pulse + ripple rings
      .fromTo(".core", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.35, ease: "power2.out" }, 0.5)
      .fromTo(".ring", { scale: 0.25, opacity: 0.95 }, { scale: 2.9, opacity: 0, duration: 0.85, stagger: 0.12, ease: "power2.out" }, T.ringsAt)
      .to(".core", { opacity: 0, scale: 2.2, duration: 0.5, ease: "power2.out" }, 0.85)
      // shards return to their corners
      .to("#sh-tl, #sh-br", { x: 0, y: 0, scale: 1, duration: T.shardsIn }, T.shardsOutAt)
      .to(".blue", { opacity: 0, duration: 0.5, ease: "power2.inOut" }, T.shardsOutAt + 0.05)
      // new content reveals, light sweep passes over the glass
      .set(nxt, { autoAlpha: 1 }, T.contentInAt - 0.05)
      .fromTo(`${nxt} [data-reveal]`, { opacity: 0, y: 12, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, stagger: 0.045, ease: "power3.out" }, T.contentInAt)
      .fromTo(".sweep", { xPercent: -150, opacity: 0 }, { xPercent: 480, opacity: 1, duration: 0.95, ease: "power1.inOut" }, T.sweepAt)
      .to(".sweep", { opacity: 0, duration: 0.25 }, T.sweepAt + 0.7);
  });

  return (
    <div
      className="relative flex items-center justify-center"
      style={{
        width: W * scale,
        height: H * scale,
        transition: "width 150ms ease-out, height 150ms ease-out",
      }}
    >
      <div
        className="shrink-0"
        style={{
          width: W,
          height: H,
          transform: `scale(${scale})`,
          transformOrigin: "center center",
          transition: "transform 150ms ease-out",
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          style={
            reduced
              ? undefined
              : {
                  transformPerspective: 1100,
                  rotateX,
                  rotateY,
                  transformStyle: "preserve-3d",
                }
          }
          className="h-full w-full"
        >
          <div ref={root} className="relative h-full w-full" style={{ filter: "drop-shadow(0 30px 60px rgba(0,0,0,.55))" }}>
          {/* glass body */}
          <div className="glass absolute inset-0 overflow-hidden" style={clip(cardPath)}>
            <div className="absolute inset-0" style={{ background: "radial-gradient(120% 80% at 100% 55%, rgba(14,116,184,.28), transparent 60%), radial-gradient(80% 50% at 0% 0%, rgba(125,211,252,.10), transparent 70%)" }} />
            {!reduced && (
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: shineBg }}
              />
            )}
            {!reduced && (
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 bottom-[-48px] w-28 -skew-x-[18deg]"
                style={{
                  left: 0,
                  background:
                    "linear-gradient(90deg, transparent, rgba(186, 230, 253, 0.12), transparent)",
                }}
                initial={{ x: -160, opacity: 0 }}
                animate={{
                  x: [-160, W + 160],
                  opacity: [0, 0.9, 0],
                }}
                transition={{
                  duration: 2.1,
                  repeat: Infinity,
                  repeatDelay: 4.5,
                  ease: "easeInOut",
                }}
              />
            )}
            <div className="sweep absolute -top-10 bottom-[-40px] w-24 -skew-x-[18deg] opacity-0" style={{ left: 0, background: "linear-gradient(90deg,transparent,rgba(186,230,253,.16),transparent)" }} />
          </div>
          <svg width={W} height={H} className="pointer-events-none absolute inset-0 overflow-visible">
            <defs>
              <linearGradient id="edge" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2={H}>
                <stop offset="0" stopColor="#bae6fd" stopOpacity=".6" />
                <stop offset=".45" stopColor="#7dd3fc" stopOpacity=".16" />
                <stop offset="1" stopColor="#bae6fd" stopOpacity=".6" />
              </linearGradient>
              <linearGradient id="edge-beam" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2={H}>
                <stop offset="0" stopColor="#e0f2fe" stopOpacity=".95" />
                <stop offset=".5" stopColor="#38bdf8" stopOpacity=".95" />
                <stop offset="1" stopColor="#bae6fd" stopOpacity=".95" />
              </linearGradient>
            </defs>
            <path d={cardPath} fill="none" stroke="url(#edge)" strokeWidth="1.2" />
            {!reduced && (
              <motion.path
                d={cardPath}
                pathLength={1}
                fill="none"
                stroke="url(#edge-beam)"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeDasharray="0.22 0.78"
                initial={{ strokeDashoffset: 0 }}
                animate={{ strokeDashoffset: -1 }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "linear" }}
                style={{ filter: "drop-shadow(0 0 6px rgba(56, 189, 248, 0.75))" }}
              />
            )}
          </svg>

          <Shard id="sh-tl" style={{ left: 0, top: 0 }} />
          <Shard id="sh-br" flip style={{ left: W - G, top: H - G }} />

          {/* morph FX at card centre */}
          <div className="pointer-events-none absolute left-1/2 top-1/2">
            <div className="core absolute h-[150px] w-[150px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0" style={{ background: "radial-gradient(circle,rgba(56,189,248,.7),rgba(14,165,233,.25) 45%,transparent 70%)" }} />
            {[0, 1, 2].map((i) => (
              <div key={i} className="ring absolute h-[120px] w-[120px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-sky-300/80 opacity-0" style={{ boxShadow: "0 0 18px rgba(56,189,248,.7), inset 0 0 18px rgba(56,189,248,.45)" }} />
            ))}
          </div>

          {/* forms */}
          <div className="absolute inset-0" style={clip(cardPath)}>
            <SignIn onSwap={swap} />
            <SignUp onSwap={swap} />
          </div>
        </div>
        </motion.div>
      </div>
    </div>
  );
}
