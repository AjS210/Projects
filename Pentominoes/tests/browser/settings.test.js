import test from 'node:test';
import assert from 'node:assert/strict';
import { openPhone } from './site.js';
import { DRAFT_KEY } from '../../src/core/gameDraft.js';
import { DEFAULT_SETTINGS, SETTINGS_KEY } from '../../src/core/settings.js';
import { turnPiece } from '../../src/core/game.js';

const center = async (loc) => { const r = await loc.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };

test('settings persist, independently control gestures and buttons, and protect X group diagrams', async (t) => {
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const settingsLink = page.getByRole('link', { name: 'Settings', exact: true });
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const box = await settingsLink.boundingBox();
    assert.ok(Math.abs(box.width - box.height) < 1 && box.width >= 44 && box.x + box.width <= width, `${width}: accessible square settings button fits`);
    assert.ok(await settingsLink.locator('svg').isVisible());
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const draft = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), DRAFT_KEY);
  const tile = (l) => game.getByRole('button', { name: new RegExp(`^${l} piece,`) });
  const boardPiece = (l) => game.locator(`[data-piece="${l}"]`).first();
  await tile('F').tap();
  let before = await draft();
  await boardPiece('F').tap(); await boardPiece('F').tap(); await boardPiece('F').tap();
  await game.getByText(/F flipped left to right/).waitFor({ state: 'attached' });
  await page.waitForTimeout(400);
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'horizontal'), 'triple tap only mirrors horizontally');
  before = await draft();
  await boardPiece('F').tap(); await boardPiece('F').tap();
  await game.getByText(/F flipped top to bottom/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'vertical'));
  before = await draft();
  await boardPiece('F').tap();
  await game.getByText(/F rotated clockwise/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'rotate'));
  before = await draft();
  await settingsLink.tap();
  const touch = page.getByRole('switch', { name: 'Touch controls' });
  const buttons = page.getByRole('switch', { name: 'Button controls' });
  const xpositions = page.getByRole('switch', { name: 'Show X-piece position diagrams' });
  assert.ok(await touch.isChecked()); assert.ok(await buttons.isChecked()); assert.ok(!(await xpositions.isChecked()));
  await touch.uncheck();
  await page.getByRole('link', { name: 'Gameboard' }).tap();
  await boardPiece('F').tap(); await boardPiece('F').tap(); await boardPiece('F').tap();
  await page.waitForTimeout(400);
  assert.deepEqual(await draft(), before, 'disabled touch gestures select without transforming');
  await game.getByRole('button', { name: 'Flip horizontal', exact: true }).tap();
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'horizontal'), 'buttons still work');
  const start = await center(boardPiece('F'));
  const end = await center(game.locator('[data-square="48"]'));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.notDeepEqual((await draft()).pieces.F.at, before.pieces.F.at, 'dragging remains available when gestures are off');
  await settingsLink.click();
  await touch.check(); await buttons.uncheck();
  await page.reload();
  assert.ok(await touch.isChecked()); assert.ok(!(await buttons.isChecked()));
  await page.getByRole('link', { name: 'Gameboard' }).tap();
  assert.equal(await game.getByRole('group', { name: 'Turn selected board piece' }).count(), 0);
  before = await draft();
  await boardPiece('F').tap();
  await game.getByText(/F rotated clockwise/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'rotate'), 'gestures still work when buttons hidden');
  await settingsLink.tap();
  await touch.uncheck();
  assert.deepEqual(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SETTINGS_KEY), { ...DEFAULT_SETTINGS, touchControls: false, buttonControls: false, showXPositions: false });
  await page.getByRole('link', { name: 'Collection', exact: true }).tap();
  await page.getByText('X-piece groups', { exact: true }).tap();
  assert.equal(await page.locator('.x-group-options .x-position').count(), 0);
  const groups = page.locator('.x-group-options button');
  assert.ok(await groups.count() > 1);
  const labels = await groups.allInnerTexts();
  await groups.nth(1).tap();
  assert.equal(await groups.nth(1).getAttribute('aria-pressed'), 'true', 'filter still works without diagrams');
  await page.locator('.collection-frame-row .frame-select').tap();
  await page.getByRole('dialog', { name: 'Choose a collection frame' }).getByRole('button', { name: '3×20 Frame' }).tap();
  await page.getByText('X-piece groups', { exact: true }).tap();
  assert.equal(await page.locator('.x-group-options .x-position').count(), 0, '3×20 positions remain hidden');
  const longLabels = await page.locator('.x-group-options button').allInnerTexts();
  await settingsLink.tap(); await xpositions.check();
  await page.getByRole('link', { name: 'Collection', exact: true }).tap();
  await page.getByText('X-piece groups', { exact: true }).tap();
  assert.ok(await page.locator('.x-group-options .x-position').count() > 0, 'user can opt into diagrams');
  assert.deepEqual(await page.locator('.x-group-options button').allInnerTexts(), labels, 'groups and counts unchanged');
  await page.locator('.collection-frame-row .frame-select').tap();
  await page.getByRole('dialog', { name: 'Choose a collection frame' }).getByRole('button', { name: '3×20 Frame' }).tap();
  await page.getByText('X-piece groups', { exact: true }).tap();
  assert.ok(await page.locator('.x-group-options .x-position').count() > 0);
  assert.deepEqual(await page.locator('.x-group-options button').allInnerTexts(), longLabels, '3×20 group totals unchanged');
  await settingsLink.tap(); await xpositions.uncheck();
  await page.reload();
  assert.ok(!(await xpositions.isChecked()));
});

