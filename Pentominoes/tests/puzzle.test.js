import test from 'node:test';
import assert from 'node:assert/strict';
import {
  asTable,
  BLANK,
  canonicalKey,
  identify,
  LETTERS,
  parseGrids,
  PIECES,
  pointsFor,
  SAMPLE,
  validateBoard,
  variants,
} from '../src/core/puzzle.js';
import { packRecords, parseImport, unpackRecords } from '../src/core/collection.js';
import { mergeRecords } from './fixtures/catalogue.js';

const OTHER = 'IVVVTTTPPPIVUUUTWWPPIVUZUTFWWLIZZZFFFXWLIZYNNFXXXLYYYYNNNXLL';

test('identifies all 12 free pentominoes in every orientation', () => {
  for (const l of LETTERS)
    for (const flip of [1, -1]) {
      let points = pointsFor(l).map(([x, y]) => [flip * x, y]);
      for (let r = 0; r < 4; r++) {
        const minX = Math.min(...points.map((p) => p[0])),
          minY = Math.min(...points.map((p) => p[1]));
        assert.equal(identify(points.map(([x, y]) => (y - minY + 1) * 10 + x - minX + 2)), l);
        points = points.map(([x, y]) => [-y, x]);
      }
    }
});
test('validates shapes, not just the counts of their letters', () => {
  assert.equal(validateBoard(SAMPLE).valid, true);
  assert.equal(validateBoard(OTHER).found, 12);
  const groupedOnlyByLetter = [...LETTERS].map((l) => l.repeat(5)).join('');
  assert.equal(validateBoard(groupedOnlyByLetter).valid, false);
  assert.equal(validateBoard(BLANK).found, 0);
  assert.equal(validateBoard(SAMPLE + '.').valid, false);
  assert.equal(validateBoard('F' + SAMPLE.slice(1)).valid, false);
});
test('letters remain readable on all twelve lid colors, including the neutral pieces', () => {
  function luminance(hex) {
    const [r, g, b] = Array.from(Buffer.from(hex.slice(1), 'hex'), (byte) => {
      const c = byte / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const [letter, { color, ink }] of Object.entries(PIECES)) {
    const [dark, light] = [luminance(ink), luminance(color)].sort((a, b) => a - b);
    assert.ok((light + 0.05) / (dark + 0.05) >= 4.5, `Letter ${letter} needs more contrast`);
  }
});
test('rectangular symmetry treats both reflections and the half turn as one, not unrelated boards', () => {
  assert.equal(new Set(variants(SAMPLE)).size, 4);
  for (const cells of variants(SAMPLE)) {
    assert.equal(validateBoard(cells).valid, true);
    assert.equal(canonicalKey(cells), canonicalKey(SAMPLE));
  }
  assert.notEqual(canonicalKey(SAMPLE), canonicalKey(OTHER));
});
test('accepts tab-separated Sheets ranges, CSV, stacked blocks, and portrait grids', () => {
  const tsv = asTable(SAMPLE),
    csv = asTable(OTHER).replaceAll('\t', ',').toLowerCase();
  assert.deepEqual(parseGrids('\ufeff' + tsv + '\r\n\r\n' + csv), [SAMPLE, OTHER]);
  const portrait = Array.from({ length: 10 }, (_, x) =>
    Array.from({ length: 6 }, (_, y) => SAMPLE[y * 10 + x]).join('\t'),
  ).join('\n');
  assert.equal(canonicalKey(parseGrids(portrait)[0]), canonicalKey(SAMPLE));
});
test('refuses incomplete, incorrectly shaped, or unrecognized imported grids', () => {
  for (const invalid of [
    '',
    'FIL',
    asTable(BLANK),
    asTable('I'.repeat(60)),
    asTable(SAMPLE).split('\n').slice(0, 5).join('\n'),
  ])
    assert.throws(() => parseGrids(invalid));
  assert.throws(() => parseGrids(asTable(SAMPLE) + '\n' + asTable(BLANK)), /Grid 2/);
});
test('import merges without replacing stored grids or duplicating a reflected entry', () => {
  const original = mergeRecords([], [{ name: 'Sunday puzzle', cells: SAMPLE }]);
  const next = mergeRecords(
    original.records,
    variants(SAMPLE)
      .concat([OTHER, OTHER])
      .map((cells) => ({ cells })),
  );
  assert.equal(original.records.length, 1);
  assert.equal(next.records.length, 2);
  assert.equal(next.added, 1);
  assert.equal(next.skipped, 5);
  assert.equal(next.records[1].name, 'Solution #2182');
  assert.equal(next.records[1].previousName, 'Sunday puzzle');
});
test('backups round-trip names and grids; malformed backups cannot be merged', () => {
  const { records } = mergeRecords([], [{ cells: SAMPLE, name: 'First solve' }]);
  const [{ reference, ...personal }] = records;
  assert.deepEqual(unpackRecords(packRecords(records)), [personal]);
  assert.deepEqual(parseImport(packRecords(records)), [personal]);
  assert.equal(reference.name, personal.name);
  assert.equal(personal.previousName, 'First solve');
  assert.throws(() => parseImport('{"version":1,"solutions":[{"cells":"no"}]}'), /not a valid/);
  assert.throws(() => parseImport('{"version":2}'), /not a PentoLog/);
});

test('gameplay colors are vivid while the dark P outline is independent of its readable white letter', async () => {
  const { LID_COLORS } = await import('../src/core/lidColors.js');
  const saturation = (hex) => {
    const rgb = [...Buffer.from(hex.slice(1), 'hex')];
    const max = Math.max(...rgb), min = Math.min(...rgb);
    return max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
  };
  for (const letter of ['F', 'N', 'T', 'U', 'W', 'X', 'Z'])
    assert.ok(saturation(PIECES[letter].color) > saturation(LID_COLORS[letter]), `${letter} is more vivid`);
  assert.equal(PIECES.P.color, LID_COLORS.P);
  assert.equal(PIECES.P.ink, '#ffffff', 'P letter stays legible');
  assert.notEqual(PIECES.P.outline, PIECES.P.ink, 'P uses a dark outline, not white');
});

test('settings defaults are safe, validated and independent of other saved data', async () => {
  const { DEFAULT_SETTINGS, SETTINGS_KEY, readSettings, writeSettings } = await import('../src/core/settings.js');
  const data = new Map([['other', 'preserved']]);
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.deepEqual(readSettings(storage), DEFAULT_SETTINGS);
  const changed = { ...DEFAULT_SETTINGS, touchControls: false, buttonControls: false, showXPositions: true, theme: 'wood', wood: 'teak' };
  writeSettings(changed, storage);
  assert.deepEqual(readSettings(storage), changed);
  assert.equal(data.get('other'), 'preserved');
  data.set(SETTINGS_KEY, '{broken');
  assert.deepEqual(readSettings(storage), DEFAULT_SETTINGS);
  data.set(SETTINGS_KEY, JSON.stringify({ touchControls: 'false', showXPositions: true }));
  assert.deepEqual(readSettings(storage), { ...DEFAULT_SETTINGS, showXPositions: true });
  data.set(SETTINGS_KEY, JSON.stringify({ theme: 'bogus', wood: '__proto__', touchControls: false }));
  assert.deepEqual(readSettings(storage), { ...DEFAULT_SETTINGS, touchControls: false });
});

test('piece themes have twelve choices, distinct gray shades, and valid wood species', async () => {
  const { THEMES, WOODS, STONES, pieceAppearance } = await import('../src/core/themes.js');
  const { LETTERS, PIECES } = await import('../src/core/puzzle.js');
  assert.equal(THEMES.length, 12);
  assert.equal(new Set(THEMES.map((t) => t.id)).size, 12);
  assert.equal(WOODS.length, 12);
  assert.equal(WOODS.find((wood) => wood.id === 'cocobolo').approximation, undefined);
  assert.equal(WOODS.find((wood) => wood.id === 'bloodwood').approximation, 'red-tinted cherry');
  assert.equal(WOODS.find((wood) => wood.id === 'ebony').approximation, undefined);
  assert.equal(pieceAppearance('W', 'wood').texture, 'cocobolo');
  assert.deepEqual(LETTERS.map((letter) => pieceAppearance(letter, 'wood', 'oak').texture), WOODS.map((wood) => wood.id));
  assert.equal(new Set(LETTERS.map((letter) => pieceAppearance(letter, 'wood', 'walnut').texture)).size, 12);
  assert.deepEqual(WOODS.map((w) => w.name), ['Ebony', 'Ash', 'Mahogany', 'Maple', 'Purpleheart', 'Cherry', 'Bloodwood', 'Oak', 'Cocobolo', 'Teak', 'Walnut', 'Zebrawood']);
  const shades = LETTERS.map((l) => pieceAppearance(l, 'gray').color);
  assert.equal(new Set(shades).size, 12);
  assert.ok(shades.includes('#000000') && shades.includes('#ffffff'));
  assert.ok(shades.every((c) => c.slice(1, 3) === c.slice(3, 5) && c.slice(3, 5) === c.slice(5, 7)));
  for (const letter of LETTERS) assert.equal(pieceAppearance(letter).color, PIECES[letter].color);
  assert.equal(THEMES.at(-2).id, 'wood');
  assert.equal(THEMES.at(-1).id, 'wood-tones');
  assert.equal(THEMES.find((t) => t.id === 'mosaic').name, 'Stone');
  assert.equal(THEMES.find((t) => t.id === 'leather').name, 'Dyed Leather');
  assert.equal(new Set(LETTERS.map((l) => pieceAppearance(l, 'leather').color)).size, 12);
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'leather').color !== PIECES[l].color));
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'wood-tones').texture), WOODS.map((w) => `wood-tone-${w.id}`));
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'wood-tones').wood));
  assert.equal(new Set(STONES.map((stone) => stone.texture)).size, 12);
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'mosaic').texture), STONES.map((s) => s.texture));
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'mosaic').photo));
  assert.ok(!THEMES.some((t) => t.id === 'rust'));
  for (const theme of THEMES.filter((t) => !['rainbow', 'gray', 'wood', 'mosaic', 'wood-tones'].includes(t.id))) {
    assert.equal(new Set(LETTERS.map((l) => pieceAppearance(l, theme.id).color)).size, 12, theme.name);
    if (theme.id !== 'denim') assert.ok(LETTERS.every((l) => pieceAppearance(l, theme.id).texture));
  }
  const fallingwater = THEMES.find((t) => t.id === 'denim');
  assert.equal(fallingwater.name, 'Fallingwater');
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'denim').color), ['#c8bca2','#d0caba','#a38f84','#d1bd98','#deb468','#63574b','#75403a','#5d573d','#5f666c','#aa353d','#334e6b','#4e6839']);
  assert.equal(pieceAppearance('F', 'unknown', 'oak').color, PIECES.F.color);
  assert.equal(pieceAppearance('F', 'wood', 'unknown').texture, 'ebony');
});

