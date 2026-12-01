import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Public assets keep their filenames; content fingerprints prevent browsers
// from reusing an earlier texture after a new release.
const texturesDir = fileURLToPath(new URL('./public/textures/', import.meta.url));
const textureVersions = Object.fromEntries(readdirSync(texturesDir).filter((name) => name.endsWith('.jpg')).map((name) => [
  name.slice(0, -4), createHash('sha256').update(readFileSync(join(texturesDir, name))).digest('hex').slice(0, 16),
]));

export default defineConfig({
  // Keep bundles, fonts and the scanner worker relative to the project site.
  base: './',
  plugins: [react()],
  define: { __TEXTURE_VERSIONS__: JSON.stringify(textureVersions) },
  server: { host: '0.0.0.0', allowedHosts: ['.e2b.app'] },
  preview: { host: '0.0.0.0', allowedHosts: ['.e2b.app'] },
});
