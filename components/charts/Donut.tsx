"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import CountUp from "@/components/ui/CountUp";

interface Seg {
  label: string;
  pct: number;
  color: string;
}

const R = 70;
const C = 2 * Math.PI * R;
const GAP = 7;

export default function Donut({
  segments,
  total,
  play,
  subtitle = "Total items",
}: {
  segments: Seg[];
  total: number;
  play: boolean;
  subtitle?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const nonZeroSegments = segments.filter((s) => s.pct > 0);

  useEffect(() => {
    if (!play || !ref.current || total === 0) return;
    const arcs = ref.current.querySelectorAll<SVGCircleElement>("[data-arc]");
    if (arcs.length === 0) return;

    const gap = nonZeroSegments.length > 1 ? GAP : 0;
    const tween = gsap.fromTo(
      arcs,
      { attr: { "stroke-dasharray": `0 ${C}` }, opacity: 0 },
      {
        attr: {
          "stroke-dasharray": (i: number) => {
            const seg = nonZeroSegments[i];
            const len = Math.max(0, (seg?.pct ?? 0) * C - gap);
            return `${len} ${C}`;
          },
        },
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
  }, [play, total, nonZeroSegments]);

  let acc = 0;
  return (
    <div className="relative mx-auto h-[190px] w-[190px]">
      <svg ref={ref} viewBox="0 0 190 190" className="h-full w-full -rotate-90">
        {total === 0 ? (
          <circle
            cx="95"
            cy="95"
            r={R}
            fill="none"
            stroke="#eceae6"
            strokeWidth={20}
          />
        ) : (
          nonZeroSegments.map((s, i) => {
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
                transform={`rotate(${rot + (nonZeroSegments.length > 1 ? 2 : 0)} 95 95)`}
                style={{ opacity: 0 }}
              />
            );
          })
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[22px] font-semibold tracking-tight">
          <CountUp to={total} start={play} delay={0.45} duration={1.4} />
        </div>
        <div className="text-[10px] text-muted">{subtitle}</div>
      </div>
    </div>
  );
}