// Keep the Bloodwood approximation saturated and deep, rather than pale pink.
test('bloodwood texture retains a deep red-orange appearance', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const { data, width, height } = jpeg.decode(await readFile(new URL('../public/textures/bloodwood.jpg', import.meta.url)), { useTArray: true });
  const sums = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sums[c] += data[i + c];
  const [red, green, blue] = sums.map((n) => n / (width * height));
  assert.ok(red > 90 && red < 170);
  assert.ok(green < 55 && blue < 45);
  assert.ok(red > green * 3 && green > blue);
});

test('directional wood textures run horizontally in the lid image', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  // Horizontal grain changes more across rows than across columns.
  for (const wood of ['ash','oak','maple','walnut','cherry','mahogany','spruce','redwood','bamboo','ebony','cocobolo','teak','zebra','purpleheart','bloodwood']) {
    const { data, width, height } = jpeg.decode(await readFile(new URL(`../public/textures/${wood}.jpg`, import.meta.url)), { useTArray: true });
    const luminance = (i) => .299 * data[i] + .587 * data[i+1] + .114 * data[i+2];
    let across = 0, down = 0;
    for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) {
      const i = (y * width + x) * 4;
      across += Math.abs(luminance(i) - luminance(i - 4));
      down += Math.abs(luminance(i) - luminance(i - width * 4));
    }
    assert.ok(down > across * 1.05, `${wood}: grain should run horizontally`);
  }
});

