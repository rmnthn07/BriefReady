import { forwardRef } from "react";

const RAYS = Array.from({ length: 24 }, (_, i) => ({
  angle: (i * 360) / 24,
  r1: 9,
  r2: i % 2 === 0 ? 30 : 24,
  w: i % 2 === 0 ? 2.2 : 1.8,
}));

/**
 * Sunburst mark: 24 rays + inner ring.
 * Each ray carries `data-ray` and `data-y2` (final length) so GSAP can
 * "bloom" them outward by animating the `y2` attribute.
 */
const Logo = forwardRef<SVGSVGElement, { size?: number; className?: string }>(function Logo(
  { size = 44, className },
  ref
) {
  return (
    <svg ref={ref} width={size} height={size} viewBox="0 0 64 64" className={className} fill="none" aria-label="Haven Estates">
      {RAYS.map((r, i) => (
        <line
          key={i}
          data-ray
          data-y1={32 - r.r1}
          data-y2={32 - r.r2}
          x1={32}
          y1={32 - r.r1}
          x2={32}
          y2={32 - r.r2}
          stroke="currentColor"
          strokeWidth={r.w}
          strokeLinecap="round"
          transform={`rotate(${r.angle} 32 32)`}
        />
      ))}
      <circle data-ring cx="32" cy="32" r="5.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
});

export default Logo;
