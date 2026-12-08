"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import Logo from "@/components/Logo";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { RevealContext } from "@/lib/RevealContext";
import { T } from "@/lib/timing";
import { resolveNavFromPathname } from "@/lib/data";
import { useSidebarCollapse } from "@/lib/useSidebarCollapse";
import type { CurrentBuilder } from "@/lib/auth/session";
import type { NotificationFeed } from "@/lib/db";

const LOGO = 76; // px – size of the centred intro logo

export default function AppShell({
  builder,
  approvalsCount,
  notifications,
  children,
}: {
  builder: CurrentBuilder;
  approvalsCount: number;
  notifications: NotificationFeed;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const activeNav = resolveNavFromPathname(pathname);
  const root = useRef<HTMLDivElement>(null);
  const dash = useRef<HTMLDivElement>(null);
  const fly = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const activeRunRef = useRef(0);

  const [revealed, setRevealed] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const { isCollapsed, toggle: toggleSidebar } = useSidebarCollapse();

  // Replay intro when restored from browser back/forward cache (bfcache)
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setIntroDone(false);
        setRevealed(false);
        setRunKey((k) => k + 1);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    const slot = document.getElementById("logo-slot");
    if (!slot || !root.current || !dash.current) return;

    const runId = ++activeRunRef.current;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const ctx = gsap.context(() => {
      if (reduced) {
        gsap.set(dash.current, { clipPath: "none" });
        gsap.set(gsap.utils.toArray<HTMLElement>("[data-s]", dash.current), {
          opacity: 1,
          y: 0,
          filter: "none",
        });
        slot.style.opacity = "1";
        setRevealed(true);
        setIntroDone(true);
        return;
      }

      if (!fly.current || !label.current) return;

      document.documentElement.style.overflow = "hidden";
      slot.style.opacity = "0";

      const r = slot.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const radius =
        Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 48;

      const rays = gsap.utils.toArray<SVGLineElement>(
        "[data-ray]",
        fly.current
      );
      const ring = fly.current.querySelector("[data-ring]");
      const shellItems = gsap.utils.toArray<HTMLElement>(
        "[data-s]",
        dash.current
      );

      // ---- initial state -------------------------------------------------
      gsap.set(dash.current, { clipPath: `circle(0px at ${cx}px ${cy}px)` });
      gsap.set(fly.current, {
        x: 0,
        y: 0,
        scale: 1,
        opacity: 1,
        xPercent: -50,
        yPercent: -50,
        color: "#dbeafe",
      });
      gsap.set(rays, {
        attr: {
          y2: (_i: number, el: Element) =>
            Number(el.getAttribute("data-y1") ?? 0),
        },
      });
      gsap.set(ring, { opacity: 0 });
      gsap.set(label.current, { opacity: 0, y: 12 });

      // ---- timeline ------------------------------------------------------
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          if (activeRunRef.current !== runId) return;
          document.documentElement.style.overflow = "";
          gsap.set(dash.current, { clipPath: "none" });
          setIntroDone(true);
        },
      });

      tl.to(
        rays,
        {
          attr: {
            y2: (_i: number, el: Element) =>
              Number(el.getAttribute("data-y2") ?? 0),
          },
          duration: T.raysIn,
          ease: "expo.out",
          stagger: { each: 0.014 },
        },
        0.15
      )
        .to(ring, { opacity: 1, duration: 0.5 }, 0.3)
        .to(label.current, { opacity: 1, y: 0, duration: T.labelIn }, 0.4)
        .to(
          label.current,
          { opacity: 0, y: -6, duration: T.labelOut, ease: "power2.in" },
          `>+${T.hold}`
        )
        .addLabel("fly", "<+0.05")
        .to(
          fly.current,
          {
            x: cx - vw / 2,
            y: cy - vh / 2,
            scale: r.width / LOGO,
            duration: T.fly,
            ease: "power3.inOut",
          },
          "fly"
        )
        .to(
          fly.current,
          { color: "#1e3a5f", duration: T.fly * 0.7, ease: "power2.inOut" },
          "fly+=0.1"
        )
        .addLabel("reveal", `fly+=${T.fly - T.revealOverlap}`)
        .to(
          dash.current,
          {
            clipPath: `circle(${radius}px at ${cx}px ${cy}px)`,
            duration: T.reveal,
            ease: "power2.inOut",
          },
          "reveal"
        )
        .call(
          () => {
            if (activeRunRef.current === runId) setRevealed(true);
          },
          [],
          "reveal+=0.3"
        )
        .call(
          () => {
            if (activeRunRef.current !== runId) return;
            slot.style.opacity = "1";
            gsap.set(fly.current, { opacity: 0 });
          },
          [],
          `fly+=${T.fly}`
        )
        .fromTo(
          shellItems,
          { opacity: 0, y: 16, filter: "blur(8px)" },
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.8,
            stagger: T.stagger,
            clearProps: "filter,transform",
          },
          "reveal+=0.3"
        );
    }, root);

    return () => {
      document.documentElement.style.overflow = "";
      ctx.revert();
    };
  }, [runKey]);

  return (
    <RevealContext.Provider value={revealed}>
      <div ref={root} className="relative min-h-screen bg-canvas">
        {/* ---------- intro layer ---------- */}
        {!introDone && (
          <>
            <div className="bg-intro pointer-events-none fixed inset-0 z-40" />
            <div
              ref={label}
              className="pointer-events-none fixed left-1/2 top-1/2 z-[60] mt-[62px] -translate-x-1/2 font-serif text-[19px] italic tracking-wide text-[#dbeafe]"
            >
              BriefReady
            </div>
            <div
              ref={fly}
              className="pointer-events-none fixed left-1/2 top-1/2 z-[61]"
              style={{ width: LOGO, height: LOGO }}
            >
              <Logo size={LOGO} />
            </div>
          </>
        )}

        {/* ---------- dashboard (revealed through a circular clip-path) ---------- */}
        <div
          ref={dash}
          className="relative z-50"
          style={{ clipPath: "circle(0px at 0px 0px)" }}
        >
          <div className="mx-3 mt-3 min-h-[calc(100vh-12px)] rounded-t-[32px] bg-frame overflow-x-clip">
            <div className="mx-auto flex max-w-[1440px] gap-6 md:gap-10 px-6 pb-8 pt-5">
              <Sidebar
                active={activeNav}
                approvalsCount={approvalsCount}
                builder={builder}
                isCollapsed={isCollapsed}
                onToggle={toggleSidebar}
              />
              <div className="min-w-0 flex-1 pr-2">
                <Header
                  active={activeNav}
                  notifications={notifications}
                  builder={builder}
                />
                <main>{children}</main>
              </div>
            </div>
          </div>
        </div>
      </div>
    </RevealContext.Provider>
  );
}
