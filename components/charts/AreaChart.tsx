"use client";
import { useEffect, useRef } from "react";
import gsap from "gsap";

const W = 760;
const H = 250;
const PAD = { l: 40, r: 16, t: 14, b: 28 };

function toPath(vals: number[], max: number) {
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  if (vals.length === 0) {
    return { d: `M${PAD.l},${PAD.t + ih}`, last: [PAD.l, PAD.t + ih], first: [PAD.l, PAD.t + ih] };
  }
  const pts = vals.map((v, i) => [
    PAD.l + (vals.length > 1 ? (i / (vals.length - 1)) * iw : iw / 2),
    PAD.t + ih - (v / max) * ih,
  ]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return { d, last: pts[pts.length - 1], first: pts[0] };
}

export default function AreaChart({
  a,
  b,
  labels,
  play,
}: {
  a: number[];
  b: number[];
  labels: string[];
  play: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const rawMax = Math.max(0, ...a, ...b);
  const step = rawMax <= 4 ? 1 : Math.ceil(rawMax / 4);
  const max = step * 4;

  const A = toPath(a, max);
  const B = toPath(b, max);
  const area = `${A.d} L${A.last[0]},${H - PAD.b} L${A.first[0]},${H - PAD.b} Z`;

  useEffect(() => {
    if (!play || !ref.current) return;
    const el = ref.current;
    const lines = el.querySelectorAll<SVGPathElement>("[data-line]");
    const ctx = gsap.context(() => {
      lines.forEach((p, i) => {
        const len = p.getTotalLength();
        gsap.fromTo(
          p,
          { strokeDasharray: len, strokeDashoffset: len },
          {
            strokeDashoffset: 0,
            duration: 1.4,
            delay: 0.15 + i * 0.15,
            ease: "power3.inOut",
          }
        );
      });
      gsap.fromTo(
        "[data-area]",
        { opacity: 0 },
        { opacity: 1, duration: 1, delay: 0.7, ease: "power2.out" }
      );
      gsap.fromTo(
        "[data-dot]",
        { scale: 0, transformOrigin: "50% 50%" },
        { scale: 1, duration: 0.45, delay: 1.4, ease: "back.out(2)" }
      );
      gsap.fromTo(
        "[data-tick]",
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: 0.45, stagger: 0.03, ease: "power2.out" }
      );
    }, el);
    return () => ctx.revert();
  }, [play, a, b, labels]);

  const ih = H - PAD.t - PAD.b;
  const labelStep = labels.length > 12 ? 2 : 1;

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
      <defs>
        <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7db3db" stopOpacity=".55" />
          <stop offset="1" stopColor="#7db3db" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((i) => {
        const y = PAD.t + (i / 4) * ih;
        return (
          <g key={i} data-tick>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y}
              y2={y}
              stroke="#eceae6"
            />
            <text
              x={PAD.l - 10}
              y={y + 4}
              textAnchor="end"
              fontSize="11"
              fill="#8a8a85"
            >
              {max - i * step}
            </text>
          </g>
        );
      })}
      <path data-area d={area} fill="url(#areaFill)" />
      <path
        data-line
        d={B.d}
        fill="none"
        stroke="#b1add8"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        data-line
        d={A.d}
        fill="none"
        stroke="#24527a"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle
        data-dot
        cx={A.last[0]}
        cy={A.last[1]}
        r="5.5"
        fill="#fff"
        stroke="#24527a"
        strokeWidth="3"
      />
      {labels.map((m, i) =>
        i % labelStep === 0 || i === labels.length - 1 ? (
          <text
            key={`${m}-${i}`}
            data-tick
            x={
              PAD.l +
              (labels.length > 1
                ? (i / (labels.length - 1)) * (W - PAD.l - PAD.r)
                : (W - PAD.l - PAD.r) / 2)
            }
            y={H - 6}
            textAnchor="middle"
            fontSize="11"
            fill="#8a8a85"
          >
            {m}
          </text>
        ) : null
      )}
    </svg>
  );
}
