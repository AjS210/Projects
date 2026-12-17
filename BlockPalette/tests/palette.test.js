import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import packageConfig from '../package.json' with { type: 'json' };
import { PRESET_PALETTES } from '../src/data/palettes.js';
import { formatBlockName, getGridColumns, normalizeBlockId, parseBlockList, parsePromptExclusions, removeBlockFromList, suggestPalettes } from '../src/core/palette.js';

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
  assert.equal(getGridColumns(20), 5);
  assert.equal(getGridColumns(49), 6);
});

test('prompt exclusion directives normalize block names and are removed from theme matching text', () => {
  const parsed = parsePromptExclusions('Mossy cabin beside a lake\nEXCLUDE Minecraft:Oak Planks and mossy stone bricks from the palette');
  assert.equal(parsed.prompt, 'Mossy cabin beside a lake');
  assert.deepEqual(parsed.excludedBlockIds, ['oak_planks', 'mossy_stone_bricks']);
});

test('prompt suggestions apply exclusions to direct themes and related blends', () => {
  const ideas = suggestPalettes('mossy cabin\nExclude Oak Planks and mossy stone bricks from palette', PRESET_PALETTES, 3);
  assert.equal(ideas.length, 3);
  assert.ok(ideas.every((idea) => !idea.blocks.includes('oak_planks')));
  assert.ok(ideas.every((idea) => !idea.blocks.includes('mossy_stone_bricks')));

  const genericBlockSuffix = suggestPalettes('deep slate mine\nExclude Stone Block from palette', PRESET_PALETTES, 3);
  assert.equal(genericBlockSuffix.length, 3);
  assert.ok(genericBlockSuffix.every((idea) => !idea.blocks.includes('stone')));

  const directMatches = suggestPalettes('orange\nExclude orange terracotta from palette', PRESET_PALETTES, 3);
  assert.equal(directMatches.length, 3);
  assert.ok(directMatches.every((idea) => !idea.blocks.includes('orange_terracotta')));
});

test('prompt suggestions return three relevant local palettes without zero-match fallbacks', () => {
  const ideas = suggestPalettes('a mossy cabin tucked in the woods', PRESET_PALETTES, 3);
  assert.equal(ideas.length, 3);
  assert.equal(ideas[0].id, 'mossy-cabin');
  assert.ok(ideas[0].score >= 2);
  assert.ok(ideas.every((idea) => idea.score > 0));
  assert.ok(ideas.slice(1).every((idea) => idea.isRelatedBlend && idea.sourceThemeId === 'mossy-cabin'));
  assert.ok(ideas.every((idea) => idea.blocks.length === 20));
  assert.ok(ideas.every((idea) => new Set(idea.blocks).size === idea.blocks.length));
  for (const palette of PRESET_PALETTES) {
    const recommendations = suggestPalettes(palette.keywords[0], PRESET_PALETTES, 3);
    assert.equal(recommendations.length, 3, `${palette.name} should return three suggestions`);
    assert.ok(recommendations.every((idea) => idea.score > 0), `${palette.name} recommendations should follow the prompt`);
    assert.ok(recommendations.every((idea) => idea.blocks.length === 20), `${palette.name} recommendations should use full block sets`);
  }
  assert.equal(suggestPalettes('   ', PRESET_PALETTES).length, 0);
  assert.equal(suggestPalettes('something totally untagged', PRESET_PALETTES).length, 0);
});

test('prompt suggestion previews use the current slider count and select as full cards', () => {
  assert.match(appSource, /function SuggestionCard\(\{ palette, blockCount, isSelected, onChoose \}\)/);
  assert.match(appSource, /palette\.blocks\.slice\(0, blockCount\)/);
  assert.match(appSource, /role="button"[\s\S]*?aria-pressed=\{isSelected\}[\s\S]*?onClick=\{\(\) => onChoose\(palette\)\}/);
  assert.match(appSource, /onKeyDown=\{handleKeyDown\}/);
  assert.doesNotMatch(appSource, /Use palette/);
  assert.match(appSource, /selectedSuggestionId === palette\.id/);
  assert.match(appSource, /<SuggestionCard\s+key=\{palette\.id\}\s+palette=\{palette\}\s+blockCount=\{blockCount\}/);
  assert.match(appSource, /blockCount=\{blockCount\}[\s\S]*?suggestions=\{suggestions\}/);
  assert.match(styleSource, /\.suggestion-card--selected/);
  assert.match(styleSource, /\.suggestion-card:focus-visible/);
  assert.match(styleSource, /grid-template-columns: repeat\(var\(--sample-columns\), 18px\)/);
});

