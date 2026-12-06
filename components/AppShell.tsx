"use client";
import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { AnimatePresence, motion } from "motion/react";
import Logo from "@/components/Logo";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import DemoCursor from "@/components/DemoCursor";
import Overview from "@/components/views/Overview";
import Listings from "@/components/views/Listings";
import Properties from "@/components/views/Properties";
import Analytics from "@/components/views/Analytics";
import Placeholder from "@/components/views/Placeholder";
import { RevealContext } from "@/lib/RevealContext";
import { T } from "@/lib/timing";
import type { NavId } from "@/lib/data";
import type { PublicBuilder } from "@/lib/db";

gsap.registerPlugin(useGSAP);

const LOGO = 76; // px – size of the centred intro logo

export default function AppShell({ builder }: { builder: PublicBuilder }) {
  const root = useRef<HTMLDivElement>(null);
  const dash = useRef<HTMLDivElement>(null);
  const fly = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);

  const [active, setActive] = useState<NavId>("overview");
  const [revealed, setRevealed] = useState(false);
  const [introDone, setIntroDone] = useState(false);

  useGSAP(
    () => {
      const slot = document.getElementById("logo-slot")!;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        gsap.set(dash.current, { clipPath: "none" });
        slot.style.opacity = "1";
        setRevealed(true);
        setIntroDone(true);
        return;
      }

      document.documentElement.style.overflow = "hidden";

      const r = slot.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const radius = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 48;

      const rays = gsap.utils.toArray<SVGLineElement>("[data-ray]", fly.current);
      const ring = fly.current!.querySelector("[data-ring]");
      const shellItems = gsap.utils.toArray<HTMLElement>("[data-s]", dash.current);

      // ---- initial state -------------------------------------------------
      gsap.set(dash.current, { clipPath: `circle(0px at ${cx}px ${cy}px)` });
      gsap.set(fly.current, { xPercent: -50, yPercent: -50, color: "#d6ecda" });
      gsap.set(rays, { attr: { y2: (_i: number, el: Element) => Number(el.getAttribute("data-y1") ?? 0) } });
      gsap.set(ring, { opacity: 0 });
      gsap.set(label.current, { opacity: 0, y: 12 });

      // ---- timeline ------------------------------------------------------
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          document.documentElement.style.overflow = "";
          gsap.set(dash.current, { clipPath: "none" });
          setIntroDone(true);
        },
      });

      tl.to(rays, { attr: { y2: (_i: number, el: Element) => Number(el.getAttribute("data-y2") ?? 0) }, duration: T.raysIn, ease: "expo.out", stagger: { each: 0.014 } }, 0.15)
        .to(ring, { opacity: 1, duration: 0.5 }, 0.3)
        .to(label.current, { opacity: 1, y: 0, duration: T.labelIn }, 0.4)
        .to(label.current, { opacity: 0, y: -6, duration: T.labelOut, ease: "power2.in" }, `>+${T.hold}`)
        .addLabel("fly", "<+0.05")
        .to(fly.current, { x: cx - vw / 2, y: cy - vh / 2, scale: r.width / LOGO, duration: T.fly, ease: "power3.inOut" }, "fly")
        .to(fly.current, { color: "#1e3b2b", duration: T.fly * 0.7, ease: "power2.inOut" }, "fly+=0.1")
        .addLabel("reveal", `fly+=${T.fly - T.revealOverlap}`)
        .to(dash.current, { clipPath: `circle(${radius}px at ${cx}px ${cy}px)`, duration: T.reveal, ease: "power2.inOut" }, "reveal")
        .call(() => setRevealed(true), [], "reveal+=0.3")
        .call(() => {
          slot.style.opacity = "1";
          gsap.set(fly.current, { opacity: 0 });
        }, [], `fly+=${T.fly}`)
        .fromTo(
          shellItems,
          { opacity: 0, y: 16, filter: "blur(8px)" },
          { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.8, stagger: T.stagger, clearProps: "filter,transform" },
          "reveal+=0.3"
        );

      return () => {
        document.documentElement.style.overflow = "";
      };
    },
    { scope: root }
  );

  const view = (() => {
    switch (active) {
      case "overview": return <Overview />;
      case "listings": return <Listings />;
      case "properties": return <Properties />;
      case "analytics": return <Analytics />;
      default: return <Placeholder label={active[0].toUpperCase() + active.slice(1)} />;
    }
  })();

  return (
    <RevealContext.Provider value={revealed}>
      <div ref={root} className="relative min-h-screen bg-canvas">
        {/* ---------- intro layer ---------- */}
        {!introDone && (
          <>
            <div className="bg-intro fixed inset-0 z-40" />
            <div ref={label} className="pointer-events-none fixed left-1/2 top-1/2 z-[60] mt-[62px] -translate-x-1/2 font-serif text-[19px] italic tracking-wide text-[#d6ecda]">
              Haven Estates
            </div>
            <div ref={fly} className="pointer-events-none fixed left-1/2 top-1/2 z-[61]" style={{ width: LOGO, height: LOGO }}>
              <Logo size={LOGO} />
            </div>
          </>
        )}

        {/* ---------- dashboard (revealed through a circular clip-path) ---------- */}
        <div ref={dash} className="relative z-50" style={{ clipPath: "circle(0px at 0px 0px)" }}>
          <div className="mx-3 mt-3 min-h-[calc(100vh-12px)] rounded-t-[32px] bg-frame">
            <div className="mx-auto flex max-w-[1440px] gap-10 px-6 pb-8 pt-5">
              <Sidebar active={active} onNav={setActive} builder={builder} />
              <div className="min-w-0 flex-1 pr-2">
                <Header active={active} builder={builder} />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.main key={active} exit={{ opacity: 0, y: -8, filter: "blur(8px)", transition: { duration: 0.22 } }}>
                    {view}
                  </motion.main>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        <DemoCursor run={introDone} go={setActive} />
      </div>
    </RevealContext.Provider>
  );
}