test('all piece themes, wood species, previews and drag art persist without changing the game', async (t) => {
  const { THEMES, WOODS, pieceAppearance } = await import('../../src/core/themes.js');
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const settingsLink = page.getByRole('link', { name: 'Settings', exact: true });
  const tile = (letter) => game.getByRole('button', { name: new RegExp(`^${letter} piece,`) });
  await tile('F').click();
  const draft = await page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY);
  await settingsLink.click();
  const themes = page.getByRole('group', { name: 'Themes' });
  await themes.waitFor();
  assert.equal(await themes.getByRole('radio').count(), 14);
  assert.equal(await themes.getByRole('radio', { name: 'Wood-grain Pieces' }).count(), 0);
  assert.ok(await themes.getByRole('radio', { name: 'Default Rainbow' }).isChecked());
  assert.ok((await themes.boundingBox()).y < (await page.getByRole('switch', { name: 'Touch controls' }).boundingBox()).y);
  assert.equal(await themes.getByLabel('Wood species').count(), 0);
  assert.equal(await themes.getByRole('link', { name: 'Texture details & credits' }).count(), 1);
  assert.equal(await themes.getByRole('radio', { name: 'Autumn Iron' }).count(), 0);
  for (const width of [393, 844]) {
    await page.setViewportSize({ width, height: 844 });
    const grid = await themes.locator('.theme-options').boundingBox();
    const wood = await themes.locator('.theme-option-wood').boundingBox();
    assert.ok(wood.width < grid.width * 0.6);
    assert.ok(wood.y > (await themes.locator('.theme-option').nth(9).boundingBox()).y);
  }
  await page.setViewportSize({ width: 393, height: 844 });
  for (const theme of THEMES) {
    await themes.getByRole('radio', { name: theme.name, exact: true }).check();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SETTINGS_KEY);
    assert.equal(stored?.theme ?? 'rainbow', theme.id);
    await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
    await game.waitFor();
    assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY), draft, `${theme.name}: draft unchanged`);
    const traySvg = tile('I').locator('svg');
    const boardSvg = game.locator('.field-piece[data-letter="F"]');
    if (theme.id === 'rainbow' || theme.id === 'gray' || theme.id === 'denim' || theme.id === 'arcade') {
      assert.equal(await traySvg.locator('pattern').count(), 0);
      assert.equal(await boardSvg.locator('pattern').count(), 0);
      if (theme.id === 'gray') {
        const colors = await game.locator('.tray-piece > svg:not(.tray-check)').evaluateAll((els) => els.map((el) => el.querySelector('rect').getAttribute('fill')));
        assert.equal(new Set(colors).size, 12);
        assert.ok(colors.includes('#000000') && colors.includes('#ffffff'));
      }
    } else {
      for (const [svg, letter] of [[traySvg, 'I'], [boardSvg, 'F']]) {
        const expected = pieceAppearance(letter, theme.id).texture;
        const image = svg.locator('pattern image');
        assert.match(await image.getAttribute('href'), new RegExp(`/textures/${expected}\\.jpg\\?v=[a-f0-9]{16}$`));
        assert.equal((await page.request.get(new URL(await image.getAttribute('href'), page.url()).href)).status(), 200);
        if (theme.id === 'wood-tones' || theme.id === 'mosaic' || theme.id === 'paint') {
          assert.equal(await image.getAttribute('opacity'), '1');
          assert.equal(await svg.locator('path').count(), 1); // Normal outline only; no bevel.
          assert.equal(await svg.locator('path.piece-outline').count(), 1);
        }
      }
    }
    for (const svg of [traySvg, boardSvg]) {
      assert.equal(await svg.locator('path.piece-outline').getAttribute('stroke'), '#0b0b0b');
      assert.equal(await svg.locator('path.piece-outline').getAttribute('stroke-opacity'), '1');
    }
    await settingsLink.click();
  }
  await themes.getByRole('radio', { name: 'Hardwoods' }).check();
  await page.reload();
  assert.ok(await themes.getByRole('radio', { name: 'Hardwoods' }).isChecked());
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY), draft);
  for (const [index, letter] of [...'FILNPTUVWXYZ'].entries()) {
    const img = letter === 'F' ? game.locator('.field-piece[data-letter="F"] pattern image') : tile(letter).locator('pattern image');
    const src = await img.getAttribute('href');
    assert.match(src, new RegExp(`/textures/wood-tone-${WOODS[index].id}\\.jpg\\?v=[a-f0-9]{16}$`));
    assert.equal((await page.request.get(new URL(src, page.url()).href)).status(), 200);
  }
  const from = await center(game.locator('[data-piece="F"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost');
  await ghost.waitFor();
  assert.match(await ghost.locator('pattern image').getAttribute('href'), /\/textures\/wood-tone-ebony\.jpg\?v=[a-f0-9]{16}$/);
  assert.equal(await ghost.locator('path').count(), 1);
  assert.equal(await ghost.locator('path.piece-outline').count(), 1);
  await page.mouse.up();
  assert.equal(await game.locator('.field-piece[data-letter="F"]').count(), 1);
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '3×20 Frame', exact: true }).click();
  assert.match(await tile('F').locator('pattern image').getAttribute('href'), /\/textures\/wood-tone-ebony\.jpg\?v=[a-f0-9]{16}$/);
  await page.setViewportSize({ width: 844, height: 390 });
  assert.match(await tile('F').locator('pattern image').getAttribute('href'), /\/textures\/wood-tone-ebony\.jpg\?v=[a-f0-9]{16}$/);
});

