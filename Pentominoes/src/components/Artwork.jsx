import React, { useId } from 'react';
import { PIECES, pointsFor } from '../core/puzzle.js';
import { pieceAppearance } from '../core/themes.js';
import { textureUrl } from './textureUrl.js';
import { textureTransform, TEXTURE_BOARD } from '../core/pieceTexture.js';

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

export function Blocks({ letter, points = pointsFor(letter), unit = 8, gridLines = true, theme = 'rainbow', wood = 'oak', textureOrientation }) {
  const { color, ink, outline = ink, texture, wood: isWood, photo, textureOpacity } = pieceAppearance(letter, theme, wood);
  const patternId = `piece-pattern-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const clipId = `${patternId}-clip`;
  const edgeStyle = ['sea-glass', 'stained-glass', 'arcade'].includes(theme);
  const textureWidth = TEXTURE_BOARD.width * unit, textureHeight = TEXTURE_BOARD.height * unit;
  const textureMatrix = texture ? `matrix(${textureTransform(letter, points, textureOrientation, unit).join(' ')})` : undefined;
  const seen = new Set(points.map(([x, y]) => `${x},${y}`));
  let outer = '';
  for (const [x, y] of points) {
    const X = x * unit,
      Y = y * unit,
      u = unit;
    if (!seen.has(`${x},${y - 1}`)) outer += `M${X},${Y}h${u}`;
    if (!seen.has(`${x + 1},${y}`)) outer += `M${X + u},${Y}v${u}`;
    if (!seen.has(`${x},${y + 1}`)) outer += `M${X + u},${Y + u}h${-u}`;
    if (!seen.has(`${x - 1},${y}`)) outer += `M${X},${Y + u}v${-u}`;
  }
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {edgeStyle && <defs><clipPath id={clipId}>{points.map(([x, y]) => <rect key={`${x},${y}`} x={x * unit} y={y * unit} width={unit} height={unit} />)}</clipPath></defs>}
      {texture && <defs><pattern id={patternId} width={textureWidth} height={textureHeight} patternUnits="userSpaceOnUse" patternTransform={textureMatrix}>
        <rect width={textureWidth} height={textureHeight} fill={color} />
        <image href={textureUrl(texture)} width={textureWidth} height={textureHeight} preserveAspectRatio="none" opacity={isWood || photo ? 1 : textureOpacity} />
      </pattern></defs>}
      {points.map(([x, y]) => (
        <rect
          key={`${x},${y}`}
          x={x * unit}
          y={y * unit}
          width={unit}
          height={unit}
          fill={texture ? `url(#${patternId})` : color}
          stroke={theme === 'arcade' ? '#071523' : gridLines ? outline : 'none'}
          strokeOpacity={theme === 'arcade' ? '.72' : '.34'}
          strokeWidth=".55"
        />
      ))}
      {theme === 'sea-glass' && <g clipPath={`url(#${clipId})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path className="sea-glass-edge" d={outer} stroke="#102c37" strokeOpacity=".45" strokeWidth={unit * .42} />
        <path d={outer} stroke="#e9ffff" strokeOpacity=".64" strokeWidth={unit * .18} />
      </g>}
      {theme === 'stained-glass' && <g clipPath={`url(#${clipId})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path className="copper-edge" d={outer} stroke="#6f3e25" strokeWidth={unit * .46} />
        <path d={outer} stroke="#d5a16c" strokeOpacity=".85" strokeWidth={unit * .20} />
      </g>}
      {theme === 'arcade' && <g clipPath={`url(#${clipId})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path className="arcade-edge" d={outer} stroke={color} strokeWidth={unit * .48} strokeOpacity=".72" />
        <path d={outer} stroke="#c6ffff" strokeWidth={unit * .14} strokeOpacity=".85" />
        {points.map(([x,y]) => <rect key={`${x},${y}`} x={(x + .12) * unit} y={(y + .12) * unit} width={unit * .76} height={unit * .76} stroke={color} strokeOpacity=".6" strokeWidth={unit * .075} />)}
      </g>}
      <path
        className="piece-outline"
        d={outer}
        fill="none"
        stroke={outline}
        strokeOpacity="1"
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
