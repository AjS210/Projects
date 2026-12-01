import test from 'node:test';
import assert from 'node:assert/strict';
import { openPhone } from './site.js';

const panel = (page) => page.getByRole('region', { name: 'Game board', exact: true });

test('native fullscreen keeps gameplay, frame picker, dialogs, and drag preview usable', async (t) => {
  const page = await openPhone(t);
  const game = panel(page);
  await game.getByRole('button', { name: 'X piece, in tray' }).click();
  const before = await game.locator('[data-square]').evaluateAll((els) => els.map((e) => e.dataset.piece).join(''));
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  await page.waitForFunction(() => document.fullscreenElement?.classList.contains('game-panel'));
  assert.ok(await game.getByRole('button', { name: 'Exit fullscreen' }).isVisible());
  assert.equal(await game.locator('[data-square]').evaluateAll((els) => els.map((e) => e.dataset.piece).join('')), before);
  await game.locator('.frame-select').click();
  const picker = page.getByRole('dialog', { name: 'Choose a gameboard' });
  assert.ok(await picker.isVisible());
  await picker.getByRole('button', { name: '8×8 · Center' }).click();
  assert.equal(await game.locator('[data-square]').count(), 64);
  await game.getByRole('button', { name: 'L piece, in tray' }).click();
  await game.getByRole('button', { name: 'Start over' }).click();
  const reset = page.getByRole('dialog', { name: 'Start a new game?' });
  assert.ok(await reset.isVisible());
  await reset.getByRole('button', { name: 'Keep playing' }).click();
  const tile = game.getByRole('button', { name: 'I piece, in tray' });
  const target = game.locator('[data-square="10"]');
  await tile.scrollIntoViewIfNeeded();
  const center = async (el) => { const r = await el.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const a = await center(tile), b = await center(target);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  const ghost = game.locator('.drag-ghost');
  assert.ok(await ghost.isVisible(), 'drag preview is inside the fullscreen element');
  assert.equal(await ghost.locator('rect[stroke="none"]').count(), 5, 'dragged pieces have no grid lines');
  assert.equal(await ghost.locator('text').count(), 0, 'dragged pieces have no letter');
  assert.equal(await ghost.locator('.piece-outline').count(), 1);
  await page.mouse.up();
  assert.equal(await game.locator('[data-piece="I"]').count(), 5);
  await game.getByRole('button', { name: 'Exit fullscreen' }).click();
  await page.waitForFunction(() => !document.fullscreenElement);
  assert.ok(await game.getByRole('button', { name: 'Enter fullscreen' }).isVisible());
  assert.equal(await game.locator('[data-piece="I"]').count(), 5);
  await page.reload();
  assert.equal(await game.locator('[data-piece="I"]').count(), 5);
});

test('denied fullscreen falls back to a dismissible game-only view', async (t) => {
  const page = await openPhone(t);
  await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false }));
  const game = panel(page);
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  assert.ok(await game.evaluate((el) => el.classList.contains('game-expanded')));
  assert.match(await game.locator('[role="status"]').first().innerText(), /system bars may remain visible/i);
  assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: 'Cancel' }).click();
  const tile = game.getByRole('button', { name: 'I piece, in tray' });
  await tile.scrollIntoViewIfNeeded();
  const center = async (el) => { const r = await el.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const from = await center(tile), to = await center(game.locator('[data-square="15"]'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 5 });
  assert.ok(await game.locator('.drag-ghost').isVisible(), 'drag preview stays above the expanded card');
  await page.mouse.up();
  assert.equal(await game.locator('[data-piece="I"]').count(), 5);
  await page.keyboard.press('Escape');
  assert.ok(await game.getByRole('button', { name: 'Enter fullscreen' }).isVisible());
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
});

