import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import packageConfig from '../package.json' with { type: 'json' };
import { PRESET_PALETTES } from '../src/data/palettes.js';
import { formatBlockName, getGridColumns, normalizeBlockId, parseBlockList, removeBlockFromList, suggestPalettes } from '../src/core/palette.js';

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const blockArtSource = readFileSync(new URL('../src/components/BlockArt.jsx', import.meta.url), 'utf8');
const styleSource = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

const fixture = [
  { id: 'stone' },
  { id: 'dirt' },
  { id: 'oak_planks' },
  { id: 'grass_block' },
];

test('block names normalize IDs, display names, namespaces, and state selectors', () => {
  assert.equal(normalizeBlockId('  Minecraft:Oak_Log[axis=y]  '), 'oak_log');
  assert.equal(normalizeBlockId('• Oak Planks'), 'oak_planks');
  assert.equal(normalizeBlockId('3. grass-block'), 'grass_block');
  assert.equal(normalizeBlockId('stone x 64'), 'stone');
  assert.equal(formatBlockName('deepslate_bricks'), 'Deepslate Bricks');
});

test('pasted names resolve in order, deduplicate, and report unknown or excluded blocks', () => {
  const result = parseBlockList([
    '• minecraft:stone',
    'oak planks',
    'STONE',
    'dirt[axis=y]',
    'oak_stairs',
    'smooth stone slab',
    'not_a_vanilla_block',
  ].join('\n'), fixture);

  assert.deepEqual(result.recognized.map((block) => block.id), ['stone', 'oak_planks', 'dirt']);
  assert.deepEqual(result.excluded, ['oak_stairs', 'smooth stone slab']);
  assert.deepEqual(result.unknown, ['not_a_vanilla_block']);
  assert.equal(result.duplicates, 1);
});

test('blank input and comment lines do not become unknown block names', () => {
  const result = parseBlockList('\n# sample list\n// another comment\n\n', fixture);
  assert.deepEqual(result.recognized, []);
  assert.deepEqual(result.unknown, []);
  assert.deepEqual(result.excluded, []);
});

test('removing a palette block preserves the other pasted entries', () => {
  assert.equal(removeBlockFromList('stone, minecraft:dirt\noak_planks\nunknown', 'dirt'), 'stone\noak_planks\nunknown');
});

test('grid width stays compact and never exceeds six columns', () => {
  assert.equal(getGridColumns(0), 0);
  assert.equal(getGridColumns(1), 1);
  assert.equal(getGridColumns(6), 3);
  assert.equal(getGridColumns(9), 3);
  assert.equal(getGridColumns(16), 4);
  assert.equal(getGridColumns(49), 6);
});

test('short prompts rank curated local palettes without an AI service', () => {
  const ideas = suggestPalettes('a mossy cabin tucked in the woods', PRESET_PALETTES, 3);
  assert.equal(ideas[0].id, 'mossy-cabin');
  assert.ok(ideas[0].score >= 2);
  assert.equal(suggestPalettes('   ', PRESET_PALETTES).length, 0);
  assert.equal(suggestPalettes('something totally untagged', PRESET_PALETTES)[0].id, 'field-notes');
});

test('vanilla catalog omits stair, slab, fence, and wall variants', () => {
  assert.equal(catalog.length, 958);
  assert.ok(catalog.every((block) => !/_(?:stairs?|slabs?|fences?|fence_gate|walls?)$/.test(block.id)));
});

test('every curated palette block exists in the vanilla catalog', () => {
  const catalogIds = new Set(catalog.map((block) => block.id));
  for (const palette of PRESET_PALETTES) {
    for (const id of palette.blocks) {
      assert.ok(catalogIds.has(id), `${palette.name} references missing block ${id}`);
    }
  }
});

test('every catalog face points to a bundled texture file', () => {
  for (const block of catalog) {
    for (const texture of [block.top, block.left, block.right]) {
      assert.ok(existsSync(resolve('public/textures', `${texture}.png`)), `${block.id} references missing texture ${texture}`);
    }
  }
});

test('flat block texture images provide both modern and legacy href attributes', () => {
  assert.match(blockArtSource, /href=\{source\}\s+xlinkHref=\{source\}/);
});

test('block art displays only the top texture as a flat preview', () => {
  assert.match(blockArtSource, /const texture = block\.top;/);
  assert.match(blockArtSource, /block-art--texture/);
  assert.doesNotMatch(blockArtSource, /block\.(?:left|right)/);
  assert.doesNotMatch(blockArtSource, /clipPath/);
});

test('the block library stays compact and uses three columns on mobile', () => {
  assert.match(styleSource, /\.library-results \{[^}]*repeat\(auto-fill, minmax\(118px/);
  assert.match(styleSource, /@media \(max-width: 620px\)[\s\S]*?\.library-results \{[^}]*repeat\(3, minmax/);
  assert.match(styleSource, /\.library-block \{[\s\S]*?aspect-ratio: 5 \/ 6/);
  assert.match(styleSource, /\.library-block__action \{[^}]*position: absolute/);
  assert.match(appSource, /library-block__art"><BlockArt block=\{block\} \/>/);
});

test('mobile search controls do not keep the desktop flex-basis as empty vertical space', () => {
  assert.match(styleSource, /@media \(max-width: 900px\)[\s\S]*?\.library-search \{[^}]*flex: 0 0 auto;/);
});

test('page and panel surfaces use a medium gray palette', () => {
  assert.match(styleSource, /--page: #85898b/);
  assert.match(styleSource, /--paper: #979b9c/);
});

test('the GitHub Pages build roots assets under the BlockPalette URL', () => {
  assert.match(packageConfig.scripts['build:pages'], /--base=\/Projects\/BlockPalette\//);
});

test('prompt editor is multiline and has no character limit', () => {
  const promptField = appSource.match(/<textarea\s+id="palette-prompt"[\s\S]*?\/>/)?.[0];
  assert.ok(promptField, 'expected the prompt control to be a textarea');
  assert.match(promptField, /rows="3"/);
  assert.doesNotMatch(promptField, /maxLength\s*=/);
});
