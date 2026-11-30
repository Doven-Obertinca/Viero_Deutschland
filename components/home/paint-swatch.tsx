/** A code-drawn paint sample; color comes from the catalogue's color option. */
export function PaintSwatch({
  id,
  colour,
  name,
}: {
  id: string;
  colour: string;
  name: string;
}) {
  const key = `paint-${id}`;
  const stroke =
    "M62 103 L67 99 74 104 82 100 91 104 104 101 118 105 131 100 145 104 160 100 175 105 178 139 176 176 179 211 176 245 178 281 173 302 170 290 167 310 163 300 158 314 151 306 144 316 137 308 128 318 120 309 111 316 103 306 94 314 87 303 80 310 76 296 70 305 65 285 63 248 65 210 61 178 64 140 Z";
  return (
    <svg
      viewBox="0 0 240 330"
      role="img"
      aria-label={`Offene Farbdose und Pinselstrich in ${name}, digitale Farbannäherung`}
    >
      <defs>
        <linearGradient id={`${key}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#faf9f4" />
          <stop offset=".17" stopColor="#8c8a82" />
          <stop offset=".3" stopColor="#eeece5" />
          <stop offset=".49" stopColor="#6a6962" />
          <stop offset=".65" stopColor="#f4f1e9" />
          <stop offset=".83" stopColor="#8e8b82" />
          <stop offset="1" stopColor="#dedbd2" />
        </linearGradient>
        <radialGradient id={`${key}-shade`} cx="38%" cy="28%" r="75%">
          <stop stopColor="white" stopOpacity=".15" />
          <stop offset=".7" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="#22221c" stopOpacity=".22" />
        </radialGradient>
        <filter
          id={`${key}-shadow`}
          x="-30%"
          y="-30%"
          width="170%"
          height="180%"
        >
          <feDropShadow
            dx="3"
            dy="9"
            stdDeviation="7"
            floodColor="#302b21"
            floodOpacity=".23"
          />
        </filter>
        <clipPath id={`${key}-stroke`}>
          <path d={stroke} />
        </clipPath>
      </defs>
      <path d={stroke} fill={colour} />
      <g clipPath={`url(#${key}-stroke)`}>
        {Array.from({ length: 65 }, (_, index) => (
          <path
            key={index}
            d={`M${62 + index * 1.8} 106 q${(index % 3) - 1} 90 ${(index % 5) - 2} 210`}
            fill="none"
            stroke={index % 3 === 0 ? "#fff" : "#463e30"}
            strokeWidth={index % 4 === 0 ? ".9" : ".35"}
            opacity={index % 3 === 0 ? ".17" : ".09"}
          />
        ))}
      </g>
      <g filter={`url(#${key}-shadow)`}>
        <ellipse cx="120" cy="81" rx="79" ry="72" fill="#6e6a60" />
        <ellipse cx="120" cy="77" rx="79" ry="72" fill={`url(#${key}-metal)`} />
        <ellipse
          cx="120"
          cy="77"
          rx="74"
          ry="67"
          fill="none"
          stroke="#f4f1e8"
          strokeWidth="1.5"
        />
        <ellipse
          cx="120"
          cy="77"
          rx="70"
          ry="63"
          fill="none"
          stroke="#5e5b53"
          strokeWidth="2"
        />
        <ellipse
          cx="120"
          cy="77"
          rx="66"
          ry="59"
          fill={colour}
          stroke="#979185"
          strokeWidth="2"
        />
        <ellipse cx="120" cy="77" rx="66" ry="59" fill={`url(#${key}-shade)`} />
        <path
          d="M57 83 C54 37 85 14 120 14"
          stroke="#fff"
          strokeOpacity=".7"
          strokeWidth="1.4"
          fill="none"
        />
        <path
          d="M160 130 Q178 121 183 103"
          stroke={colour}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