test('choosing a suggestion loads it, keeps alternatives visible, and only prompt clearing removes them', () => {
  const chooseHandler = appSource.match(/function choosePalette\(palette\) \{[\s\S]*?\n  \}/)?.[0] || '';
  const promptSetter = appSource.match(/setPrompt=\{\(value\) => \{[\s\S]*?\n              \}\}/)?.[0] || '';
  assert.match(chooseHandler, /setRawList\(palette\.blocks\.join\('\\n'\)\)/);
  assert.match(chooseHandler, /setSelectedSuggestionId\(palette\.id\)/);
  assert.doesNotMatch(chooseHandler, /setSuggestions\(\[\]\)/);
  assert.match(appSource, /\{suggestions\.map\(\(palette\) => \(/);
  assert.match(promptSetter, /if \(!value\.trim\(\)\)/);
  assert.match(promptSetter, /setSuggestions\(\[\]\)/);
});

test('vanilla catalog omits stair, slab, fence, and wall variants', () => {
  assert.equal(catalog.length, 958);
  assert.ok(catalog.every((block) => !/_(?:stairs?|slabs?|fences?|fence_gate|walls?)$/.test(block.id)));
});

test('every curated palette has twenty unique blocks available for the size slider', () => {
  const catalogIds = new Set(catalog.map((block) => block.id));
  for (const palette of PRESET_PALETTES) {
    assert.ok(palette.blocks.length >= 20, `${palette.name} needs at least twenty blocks`);
    assert.equal(new Set(palette.blocks).size, palette.blocks.length, `${palette.name} should not repeat blocks`);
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

test('block art displays each block front face as a flat texture', () => {
  assert.match(blockArtSource, /const frontTexture = block\.left;/);
  assert.match(blockArtSource, /block-art--texture/);
  assert.doesNotMatch(blockArtSource, /block\.(?:top|right)/);
  assert.doesNotMatch(blockArtSource, /clipPath/);
  const catalogById = new Map(catalog.map((block) => [block.id, block]));
  assert.equal(catalogById.get('grass_block').left, 'grass_block_side');
  assert.equal(catalogById.get('vault').left, 'vault_front_off');
});

test('the block finder mirrors palette tiles in a compact mobile grid', () => {
  assert.match(styleSource, /\.library-results \{[^}]*repeat\(auto-fill, minmax\(118px/);
  assert.match(styleSource, /@media \(max-width: 620px\)[\s\S]*?\.library-results \{[^}]*repeat\(3, minmax/);
  assert.match(styleSource, /\.library-block__visual \{/);
  assert.match(styleSource, /\.library-block \{[\s\S]*?aspect-ratio: 5 \/ 6/);
  assert.match(styleSource, /\.library-block__details strong/);
  assert.match(appSource, /library-block__visual">\s*<BlockArt block=\{block\} \/>/);
  assert.match(styleSource, /\.library-block__action \{[^}]*position: absolute/);
});

test('custom palette swatches sit close together without cards or per-tile names', () => {
  const gridRule = styleSource.match(/\.palette-grid \{[^}]*\}/)?.[0];
  const tileRule = styleSource.match(/\.block-tile \{[^}]*\}/)?.[0];
  assert.match(gridRule || '', /gap: 8px/);
  assert.match(tileRule || '', /border: 0/);
  assert.match(tileRule || '', /background: transparent/);
  assert.match(appSource, /<PaletteBlockList blocks=\{blocks\} \/>/);
  const gridIndex = appSource.indexOf('className="palette-grid"');
  const listIndex = appSource.indexOf('<PaletteBlockList blocks={blocks} />');
  const footerIndex = appSource.indexOf('<div className="palette-panel__footer">', gridIndex);
  assert.ok(gridIndex < listIndex && listIndex < footerIndex, 'the text list should follow the swatches and precede the footer');
  assert.doesNotMatch(appSource, /block-tile__(?:name|id)/);
  assert.match(styleSource, /\.palette-block-list__items \{[^}]*grid-template-columns: repeat\(auto-fill/);
});

test('mobile search controls do not keep the desktop flex-basis as empty vertical space', () => {
  assert.match(styleSource, /@media \(max-width: 900px\)[\s\S]*?\.library-search \{[^}]*flex: 0 0 auto;/);
});

test('the palette size card precedes the palette and the hero is removed', () => {
  assert.ok(appSource.indexOf('<PaletteSize value={blockCount}') < appSource.indexOf('<PaletteCanvas'));
  assert.doesNotMatch(appSource, /className="intro"/);
});

test('palette size supports 6 to 20 blocks and remains capped at six grid columns', () => {
  const slider = appSource.match(/<input\s+type="range"[\s\S]*?\/>/)?.[0];
  assert.ok(slider, 'expected a palette size slider');
  assert.match(slider, /min="6"/);
  assert.match(slider, /max="20"/);
  assert.match(slider, /from 6 to 20/);
  assert.match(appSource, /blockCount: Math\.min\(20,/);
});

test('small copy uses the same dark ink as panel headings', () => {
  assert.match(styleSource, /--small-ink: #29382e/);
  assert.match(styleSource, /\.app-shell :is\([\s\S]*?\.section-index[\s\S]*?\.library-block__details code[\s\S]*?\) \{ color: var\(--small-ink\); \}/);
  assert.match(styleSource, /\.palette-empty h3,\s*\.palette-empty p/);
  assert.match(styleSource, /\.prompt-examples__chips button,\s*\.suggestion-results__label > span/);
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
