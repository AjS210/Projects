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
  const changed = { ...DEFAULT_SETTINGS, touchControls: false, buttonControls: false, showXPositions: true, theme: 'wood-tones', wood: 'teak' };
  writeSettings(changed, storage);
  assert.deepEqual(readSettings(storage), changed);
  data.set(SETTINGS_KEY, JSON.stringify({ theme: 'wood' }));
  assert.equal(readSettings(storage).theme, 'wood-tones', 'retired wood choice migrates');
  data.set(SETTINGS_KEY, JSON.stringify({ theme: 'stained-glass', touchControls: false }));
  assert.deepEqual(readSettings(storage), { ...DEFAULT_SETTINGS, touchControls: false, theme: 'animal-prints' }, 'retired stained glass migrates without losing preferences');
  assert.equal(data.get('other'), 'preserved');
  data.set(SETTINGS_KEY, '{broken');
  assert.deepEqual(readSettings(storage), DEFAULT_SETTINGS);
  data.set(SETTINGS_KEY, JSON.stringify({ touchControls: 'false', showXPositions: true }));
  assert.deepEqual(readSettings(storage), { ...DEFAULT_SETTINGS, showXPositions: true });
  data.set(SETTINGS_KEY, JSON.stringify({ theme: 'bogus', wood: '__proto__', touchControls: false }));
  assert.deepEqual(readSettings(storage), { ...DEFAULT_SETTINGS, touchControls: false });
});

test('piece themes have fourteen choices, distinct gray shades, and valid wood species', async () => {
  const { THEMES, WOODS, STONES, pieceAppearance } = await import('../src/core/themes.js');
  const { LETTERS, PIECES } = await import('../src/core/puzzle.js');
  assert.equal(THEMES.length, 14);
  assert.equal(new Set(THEMES.map((t) => t.id)).size, 14);
  assert.equal(WOODS.length, 12);
  assert.equal(WOODS.find((wood) => wood.id === 'cocobolo').approximation, undefined);
  assert.equal(WOODS.find((wood) => wood.id === 'bloodwood').approximation, 'red-tinted cherry');
  assert.equal(WOODS.find((wood) => wood.id === 'ebony').approximation, undefined);
  assert.deepEqual(WOODS.map((w) => w.name), ['Ebony', 'Ash', 'Mahogany', 'Maple', 'Purpleheart', 'Cherry', 'Bloodwood', 'Oak', 'Cocobolo', 'Teak', 'Walnut', 'Zebrawood']);
  const shades = LETTERS.map((l) => pieceAppearance(l, 'gray').color);
  assert.equal(new Set(shades).size, 12);
  assert.ok(shades.includes('#000000') && shades.includes('#ffffff'));
  assert.ok(shades.every((c) => c.slice(1, 3) === c.slice(3, 5) && c.slice(3, 5) === c.slice(5, 7)));
  for (const letter of LETTERS) assert.equal(pieceAppearance(letter).color, PIECES[letter].color);
  assert.ok(!THEMES.some((theme) => theme.id === 'wood'));
  assert.equal(THEMES.at(-1).id, 'wood-tones');
  assert.equal(THEMES.find((t) => t.id === 'mosaic').name, 'Stone Tiles');
  assert.equal(THEMES.find((t) => t.id === 'leather').name, 'Dyed Leather');
  assert.equal(new Set(LETTERS.map((l) => pieceAppearance(l, 'leather').color)).size, 12);
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'leather').color !== PIECES[l].color));
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'wood-tones').texture), WOODS.map((w) => `wood-tone-${w.id}`));
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'wood-tones').wood));
  assert.equal(new Set(STONES.map((stone) => stone.color)).size, 12);
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'mosaic').texture), LETTERS.map((l) => `veined-stone-${l.toLowerCase()}`));
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'mosaic').photo));
  assert.ok(!THEMES.some((t) => t.id === 'rust'));
  for (const theme of THEMES.filter((t) => !['rainbow', 'gray', 'wood', 'mosaic', 'wood-tones'].includes(t.id))) {
    assert.equal(new Set(LETTERS.map((l) => pieceAppearance(l, theme.id).color)).size, 12, theme.name);
    if (!['denim', 'arcade'].includes(theme.id)) assert.ok(LETTERS.every((l) => pieceAppearance(l, theme.id).texture));
  }
  const fallingwater = THEMES.find((t) => t.id === 'denim');
  assert.equal(fallingwater.name, 'Fallingwater');
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'denim').color), ['#c8bca2','#d0caba','#a38f84','#d1bd98','#deb468','#63574b','#75403a','#5d573d','#5f666c','#aa353d','#334e6b','#4e6839']);
  assert.equal(pieceAppearance('F', 'unknown', 'oak').color, PIECES.F.color);
});

