// Shared by SVG artwork and settings swatches; Vite supplies content hashes.
export function textureUrl(id) {
  const version = __TEXTURE_VERSIONS__[id];
  return `${import.meta.env.BASE_URL}textures/${id}.jpg?v=${version}`;
}
