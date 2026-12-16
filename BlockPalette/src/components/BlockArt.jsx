import { useId } from 'react';

const BASE = import.meta.env.BASE_URL;
const TEMPERATE_TINT = '#91bd59';
const FOLIAGE_TINT = '#77ab2f';
const EVERGREEN_TINT = '#619961';
const BIRCH_TINT = '#80a755';
const PALE_GARDEN_TINT = '#92958a';
const PRECOLORED_FOLIAGE = new Set(['azalea_leaves', 'cherry_leaves', 'flowering_azalea_leaves']);

function textureUrl(texture) {
  return `${BASE}textures/${texture}.png`;
}

function textureTint(texture = '') {
  if (texture === 'spruce_leaves') return EVERGREEN_TINT;
  if (texture === 'birch_leaves') return BIRCH_TINT;
  if (texture === 'pale_oak_leaves') return PALE_GARDEN_TINT;
  if (texture === 'grass_block_top' || /^(?:grass|short_grass|tall_grass(?:_(?:top|bottom))?|fern|large_fern(?:_(?:top|bottom))?)$/.test(texture)) {
    return TEMPERATE_TINT;
  }
  if ((texture.endsWith('_leaves') && !PRECOLORED_FOLIAGE.has(texture)) || texture === 'vine') {
    return FOLIAGE_TINT;
  }
  return null;
}

function colorMatrix(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map((channel) => (parseInt(channel, 16) / 255).toFixed(5));
  return `${channels[0]} 0 0 0 0 0 ${channels[1]} 0 0 0 0 0 ${channels[2]} 0 0 0 0 0 1 0`;
}

function TintFilter({ id, texture }) {
  const tint = textureTint(texture);
  if (!tint) return null;
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values={colorMatrix(tint)} />
    </filter>
  );
}

function TextureImage({ texture, filterId, ...props }) {
  const source = textureUrl(texture);
  return (
    <image
      href={source}
      xlinkHref={source}
      x="0"
      y="0"
      width="16"
      height="16"
      preserveAspectRatio="none"
      imageRendering="pixelated"
      filter={filterId ? `url(#${filterId})` : undefined}
      {...props}
    />
  );
}

export default function BlockArt({ block, className = '' }) {
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  if (block.kind !== 'cube') {
    const imageSource = textureUrl(block.top);
    const imageFilter = `tile-tint-${block.id}-${instanceId}`;
    return (
      <svg className={`block-art block-art--tile ${className}`} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs><TintFilter id={imageFilter} texture={block.top} /></defs>
        <rect x="3" y="3" width="58" height="58" rx="7" fill="#eef0e8" />
        <image
          href={imageSource}
          xlinkHref={imageSource}
          x="7"
          y="7"
          width="50"
          height="50"
          preserveAspectRatio="none"
          imageRendering="pixelated"
          filter={textureTint(block.top) ? `url(#${imageFilter})` : undefined}
        />
        <rect x="3.5" y="3.5" width="57" height="57" rx="7" fill="none" stroke="#314433" strokeOpacity=".1" />
      </svg>
    );
  }

  const id = `${block.id}-${instanceId}`;
  const topClip = `face-top-${id}`;
  const leftClip = `face-left-${id}`;
  const rightClip = `face-right-${id}`;
  const leftFilter = textureTint(block.left) ? `tint-left-${id}` : undefined;
  const rightFilter = textureTint(block.right) ? `tint-right-${id}` : undefined;
  const topFilter = textureTint(block.top) ? `tint-top-${id}` : undefined;

  return (
    <svg
      className={`block-art block-art--cube ${className}`}
      viewBox="0 0 72 72"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={topClip} clipPathUnits="userSpaceOnUse">
          <polygon points="14,23 36,12 58,23 36,34" />
        </clipPath>
        <clipPath id={leftClip} clipPathUnits="userSpaceOnUse">
          <polygon points="14,23 36,34 36,58 14,47" />
        </clipPath>
        <clipPath id={rightClip} clipPathUnits="userSpaceOnUse">
          <polygon points="36,34 58,23 58,47 36,58" />
        </clipPath>
        <TintFilter id={`tint-left-${id}`} texture={block.left} />
        <TintFilter id={`tint-right-${id}`} texture={block.right} />
        <TintFilter id={`tint-top-${id}`} texture={block.top} />
      </defs>
      <ellipse cx="36" cy="57" rx="24" ry="6" fill="#253c31" opacity="0.09" />
      <TextureImage
        texture={block.left}
        filterId={leftFilter}
        transform="matrix(1.375 0.6875 0 1.5 14 23)"
        clipPath={`url(#${leftClip})`}
      />
      <TextureImage
        texture={block.right}
        filterId={rightFilter}
        transform="matrix(1.375 -0.6875 0 1.5 36 34)"
        clipPath={`url(#${rightClip})`}
      />
      <TextureImage
        texture={block.top}
        filterId={topFilter}
        transform="matrix(1.375 -0.6875 1.375 0.6875 14 23)"
        clipPath={`url(#${topClip})`}
      />
      <path d="M14 23 36 12 58 23 58 47 36 58 14 47Z" fill="none" stroke="#17291f" strokeOpacity=".17" strokeWidth=".8" />
      <path d="M14 23 36 34 58 23M36 34v24" fill="none" stroke="#17291f" strokeOpacity=".16" strokeWidth=".7" />
    </svg>
  );
}
