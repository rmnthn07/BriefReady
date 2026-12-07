import type { Kind } from "@/lib/data";

/** Flat, pastel building illustrations used on listing cards. */
export default function PropertyArt({ kind, bg }: { kind: Kind; bg: [string, string] }) {
  const id = `g-${kind}-${bg[0].slice(1)}`;
  const win = (x: number, y: number, w = 6, h = 7, fill = "#fff") => (
    <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="1" fill={fill} opacity=".9" />
  );
  const tree = (x: number, s = 1) => (
    <g key={x} transform={`translate(${x} 104) scale(${s})`}>
      <rect x="-1.5" y="-8" width="3" height="10" fill="#8c6b4f" />
      <circle cx="0" cy="-14" r="9" fill="#6fae7e" />
      <circle cx="-5" cy="-10" r="6" fill="#86c093" />
    </g>
  );

  return (
    <svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={bg[0]} />
          <stop offset="1" stopColor={bg[1]} />
        </linearGradient>
      </defs>
      <rect width="200" height="120" fill={`url(#${id})`} />
      <circle cx="165" cy="26" r="9" fill="#fff" opacity=".55" />
      <rect y="104" width="200" height="16" fill="#a7cdb0" opacity=".55" />

      {kind === "tower" && (
        <g>
          <rect x="66" y="18" width="68" height="86" rx="2" fill="#aebfd6" />
          <rect x="62" y="14" width="76" height="8" rx="2" fill="#44546e" />
          {Array.from({ length: 6 }).map((_, r) =>
            Array.from({ length: 5 }).map((_, c) => win(72 + c * 12, 28 + r * 12, 7, 7, r === 5 && c === 2 ? "#44546e" : "#e9f0f8"))
          )}
          <rect x="94" y="88" width="12" height="16" fill="#44546e" />
          {tree(52, 0.9)}
          {tree(150, 1)}
        </g>
      )}

      {kind === "house" && (
        <g>
          <rect x="58" y="52" width="84" height="52" fill="#ead9bd" />
          <polygon points="50,54 100,22 150,54" fill="#3f3d6e" />
          <rect x="120" y="26" width="9" height="16" fill="#2f2f56" />
          <rect x="92" y="76" width="16" height="28" fill="#b4623e" />
          {win(68, 66, 12, 12, "#cfe0ee")}
          {win(120, 66, 12, 12, "#cfe0ee")}
          <circle cx="100" cy="46" r="5" fill="#f4ead6" />
          {tree(36, 1)}
          {tree(164, 0.9)}
        </g>
      )}

      {kind === "factory" && (
        <g>
          <rect x="42" y="52" width="116" height="52" fill="#f2efe9" />
          {[0, 1, 2, 3, 4].map((i) => (
            <polygon key={i} points={`${44 + i * 23},52 ${44 + i * 23},36 ${64 + i * 23},52`} fill="#24527a" />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${54 + i * 26} 104 v-18 a9 9 0 0 1 18 0 v18z`} fill="#c9d6d0" />
          ))}
          {tree(26, 0.9)}
          {tree(176, 0.9)}
        </g>
      )}

      {kind === "modern" && (
        <g>
          <rect x="34" y="56" width="132" height="48" fill="#f4f1ea" />
          <rect x="30" y="50" width="140" height="9" rx="2" fill="#2a2a2a" />
          <rect x="44" y="66" width="76" height="26" fill="#a9c6dc" />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={62 + i * 25} y="66" width="1.5" height="26" fill="#fff" />
          ))}
          <rect x="132" y="66" width="22" height="38" fill="#3a3a3a" />
          <rect x="164" y="40" width="3" height="64" fill="#8c6b4f" />
          <circle cx="165" cy="38" r="12" fill="#6fae7e" />
          {tree(20, 0.9)}
        </g>
      )}

      {kind === "town" && (
        <g>
          {[
            { x: 40, c: "#d8a99a", r: "#8a4a3a" },
            { x: 80, c: "#e9dcc2", r: "#4a4a6e" },
            { x: 120, c: "#c9d6c4", r: "#4a6a54" },
          ].map((h, i) => (
            <g key={i}>
              <rect x={h.x} y="48" width="36" height="56" fill={h.c} />
              <polygon points={`${h.x - 3},50 ${h.x + 18},28 ${h.x + 39},50`} fill={h.r} />
              {win(h.x + 6, 58, 8, 9)}
              {win(h.x + 22, 58, 8, 9)}
              <rect x={h.x + 13} y="82" width="10" height="22" fill="#6a4a3a" />
            </g>
          ))}
          {tree(24, 0.8)}
          {tree(172, 0.9)}
        </g>
      )}
    </svg>
  );
}
