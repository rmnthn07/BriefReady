// Card = 540x536 with 84px chamfers on TL + BR. Shards fill the notches (72px, 12px gap).
export const W = 540,
  H = 536,
  C = 84,
  G = 72;

type P = [number, number];

/** Polygon with per-vertex rounded corners -> SVG path (usable in CSS clip-path: path()). */
export function roundedPolygon(pts: P[], radii: number[]) {
  const n = pts.length;
  let d = "";
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + n) % n],
      b = pts[(i + 1) % n],
      r = radii[i];
    const off = (q: P) => {
      const dx = q[0] - p[0],
        dy = q[1] - p[1],
        l = Math.hypot(dx, dy),
        k = Math.min(r, l / 2) / l;
      return [p[0] + dx * k, p[1] + dy * k];
    };
    const s = off(a),
      e = off(b);
    d += `${i ? "L" : "M"}${s[0]} ${s[1]}Q${p[0]} ${p[1]} ${e[0]} ${e[1]}`;
  });
  return d + "Z";
}

export const cardPath = roundedPolygon(
  [
    [C, 0],
    [W, 0],
    [W, H - C],
    [W - C, H],
    [0, H],
    [0, C],
  ],
  [8, 24, 8, 8, 24, 8]
);

export const shardPath = roundedPolygon(
  [
    [0, 0],
    [G, 0],
    [0, G],
  ],
  [22, 6, 6]
);