test('saving a completed fullscreen game opens its confirmation and keeps the game visible', async (t) => {
  const { readFileSync } = await import('node:fs');
  const { LETTERS } = await import('../../src/core/puzzle.js');
  const { DRAFT_KEY } = await import('../../src/core/gameDraft.js');
  const line = readFileSync(new URL('../../reference/isomer-design/3x20.txt', import.meta.url), 'utf8').split('\n')[0];
  const cells = line.trim().split(/\s+/).slice(1).join('');
  const pieces = Object.fromEntries(LETTERS.map((letter) => {
    const points = [...cells].flatMap((c, i) => c === letter ? [[i % 20, Math.floor(i / 20)]] : []);
    const x = Math.min(...points.map((p) => p[0])), y = Math.min(...points.map((p) => p[1]));
    return [letter, { points: points.map(([a, b]) => [a - x, b - y]), at: [x, y] }];
  }));
  const page = await openPhone(t);
  await page.evaluate(([key, draft]) => sessionStorage.setItem(key, JSON.stringify(draft)), [DRAFT_KEY, { boardId: '3x20', pieces, stack: LETTERS }]);
  await page.reload();
  const game = panel(page);
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  await page.waitForFunction(() => !!document.fullscreenElement);
  await game.getByRole('button', { name: 'Save solution' }).click();
  const save = page.getByRole('dialog', { name: 'Save Solution #1' });
  assert.ok(await save.isVisible());
  await save.getByRole('button', { name: 'Save to collection' }).click();
  await save.waitFor({ state: 'detached' });
  assert.ok(await game.getByRole('button', { name: 'View entry' }).isVisible());
  await game.getByRole('button', { name: 'View entry' }).click();
  const entry = page.getByRole('dialog', { name: 'Solution #1' });
  assert.ok(await entry.isVisible());
  await entry.getByRole('button', { name: 'Close dialog' }).click();
  await page.evaluate(() => document.exitFullscreen());
  await game.getByRole('button', { name: 'Enter fullscreen' }).waitFor();
});

test('landscape long boards and tray fit in fullscreen with controls on or off', async (t) => {
  const page = await openPhone(t);
  await page.setViewportSize({ width: 844, height: 390 });
  const game = panel(page);
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '5×12 Frame' }).click();
  for (const enabled of [true, false]) {
    if (!enabled) {
      await page.getByRole('link', { name: 'Settings' }).click();
      await page.getByRole('switch', { name: 'Button controls' }).uncheck();
      await page.getByRole('link', { name: 'Gameboard' }).click();
    }
    await game.getByRole('button', { name: 'Enter fullscreen' }).click();
    const tray = await game.locator('.game-tray').boundingBox();
    const board = await game.locator('.game-plane').boundingBox();
    assert.ok(tray.y + tray.height <= 391, `tray visible, buttons ${enabled}`);
    const kit = await game.locator('.game-kit').boundingBox();
    assert.ok(board.y >= 0 && board.y + board.height <= kit.y, `board clears all controls, buttons ${enabled}`);
    await game.getByRole('button', { name: 'Exit fullscreen' }).click();
  }
});

test('fullscreen 8×8 landscape keeps enlarged square tray tiles close together', async (t) => {
  const page = await openPhone(t);
  await page.setViewportSize({ width: 780, height: 362 });
  const game = panel(page);
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '8×8 · Center' }).click();
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  const boxes = await game.locator('.tray-piece').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  const board = await game.locator('.game-frame').boundingBox();
  assert.ok(board.height >= 337, 'board retains full-height layout');
  assert.ok(boxes.every((b) => b.width > 76 && Math.abs(b.width - b.height) < 1));
  assert.ok(boxes[2].top - boxes[0].bottom <= 12 && boxes[4].top - boxes[2].bottom <= 12);
  assert.ok(boxes[8].top - boxes[6].bottom <= 12 && boxes[10].top - boxes[8].bottom <= 12);
  await game.getByRole('button', { name: 'Exit fullscreen' }).click();
});

