import React, { useId } from 'react';
import { PIECES, pointsFor } from '../core/puzzle.js';
import { pieceAppearance } from '../core/themes.js';

const markUrl = `${import.meta.env.BASE_URL}brand/mark.svg`;

export function BrandMark({ size = 38 }) {
  return (
    <img
      className="brand-mark"
      src={markUrl}
      alt=""
      width={Math.round((size * 2) / 3)}
      height={size}
    />
  );
}

export function Blocks({ letter, points = pointsFor(letter), unit = 8, gridLines = true, theme = 'rainbow', wood = 'oak' }) {
  const { color, ink, outline = ink, texture, wood: beveled } = pieceAppearance(letter, theme, wood);
  const patternId = `piece-pattern-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const seen = new Set(points.map(([x, y]) => `${x},${y}`));
  let outer = '', lightEdge = '', darkEdge = '';
  for (const [x, y] of points) {
    const X = x * unit,
      Y = y * unit,
      u = unit;
    if (!seen.has(`${x},${y - 1}`)) { const path = `M${X},${Y}h${u}`; outer += path; lightEdge += path; }
    if (!seen.has(`${x + 1},${y}`)) { const path = `M${X + u},${Y}v${u}`; outer += path; darkEdge += path; }
    if (!seen.has(`${x},${y + 1}`)) { const path = `M${X + u},${Y + u}h${-u}`; outer += path; darkEdge += path; }
    if (!seen.has(`${x - 1},${y}`)) { const path = `M${X},${Y + u}v${-u}`; outer += path; lightEdge += path; }
  }
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {texture && <defs><pattern id={patternId} width={unit * 5} height={unit * 5} patternUnits="userSpaceOnUse">
        <rect width={unit * 5} height={unit * 5} fill={color} />
        <image href={`${import.meta.env.BASE_URL}textures/${texture}.jpg`} width={unit * 5} height={unit * 5} preserveAspectRatio="xMidYMid slice" opacity={beveled ? 1 : 0.36} />
      </pattern></defs>}
      {points.map(([x, y]) => (
        <rect
          key={`${x},${y}`}
          x={x * unit}
          y={y * unit}
          width={unit}
          height={unit}
          fill={texture ? `url(#${patternId})` : color}
          stroke={gridLines ? outline : 'none'}
          strokeOpacity=".34"
          strokeWidth=".55"
        />
      ))}
      {beveled && <><path d={lightEdge} fill="none" stroke="#fff0c9" strokeOpacity=".8" strokeWidth="1.1" />
        <path d={darkEdge} fill="none" stroke="#130c08" strokeOpacity=".85" strokeWidth="1.1" /></>}
      <path
        className="piece-outline"
        d={outer}
        fill="none"
        stroke={outline}
        strokeOpacity=".68"
        strokeWidth=".8"
      />
    </g>
  );
}
export function PieceIcon({ letter, size = 34 }) {
  const shape = PIECES[letter].shape,
    w = shape[0].length * 8,
    h = shape.length * 8;
  return (
    <svg width={size} height={size} viewBox="0 0 44 38" className="piece-icon" aria-hidden="true">
      <g transform={`translate(${(44 - w) / 2} ${(38 - h) / 2})`}>
        <Blocks letter={letter} unit={8} />
      </g>
    </svg>
  );
}
// An enlarged proof of the very same mark used in the header, footer and icons.
export function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="figure-caption">
        <b>FIG. P</b>
        <span>Nine-piece mark</span>
      </div>
      <svg className="mark-study" viewBox="0 0 124 106" fill="none">
        <defs>
          <pattern id="study-dots" width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="4" cy="4" r=".8" fill="var(--line-strong)" />
          </pattern>
        </defs>
        <rect x="1" y="1" width="122" height="104" rx="3" fill="url(#study-dots)" />
        <path d="M2 11V2h9m102 0h9v9m0 84v9h-9m-102 0H2v-9" stroke="var(--line-strong)" />
        <image href={markUrl} x="34" y="11" width="56" height="84" />
      </svg>
    </div>
  );
}