test('ebony image has dark wood and contrasting warm brown grain', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const { data, width, height } = jpeg.decode(await readFile(new URL('../public/textures/ebony.jpg', import.meta.url)), { useTArray: true });
  let dark = 0, brown = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = data.subarray(i, i + 3);
    total += (r + g + b) / 3;
    if (r < 35 && g < 35 && b < 35) dark++;
    if (r > 65 && r > g * 1.15 && g > b * 1.1) brown++;
  }
  assert.ok(total / (width * height) < 80);
  assert.ok(dark / (width * height) > .25);
  assert.ok(brown / (width * height) > .05);
});

test('new material palettes have twelve available, distinct piece textures and preserve legacy theme ids', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createHash } = await import('node:crypto');
  const { LETTERS, PIECES } = await import('../src/core/puzzle.js');
  const { pieceAppearance } = await import('../src/core/themes.js');
  const jpeg = (await import('jpeg-js')).default;
  for (const theme of ['wood-tones', 'mosaic']) {
    const checksums = new Set();
    for (const letter of LETTERS) {
      const appearance = pieceAppearance(letter, theme);
      const contents = await readFile(new URL(`../public/textures/${appearance.texture}.jpg`, import.meta.url));
      const decoded = jpeg.decode(contents, { useTArray: true });
      assert.ok(decoded.width >= 768 && decoded.height >= 576);
      checksums.add(createHash('sha256').update(contents).digest('hex'));
    }
    assert.equal(checksums.size, 12, `${theme} has twelve distinct surfaces`);
  }
  for (const letter of LETTERS) {
    const leather = pieceAppearance(letter, 'leather');
    assert.equal(leather.texture, 'leather');
    assert.notEqual(leather.color, PIECES[letter].color);
    const channels = leather.color.match(/[a-f0-9]{2}/g).map((channel) => parseInt(channel, 16));
    assert.ok(Math.max(...channels) - Math.min(...channels) < 130, `${letter}: leather dye stays muted`);
  }
  const { readSettings, SETTINGS_KEY } = await import('../src/core/settings.js');
  for (const theme of ['mosaic', 'leather', 'wood-tones']) {
    assert.equal(readSettings({ getItem: (key) => key === SETTINGS_KEY ? JSON.stringify({ theme }) : null }).theme, theme);
  }
});