test('lid textures stay attached to pieces in the tray, board and drag preview', async (t) => {
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Hardwoods' }).check();
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const tile = (letter) => game.getByRole('button', { name: new RegExp(`^${letter} piece,`) });
  const trayPattern = tile('F').locator('pattern');
  const initial = await trayPattern.getAttribute('patternTransform');
  assert.equal(Number(await trayPattern.getAttribute('width')), 80);
  assert.equal(Number(await trayPattern.getAttribute('height')), 48);
  await tile('F').click();
  const boardPattern = game.locator('.field-piece[data-letter="F"] pattern');
  assert.equal(await boardPattern.getAttribute('patternTransform'), initial);
  const from = await center(game.locator('[data-piece="F"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost pattern');
  await ghost.waitFor({ state: 'attached' });
  assert.equal(await ghost.getAttribute('patternTransform'), initial);
  await page.mouse.up();
  assert.equal(await boardPattern.getAttribute('patternTransform'), initial, 'moving does not change the texture');
  await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
  const rotated = await boardPattern.getAttribute('patternTransform');
  assert.notEqual(rotated, initial, 'texture rotates with the piece');
  await page.reload();
  assert.equal(await boardPattern.getAttribute('patternTransform'), rotated, 'orientation survives reload');
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '3×20 Frame', exact: true }).click();
  assert.equal(await tile('F').locator('pattern').getAttribute('patternTransform'), initial);
  await tile('F').click();
  assert.equal(await boardPattern.getAttribute('patternTransform'), initial, 'same piece texture on another frame');
  await page.setViewportSize({ width: 844, height: 390 });
  assert.equal(await boardPattern.getAttribute('patternTransform'), initial);
});

