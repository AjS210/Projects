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
  const { THEMES, WOODS } = await import('../../src/core/themes.js');
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const settingsLink = page.getByRole('link', { name: 'Settings', exact: true });
  const tile = (letter) => game.getByRole('button', { name: new RegExp(`^${letter} piece,`) });
  await tile('F').click();
  const draft = await page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY);
  await settingsLink.click();
  const themes = page.getByRole('group', { name: 'Themes' });
  await themes.waitFor();
  assert.equal(await themes.getByRole('radio').count(), 11);
  assert.ok(await themes.getByRole('radio', { name: 'Default Rainbow' }).isChecked());
  assert.ok((await themes.boundingBox()).y < (await page.getByRole('switch', { name: 'Touch controls' }).boundingBox()).y);
  const species = themes.getByLabel('Wood species');
  assert.deepEqual(await species.locator('option').allTextContents(), WOODS.map((w) => w.name));
  assert.equal(await themes.getByRole('radio', { name: 'Autumn Iron' }).count(), 0);
  for (const width of [393, 844]) {
    await page.setViewportSize({ width, height: 844 });
    const grid = await themes.locator('.theme-options').boundingBox();
    const wood = await themes.locator('.theme-option-wood').boundingBox();
    const choice = await themes.locator('.theme-option-wood .theme-choice').boundingBox();
    const details = await themes.locator('.wood-details').boundingBox();
    assert.ok(Math.abs(wood.width - grid.width) < 1);
    assert.ok(details.x >= choice.x + choice.width - 1);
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
    if (theme.id === 'rainbow' || theme.id === 'gray' || theme.id === 'denim') {
      assert.equal(await traySvg.locator('pattern').count(), 0);
      assert.equal(await boardSvg.locator('pattern').count(), 0);
      if (theme.id === 'gray') {
        const colors = await game.locator('.tray-piece > svg:not(.tray-check)').evaluateAll((els) => els.map((el) => el.querySelector('rect').getAttribute('fill')));
        assert.equal(new Set(colors).size, 12);
        assert.ok(colors.includes('#000000') && colors.includes('#ffffff'));
      }
    } else {
      const expected = theme.id === 'wood' ? 'oak' : theme.texture;
      for (const svg of [traySvg, boardSvg]) {
        const image = svg.locator('pattern image');
        assert.match(await image.getAttribute('href'), new RegExp(`/textures/${expected}\\.jpg$`));
        assert.equal((await page.request.get(new URL(await image.getAttribute('href'), page.url()).href)).status(), 200);
        if (theme.id === 'wood') {
          assert.equal(await image.getAttribute('opacity'), '1');
          assert.equal(await svg.locator('path').count(), 1); // Normal outline only; no bevel.
          assert.equal(await svg.locator('path.piece-outline').count(), 1);
        }
      }
    }
    await settingsLink.click();
  }
  for (const wood of WOODS) {
    await species.selectOption(wood.id);
    assert.ok(await themes.getByRole('radio', { name: 'Wood-grain Pieces' }).isChecked());
    assert.equal((await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SETTINGS_KEY)).wood, wood.id);
    if (wood.approximation) assert.match(await themes.locator('.wood-note').innerText(), /approximation/);
    await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
    await game.waitFor();
    const img = game.locator('.field-piece[data-letter="F"] pattern image');
    assert.match(await img.getAttribute('href'), new RegExp(`/textures/${wood.id}\\.jpg$`));
    assert.equal((await page.request.get(new URL(await img.getAttribute('href'), page.url()).href)).status(), 200);
    await settingsLink.click();
  }
  await species.selectOption('cocobolo');
  assert.match(await themes.locator('.wood-note').innerText(), /tinted poplar burl/);
  await page.reload();
  assert.equal(await species.inputValue(), 'cocobolo');
  assert.ok(await themes.getByRole('radio', { name: 'Wood-grain Pieces' }).isChecked());
  await page.getByRole('link', { name: 'Gameboard', exact: true }).click();
  assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY), draft);
  const from = await center(game.locator('[data-piece="F"]').first());
  const to = await center(game.locator('[data-square="45"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = page.locator('.drag-ghost');
  await ghost.waitFor();
  assert.match(await ghost.locator('pattern image').getAttribute('href'), /\/textures\/cocobolo\.jpg$/);
  assert.equal(await ghost.locator('path').count(), 1);
  assert.equal(await ghost.locator('path.piece-outline').count(), 1);
  await page.mouse.up();
  assert.equal(await game.locator('.field-piece[data-letter="F"]').count(), 1);
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '3×20 Frame', exact: true }).click();
  assert.match(await tile('F').locator('pattern image').getAttribute('href'), /\/textures\/cocobolo\.jpg$/);
  await page.setViewportSize({ width: 844, height: 390 });
  assert.match(await tile('F').locator('pattern image').getAttribute('href'), /\/textures\/cocobolo\.jpg$/);
});

test('lid textures stay attached to pieces in the tray, board and drag preview', async (t) => {
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Wood-grain Pieces' }).check();
  await page.getByLabel('Wood species').selectOption('cocobolo');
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
