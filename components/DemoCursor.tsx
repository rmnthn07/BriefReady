"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import type { NavId } from "@/lib/data";

/**
 * Fake cursor that replays the click-through from the reference clip:
 * Overview → Listings → Properties → Analytics. Stops on any real user input.
 */
const STEPS: { at: number; id: NavId }[] = [
  { at: 2.0, id: "listings" },
  { at: 4.2, id: "properties" },
  { at: 6.2, id: "analytics" },
];

export default function DemoCursor({ run, go }: { run: boolean; go: (id: NavId) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!run || !ref.current) return;
    const el = ref.current;
    const target = (id: string) => {
      const b = document.querySelector<HTMLElement>(`[data-nav="${id}"]`)!.getBoundingClientRect();
      return { x: b.left + b.width / 2 + 4, y: b.top + b.height / 2 + 6 };
    };

    gsap.set(el, { x: window.innerWidth * 0.32, y: window.innerHeight * 0.3, opacity: 0 });
    const tl = gsap.timeline();
    tl.to(el, { opacity: 1, duration: 0.4 }, 0.3);

    STEPS.forEach((s) => {
      tl.to(el, { x: () => target(s.id).x, y: () => target(s.id).y, duration: 0.8, ease: "power2.inOut" }, s.at - 0.8);
      tl.to(el, { scale: 0.82, duration: 0.09, yoyo: true, repeat: 1, ease: "power1.inOut" }, s.at);
      tl.call(() => go(s.id), [], s.at + 0.05);
    });
    tl.to(el, { opacity: 0, duration: 0.5 }, STEPS[STEPS.length - 1].at + 1.6);

    const stop = () => {
      tl.kill();
      gsap.to(el, { opacity: 0, duration: 0.2 });
    };
    window.addEventListener("pointerdown", stop, { once: true });
    window.addEventListener("keydown", stop, { once: true });
    return () => {
      tl.kill();
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  return (
    <div ref={ref} className="pointer-events-none fixed left-0 top-0 z-[70] opacity-0">
      <svg width="18" height="22" viewBox="0 0 18 22" fill="none">
        <path d="M2 1.5v16l4.2-3.9 2.7 6.2 2.6-1.1-2.7-6.1H15L2 1.5z" fill="#111" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