test('wood tones have soft grain and bleached maple is lighter than oak', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const image = async (name) => jpeg.decode(await readFile(new URL(`../public/textures/wood-tone-${name}.jpg`, import.meta.url)), { useTArray: true });
  const mean = ({ data }) => { let total = 0; for (let i = 0; i < data.length; i += 4) total += .299 * data[i] + .587 * data[i+1] + .114 * data[i+2]; return total / (data.length / 4); };
  assert.ok(mean(await image('maple')) > mean(await image('oak')) + 30);
  const ash = await image('ash');
  let across = 0, down = 0;
  for (let y = 1; y < ash.height; y++) for (let x = 1; x < ash.width; x++) {
    const i = (y * ash.width + x) * 4;
    across += Math.abs(ash.data[i] - ash.data[i - 4]);
    down += Math.abs(ash.data[i] - ash.data[i - ash.width * 4]);
  }
  assert.ok(down > across * 1.05, 'grain remains horizontal');
});

test('new material palettes have twelve available, distinct piece textures and preserve legacy theme ids', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createHash } = await import('node:crypto');
  const { LETTERS, PIECES } = await import('../src/core/puzzle.js');
  const { pieceAppearance } = await import('../src/core/themes.js');
  const jpeg = (await import('jpeg-js')).default;
  for (const theme of ['wood-tones', 'mosaic', 'paint']) {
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
  for (const theme of ['mosaic', 'leather', 'wood-tones', 'garden', 'paint']) {
    assert.equal(readSettings({ getItem: (key) => key === SETTINGS_KEY ? JSON.stringify({ theme }) : null }).theme, theme);
  }
});

test('Desert Clay uses richer muted colors and a darker smooth clay overlay', async () => {
  const { readFile } = await import('node:fs/promises');
  const { LETTERS } = await import('../src/core/puzzle.js');
  const { pieceAppearance } = await import('../src/core/themes.js');
  const previous = ['#647465','#ded1b9','#a79e91','#8d7681','#49413a','#bc995f','#9b6357','#d0ab83','#617888','#b67c61','#858a7b','#805b4d'];
  const saturation = (hex) => {
    const rgb = hex.match(/[a-f0-9]{2}/g).map((v) => parseInt(v, 16) / 255);
    const max = Math.max(...rgb), min = Math.min(...rgb);
    return (max - min) / (1 - Math.abs(max + min - 1));
  };
  for (const [index, letter] of LETTERS.entries()) {
    const clay = pieceAppearance(letter, 'desert');
    assert.ok(saturation(clay.color) > saturation(previous[index]), `${letter} has richer color`);
    assert.ok(saturation(clay.color) < 0.6, `${letter} stays muted`);
    assert.equal(clay.texture, 'clay-smooth');
    assert.equal(clay.textureOpacity, 0.38);
  }
  const jpeg = (await import('jpeg-js')).default;
  const { data } = jpeg.decode(await readFile(new URL('../public/textures/clay-smooth.jpg', import.meta.url)), { useTArray: true });
  let red = 0, green = 0, blue = 0;
  for (let i = 0; i < data.length; i += 4) { red += data[i]; green += data[i + 1]; blue += data[i + 2]; }
  const pixels = data.length / 4;
  assert.ok(red / pixels > 160 && red / pixels < 190, 'clay overlay is darker, but still earthy');
  assert.ok(red > green && green > blue);
});


test('all themes use dark outlines and replacements preserve their saved IDs', async () => {
  const { THEMES, PIECE_OUTLINE, pieceAppearance } = await import('../src/core/themes.js');
  const { LETTERS } = await import('../src/core/puzzle.js');
  assert.equal(PIECE_OUTLINE, '#0b0b0b');
  for (const theme of THEMES) for (const letter of LETTERS) assert.equal(pieceAppearance(letter, theme.id).outline, PIECE_OUTLINE);
  assert.equal(THEMES.find((t) => t.id === 'garden').name, 'Mossy Garden');
  assert.equal(THEMES.find((t) => t.id === 'paint').name, 'Pastel Woods');
  const greens = LETTERS.map((l) => pieceAppearance(l, 'garden'));
  assert.equal(new Set(greens.map((a) => a.color)).size, 12);
  for (const a of greens) {
    const [r,g,b] = a.color.match(/[a-f0-9]{2}/g).map((v) => parseInt(v,16));
    assert.ok(g > r && g > b);
    assert.equal(a.texture, 'moss-garden');
  }
  assert.deepEqual(LETTERS.map((l) => pieceAppearance(l, 'paint').texture), LETTERS.map((l) => `pastel-wood-${l.toLowerCase()}`));
  assert.ok(LETTERS.every((l) => pieceAppearance(l, 'paint').wood));
});