test('ebony uses the updated content fingerprint in swatches, board, tray and drag preview', async (t) => {
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const expected = createHash('sha256').update(await readFile(new URL('../../public/textures/wood-tone-ebony.jpg', import.meta.url))).digest('hex').slice(0, 16);
  const page = await openPhone(t);
  // Simulate a stale response cached at the old, unversioned URL.
  let oldRequests = 0;
  await page.route(/\/textures\/wood-tone-ebony\.jpg$/, async (route) => { oldRequests++; await route.fulfill({ status: 404 }); });
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Hardwoods' }).check();
  const swatch = page.locator('.theme-option-wood .theme-swatches i').first();
  assert.match(await swatch.evaluate((el) => getComputedStyle(el).backgroundImage), new RegExp(`wood-tone-ebony\\.jpg\\?v=${expected}`));
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const tile = game.getByRole('button', { name: /^F piece,/ });
  const src = await tile.locator('pattern image').getAttribute('href');
  assert.ok(src.endsWith(`/textures/wood-tone-ebony.jpg?v=${expected}`));
  const response = await page.request.get(new URL(src, page.url()).href);
  assert.equal(response.status(), 200);
  assert.equal(createHash('sha256').update(await response.body()).digest('hex').slice(0, 16), expected);
  await tile.click();
  assert.equal(await game.locator('.field-piece[data-letter="F"] pattern image').getAttribute('href'), src);
  await page.evaluate(async (url) => { const image = new Image(); image.src = url; await image.decode(); }, src);
  const jpeg = (await import('jpeg-js')).default;
  const { data } = jpeg.decode(await game.locator('.field-art').screenshot({ type: 'jpeg', quality: 95 }), { useTArray: true });
  let warmPixels = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 75 && data[i] - data[i + 2] > 25) warmPixels++;
  assert.ok(warmPixels > 30, 'the rendered board shows warm brown grain, not the old gray image');
  const from = await center(game.locator('[data-piece="F"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost');
  await ghost.waitFor();
  assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
  await page.mouse.up();
  assert.equal(oldRequests, 0, 'no component uses the stale unversioned image');
});

test('dyed leather uses muted colors over the warm leather in swatches, board, and drag preview', async (t) => {
  const { pieceAppearance } = await import('../../src/core/themes.js');
  const page = await openPhone(t);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const themes = page.getByRole('group', { name: 'Themes' });
  await themes.getByRole('radio', { name: 'Dyed Leather' }).check();
  const swatch = themes.getByRole('radio', { name: 'Dyed Leather' }).locator('..').locator('.theme-swatches i').first();
  assert.match(await swatch.evaluate((el) => getComputedStyle(el).backgroundImage), /textures\/leather\.jpg\?v=/);
  await page.reload();
  assert.ok(await themes.getByRole('radio', { name: 'Dyed Leather' }).isChecked());
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const tile = game.getByRole('button', { name: /^F piece,/ });
  const image = tile.locator('pattern image');
  const src = await image.getAttribute('href');
  assert.match(src, /\/textures\/leather\.jpg\?v=[a-f0-9]{16}$/);
  assert.equal(await image.getAttribute('opacity'), '0.38');
  assert.equal(await tile.locator('pattern rect').getAttribute('fill'), pieceAppearance('F', 'leather').color);
  const matrix = await tile.locator('pattern').getAttribute('patternTransform');
  await tile.click();
  const piece = game.locator('.field-piece[data-letter="F"]');
  assert.equal(await piece.locator('pattern image').getAttribute('href'), src);
  assert.equal(await piece.locator('pattern').getAttribute('patternTransform'), matrix);
  const from = await center(game.locator('[data-piece="F"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost pattern');
  await ghost.waitFor({ state: 'attached' });
  assert.equal(await ghost.locator('image').getAttribute('href'), src);
  assert.equal(await ghost.getAttribute('patternTransform'), matrix);
  await page.mouse.up();
});

test('retired wood selection migrates and refreshed clay and ocean textures persist', async (t) => {
  const page = await openPhone(t);
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ theme: 'wood' })), SETTINGS_KEY);
  await page.reload();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  assert.ok(await page.getByRole('radio', { name: 'Hardwoods' }).isChecked());
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  for (const [name, asset, opacity] of [['Desert Clay', 'clay-smooth', '0.38'], ['Ocean Stone', 'ocean-water', '0.42']]) {
    await page.getByRole('radio', { name, exact: true }).check();
    await page.reload();
    assert.ok(await page.getByRole('radio', { name, exact: true }).isChecked());
    await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
    const tile = game.getByRole('button', { name: /^F piece,/ });
    const trayPattern = tile.locator('pattern');
    const src = await trayPattern.locator('image').getAttribute('href');
    assert.match(src, new RegExp(`/textures/${asset}\\.jpg\\?v=[a-f0-9]{16}$`));
    assert.equal(await trayPattern.locator('image').getAttribute('opacity'), opacity);
    const matrix = await trayPattern.getAttribute('patternTransform');
    await tile.click();
    const pattern = game.locator('.field-piece[data-letter="F"] pattern');
    assert.equal(await pattern.locator('image').getAttribute('href'), src);
    assert.equal(await pattern.getAttribute('patternTransform'), matrix);
    const from = await center(game.locator('[data-piece="F"]').first());
    const to = await center(game.locator('[data-square="45"]'));
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
    const ghost = page.locator('.drag-ghost pattern');
    await ghost.waitFor({ state: 'attached' });
    assert.equal(await ghost.locator('image').getAttribute('href'), src);
    assert.equal(await ghost.getAttribute('patternTransform'), matrix);
    await page.mouse.up();
    await game.getByRole('button', { name: /Return to tray/ }).click();
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
  }
});

