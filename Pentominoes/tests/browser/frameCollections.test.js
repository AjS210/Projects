import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openPhone } from './site.js';
import { DRAFT_KEY } from '../../src/core/gameDraft.js';
import { STORE } from '../../src/core/collection.js';
import { LETTERS, pointsFor } from '../../src/core/puzzle.js';
import { handleSquare, gameCells } from '../../src/core/game.js';
import { SETTINGS_KEY } from '../../src/core/settings.js';

function solvedDraft(boardId, file, width) {
  const line = readFileSync(new URL(`../../reference/isomer-design/${file}.txt`, import.meta.url), 'utf8').split('\n')[0];
  const cells = line.trim().split(/\s+/).slice(1).join('');
  const pieces = Object.fromEntries(LETTERS.map((letter) => {
    const absolute = [...cells].flatMap((l, i) => l === letter ? [[i % width, Math.floor(i / width)]] : []);
    const x = Math.min(...absolute.map((p) => p[0])), y = Math.min(...absolute.map((p) => p[1]));
    return [letter, { points: absolute.map(([px, py]) => [px - x, py - y]), at: [x, y] }];
  }));
  return { boardId, pieces, stack: LETTERS };
}

test('frame collections save solves, isolate matching numbers, filter groups and export together', async (t) => {
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board' });
  for (const [id, file, width] of [['3x20', '3x20', 20], ['8x8-center', '8x8a', 8]]) {
    await page.evaluate(([key, draft]) => sessionStorage.setItem(key, JSON.stringify(draft)), [DRAFT_KEY, solvedDraft(id, file, width)]);
    await page.reload();
    await game.getByRole('button', { name: 'Save solution' }).click();
    const dialog = page.getByRole('dialog', { name: 'Save Solution #1' });
    await dialog.getByRole('button', { name: 'Save to collection' }).click();
    await dialog.waitFor({ state: 'detached' });
  }
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORE);
  assert.deepEqual(saved.solutions.map((r) => r.boardId).sort(), ['3x20', '8x8-center']);
  await page.getByRole('link', { name: /^Collection/ }).click();
  const collection = page.getByRole('region', { name: 'Saved solutions' });
  const change = async (frame) => {
    await collection.locator('.frame-select').click();
    const dialog = page.getByRole('dialog', { name: 'Choose a collection frame' });
    await dialog.getByRole('button', { name: frame, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  };
  assert.equal(await collection.getByRole('button', { name: 'Open solution: Solution #1' }).count(), 0);
  await change('3×20 Frame');
  assert.equal(await collection.getByRole('button', { name: 'Choose collection frame: 3×20 Frame', exact: true }).count(), 1);
  await collection.locator('.frame-select').click();
  const currentDialog = page.getByRole('dialog', { name: 'Choose a collection frame' });
  const current = currentDialog.getByRole('button', { name: '3×20 Frame', exact: true });
  assert.equal(await current.getAttribute('aria-pressed'), 'true');
  await current.focus();
  await page.keyboard.press('Enter');
  await currentDialog.waitFor({ state: 'detached' });
  assert.equal(await collection.getByRole('button', { name: 'Open solution: Solution #1' }).count(), 1);
  assert.match(await collection.locator('.x-group-current').innerText(), /1 \/ 2/);
  await collection.locator('.x-groups summary').click();
  await collection.getByRole('button', { name: /B3/ }).click();
  await collection.getByRole('button', { name: 'Open solution: Solution #1' }).click();
  const entry = page.getByRole('dialog', { name: 'Solution #1' });
  assert.equal(await entry.locator('.puzzle-board').getAttribute('viewBox'), '0 0 830 150');
  await entry.getByRole('button', { name: 'Close dialog' }).click();
  await change('8×8 · Center');
  assert.match(await collection.locator('.x-group-current').innerText(), /1 \/ 65/);
  assert.equal(await collection.getByRole('button', { name: 'Open solution: Solution #1' }).count(), 1);
  assert.ok(await collection.getByRole('button', { name: 'Export' }).isEnabled());
  await page.reload();
  assert.equal((await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORE)).solutions.length, 2);
});