test('renamed palettes retain their IDs, refined textures, and subtle saturation changes', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const { THEMES, STONES, pieceAppearance } = await import('../src/core/themes.js');
  assert.equal(THEMES.find((t) => t.id === 'wood-tones').name, 'Hardwoods');
  assert.equal(THEMES.find((t) => t.id === 'mosaic').name, 'Stone Tiles');
  assert.equal(pieceAppearance('F', 'metal').texture, 'metal-shine');
  assert.equal(pieceAppearance('F', 'garden').texture, 'moss-garden');
  const readImage = async (name) => jpeg.decode(await readFile(new URL(`../public/textures/${name}.jpg`, import.meta.url)), { useTArray: true });
  const moss = await readImage('moss-garden');
  assert.ok(moss.width >= 768 && moss.height >= 576);
  const original = await readImage('metal'), shiny = await readImage('metal-shine');
  assert.equal(shiny.width, original.width); assert.equal(shiny.height, original.height);
  let increases = 0, totalIncrease = 0, peakIncrease = 0;
  for (let i = 0; i < original.data.length; i += 4) {
    const change = shiny.data[i] - original.data[i];
    if (change > 10) { increases++; totalIncrease += change; peakIncrease = Math.max(peakIncrease, change); }
  }
  assert.ok(increases > 20000 && increases < original.width * original.height * 0.3, 'selective highlights on metal');
  assert.ok(totalIncrease / increases > 21 && peakIncrease > 55, 'highlights are visibly brighter');
  function saturation({ data }) {
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const max = Math.max(data[i], data[i+1], data[i+2]) / 255, min = Math.min(data[i], data[i+1], data[i+2]) / 255;
      const denominator = 1 - Math.abs(max + min - 1);
      sum += denominator ? (max - min) / denominator : 0;
    }
    return sum / (data.length / 4);
  }
  assert.ok(await saturation(await readImage('veined-stone-n')) > 0.28, 'rose quartz is richer');
  assert.ok(await saturation(await readImage('pastel-wood-f')) < 0.50, 'pastel grain is less saturated');
  assert.equal(new Set(STONES.map((s) => s.color)).size, 12);
});

test('arcade, sea glass and animal themes have distinct colors, assets and persist independently', async () => {
  const { readFile } = await import('node:fs/promises');
  const { LETTERS } = await import('../src/core/puzzle.js');
  const { pieceAppearance, THEMES, PIECE_OUTLINE } = await import('../src/core/themes.js');
  const { readSettings, SETTINGS_KEY } = await import('../src/core/settings.js');
  const jpeg = (await import('jpeg-js')).default;
  for (const [id, name] of [['arcade','Retro Arcade'], ['sea-glass','Sea Glass'], ['animal-prints','Animal Prints']]) {
    assert.equal(THEMES.find((theme) => theme.id === id).name, name);
    const appearances = LETTERS.map((letter) => pieceAppearance(letter, id));
    assert.equal(new Set(appearances.map((piece) => piece.color)).size, 12);
    assert.ok(appearances.every((piece) => piece.outline === PIECE_OUTLINE));
    assert.equal(readSettings({ getItem: (key) => key === SETTINGS_KEY ? JSON.stringify({ theme: id }) : null }).theme, id);
    for (const texture of new Set(appearances.map((a) => a.texture).filter(Boolean))) {
      const { width, height } = jpeg.decode(await readFile(new URL(`../public/textures/${texture}.jpg`, import.meta.url)), { useTArray: true });
      assert.ok(width >= 768 && height >= 576);
    }
    assert.equal(new Set(appearances.map((a) => a.texture).filter(Boolean)).size, id === 'arcade' ? 0 : 12);
  }
});


test('animal prints use twelve fixed, distinct animal-inspired patterns', async () => {
  const { LETTERS } = await import('../src/core/puzzle.js');
  const { ANIMAL_PRINTS, THEMES, PIECE_OUTLINE, pieceAppearance } = await import('../src/core/themes.js');
  assert.ok(!THEMES.some((theme) => theme.id === 'stained-glass'));
  assert.equal(ANIMAL_PRINTS.length, 12);
  assert.equal(new Set(ANIMAL_PRINTS.map((print) => print.texture)).size, 12);
  for (const [index, letter] of LETTERS.entries()) {
    const appearance = pieceAppearance(letter, 'animal-prints');
    assert.equal(appearance.texture, ANIMAL_PRINTS[index].texture);
    assert.equal(appearance.outline, PIECE_OUTLINE);
    assert.equal(appearance.photo, true);
  }
  for (const name of ['Zebra', 'Cheetah', 'Alligator', 'Python', 'Black panther', 'Blue poison dart frog', 'Red fox', 'Peacock', 'Stingray', 'Gray wolf']) assert.ok(ANIMAL_PRINTS.some((item) => item.name === name));
});