test('replacement themes retain saved choices, fixed textures, and dark outlines through drag and rotation', async (t) => {
  const page = await openPhone(t);
  for (const [id, name, texture] of [['garden', 'Mossy Garden', 'moss-garden'], ['metal', 'Metallic Alloy', 'metal-shine'], ['mosaic', 'Stone Tiles', 'veined-stone-f'], ['paint', 'Pastel Woods', 'pastel-wood-f']]) {
    await page.evaluate(([key, id]) => localStorage.setItem(key, JSON.stringify({ theme: id })), [SETTINGS_KEY, id]);
    await page.reload();
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    assert.ok(await page.getByRole('radio', { name, exact: true }).isChecked());
    await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
    const game = page.getByRole('region', { name: 'Game board', exact: true });
    const tile = game.getByRole('button', { name: /^F piece,/ });
    const tray = tile.locator('pattern');
    const src = await tray.locator('image').getAttribute('href');
    assert.match(src, new RegExp(`/textures/${texture}\\.jpg\\?v=[a-f0-9]{16}$`));
    const initial = await tray.getAttribute('patternTransform');
    await tile.click();
    const board = game.locator('.field-piece[data-letter="F"]');
    assert.equal(await board.locator('pattern image').getAttribute('href'), src);
    assert.equal(await board.locator('pattern').getAttribute('patternTransform'), initial);
    assert.equal(await board.locator('.piece-outline').getAttribute('stroke'), '#0b0b0b');
    const from = await center(game.locator('[data-piece="F"]').first());
    const to = await center(game.locator('[data-square="45"]'));
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
    const ghost = page.locator('.drag-ghost');
    await ghost.waitFor();
    assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
    assert.equal(await ghost.locator('pattern').getAttribute('patternTransform'), initial);
    assert.equal(await ghost.locator('.piece-outline').getAttribute('stroke'), '#0b0b0b');
    await page.mouse.up();
    await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
    assert.notEqual(await board.locator('pattern').getAttribute('patternTransform'), initial);
    await game.getByRole('button', { name: /Return to tray/ }).click();
  }
});

