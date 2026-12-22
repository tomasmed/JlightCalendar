"use client";

import React from "react";
import { useActiveTheme } from "@/lib/theme";

type BulbColor = "crimson" | "emerald" | "gold" | "frost";

interface GarlandBulb {
  id: number;
  leftPct: number;
  topPct: number;
  color: BulbColor;
  delaySec: number;
  durationSec: number;
  tiltDeg: number;
}

interface SnowflakeParticle {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  isCrystal?: boolean;
}

const BULB_COLORS: BulbColor[] = ["crimson", "gold", "emerald", "frost"];

/**
 * Exact parabolic curve positions matching the 4 scalloped quadratic Bezier swags
 * in the SVG wire: viewBox="0 0 1000 32" with spans [0..250..500..750..1000],
 * anchor y=2, control y=20 => y(t) = 2 + 36 * t * (1 - t).
 */
const GARLAND_BULBS: GarlandBulb[] = (() => {
  const bulbs: GarlandBulb[] = [];
  const tStops = [0.1, 0.3, 0.5, 0.7, 0.9];
  let idx = 0;
  for (let swag = 0; swag < 4; swag++) {
    for (const t of tStops) {
      const x = swag * 250 + t * 250;
      const y = 2 + 36 * t * (1 - t);
      const tiltDeg = Math.round((0.5 - t) * 24);
      bulbs.push({
        id: idx,
        leftPct: Number((x / 10).toFixed(2)),
        topPct: Number(((y / 32) * 100).toFixed(2)),
        color: BULB_COLORS[idx % BULB_COLORS.length],
        delaySec: Number((((idx * 0.43) % 3.2)).toFixed(2)),
        durationSec: Number((2.2 + ((idx * 0.37) % 1.8)).toFixed(2)),
        tiltDeg,
      });
      idx++;
    }
  }
  return bulbs;
})();

const SNOWFLAKES: SnowflakeParticle[] = [
  { id: 0, leftPct: 4, sizePx: 5, durationSec: 12, delaySec: -2.1, driftPx: 26, opacity: 0.62 },
  { id: 1, leftPct: 9, sizePx: 3, durationSec: 16, delaySec: -8.4, driftPx: -18, opacity: 0.44 },
  { id: 2, leftPct: 14, sizePx: 11, durationSec: 18, delaySec: -4.6, driftPx: 32, opacity: 0.42, isCrystal: true },
  { id: 3, leftPct: 20, sizePx: 4, durationSec: 11, delaySec: -6.0, driftPx: -22, opacity: 0.58 },
  { id: 4, leftPct: 25, sizePx: 6, durationSec: 14, delaySec: -10.5, driftPx: 28, opacity: 0.52 },
  { id: 5, leftPct: 31, sizePx: 3, durationSec: 15, delaySec: -1.3, driftPx: -16, opacity: 0.38 },
  { id: 6, leftPct: 36, sizePx: 5, durationSec: 13, delaySec: -7.8, driftPx: 24, opacity: 0.56 },
  { id: 7, leftPct: 42, sizePx: 12, durationSec: 19, delaySec: -12.2, driftPx: -30, opacity: 0.36, isCrystal: true },
  { id: 8, leftPct: 47, sizePx: 4, durationSec: 10.5, delaySec: -3.5, driftPx: 18, opacity: 0.6 },
  { id: 9, leftPct: 53, sizePx: 6, durationSec: 14.5, delaySec: -9.1, driftPx: -26, opacity: 0.48 },
  { id: 10, leftPct: 58, sizePx: 3, durationSec: 17, delaySec: -5.2, driftPx: 14, opacity: 0.4 },
  { id: 11, leftPct: 63, sizePx: 5, durationSec: 12.5, delaySec: -11.4, driftPx: -24, opacity: 0.54 },
  { id: 12, leftPct: 68, sizePx: 10, durationSec: 17.5, delaySec: -6.7, driftPx: 28, opacity: 0.4, isCrystal: true },
  { id: 13, leftPct: 73, sizePx: 4, durationSec: 11.5, delaySec: -0.9, driftPx: -20, opacity: 0.58 },
  { id: 14, leftPct: 79, sizePx: 6, durationSec: 15.5, delaySec: -8.9, driftPx: 22, opacity: 0.5 },
  { id: 15, leftPct: 84, sizePx: 3, durationSec: 16.5, delaySec: -3.8, driftPx: -16, opacity: 0.42 },
  { id: 16, leftPct: 89, sizePx: 5, durationSec: 13.5, delaySec: -10.0, driftPx: 20, opacity: 0.56 },
  { id: 17, leftPct: 93, sizePx: 11, durationSec: 18.5, delaySec: -5.6, driftPx: -26, opacity: 0.38, isCrystal: true },
  { id: 18, leftPct: 97, sizePx: 4, durationSec: 12, delaySec: -7.2, driftPx: -18, opacity: 0.52 },
  { id: 19, leftPct: 50, sizePx: 5, durationSec: 15, delaySec: -13.6, driftPx: 20, opacity: 0.46 },
];

