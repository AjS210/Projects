import test from 'node:test';
import assert from 'node:assert/strict';
import { LID_COLORS } from '../../src/core/lidColors.js';
import { openPhone, uploadBoardPhoto } from './site.js';

// Independent transcription of the supplied outline, read top to bottom.
const trace = [
  'FFLLLL',
  'IFFWNL',
  'IFWWNN',
  'IWWZTN',
  'IZZZTN',
  'IZYTTT',
  'UUY...',
  'UYY...',
  'UUY...',
];

// Read the rendered asset (including the actual launcher PNGs). Ignoring padding
// lets each platform have its own safe area without changing the packing.
async function readMark({ url, palette, share }) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  const w = (canvas.width = image.naturalWidth),
    h = (canvas.height = image.naturalHeight);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const letterAt = (x, y) => {
    const i = (y * w + x) * 4;
    const rgb = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    return data[i + 3] === 255 ? palette[rgb] : undefined;
  };
  let left = w,
    top = h,
    right = -1,
    bottom = -1;
  for (let y = 0; y < h; y++)
    for (let x = share ? Math.floor(w / 2) : 0; x < w; x++) {
      if (!letterAt(x, y)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (right < left) return [];
  return Array.from({ length: 9 }, (_, row) =>
    Array.from(
      { length: 6 },
      (_, col) =>
        letterAt(
          Math.floor(left + ((col + 0.5) * (right - left + 1)) / 6),
          Math.floor(top + ((row + 0.5) * (bottom - top + 1)) / 9),
        ) || '.',
    ).join(''),
  );
}

test('page, favicon, touch, launcher and share art all reproduce the traced P in lid colors', async (t) => {
  const page = await openPhone(t);
  const base = page.url();
  const url = (ref) => new URL(ref, base).href;
  const mark = await page.locator('.brand .brand-mark').getAttribute('src');
  assert.equal(url(await page.locator('.footer-brand .brand-mark').getAttribute('src')), url(mark));
  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  assert.equal(await page.locator('.hero').count(), 0, 'collection has no introductory hero');
  assert.equal(
    await page.locator('.footer-brand .brand-mark').evaluate((e) => getComputedStyle(e).filter),
    'none',
  );
  const href = (selector) => page.locator(selector).getAttribute('href');
  const ico = await page.request.get(url(await href('link[rel="icon"][href$=".ico"]')));
  assert.ok(ico.ok());
  assert.equal((await ico.body()).readUInt16LE(2), 1, 'ICO fallback');
  const favicon = url(await href('link[rel="icon"][type="image/svg+xml"]'));
  const touch = url(await href('link[rel="apple-touch-icon"]'));
  const manifestURL = url(await href('link[rel="manifest"]'));
  const manifest = await (await page.request.get(manifestURL)).json();
  assert.equal(new URL(manifest.start_url, manifestURL).href, base);
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  const launcher = manifest.icons.map((i) => new URL(i.src, manifestURL).href);
  const social = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
  const share = new URL(social.pathname, base).href; // use the local Pages build, not the network
  const palette = Object.fromEntries(
    Object.entries(LID_COLORS).map(([l, color]) => [parseInt(color.slice(1), 16), l]),
  );
  for (const src of [url(mark), favicon, touch, ...launcher, share]) {
    assert.ok(src.startsWith(base), `${src} must resolve within the nested app`);
    assert.deepEqual(
      await page.evaluate(readMark, { url: src, palette, share: src === share }),
      trace,
      src,
    );
  }
});

test('light OS preference still opens dark workspace, empty editor, collection and import forms', async (t) => {
  const page = await openPhone(t);
  await page.getByRole('link', { name: 'Gameboard', exact: true }).waitFor();
  assert.equal(await page.locator('.hero').count(), 0, 'gameboard opens without the hero copy or art');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const dark = async (selector, property = 'backgroundColor') => {
    const color = await page
      .locator(selector)
      .first()
      .evaluate((e, p) => getComputedStyle(e)[p], property);
    assert.match(color, /^rgb\(/, `${selector}: expected an opaque surface, got ${color}`);
    assert.ok(
      color.match(/\d+/g).every((c) => Number(c) < 96),
      `${selector} is not dark: ${color}`,
    );
  };
  assert.equal(await page.locator('html').evaluate((e) => getComputedStyle(e).colorScheme), 'dark');
  for (const sel of ['html', 'body', '.site-header', '.panel', '.upload-zone', '.tray-piece'])
    await dark(sel);
  await uploadBoardPhoto(page);
  await dark('.board-stage');
  await button('Edit cells').click();
  await dark('dialog[open]');
  await button('Clear grid').click();
  await dark('.editor-stage .cell-square', 'fill');
  await button('Cancel').click();
  await page
    .getByRole('dialog', { name: 'Review upload' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await page.getByRole('link', { name: /^Collection/ }).click();
  await dark('.collection-panel');
  await button('Import grids').click();
  await dark('.import-drop');
  await button('Paste or link').click();
  await dark('textarea');

  // Before the app bundle or stylesheet arrives there is still a dark canvas.
  await page.route(/\/assets\/.*\.(js|css)$/, (route) => route.abort());
  await page.reload();
  await dark('html');
});

test('vivid piece swatches and the dark P outline are consistent in the tray and game', async (t) => {
  const { PIECES } = await import('../../src/core/puzzle.js');
  const { PIECE_OUTLINE } = await import('../../src/core/themes.js');
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board' });
  const p = game.getByRole('button', { name: 'P piece, in tray' });
  assert.equal(await p.locator('rect').first().getAttribute('fill'), PIECES.P.color);
  assert.equal(await p.locator('rect').first().getAttribute('stroke'), PIECE_OUTLINE);
  assert.equal(await p.locator('.piece-outline').getAttribute('stroke'), PIECE_OUTLINE);
  const f = game.getByRole('button', { name: 'F piece, in tray' });
  assert.equal(await f.locator('rect').first().getAttribute('fill'), PIECES.F.color);
  await p.click();
  await f.click();
  const placed = game.locator('.field-piece[data-letter="P"]');
  assert.equal(await placed.locator('rect').first().getAttribute('stroke'), 'none');
  assert.equal(await placed.locator('.piece-outline').getAttribute('stroke'), PIECE_OUTLINE);
  assert.equal(await placed.locator('text').count(), 0, 'pieces on the playing board have no letters');
  await page.getByRole('button', { name: 'Quick guide' }).click();
  await page.getByRole('button', { name: 'View lid solution' }).click();
  const board = page.getByRole('dialog', { name: 'Pack-away grid' }).locator('.puzzle-board');
  assert.equal(await board.locator('[data-cell="40"] rect').getAttribute('stroke'), PIECE_OUTLINE);
  assert.equal(await board.locator('[data-cell="40"] text').getAttribute('fill'), PIECES.P.ink);
});