test('portrait fullscreen keeps upright long frames and their left trays on screen', async (t) => {
  const page = await openPhone(t);
  const game = panel(page);
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  for (const [name, columns, rows] of [['3×20 Frame', 20, 3], ['4×15 Frame', 15, 4], ['5×12 Frame', 12, 5]]) {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
    const board = await game.locator('.game-plane').boundingBox();
    const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    assert.ok(Math.abs(board.width / rows - board.height / columns) < 0.1);
    assert.ok(board.x >= 0 && board.x + board.width <= 390 && board.y + board.height <= 844, `${name}: board fits`);
    assert.ok(tiles.every((b) => b.right <= board.x));
    assert.equal(new Set(tiles.map((b) => b.x)).size, 1);
    assert.equal(new Set(tiles.map((b) => b.y)).size, 12);
    assert.ok(tiles.every((b) => b.top >= 0 && b.bottom <= 844));
  }
});

test('fullscreen tray action stays beside its label on the left without covering the board', async (t) => {
  const page = await openPhone(t);
  const game = panel(page);
  for (const viewport of [{ width: 390, height: 844 }, { width: 915, height: 412 }, { width: 480, height: 320 }]) {
    await page.setViewportSize(viewport);
    await game.getByRole('button', { name: 'Enter fullscreen' }).click();
    await game.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
    for (const name of ['3×20 Frame', '4×15 Frame', '5×12 Frame', '6×10 Frame', '8×8 · Center']) {
      await game.locator('.frame-select').click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const title = await game.locator('.tray-heading h3').boundingBox();
      const button = await game.getByRole('button', { name: 'Return to tray' }).boundingBox();
      const field = await game.locator('.game-frame').boundingBox();
      const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
      assert.ok(button.x >= title.x + title.width && button.x - title.x - title.width <= 12, `${name} button beside label`);
      assert.ok(title.x < viewport.width / 2 && button.x + button.width <= viewport.width, `${name} on left`);
      assert.ok(!overlaps(button, field), `${name} button clears field`);
      if (viewport.width < viewport.height && name !== '6×10 Frame' && !name.startsWith('8×8')) {
        const tile = await game.locator('.tray-piece').first().boundingBox();
        assert.ok(Math.abs(field.x + field.width / 2 - (tile.x + tile.width + 4 + viewport.width - 8) / 2) < 2, `${name} centered in remaining width`);
      }
      await game.getByRole('button', { name: /^F piece,/ }).click();
      await game.getByRole('button', { name: 'Return to tray' }).click();
      assert.equal(await game.locator('.field-piece[data-letter="F"]').count(), 0);
    }
    await game.getByRole('button', { name: 'Exit fullscreen' }).click();
  }
});

test('6×10 landscape square pieces fill their four-row rail without overflowing it', async (t) => {
  const page = await openPhone(t);
  const game = panel(page);
  for (const viewport of [{ width: 480, height: 320 }, { width: 844, height: 390 }, { width: 915, height: 412 }, { width: 1200, height: 700 }]) {
    await page.setViewportSize(viewport);
    for (const enabled of [true, false]) {
      await page.evaluate((value) => localStorage.setItem('pentolog.settings.v1', JSON.stringify({ buttonControls: value })), enabled);
      await page.reload();
      await game.getByRole('button', { name: 'Enter fullscreen' }).click();
      await game.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
      await page.waitForFunction(() => parseFloat(document.querySelector('.game-panel').style.getPropertyValue('--field-height')) > 0);
      const kit = await game.locator('.game-kit').boundingBox();
      const tray = await game.locator('.game-tray').boundingBox();
      const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      assert.equal(new Set(tiles.map((r) => r.x)).size, 3);
      assert.equal(new Set(tiles.map((r) => r.y)).size, 4);
      assert.ok(tiles.every((r) => Math.abs(r.width - r.height) < 0.2 && r.left >= kit.x - 1 && r.right <= kit.x + kit.width + 1 && r.bottom <= kit.y + kit.height + 1), `${viewport.width}: square tiles fit kit`);
      assert.ok(tiles[0].width >= Math.min((tray.height - 12) / 4, (tray.width - 8) / 3) - 1, `${viewport.width}: cards fill available rail`);
      if (viewport.width >= 844) assert.ok(tiles.at(-1).bottom <= viewport.height + 1, `${viewport.width}: tray fits viewport`);
      await game.getByRole('button', { name: 'Exit fullscreen' }).click();
    }
  }
});
