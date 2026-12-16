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
  const frontTexture = block.left;
  const imageFilter = `texture-tint-${block.id}-${instanceId}`;

  return (
    <svg
      className={`block-art block-art--texture ${className}`}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <defs><TintFilter id={imageFilter} texture={frontTexture} /></defs>
      <TextureImage
        texture={frontTexture}
        filterId={textureTint(frontTexture) ? imageFilter : undefined}
        x="4"
        y="4"
        width="56"
        height="56"
      />
    </svg>
  );
}