test('collection frame selector has breathing room and no introductory hero or extra label', async (t) => {
  const page = await openPhone(t, '#collection');
  const collection = page.getByRole('region', { name: 'Saved solutions' });
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    assert.equal(await page.locator('.hero').count(), 0);
    assert.equal(await page.getByText('PERSONAL ARCHIVE').count(), 0);
    assert.equal(await collection.getByText('COLLECTION FRAME').count(), 0);
    const button = collection.getByRole('button', { name: 'Choose collection frame: 6×10 Frame' });
    const headerBox = await collection.locator('.collection-heading').boundingBox();
    const buttonBox = await button.boundingBox();
    assert.ok(buttonBox.y >= headerBox.y + headerBox.height, 'frame control clears header');
    assert.ok(buttonBox.height >= 44 && buttonBox.x >= 0 && buttonBox.x + buttonBox.width <= viewport.width);
    assert.equal(await collection.getByRole('button', { name: 'Change Frame' }).count(), 0);
    await button.click();
    await page.getByRole('dialog', { name: 'Choose a collection frame' }).getByRole('button', { name: 'Cancel' }).click();
  }
});

test('solved portrait long boards keep their size and show readable results below the field', async (t) => {
  const page = await openPhone(t);
  const game = page.getByRole('region', { name: 'Game board' });
  const frames = [['3x20', 20], ['4x15', 15], ['5x12', 12]];
  for (const buttons of [true, false]) {
    for (const [id, width] of frames) {
      const solved = solvedDraft(id, id, width);
      const cells = gameCells(solved);
      const normalized = (points) => points.map(([x, y]) => `${x},${y}`).sort().join(';');
      const letter = LETTERS.find((l) => normalized(pointsFor(l)) === normalized(solved.pieces[l].points));
      assert.ok(letter, `${id} has a piece in its tray orientation`);
      await page.evaluate(({ key, settings, draftKey, draft, store, record }) => {
        localStorage.setItem(key, JSON.stringify(settings));
        sessionStorage.setItem(draftKey, JSON.stringify(draft));
        localStorage.setItem(store, JSON.stringify({ version: 1, solutions: [record] }));
      }, { key: SETTINGS_KEY, settings: { buttonControls: buttons }, draftKey: DRAFT_KEY, draft: solved, store: STORE,
        record: { boardId: id, cells, id: 'saved', name: 'Solution #1', createdAt: '2026-01-01T00:00:00Z' } });
      await page.reload();
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const full of [false, true]) {
        if (full) {
          await game.getByRole('button', { name: 'Enter fullscreen' }).click();
          await game.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await game.evaluate((root) => { root.scrollTop = 0; });
        await page.waitForFunction(() => {
          const root = document.querySelector('.game-panel');
          const field = root.querySelector('.game-field');
          const expected = field.getBoundingClientRect().top + (root.matches('.game-fullscreen, .game-expanded') ? root.scrollTop : window.scrollY);
          return Math.abs(parseFloat(root.style.getPropertyValue('--portrait-top')) - expected) < 1;
        });
        const result = game.locator('.result-row');
        await result.getByText(/Already saved/).waitFor();
        const geometry = () => game.evaluate((root) => {
          const frame = root.querySelector('.game-frame').getBoundingClientRect();
          const plane = root.querySelector('.game-plane').getBoundingClientRect();
          const panel = root.getBoundingClientRect();
          const result = root.querySelector('.result-row')?.getBoundingClientRect();
          const tiles = [...root.querySelectorAll('.tray-piece')].map((el) => el.getBoundingClientRect());
          return { boardTop: plane.top - panel.top + root.scrollTop, boardWidth: plane.width, boardHeight: plane.height,
            fieldBottom: frame.bottom - panel.top + root.scrollTop, resultTop: result?.top - panel.top + root.scrollTop, resultWidth: result?.width, resultHeight: result?.height,
            lastBottom: tiles.at(-1).bottom - panel.top + root.scrollTop, tileWidth: tiles[0].width, tileLefts: tiles.map((r) => r.left), tileTops: tiles.map((r) => r.top),
            viewportBottom: frame.bottom, availableWidth: root.querySelector('.game-field').getBoundingClientRect().width };
        });
        const withResult = await geometry();
        assert.ok(withResult.resultTop >= Math.max(withResult.fieldBottom, withResult.lastBottom), `${id} result below board and tray`);
        assert.ok(withResult.resultWidth > 250 && withResult.resultHeight < 160, `${id} result is readable`);
        assert.equal(new Set(withResult.tileLefts).size, 1); assert.equal(new Set(withResult.tileTops).size, 12);
        assert.ok(withResult.viewportBottom <= 844, `${id} field fits screen`);
        if (id !== '5x12' || !full || buttons) assert.ok(844 - withResult.viewportBottom < 25, `${id} uses height: ${844 - withResult.viewportBottom}px left`);
        await game.getByRole('button', { name: new RegExp(`^${letter} piece,`) }).click();
        await game.getByRole('button', { name: 'Return to tray' }).click();
        assert.equal(await result.count(), 0);
        const withoutResult = await geometry();
        assert.ok(Math.abs(withResult.boardTop - withoutResult.boardTop) < 1 && Math.abs(withResult.boardHeight - withoutResult.boardHeight) < 1, `${id} board stays put when result disappears`);
        await game.getByRole('button', { name: new RegExp(`^${letter} piece,`) }).click();
        const [gx, gy] = handleSquare(solved.pieces[letter].points);
        const [x, y] = solved.pieces[letter].at;
        await game.locator(`[data-square="${(y + gy) * width + x + gx}"]`).click();
        await result.getByText(/Already saved/).waitFor();
        const restored = await geometry();
        assert.ok(Math.abs(restored.boardTop - withoutResult.boardTop) < 1 && Math.abs(restored.boardHeight - withoutResult.boardHeight) < 1, `${id} board stays put when result appears`);
        if (full) await game.getByRole('button', { name: 'Exit fullscreen' }).click();
      }
    }
  }
});