test('revised materials use current texture fingerprints in swatches and preserve saved theme IDs', async (t) => {
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const page = await openPhone(t);
  for (const [id, name, asset] of [['garden', 'Mossy Garden', 'moss-garden'], ['metal', 'Metallic Alloy', 'metal-shine'], ['mosaic', 'Stone Tiles', 'veined-stone-f'], ['paint', 'Pastel Woods', 'pastel-wood-f'], ['wood-tones', 'Hardwoods', 'wood-tone-ebony']]) {
    await page.evaluate(([key, id]) => localStorage.setItem(key, JSON.stringify({ theme: id })), [SETTINGS_KEY, id]);
    await page.reload();
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    const radio = page.getByRole('radio', { name, exact: true });
    assert.ok(await radio.isChecked());
    const hash = createHash('sha256').update(await readFile(new URL(`../../public/textures/${asset}.jpg`, import.meta.url))).digest('hex').slice(0, 16);
    const background = await radio.locator('xpath=ancestor::label').locator('.theme-swatches i').first().evaluate((el) => getComputedStyle(el).backgroundImage);
    assert.ok(background.includes(`${asset}.jpg?v=${hash}`), `${name} swatch uses current image`);
    await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
    const tray = page.getByRole('region', { name: 'Game board', exact: true }).getByRole('button', { name: /^F piece,/ });
    assert.ok((await tray.locator('pattern image').getAttribute('href')).endsWith(`${asset}.jpg?v=${hash}`));
  }
});

test('arcade and glass edge treatments and lid textures persist through play', async (t) => {
  const page = await openPhone(t);
  for (const [name, id, edge] of [['Retro Arcade', 'arcade', 'arcade-blocks'], ['Sea Glass', 'sea-glass', 'sea-glass-edge']]) {
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await page.getByRole('radio', { name, exact: true }).check();
    await page.reload();
    assert.ok(await page.getByRole('radio', { name, exact: true }).isChecked());
    assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).theme, SETTINGS_KEY), id);
    await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
    const game = page.getByRole('region', { name: 'Game board', exact: true });
    const tile = game.getByRole('button', { name: /^F piece,/ });
    const trayPattern = tile.locator('pattern');
    const initial = id === 'arcade' ? null : await trayPattern.getAttribute('patternTransform');
    const src = id === 'arcade' ? null : await trayPattern.locator('image').getAttribute('href');
    await tile.locator(`.${edge}`).waitFor({ state: 'attached' });
    assert.equal(await tile.locator(`.${edge}`).count(), 1);
    if (id === 'sea-glass') {
      assert.equal(await tile.locator('.sea-glass-edge').getAttribute('stroke'), '#102c37');
      assert.match(await tile.locator('.sea-glass-edge').getAttribute('filter'), /^url\(#/);
      assert.equal(await tile.locator('feGaussianBlur').count(), 1);
      assert.equal(await tile.locator('.sea-glass-edge').locator('..').locator('path').count(), 1);
    }
    if (id === 'arcade') {
      assert.equal(await tile.locator('.arcade-blocks > g').count(), 5);
      assert.equal(await tile.locator('pattern').count(), 0);
    }
    assert.equal(await tile.locator('.piece-outline').getAttribute('stroke'), '#0b0b0b');
    await tile.click();
    const board = game.locator('.field-piece[data-letter="F"]');
    assert.equal(await board.locator(`.${edge}`).count(), 1);
    if (src) {
      assert.equal(await board.locator('pattern image').getAttribute('href'), src);
      assert.equal(await board.locator('pattern').getAttribute('patternTransform'), initial);
    }
    const from = await center(game.locator('[data-piece="F"]').first());
    const to = await center(game.locator('[data-square="45"]'));
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
    const ghost = page.locator('.drag-ghost'); await ghost.waitFor();
    assert.equal(await ghost.locator(`.${edge}`).count(), 1);
    if (src) {
      assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
      assert.equal(await ghost.locator('pattern').getAttribute('patternTransform'), initial);
    }
    await page.mouse.up();
    await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
    if (src) assert.notEqual(await board.locator('pattern').getAttribute('patternTransform'), initial);
    await page.reload();
    assert.equal(await board.locator(`.${edge}`).count(), 1);
    await game.locator('[data-piece="F"]').first().click();
    await game.getByRole('button', { name: /Return to tray/ }).click();
  }
});