export function ChristmasSpiritOverlay() {
  const activeTheme = useActiveTheme();

  if (activeTheme !== "north-pole") {
    return null;
  }

  return (
    <div data-testid="christmas-spirit-overlay" aria-hidden="true" className="pointer-events-none">
      {/* Gentle CSS-only falling snowfall layer (below header dropdowns & modals) */}
      <div className="np-snow-layer fixed inset-0 overflow-hidden pointer-events-none z-[35]">
        {SNOWFLAKES.map((flake) => (
          <span
            key={flake.id}
            className={flake.isCrystal ? "np-snowflake np-snowflake-crystal" : "np-snowflake"}
            style={
              {
                left: `${flake.leftPct}%`,
                width: flake.isCrystal ? "auto" : `${flake.sizePx}px`,
                height: flake.isCrystal ? "auto" : `${flake.sizePx}px`,
                fontSize: flake.isCrystal ? `${flake.sizePx}px` : undefined,
                opacity: flake.opacity,
                animationDuration: `${flake.durationSec}s`,
                animationDelay: `${flake.delaySec}s`,
                "--np-drift-x": `${flake.driftPx}px`,
              } as React.CSSProperties
            }
          >
            {flake.isCrystal ? "❄" : null}
          </span>
        ))}

        {/* Subtle pine & holly corner sprigs on tablet/desktop kiosks */}
        <svg
          viewBox="0 0 110 80"
          className="hidden md:block fixed bottom-0 left-0 w-24 h-[70px] opacity-75 pointer-events-none"
          fill="none"
        >
          <path d="M-4 82 C16 62, 34 46, 56 38" stroke="#1F6F54" strokeWidth="4" strokeLinecap="round" />
          <path d="M6 82 C20 56, 26 32, 22 14" stroke="#165641" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M0 78 C28 68, 56 64, 84 68" stroke="#1B654C" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M18 62 C32 48, 42 50, 48 40 C38 42, 28 42, 18 62 Z" fill="#18845B" />
          <path d="M24 64 C40 60, 52 68, 64 58 C50 54, 38 52, 24 64 Z" fill="#10B981" fillOpacity="0.85" />
          <path d="M12 52 C14 36, 24 28, 22 16 C12 24, 6 36, 12 52 Z" fill="#18845B" />
          <circle cx="28" cy="60" r="5" fill="#E11D38" />
          <circle cx="26.5" cy="58.5" r="1.4" fill="#FFD166" fillOpacity="0.8" />
          <circle cx="36" cy="54" r="4.5" fill="#FF2E43" />
          <circle cx="34.5" cy="52.6" r="1.2" fill="#FFF7E8" fillOpacity="0.8" />
          <circle cx="21" cy="50" r="4.2" fill="#C8142E" />
        </svg>

        <svg
          viewBox="0 0 110 80"
          className="hidden md:block fixed bottom-0 right-0 w-24 h-[70px] opacity-75 pointer-events-none scale-x-[-1]"
          fill="none"
        >
          <path d="M-4 82 C16 62, 34 46, 56 38" stroke="#1F6F54" strokeWidth="4" strokeLinecap="round" />
          <path d="M6 82 C20 56, 26 32, 22 14" stroke="#165641" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M0 78 C28 68, 56 64, 84 68" stroke="#1B654C" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M18 62 C32 48, 42 50, 48 40 C38 42, 28 42, 18 62 Z" fill="#18845B" />
          <path d="M24 64 C40 60, 52 68, 64 58 C50 54, 38 52, 24 64 Z" fill="#10B981" fillOpacity="0.85" />
          <path d="M12 52 C14 36, 24 28, 22 16 C12 24, 6 36, 12 52 Z" fill="#18845B" />
          <circle cx="28" cy="60" r="5" fill="#E11D38" />
          <circle cx="26.5" cy="58.5" r="1.4" fill="#FFD166" fillOpacity="0.8" />
          <circle cx="36" cy="54" r="4.5" fill="#FF2E43" />
          <circle cx="34.5" cy="52.6" r="1.2" fill="#FFF7E8" fillOpacity="0.8" />
          <circle cx="21" cy="50" r="4.2" fill="#C8142E" />
        </svg>
      </div>

      {/* Festive fairy-light string garland tucked along the top edge */}
      <div
        data-testid="north-pole-garland"
        className="np-garland fixed top-0 left-0 right-0 h-5 sm:h-7 pointer-events-none z-[45] overflow-visible"
      >
        <svg
          viewBox="0 0 1000 32"
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          {/* Subtle evergreen pine swag backing */}
          <path
            d="M0,2 Q125,19 250,2 Q375,19 500,2 Q625,19 750,2 Q875,19 1000,2"
            fill="none"
            stroke="#1B5E47"
            strokeWidth="4.2"
            strokeOpacity="0.6"
            strokeLinecap="round"
          />
          {/* Crisp dark-pine festoon cable */}
          <path
            d="M0,2 Q125,20 250,2 Q375,20 500,2 Q625,20 750,2 Q875,20 1000,2"
            fill="none"
            stroke="#0F3B2D"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>

        {GARLAND_BULBS.map((bulb) => (
          <span
            key={bulb.id}
            className={`np-bulb np-bulb-${bulb.color}`}
            style={{
              left: `${bulb.leftPct}%`,
              top: `${bulb.topPct}%`,
              animationDelay: `${bulb.delaySec}s`,
              animationDuration: `${bulb.durationSec}s`,
              transform: `translate(-50%, 0) rotate(${bulb.tiltDeg}deg)`,
            }}
          >
            <span className="np-bulb-cap" />
            <span className="np-bulb-glass" />
          </span>
        ))}
      </div>
    </div>
  );
}