test('landscape completed frames keep result below the playing field without moving it', async (t) => {
  const page = await openPhone(t);
  await page.setViewportSize({ width: 844, height: 390 });
  const game = page.getByRole('region', { name: 'Game board' });
  for (const [id, file, width] of [['3x20', '3x20', 20], ['4x15', '4x15', 15], ['5x12', '5x12', 12], ['6x10', 'solutions', 10], ['8x8-center', '8x8a', 8]]) {
    const solved = solvedDraft(id, file, width);
    const record = { boardId: id, cells: gameCells(solved), id: 'saved', name: 'Solution #1', createdAt: '2026-01-01T00:00:00Z' };
    await page.evaluate(({ draft, record, draftKey, store }) => {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
      localStorage.setItem(store, JSON.stringify({ version: 1, solutions: [record] }));
    }, { draft: solved, record, draftKey: DRAFT_KEY, store: STORE });
    await page.reload();
    await game.getByRole('button', { name: 'Enter fullscreen' }).click();
    await game.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
    const measure = () => game.evaluate((root) => {
      const panel = root.getBoundingClientRect(), field = root.querySelector('.game-frame').getBoundingClientRect(), result = root.querySelector('.result-row')?.getBoundingClientRect();
      return { top: field.top - panel.top + root.scrollTop, height: field.height, bottom: field.bottom - panel.top + root.scrollTop, resultTop: result?.top - panel.top + root.scrollTop, resultWidth: result?.width };
    });
    await game.getByText(/Already saved/).waitFor();
    const before = await measure();
    assert.ok(before.resultTop >= before.bottom - 1 && before.resultWidth > 250, `${id}: result below field`);
    await game.getByRole('button', { name: /^Z piece,/ }).click();
    await game.getByRole('button', { name: 'Return to tray' }).click();
    const after = await measure();
    assert.ok(Math.abs(before.top - after.top) < 1 && Math.abs(before.height - after.height) < 1, `${id}: result does not shift field`);
    await game.getByRole('button', { name: 'Exit fullscreen' }).click();
  }
});
