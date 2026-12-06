"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import CountUp from "@/components/ui/CountUp";

interface Seg { label: string; pct: number; color: string }
const R = 70;
const C = 2 * Math.PI * R;
const GAP = 7;

export default function Donut({ segments, total, play }: { segments: Seg[]; total: number; play: boolean }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!play || !ref.current) return;
    const arcs = ref.current.querySelectorAll<SVGCircleElement>("[data-arc]");
    const tween = gsap.fromTo(
      arcs,
      { attr: { "stroke-dasharray": `0 ${C}` }, opacity: 0 },
      {
        attr: { "stroke-dasharray": (i: number) => `${segments[i].pct * C - GAP} ${C}` },
        opacity: 1,
        duration: 1.1,
        ease: "power3.out",
        stagger: 0.14,
        delay: 0.35,
      }
    );
    return () => {
      tween.kill();
    };
  }, [play, segments]);

  let acc = 0;
  return (
    <div className="relative mx-auto h-[190px] w-[190px]">
      <svg ref={ref} viewBox="0 0 190 190" className="h-full w-full -rotate-90">
        {segments.map((s, i) => {
          const rot = acc * 360;
          acc += s.pct;
          return (
            <circle
              key={s.label}
              data-arc
              cx="95"
              cy="95"
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth={i === 0 ? 24 : 20}
              strokeLinecap="round"
              strokeDasharray={`0 ${C}`}
              transform={`rotate(${rot + 2} 95 95)`}
              style={{ opacity: 0 }}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[19px] font-semibold tracking-tight">
          <CountUp to={total} start={play} prefix="$ " delay={0.45} duration={1.6} />
        </div>
        <div className="text-[10px] text-muted">Last 30 days</div>
      </div>
    </div>
  );
}