test('animal prints replace stained glass and stay fixed through play', async (t) => {
  const { ANIMAL_PRINTS } = await import('../../src/core/themes.js');
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const page = await openPhone(t);
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ theme: 'stained-glass', touchControls: false })), SETTINGS_KEY);
  await page.reload();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const themes = page.getByRole('group', { name: 'Themes' });
  assert.equal(await themes.getByRole('radio', { name: 'Stained Glass' }).count(), 0);
  assert.ok(await themes.getByRole('radio', { name: 'Animal Prints' }).isChecked());
  assert.equal(await page.getByRole('switch', { name: 'Touch controls' }).isChecked(), false);
  const swatches = themes.getByRole('radio', { name: 'Animal Prints' }).locator('xpath=ancestor::label').locator('.theme-swatches i');
  assert.equal(await swatches.count(), 12);
  for (const [index, print] of ANIMAL_PRINTS.entries()) {
    const hash = createHash('sha256').update(await readFile(new URL(`../../public/textures/${print.texture}.jpg`, import.meta.url))).digest('hex').slice(0, 16);
    assert.ok((await swatches.nth(index).evaluate((el) => getComputedStyle(el).backgroundImage)).includes(`${print.texture}.jpg?v=${hash}`));
  }
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const tile = (letter) => game.getByRole('button', { name: new RegExp(`^${letter} piece,`) });
  for (const [index, letter] of [...'FILNPTUVWXYZ'].entries()) {
    const image = tile(letter).locator('pattern image');
    assert.match(await image.getAttribute('href'), new RegExp(`/textures/${ANIMAL_PRINTS[index].texture}\\.jpg\\?v=[a-f0-9]{16}$`));
    assert.equal(await image.getAttribute('opacity'), '1');
    assert.equal(await tile(letter).locator('.piece-outline').getAttribute('stroke'), '#0b0b0b');
  }
  const initial = await tile('F').locator('pattern').getAttribute('patternTransform');
  const src = await tile('F').locator('pattern image').getAttribute('href');
  await tile('F').click();
  const board = game.locator('.field-piece[data-letter="F"]');
  assert.equal(await board.locator('pattern').getAttribute('patternTransform'), initial);
  assert.equal(await board.locator('pattern image').getAttribute('href'), src);
  const from = await center(game.locator('[data-piece="F"]').first()), to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost'); await ghost.waitFor();
  assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
  assert.equal(await ghost.locator('pattern').getAttribute('patternTransform'), initial);
  await page.mouse.up();
  await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
  const rotated = await board.locator('pattern').getAttribute('patternTransform');
  assert.notEqual(rotated, initial);
  await page.reload();
  assert.equal(await board.locator('pattern').getAttribute('patternTransform'), rotated);
  await game.locator('[data-piece="F"]').first().click();
  await game.getByRole('button', { name: 'Flip horizontal' }).click();
  assert.notEqual(await board.locator('pattern').getAttribute('patternTransform'), rotated);
});

test('stingray on I and wolf on Z keep their textures through play', async (t) => {
  const page = await openPhone(t);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Animal Prints', exact: true }).check();
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const tile = (letter) => game.getByRole('button', { name: new RegExp(`^${letter} piece,`) });
  assert.match(await tile('X').locator('pattern image').getAttribute('href'), /animal-cheetah\.jpg\?v=[a-f0-9]{16}$/);
  for (const [letter, asset] of [['I', 'animal-stingray'], ['Z', 'animal-wolf']]) {
    const tray = tile(letter).locator('pattern');
    const src = await tray.locator('image').getAttribute('href');
    assert.match(src, new RegExp(`/textures/${asset}\\.jpg\\?v=[a-f0-9]{16}$`));
    assert.equal((await page.request.get(new URL(src, page.url()).href)).status(), 200);
    const initial = await tray.getAttribute('patternTransform');
    await tile(letter).click();
    const board = game.locator(`.field-piece[data-letter="${letter}"]`);
    assert.equal(await board.locator('pattern image').getAttribute('href'), src);
    assert.equal(await board.locator('pattern').getAttribute('patternTransform'), initial);
    const from = await center(game.locator(`[data-piece="${letter}"]`).first());
    const to = await center(game.locator('[data-square="45"]'));
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
    const ghost = page.locator('.drag-ghost'); await ghost.waitFor();
    assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
    assert.equal(await ghost.locator('pattern').getAttribute('patternTransform'), initial);
    await page.mouse.up();
    await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
    const rotated = await board.locator('pattern').getAttribute('patternTransform');
    assert.notEqual(rotated, initial);
    await game.getByRole('button', { name: 'Flip horizontal', exact: true }).click();
    const flipped = await board.locator('pattern').getAttribute('patternTransform');
    assert.notEqual(flipped, rotated);
    await page.reload();
    assert.equal(await board.locator('pattern').getAttribute('patternTransform'), flipped);
    assert.equal(await board.locator('pattern image').getAttribute('href'), src);
    await game.locator(`[data-piece="${letter}"]`).first().click();
    await game.getByRole('button', { name: /Return to tray/ }).click();
  }
});