test('new colorful animal patterns remain fixed to their pieces', async () => {
  const { pieceAppearance } = await import('../src/core/themes.js');
  const assignments = { I: 'animal-stingray', X: 'animal-cheetah', Z: 'animal-wolf', U: 'animal-blue-frog', V: 'animal-red-fox', W: 'animal-peacock', Y: 'animal-black-panther' };
  for (const [letter, texture] of Object.entries(assignments)) assert.equal(pieceAppearance(letter, 'animal-prints').texture, texture);
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const { data } = jpeg.decode(await readFile(new URL('../public/textures/animal-black-panther.jpg', import.meta.url)), { useTArray: true });
  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += .299 * data[i] + .587 * data[i+1] + .114 * data[i+2];
  assert.ok(total / (data.length / 4) < 65, 'panther remains visibly black');
});

test('animal patterns have gentler contrast while retaining their markings', async () => {
  const { readFile } = await import('node:fs/promises');
  const { ANIMAL_PRINTS } = await import('../src/core/themes.js');
  const jpeg = (await import('jpeg-js')).default;
  // Maximum luminance standard deviations (8-bit scale) for each subtle texture.
  const limits = { 'animal-alligator': 17.16, 'animal-black-panther': 19.11, 'animal-blue-frog': 22.0, 'animal-cheetah': 43.21, 'animal-red-fox': 35.1, 'animal-giraffe': 30.34, 'animal-stingray': 26, 'animal-peacock': 30.34, 'animal-python': 43.29, 'animal-wolf': 26, 'animal-tiger': 45.24, 'animal-zebra': 65.68 };
  for (const print of ANIMAL_PRINTS) {
    const { data } = jpeg.decode(await readFile(new URL(`../public/textures/${print.texture}.jpg`, import.meta.url)), { useTArray: true });
    let sum = 0, squareSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const y = .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
      sum += y; squareSum += y * y;
    }
    const n = data.length / 4, deviation = Math.sqrt(squareSum / n - (sum / n) ** 2);
    assert.ok(deviation < limits[print.texture], `${print.name} has softer contrast`);
    assert.ok(deviation > 5, `${print.name} keeps visible detail`);
  }
});

test('giraffe texture contains denser markings while retaining a gentle contrast', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const { width, height, data } = jpeg.decode(await readFile(new URL('../public/textures/animal-giraffe.jpg', import.meta.url)), { useTArray: true });
  let crossings = 0;
  // Smooth fine fur details, then count patch-boundary crossings on horizontal scans.
  for (let y = 40; y < height; y += 40) {
    const values = [];
    for (let x = 0; x < width; x++) {
      let sum = 0, n = 0;
      for (let dx = -8; dx <= 8; dx++) for (let dy = -2; dy <= 2; dy++) {
        const xx = Math.max(0, Math.min(width - 1, x + dx)), yy = Math.max(0, Math.min(height - 1, y + dy));
        const i = (yy * width + xx) * 4;
        sum += .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2]; n++;
      }
      values.push(sum / n);
    }
    const mean = values.reduce((a, b) => a + b, 0) / width;
    let high = values[0] > mean;
    for (const value of values) { const next = value > mean; if (next !== high) crossings++; high = next; }
  }
  assert.ok(crossings > 260, 'smaller, more frequent patches than the earlier pattern');
});

test('red fox provides high-resolution detail without losing its soft warm coloring', async () => {
  const { readFile } = await import('node:fs/promises');
  const jpeg = (await import('jpeg-js')).default;
  const { width, height, data } = jpeg.decode(await readFile(new URL('../public/textures/animal-red-fox.jpg', import.meta.url)), { useTArray: true });
  assert.ok(width >= 1300 && height >= 800, 'texture has native detail beyond the former crop');
  let red = 0, green = 0, blue = 0, edges = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    red += data[i]; green += data[i + 1]; blue += data[i + 2];
    if (x) edges += Math.abs(data[i] - data[i - 4]);
  }
  const pixels = width * height;
  assert.ok(red / pixels > 140 && red > green && green > blue, 'fox retains its warm orange tone');
  assert.ok(edges / (height * (width - 1)) > 7, 'fine fur detail is not merely an enlarged blurry crop');
});