test('denser giraffe remains mapped to T in the swatch, tray, board and drag preview', async (t) => {
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const expected = createHash('sha256').update(await readFile(new URL('../../public/textures/animal-giraffe.jpg', import.meta.url))).digest('hex').slice(0, 16);
  const page = await openPhone(t);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const option = page.getByRole('radio', { name: 'Animal Prints', exact: true });
  await option.check();
  const swatch = option.locator('xpath=ancestor::label').locator('.theme-swatches i').nth(5);
  assert.ok((await swatch.evaluate((el) => getComputedStyle(el).backgroundImage)).includes(`animal-giraffe.jpg?v=${expected}`));
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const tile = game.getByRole('button', { name: /^T piece,/ });
  const pattern = tile.locator('pattern');
  const src = await pattern.locator('image').getAttribute('href');
  assert.ok(src.endsWith(`/textures/animal-giraffe.jpg?v=${expected}`));
  const initial = await pattern.getAttribute('patternTransform');
  await tile.click();
  const board = game.locator('.field-piece[data-letter="T"]');
  assert.equal(await board.locator('pattern image').getAttribute('href'), src);
  assert.equal(await board.locator('pattern').getAttribute('patternTransform'), initial);
  const from = await center(game.locator('[data-piece="T"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost'); await ghost.waitFor();
  assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
  assert.equal(await ghost.locator('pattern').getAttribute('patternTransform'), initial);
  await page.mouse.up();
  await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
  assert.notEqual(await board.locator('pattern').getAttribute('patternTransform'), initial);
});

test('high-detail red fox uses the current texture in fullscreen and stays attached to V', async (t) => {
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  const hash = createHash('sha256').update(await readFile(new URL('../../public/textures/animal-red-fox.jpg', import.meta.url))).digest('hex').slice(0, 16);
  const page = await openPhone(t);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const option = page.getByRole('radio', { name: 'Animal Prints', exact: true });
  await option.check();
  const swatch = option.locator('xpath=ancestor::label').locator('.theme-swatches i').nth(7);
  assert.ok((await swatch.evaluate((el) => getComputedStyle(el).backgroundImage)).includes(`animal-red-fox.jpg?v=${hash}`));
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const tile = game.getByRole('button', { name: /^V piece,/ });
  const src = await tile.locator('pattern image').getAttribute('href');
  assert.ok(src.endsWith(`/textures/animal-red-fox.jpg?v=${hash}`));
  const initial = await tile.locator('pattern').getAttribute('patternTransform');
  const size = await page.evaluate(async (url) => { const image = new Image(); image.src = url; await image.decode(); return [image.naturalWidth, image.naturalHeight]; }, src);
  assert.ok(size[0] >= 1300 && size[1] >= 800);
  await tile.click();
  const board = game.locator('.field-piece[data-letter="V"]');
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  await page.waitForFunction(() => document.fullscreenElement?.classList.contains('game-panel'));
  assert.equal(await board.locator('pattern image').getAttribute('href'), src);
  assert.equal(await board.locator('pattern').getAttribute('patternTransform'), initial);
  const from = await center(game.locator('[data-piece="V"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = game.locator('.drag-ghost'); await ghost.waitFor();
  assert.equal(await ghost.locator('pattern image').getAttribute('href'), src);
  assert.equal(await ghost.locator('pattern').getAttribute('patternTransform'), initial);
  await page.mouse.up();
  await game.getByRole('button', { name: 'Rotate 90° right (clockwise)' }).click();
  assert.notEqual(await board.locator('pattern').getAttribute('patternTransform'), initial);
  await game.getByRole('button', { name: 'Exit fullscreen' }).click();
  await page.waitForFunction(() => !document.fullscreenElement);
});
