import test from 'node:test';
import assert from 'node:assert/strict';
import { openPhone, uploadBoardPhoto } from './site.js';
import { STORE } from '../../src/core/collection.js';
import { DRAFT_KEY } from '../../src/core/gameDraft.js';
import { BLANK, SAMPLE, asTable, variants } from '../../src/core/puzzle.js';
import { turnPiece, gameCells, handleSquare, placePiece } from '../../src/core/game.js';
import { boards, sheetJpg } from '../fixtures/sheetPhoto.js';

const turnLeft = 'Rotate 90° left (counterclockwise)';
const turnRight = 'Rotate 90° right (clockwise)';

const center = async (loc) => {
  const { x, y, width, height } = await loc.boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
};
const tools = (page) => {
  const game = page.getByRole('region', { name: 'Game board', exact: true });
  const upload = page.getByRole('region', { name: 'Collection Upload', exact: true });
  const review = page.getByRole('dialog', { name: 'Review upload' });
  return {
    game,
    upload,
    review,
    tile: (l) => game.getByRole('button', { name: new RegExp(`^${l} piece,`) }),
    cell: (i) => game.locator(`[data-square="${i}"]`),
    read: () =>
      game
        .locator('[data-square]')
        .evaluateAll((els) => els.map((el) => el.dataset.piece).join('')),
    saved: () => page.evaluate((key) => localStorage.getItem(key), STORE),
    scan: async () => (await review.locator('.cell-letter').allTextContents()).join(''),
    action: (name) => game.getByRole('button', { name, exact: true }),
  };
};

test('finger and mouse drags keep the grabbed square, allow overlaps and turn at the rim', async (t) => {
  const page = await openPhone(t);
  page.setDefaultTimeout(6000);
  const { game, tile, cell, read, saved, action } = tools(page);
  await game.scrollIntoViewIfNeeded();
  const touch = await page.context().newCDPSession(page);
  const send = (type, points = []) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const drag = async (from, to, check, cancel = false) => {
    await send('touchStart', [await center(from)]);
    await send('touchMove', [await center(to)]);
    if (check) await check();
    await send(cancel ? 'touchCancel' : 'touchEnd');
    await page.locator('.drag-ghost').waitFor({ state: 'detached' });
  };
  const indices = (s, l) => Array.from(s).flatMap((v, i) => (v === l ? [i] : []));
  assert.equal(await read(), BLANK);
  assert.equal(await tile('X').getAttribute('aria-pressed'), 'false');
  assert.ok(await action('Flip horizontal').isDisabled());
  assert.ok(await action(turnLeft).isDisabled());
  assert.equal(await game.getByRole('button', { name: 'Save solution' }).count(), 0);
  await drag(tile('X'), cell(12), async () => {
    await page.getByText('Release to place X.').waitFor({ state: 'attached' });
    assert.equal(await read(), BLANK, 'a preview does not commit');
  });
  assert.deepEqual(indices(await read(), 'X'), [2, 11, 12, 13, 22]);
  await drag(cell(2), cell(5)); // move the north arm, not the center
  assert.deepEqual(indices(await read(), 'X'), [5, 14, 15, 16, 25]);
  // The I goes across the X, without losing any of its five squares underneath.
  await drag(tile('I'), cell(15), () => page.getByText('Release to place I.').waitFor({ state: 'attached' }));
  assert.deepEqual(indices(await read(), 'I'), [13, 14, 15, 16, 17]);
  assert.deepEqual(indices(await read(), 'X'), [5, 25]);
  await cell(5).tap();
  await game.getByText(/X rotated clockwise/).waitFor({ state: 'attached' });
  assert.deepEqual(indices(await read(), 'X'), [5, 14, 15, 16, 25]);
  assert.equal(await game.locator('.field-piece').last().getAttribute('data-letter'), 'X');
  const original = await read();
  await drag(cell(14), cell(31), () => page.getByText(/Release to place X/).waitFor({ state: 'attached' }), true);
  assert.equal(await read(), original, 'cancelling does not move the piece');
  await drag(cell(15), tile('X'));
  assert.deepEqual(
    indices(await read(), 'I'),
    [13, 14, 15, 16, 17],
    'removing the top restores what it covered',
  );
  await tile('I').tap();
  await action('Return to tray').tap();
  assert.equal(await read(), BLANK);
  // Mouse and touch use the same geometry even after a viewport change.
  await page.setViewportSize({ width: 1280, height: 920 });
  await game.scrollIntoViewIfNeeded();
  const a = await center(tile('I')),
    b = await center(cell(52));
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  const floor = await read();
  assert.deepEqual(indices(floor, 'I'), [50, 51, 52, 53, 54]);
  await action(turnRight).click();
  assert.deepEqual(
    indices(await read(), 'I'),
    [12, 22, 32, 42, 52],
    'turns at the rim slide into the board',
  );
  await action('Return to tray').click();
  assert.equal(await read(), BLANK);
  const art = () => tile('F').locator('svg:not(.tray-check)').innerHTML();
  const thumbnail = await art();
  await tile('F').click();
  assert.equal(indices(await read(), 'F').length, 5, 'tap adds it to the board immediately');
  await cell(22).click();
  assert.deepEqual(indices(await read(), 'F'), [12, 13, 21, 22, 32]);
  await action('Flip horizontal').click();
  assert.deepEqual(indices(await read(), 'F'), [11, 12, 22, 23, 32]);
  await action('Flip vertical').click();
  assert.deepEqual(indices(await read(), 'F'), [12, 22, 23, 31, 32]);
  await action(turnRight).click();
  assert.deepEqual(indices(await read(), 'F'), [11, 21, 22, 23, 32]);
  await action(turnLeft).tap();
  assert.deepEqual(indices(await read(), 'F'), [12, 22, 23, 31, 32]);
  await game.getByText('F rotated counterclockwise.', { exact: true }).waitFor({ state: 'attached' });
  assert.equal(await art(), thumbnail, 'transform buttons never rotate the option card');
  assert.equal(await saved(), null);
});

test('a numbered playthrough and an independently reviewed upload share catalogue deduplication', async (t) => {
  const page = await openPhone(t);
  page.setDefaultTimeout(6500);
  const { game, upload, tile, cell, read, scan, saved, action } = tools(page);
  const first = 'FFIIIIILZZVFFYLLLLZNVFYYYYXZZNVVVTWXXXNNPPPTWWXUNUPPTTTWWUUU';
  const labels = { H: 'Flip horizontal', V: 'Flip vertical', R: turnRight };
  // Actions are in screen space; coordinates below are the *marked squares*,
  // not an implementation's bounding-box origins. Every input is public UI.
  const plan = [
    ['F', 'H', 11],
    ['I', '', 4],
    ['L', 'HVR', 16],
    ['N', 'HVR', 39],
    ['P', 'VR', 41],
    ['T', 'V', 43],
    ['U', '', 58],
    ['V', '', 20],
    ['W', '', 45],
    ['X', '', 36],
    ['Y', '', 23],
    ['Z', 'H', 18],
  ];
  for (const [l, moves, i] of plan) {
    await tile(l).tap();
    for (const turn of moves) await action(labels[turn]).tap();
    if (l === 'I') {
      await tile(l).press('Enter'); // keyboard selection sends focus to the board
      assert.ok(await page.locator('[data-square]:focus').count());
      await cell(3).focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(
        await page.locator('[data-square]:focus').getAttribute('data-square'),
        String(i),
      );
      await page.keyboard.press('Enter');
    } else await cell(i).tap();
    assert.equal((await read()).split(l).length - 1, 5);
  }
  await game.getByText('Solution #1', { exact: true }).waitFor();
  await game.getByText('New to you · X group C4').waitFor();
  assert.equal(await read(), first);
  assert.equal(await upload.locator('.puzzle-board').count(), 0);
  assert.equal(await saved(), null, 'finishing is not an automatic save');
  await action('Save solution').tap();
  const save = page.getByRole('dialog', { name: 'Save Solution #1', exact: true });
  await save.getByRole('button', { name: 'Save to collection' }).tap();
  const backup = await saved();
  assert.deepEqual(
    JSON.parse(backup).solutions.map((s) => [s.name, s.cells]),
    [['Solution #1', first]],
  );
  await page.getByRole('link', { name: /^Collection/ }).tap();
  await page.getByRole('button', { name: 'Open solution: Solution #1' }).waitFor();
  await page.getByRole('link', { name: 'Gameboard', exact: true }).tap();
  await game.waitFor();
  assert.equal(await read(), first, 'visiting Collection does not reset the game');
  await action('View entry').tap();
  const detail = page.getByRole('dialog', { name: 'Solution #1', exact: true });
  await detail.getByText('X group C4', { exact: true }).waitFor();
  await detail.getByRole('button', { name: 'Close dialog' }).tap();
  // A mirrored copy in the independent photo/letter editor is already saved.
  const review = await uploadBoardPhoto(page);
  await review.getByRole('button', { name: 'Edit cells' }).tap();
  const editor = page.getByRole('dialog', { name: 'Edit solution grid' });
  await editor.getByRole('button', { name: 'Paste a grid from Sheets' }).tap();
  await editor.getByRole('textbox', { name: 'Grid letters' }).fill(asTable(variants(first)[1]));
  await editor.getByRole('button', { name: 'Use pasted grid' }).tap();
  await editor.getByRole('button', { name: 'Apply changes' }).tap();
  await review.getByText(/Already saved · X group C4 · Left–right mirror/).waitFor();
  await review.getByRole('button', { name: 'Cancel' }).tap();
  assert.equal(await read(), first);
  await action('Start over').tap();
  await page.getByRole('button', { name: 'Keep playing' }).tap();
  assert.equal(await read(), first);
  await action('Start over').tap();
  await page.getByRole('button', { name: 'Start new game' }).tap();
  assert.equal(await read(), BLANK);
  await upload.getByRole('button', { name: 'Review last upload' }).tap();
  assert.equal(await scan(), variants(first)[1]);
  assert.equal(await saved(), backup, 'reset touches neither the archive nor the photo grid');
});

test('the upload card opens one chooser; multi-board review, adjustment and cancellation leave play and saves alone', async (t) => {
  const page = await openPhone(t);
  const { game, upload, review, tile, cell, read, scan, saved } = tools(page);
  const button = (name) => page.getByRole('button', { name, exact: true });
  assert.equal(await upload.getByRole('button').count(), 1);
  assert.equal(await upload.locator('.puzzle-board, .cell-letter').count(), 0);
  assert.equal(
    await page.getByRole('button', { name: /Use camera|Adjust (frame|grid)/i }).count(),
    0,
  );
  await tile('T').tap();
  await cell(22).tap();
  const before = await read();
  await page.reload();
  await game.waitFor();
  assert.equal(await read(), before);
  const chooser = page.waitForEvent('filechooser');
  await upload.getByRole('button', { name: /Upload a photo or screenshot/ }).tap();
  const picker = await chooser;
  assert.equal(
    await picker.element().getAttribute('capture'),
    null,
    'does not force only the camera',
  );
  assert.match(await picker.element().getAttribute('accept'), /image\/\*/);
  await picker.setFiles({
    name: 'four-boards.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(sheetJpg({ right: true })),
  });
  await review.getByRole('button', { name: 'Choose from 4 boards' }).tap();
  await button('Review board 3').tap();
  await review.getByText('Board 3 of 4', { exact: true }).waitFor();
  assert.equal(await scan(), boards[2]);
  await review.getByRole('button', { name: 'View photo' }).tap();
  await page
    .getByRole('dialog', { name: 'Your board photo' })
    .getByRole('button', { name: 'Adjust grid' })
    .tap();
  await button('Read grid').tap();
  await review.locator('.result-unique').waitFor();
  assert.equal(await scan(), boards[2]);
  assert.notEqual(boards[2], SAMPLE);
  await button('Cancel').tap();
  await review.waitFor({ state: 'detached' });
  assert.equal(await read(), before);
  assert.equal(await saved(), null);
  assert.equal(
    await upload.locator('.puzzle-board').count(),
    0,
    'closing review never puts a grid back on the card',
  );
  await button('Review last upload').tap();
  await button('Choose from 4 boards').tap();
  await button('Import all 4').tap();
  await page.getByText('1 solution added · 3 duplicates skipped.').waitFor();
  assert.equal(await read(), before);
});

test('a fully covered piece can be raised by its card; an overlapping draft resumes but cannot be saved', async (t) => {
  const page = await openPhone(t);
  const { game, tile, read, action, saved } = tools(page);
  for (const l of 'FILNPTUVWXYZ') await tile(l).tap();
  assert.equal(await game.locator('.field-piece').count(), 12);
  assert.ok((await read()).includes('.'));
  assert.equal(await action('Save solution').count(), 0);
  const gameRead = await read();
  const buried = [...'FILNPTUVWXYZ'].find((l) => !gameRead.includes(l));
  assert.ok(buried);
  await tile(buried).tap();
  await action('Flip horizontal').tap();
  await action('Flip vertical').tap();
  await action(turnRight).tap();
  const front = await read();
  assert.equal([...front].filter((l) => l === buried).length, 5);
  assert.equal(await game.locator('.field-piece').last().getAttribute('data-letter'), buried);
  await page.reload();
  await game.waitFor();
  assert.equal(await read(), front);
  assert.equal(await action('Save solution').count(), 0);
  assert.equal(await saved(), null);
});

test('rotating a phone puts the 3 × 4 tray beside the field without restarting play', async (t) => {
  const page = await openPhone(t);
  page.setDefaultTimeout(6500);
  const { game, tile, cell, read, saved, action } = tools(page);
  const boxes = (view = page) =>
    Promise.all(
      ['.game-panel', '.upload-panel', '.game-plane', '.game-tray'].map((s) =>
        view.locator(s).boundingBox(),
      ),
    );
  const draft = () => page.evaluate((key) => sessionStorage.getItem(key), DRAFT_KEY);
  await tile('X').tap();
  await cell(12).tap();
  await tile('I').tap();
  await action(turnRight).tap();
  const started = await draft();
  const [, , uprightBoard, uprightRack] = await boxes();
  assert.ok(
    uprightRack.y >= uprightBoard.y + uprightBoard.height,
    'portrait tray stays underneath',
  );

  // Include both sides of the old 760px breakpoint, several Galaxy screen zoom
  // sizes and a short viewport with browser chrome. No reload between sizes.
  for (const [width, height] of [
    [480, 320],
    [568, 320],
    [667, 375],
    [740, 360],
    [844, 390],
    [915, 300],
    [915, 412],
    [1024, 510],
    [1280, 560],
    [854, 384],
  ]) {
    await page.setViewportSize({ width, height });
    await game.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const [card, scanner, board, tray] = await boxes();
    assert.ok(
      card.width >= width - 24 && card.x >= 0 && card.x + card.width <= width,
      `${width}: full-width game`,
    );
    assert.ok(
      scanner.y >= card.y + card.height && Math.abs(scanner.width - card.width) < 1,
      `${width}: separate rows`,
    );
    assert.ok(
      tray.x > board.x + board.width &&
        tray.y < board.y + board.height &&
        tray.y + tray.height > board.y,
      `${width}: tray on right, alongside board`,
    );
    assert.ok(Math.abs(board.width / 10 - board.height / 6) < 0.1, 'the 60 targets stay square');
    assert.ok(
      board.y >= 0 && board.y + board.height <= height + 1,
      'whole board visible together with controls',
    );
    const tiles = await game
      .locator('.game-tray button')
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
    assert.equal(
      new Set(tiles.map((t) => t.y)).size,
      4,
      `${width}: four rows, even with short browser chrome`,
    );
    assert.equal(new Set(tiles.map((t) => t.x)).size, 3, `${width}: three columns`);
    if (width === 854) assert.ok(board.width >= 480, 'field remains large with a separate tray heading');
    if (width === 915 && height === 300)
      assert.ok(
        board.width >= 380,
        'short landscape still leaves room for the field below the left-hand tray heading',
      );
    const targets = await game
      .locator('.tray-piece, .game-transforms button')
      .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().toJSON()));
    assert.equal(targets.length, 16);
    for (const b of targets)
      assert.ok(
        b.left >= tray.x - 0.5 &&
          b.right <= card.x + card.width &&
          b.top >= 0 &&
          b.bottom <= card.y + card.height + 1 &&
          b.width >= 44 &&
          b.height >= 44,
        `${width}: visible tappable sidebar ${JSON.stringify(b)} card=${JSON.stringify(card)}`,
      );
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width);
  }
  assert.equal(await draft(), started, 'reflow alone does not rewrite the game');
  assert.equal(await tile('I').getAttribute('aria-pressed'), 'true');
  // Drag the still-vertical I from the right-hand tray onto D9 on a rotated phone.
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [await center(tile('I'))],
  });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [await center(cell(38))],
  });
  await game.getByText('Release to place I.').waitFor({ state: 'attached' });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await game.getByText('I placed at D9.').waitFor({ state: 'attached' });
  const played = await read();
  const occupied = (l) => [...played].flatMap((v, i) => (v === l ? [i] : []));
  assert.deepEqual(occupied('I'), [18, 28, 38, 48, 58]);
  assert.deepEqual(occupied('X'), [2, 11, 12, 13, 22]);
  await page.setViewportSize({ width: 384, height: 854 });
  const [, , backBoard, backRack] = await boxes();
  assert.ok(backRack.y >= backBoard.y + backBoard.height);
  assert.equal(await read(), played);
  assert.equal(await saved(), null, 'orientation and play never add personal solves');

  const desktopPage = await page
    .context()
    .browser()
    .newPage({ viewport: { width: 1360, height: 850 } });
  await desktopPage.goto(page.url());
  const [desktop, scanner, deskBoard, deskRack] = await boxes(desktopPage);
  assert.ok(
    scanner.y >= desktop.y + desktop.height && deskRack.x > deskBoard.x + deskBoard.width,
    'landscape desktop retains a side tray',
  );
});

test('board picker updates dimensions, blocked squares and the persisted draft', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, action } = tools(page);
  const choose = async (name) => {
    await game.locator('.frame-select').click();
    const dialog = page.getByRole('dialog', { name: 'Choose a gameboard' });
    await dialog.getByRole('button', { name, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  };
  for (const [name, count, blocked] of [
    ['3×20 Frame', 60, []], ['4×15 Frame', 60, []], ['5×12 Frame', 60, []],
    ['8×8 · Center', 64, [27, 28, 35, 36]],
    ['8×8 · Inner corners', 64, [18, 21, 42, 45]],
    ['8×8 · Outer corners', 64, [9, 14, 49, 54]],
    ['8×8 · Four corners', 64, [0, 7, 56, 63]],
    ['8×8 · Diagonal', 64, [18, 27, 36, 45]],
    ['6×10 Frame', 60, []],
  ]) {
    await choose(name);
    assert.equal((await game.locator('.frame-select').getAttribute('aria-label')), `Choose gameboard frame: ${name}`);
    assert.equal(await game.getByRole('button', { name: `Choose gameboard frame: ${name}`, exact: true }).count(), 1);
    assert.equal(await game.locator('[data-square]').count(), count);
    assert.deepEqual(await game.locator('[data-piece="#"]').evaluateAll((els) => els.map((el) => Number(el.dataset.square))), blocked);
  }
  await choose('8×8 · Center');
  await tile('X').click();
  await action(turnRight).click();
  await cell(0).click();
  await page.reload();
  await game.waitFor();
  assert.equal(await game.locator('.frame-select').getAttribute('aria-label'), 'Choose gameboard frame: 8×8 · Center');
  assert.equal(await game.locator('[data-piece="#"]').count(), 4);
  await game.locator('.frame-select').click();
  const dialog = page.getByRole('dialog', { name: 'Choose a gameboard' });
  assert.match(await dialog.innerText(), /keeps its most recent game/);
  await dialog.getByRole('button', { name: '3×20 Frame' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await game.locator('.field-piece').count(), 0);
  await tile('X').click();
  await action(turnRight).click();
  assert.equal(await game.locator('.field-piece').count(), 1);
});

test('the game frame name is the picker control without redundant card labels', async (t) => {
  const page = await openPhone(t);
  const { game, upload } = tools(page);
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    const button = game.getByRole('button', { name: 'Choose gameboard frame: 6×10 Frame' });
    assert.equal(await game.locator('h2 .frame-select').count(), 1);
    assert.equal(await game.getByRole('button', { name: 'Change Frame' }).count(), 0);
    const box = await button.boundingBox();
    assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= viewport.width);
    assert.equal(await game.getByText(/PLAYING FIELD|01\s*\/\s*PLAY/i).count(), 0);
    assert.equal(await upload.getByText(/02\s*\/\s*IMPORT/i).count(), 0);
    await button.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: 'Cancel' }).click();
  }
});

test('selecting the current frame or pressing Escape closes the picker without resetting the game', async (t) => {
  const page = await openPhone(t);
  const { game, tile, action } = tools(page);
  await tile('X').click();
  await game.locator('.frame-select').click();
  let dialog = page.getByRole('dialog', { name: 'Choose a gameboard' });
  assert.match(await dialog.innerText(), /keeps its most recent game/);
  assert.equal(await dialog.getByRole('button', { name: 'Use board' }).count(), 0);
  const current = dialog.getByRole('button', { name: '6×10 Frame', exact: true });
  assert.equal(await current.getAttribute('aria-pressed'), 'true');
  await current.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await game.locator('.field-piece').count(), 1);
  await game.locator('.frame-select').click();
  dialog = page.getByRole('dialog', { name: 'Choose a gameboard' });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await game.locator('.field-piece').count(), 1);
});

test('3×20 frame fits portrait width and uses a single tray row below it in landscape', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, action, read } = tools(page);
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '3×20 Frame' }).click();
  for (const [width, height] of [[320, 700], [390, 844], [480, 320], [568, 320], [844, 390], [1024, 510], [1360, 850]]) {
    await page.setViewportSize({ width, height });
    const plane = game.locator('.game-plane');
    await page.waitForFunction((rotated) => document.querySelector('.game-plane')?.getAttribute('aria-label').includes('(rotated)') === rotated, width < height);
    const frame = game.locator('.game-frame-scroll');
    const boardBox = await plane.boundingBox();
    const frameBox = await frame.boundingBox();
    assert.ok(boardBox.x >= 0 && boardBox.x + boardBox.width <= width + 1, `${width}: entire board is visible`);
    assert.ok(Math.abs(width > height ? boardBox.width / 20 - boardBox.height / 3 : boardBox.width / 3 - boardBox.height / 20) < 0.1, 'cells remain square');
    assert.equal(await frame.evaluate((el) => el.scrollWidth <= el.clientWidth), true, `${width}: frame does not scroll`);
    assert.ok(frameBox.width <= width);
    if (width > height) {
      const tiles = await game.locator('.tray-piece').evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
      assert.equal(new Set(tiles.map((b) => b.y)).size, 1, `${width}: one tray row`);
      assert.equal(new Set(tiles.map((b) => b.x)).size, 12, `${width}: twelve tray columns`);
      assert.ok(tiles[0].y >= boardBox.y + boardBox.height, `${width}: tray is below board`);
      assert.ok(tiles.at(-1).right <= width, `${width}: tray fits viewport`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await tile('X').click();
  await cell(10).click();
  assert.equal([...await read()].filter((c) => c === 'X').length, 5, 'tap placement works on the scaled board');
  await page.setViewportSize({ width: 844, height: 390 });
  const before = await read();
  await action(turnRight).click();
  assert.equal([...await read()].filter((c) => c === 'X').length, 5);
  assert.equal(before, await read(), 'symmetric X retains its placement through rotation');
  await tile('I').scrollIntoViewIfNeeded();
  const from = await center(tile('I')), to = await center(cell(35));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  assert.deepEqual([...await read()].flatMap((v, i) => v === 'I' ? [i] : []), [33, 34, 35, 36, 37], 'drag maps to the scaled 3×20 cells');
});

test('each frame resumes its game after switching, reloading and starting over elsewhere', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, action, read } = tools(page);
  const choose = async (name) => {
    await game.locator('.frame-select').click();
    const dialog = page.getByRole('dialog', { name: 'Choose a gameboard' });
    await dialog.getByRole('button', { name, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  };
  await choose('3×20 Frame');
  await tile('X').click();
  await cell(10).click();
  await tile('I').click();
  await cell(30).click();
  await action(turnRight).click();
  const longCells = await read();
  const longPieces = await game.locator('.field-piece').evaluateAll((els) => els.map((e) => [e.dataset.letter, e.getAttribute('transform')]));
  await choose('8×8 · Center');
  await tile('L').click();
  await action(turnLeft).click();
  const centerCells = await read();
  await choose('3×20 Frame');
  assert.equal(await read(), longCells);
  assert.deepEqual(await game.locator('.field-piece').evaluateAll((els) => els.map((e) => [e.dataset.letter, e.getAttribute('transform')])), longPieces);
  await page.reload();
  assert.equal(await read(), longCells, 'active frame survives reload');
  await choose('8×8 · Center');
  assert.equal(await read(), centerCells, 'other frame survives reload');
  await action('Start over').click();
  await page.getByRole('dialog', { name: 'Start a new game?' }).getByRole('button', { name: 'Start new game' }).click();
  assert.equal(await game.locator('.field-piece').count(), 0);
  await choose('3×20 Frame');
  assert.equal(await read(), longCells, 'resetting one frame leaves the other intact');
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  assert.equal(await read(), longCells, 'drafts also survive a fresh browser session');
  await choose('8×8 · Center');
  assert.equal(await game.locator('.field-piece').count(), 0, 'reset remains saved');
});

test('playing pieces are solid silhouettes with outlines while the empty board grid remains visible', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, action } = tools(page);
  assert.equal(await game.locator('#field-squares path').count(), 1, 'empty board keeps its grid');
  await tile('P').click();
  await cell(22).click();
  await tile('X').click();
  const pieces = game.locator('.field-piece');
  assert.equal(await pieces.count(), 2);
  for (const piece of await pieces.all()) {
    assert.equal(await piece.locator('text, circle').count(), 0);
    assert.equal(await piece.locator('rect[stroke="none"]').count(), 5, 'no interior cell strokes');
    assert.equal(await piece.locator('.piece-outline').count(), 1, 'outer outline remains');
    assert.notEqual(await piece.locator('.piece-outline').getAttribute('stroke'), 'none');
  }
  await action(turnRight).click();
  assert.equal(await game.locator('.field-piece[data-letter="X"] rect[stroke="none"]').count(), 5);
  await game.getByRole('button', { name: 'Enter fullscreen' }).click();
  assert.equal(await game.locator('.field-piece[data-letter="P"] text').count(), 0);
  assert.equal(await game.locator('.field-piece[data-letter="P"] .piece-outline').count(), 1);
  await game.getByRole('button', { name: 'Exit fullscreen' }).click();
});

test('board piece taps rotate or vertically mirror once, and an immediate drag moves without turning', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, read, action } = tools(page);
  const draft = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), DRAFT_KEY);
  const hit = async (letter) => game.locator(`[data-piece="${letter}"]`).first();
  await tile('F').tap();
  await cell(11).tap(); // an empty square moves the tray-selected piece
  let before = await draft();
  await (await hit('F')).tap();
  await game.getByText(/F rotated clockwise/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'rotate'));
  before = await draft();
  const f = await hit('F');
  await f.tap();
  await f.tap();
  await game.getByText(/F flipped top to bottom/).waitFor({ state: 'attached' });
  await page.waitForTimeout(400);
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'vertical'), 'double tap never rotates first or later');
  await page.reload();
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'vertical'), 'tap transformations persist');

  before = await draft();
  const touch = await page.context().newCDPSession(page);
  const send = (type, points = []) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [await center(await hit('F'))]);
  await send('touchMove', [await center(cell(45))]);
  await page.locator('.drag-ghost').waitFor();
  await send('touchEnd');
  await page.locator('.drag-ghost').waitFor({ state: 'detached' });
  await page.waitForTimeout(400);
  const after = await draft();
  assert.deepEqual(after.pieces.F.points, before.pieces.F.points, 'immediate drag does not turn');
  assert.notDeepEqual(after.pieces.F.at, before.pieces.F.at, 'immediate drag moves the piece');
  assert.equal(await read(), gameCells(after));
  await action('Flip vertical').click();
  assert.deepEqual(await draft(), turnPiece(after, 'F', 'vertical'), 'existing buttons still work');

  const stable = await draft();
  await send('touchStart', [await center(await hit('F'))]);
  await send('touchMove', [await center(cell(0))]);
  await send('touchCancel');
  await page.waitForTimeout(400);
  assert.deepEqual(await draft(), stable, 'cancelled drag does not change the game');

  const a = await center(await hit('F'));
  const b = await center(cell(35));
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y);
  await page.locator('.drag-ghost').waitFor();
  await page.mouse.up();
  await page.waitForTimeout(400);
  const mouseMoved = await draft();
  assert.notDeepEqual(mouseMoved.pieces.F.at, stable.pieces.F.at, 'mouse drags immediately too');
  assert.deepEqual(mouseMoved.pieces.F.points, stable.pieces.F.points, 'mouse drag does not trigger a tap');
});

test('mouse gestures turn the top piece even in overlap and pending taps precede button controls', async (t) => {
  const page = await openPhone(t);
  const { game, tile, action } = tools(page);
  const draft = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), DRAFT_KEY);
  await tile('F').click();
  await tile('L').click();
  const visible = game.locator('[data-piece="L"]').first();
  let before = await draft();
  await visible.dblclick({ delay: 40 });
  await game.getByText(/L flipped top to bottom/).waitFor({ state: 'attached' });
  await page.waitForTimeout(350);
  assert.deepEqual(await draft(), turnPiece(before, 'L', 'vertical'));
  before = await draft();
  await game.locator('[data-piece="L"]').first().click();
  await action('Flip horizontal').click();
  await page.waitForTimeout(350);
  assert.deepEqual(await draft(), turnPiece(turnPiece(before, 'L', 'rotate'), 'L', 'horizontal'), 'pending tap is applied before button');
  assert.equal((await draft()).stack.at(-1), 'L');
});

test('piece preview follows the first pixel of touch movement and snaps only on release', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, read } = tools(page);
  await tile('F').tap();
  const original = await read();
  const square = game.locator('[data-piece="F"]').first();
  const rect = await square.boundingBox();
  const start = { x: rect.x + rect.width * 0.25, y: rect.y + rect.height * 0.3 };
  const pieceBox = await game.locator('.field-piece[data-letter="F"]').boundingBox();
  const touch = await page.context().newCDPSession(page);
  const send = (type, points = []) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [start]);
  await send('touchMove', [{ x: start.x + 1, y: start.y }]);
  const ghost = page.locator('.drag-ghost');
  await ghost.waitFor({ state: 'visible' });
  const first = await ghost.boundingBox();
  assert.ok(Math.abs(first.x - pieceBox.x - 1) < 1, 'preview starts at the grabbed position without jumping');
  assert.equal(await game.locator('.field-piece[data-letter="F"]').getAttribute('opacity'), '0', 'no stationary duplicate remains');
  await send('touchMove', [{ x: start.x + 5, y: start.y + 2 }]);
  const second = await ghost.boundingBox();
  assert.ok(Math.abs(second.x - first.x - 4) < 0.2, 'preview follows sub-cell horizontal movement');
  assert.ok(Math.abs(second.y - first.y - 2) < 0.2, 'preview follows sub-cell vertical movement');
  assert.equal(await read(), original, 'drag remains a preview until release');
  await send('touchMove', [await center(cell(48))]);
  await send('touchEnd');
  assert.notEqual(await read(), original, 'release commits at a grid cell');
  assert.equal(await ghost.count(), 0);
});

test('compact frame headings and icon actions stay usable in portrait and landscape', async (t) => {
  const page = await openPhone(t);
  const { game, tile } = tools(page);
  for (const viewport of [{ width: 320, height: 700 }, { width: 480, height: 320 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    const frame = game.locator('.frame-select');
    const primary = frame.locator('.frame-name > span');
    assert.equal(await primary.innerText(), '6×10 Frame');
    assert.equal(await primary.evaluate((e) => e.getClientRects().length), 1);
    const buttons = game.locator('.game-heading-actions > .game-icon-button');
    assert.equal(await buttons.count(), 2);
    assert.equal(await buttons.nth(0).getAttribute('aria-label'), 'Start over');
    assert.equal(await buttons.nth(1).getAttribute('aria-label'), 'Enter fullscreen');
    const [a, b] = await Promise.all([buttons.nth(0).boundingBox(), buttons.nth(1).boundingBox()]);
    assert.ok(a.x + a.width <= b.x && a.width === a.height && b.width === b.height);
    assert.equal(await buttons.nth(0).innerText(), '');
    assert.equal(await buttons.nth(1).innerText(), '');
    assert.equal(await game.locator('.game-meta,.game-foot').count(), 0);
    await frame.click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '8×8 · Four corners' }).click();
    assert.equal(await primary.innerText(), '8×8 Frame');
    const subtitle = frame.locator('small');
    assert.equal(await subtitle.innerText(), 'Four Corners');
    const frameBox = await frame.boundingBox();
    const resetBox = await buttons.nth(0).boundingBox();
    assert.ok(frameBox.x + frameBox.width <= resetBox.x + 1, 'frame name does not overlap actions');
    assert.ok(await subtitle.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)) < await primary.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)));
    const [titleBox, subBox] = await Promise.all([primary.boundingBox(), subtitle.boundingBox()]);
    assert.ok(subBox.y >= titleBox.y + titleBox.height - 1 && subBox.width <= titleBox.width + 1);
    await frame.click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '6×10 Frame' }).click();
  }
  await tile('F').click();
  await game.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('dialog', { name: 'Start a new game?' }).getByRole('button', { name: 'Keep playing' }).click();
  assert.equal(await game.locator('.field-piece').count(), 1);
});

test('landscape long frames use a row, 6×10 uses square 3 by 4 tiles, and 8×8 has banks on both sides', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  await page.setViewportSize({ width: 1200, height: 700 });
  const choose = async (name) => {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
  };
  const boxes = () => game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  for (const name of ['3×20 Frame', '4×15 Frame', '5×12 Frame']) {
    await choose(name);
    const field = await game.locator('.game-frame-scroll').boundingBox();
    const content = await game.locator('.game-content').boundingBox();
    if (name !== '3×20 Frame') assert.ok(Math.abs(field.x + field.width / 2 - (content.x + content.width / 2)) < 2);
    const tiles = await boxes();
    assert.equal(new Set(tiles.map((b) => b.y)).size, 1, name);
    assert.ok(tiles[0].top >= field.y + field.height, name);
  }
  await choose('6×10 Frame');
  let tiles = await boxes();
  assert.equal(new Set(tiles.map((b) => b.y)).size, 4);
  assert.equal(new Set(tiles.map((b) => b.x)).size, 3);
  for (const tile of tiles) assert.ok(Math.abs(tile.width - tile.height) < 1, '6×10 tiles are square');
  for (const name of ['8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal']) {
    await choose(name);
    const board = await game.locator('.game-frame').boundingBox();
    const panel = await game.boundingBox();
    tiles = await boxes();
    assert.ok(Math.abs(board.x + board.width / 2 - (panel.x + panel.width / 2)) < 2, `${name}: centered field`);
    assert.ok(tiles.slice(0, 6).every((b) => b.right <= board.x), `${name}: six left`);
    assert.ok(tiles.slice(6).every((b) => b.left >= board.x + board.width), `${name}: six right`);
  }
});

test('landscape frame selector stays next to reset in a stable position across every frame', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  const names = ['6×10 Frame', '5×12 Frame', '4×15 Frame', '3×20 Frame', '8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal'];
  for (const viewport of [{ width: 480, height: 320 }, { width: 780, height: 362 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    let expected;
    for (const name of names) {
      const selector = game.locator('.frame-select');
      await selector.click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const [button, reset, fullscreen] = await Promise.all([
        selector.boundingBox(), game.getByRole('button', { name: 'Start over' }).boundingBox(),
        game.getByRole('button', { name: 'Enter fullscreen' }).boundingBox(),
      ]);
      assert.ok(Math.abs(reset.x - (button.x + button.width)) <= 5, `${name}: frame selector beside reset`);
      const arrow = await selector.locator('svg').boundingBox();
      assert.ok(reset.x - (arrow.x + arrow.width) >= 0 && reset.x - (arrow.x + arrow.width) <= 22, `${name}: visible dropdown arrow is next to reset`);
      assert.ok(reset.x + reset.width <= viewport.width, `${name}: header fits screen`);
      assert.ok(Math.abs(fullscreen.x - (reset.x + reset.width)) <= 5, `${name}: reset beside fullscreen`);
      if (!expected) expected = [button.x, reset.x, fullscreen.x];
      for (const [i, x] of [button.x, reset.x, fullscreen.x].entries())
        assert.ok(Math.abs(x - expected[i]) < 1, `${viewport.width} ${name}: header position stays fixed (got ${x}, expected ${expected[i]})`);
    }
  }
});

test('8×8 split tray accepts drops into either bank and returns to one portrait tray', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell } = tools(page);
  const choose = async () => {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '8×8 · Center' }).click();
  };
  await page.setViewportSize({ width: 844, height: 390 });
  await choose();
  const board = await game.locator('.game-frame').boundingBox(), panel = await game.boundingBox();
  assert.ok(Math.abs(board.x + board.width / 2 - (panel.x + panel.width / 2)) < 2);
  const items = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  assert.ok(items.slice(0, 6).every((b) => b.right <= board.x));
  assert.ok(items.slice(6).every((b) => b.left >= board.x + board.width));
  const drag = async (from, to) => {
    const a = await center(from), b = await center(to);
    await page.mouse.move(a.x, a.y); await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
  };
  await drag(tile('F'), cell(0));
  assert.equal(await game.locator('.field-piece[data-letter="F"]').count(), 1);
  await drag(game.locator('[data-piece="F"]').first(), tile('W'));
  assert.equal(await game.locator('.field-piece[data-letter="F"]').count(), 0, 'drop onto right bank returns piece');
  await drag(tile('W'), cell(48));
  assert.equal(await game.locator('.field-piece[data-letter="W"]').count(), 1);
  await drag(game.locator('[data-piece="W"]').first(), tile('F'));
  assert.equal(await game.locator('.field-piece[data-letter="W"]').count(), 0, 'drop onto left bank returns piece');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.notEqual(await game.locator('.game-tray').evaluate((e) => getComputedStyle(e).display), 'contents');
  const tray = await game.locator('.game-tray').boundingBox(), portraitBoard = await game.locator('.game-frame').boundingBox();
  assert.ok(tray.y >= portraitBoard.y + portraitBoard.height, 'portrait tray remains below the field');
  assert.equal(await game.locator('.tray-piece').count(), 12);
});

test('landscape long frames keep tray visible and 8×8 side buttons square', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell } = tools(page);
  const choose = async (name) => {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
  };
  for (const viewport of [{ width: 480, height: 320 }, { width: 844, height: 390 }, { width: 915, height: 412 }, { width: 1200, height: 700 }]) {
    await page.setViewportSize(viewport);
    for (const name of ['3×20 Frame', '4×15 Frame', '5×12 Frame']) {
      await choose(name);
      await page.evaluate(() => window.scrollTo(0, 0));
      const tray = await game.locator('.game-tray').boundingBox();
      const board = await game.locator('.game-plane').boundingBox();
      if (viewport.width > 600) assert.ok(tray.y + tray.height <= viewport.height + 1, `${viewport.width} ${name}: tray visible without scrolling: ${JSON.stringify(tray)}`);
      assert.ok(board.y + board.height <= tray.y, `${name}: board stays above tray`);
      assert.equal(new Set(await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().y))).size, 1);
    }
    for (const name of ['8×8 · Center', '8×8 · Four corners']) {
      await choose(name);
      const board = await game.locator('.game-frame').boundingBox();
      const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      assert.ok(board.width > viewport.height - 130, `${name}: board uses more available space`);
      assert.ok(tiles.every((r) => Math.abs(r.width - r.height) < 1), `${name}: square tiles`);
      assert.ok(tiles.slice(0, 6).every((r) => r.right <= board.x) && tiles.slice(6).every((r) => r.left >= board.x + board.width));
    }
  }
  await choose('5×12 Frame');
  const a = await center(tile('X')), b = await center(cell(20));
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
  assert.equal(await game.locator('.field-piece[data-letter="X"]').count(), 1, 'drag still works with fitted board');
});

test('S24 landscape: 8×8 fills game height and long boards never sit under the controls or tray', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  const choose = async (name) => {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
  };
  for (const viewport of [{ width: 780, height: 362 }, { width: 915, height: 412 }]) {
    await page.setViewportSize(viewport);
    for (const name of ['8×8 · Center', '8×8 · Diagonal', '8×8 · Four corners']) {
      await choose(name);
      const frame = await game.locator('.game-frame').boundingBox();
      assert.ok(frame.height >= viewport.height - 25, `${name}: field uses available viewport height`);
      const selector = await game.locator('.frame-select').boundingBox();
      assert.ok(selector.x >= frame.x + frame.width - 2, `${name}: frame selector does not overlay the field`);
      const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      assert.ok(tiles.slice(0, 6).every((b) => b.right <= frame.x));
      assert.ok(tiles.slice(6).every((b) => b.left >= frame.x + frame.width));
    }
    for (const name of ['3×20 Frame', '4×15 Frame', '5×12 Frame']) {
      await choose(name);
      for (const scroll of [0, 60, 120]) {
        await page.evaluate((y) => window.scrollTo(0, y), scroll);
        const frame = await game.locator('.game-frame').boundingBox();
        const kit = await game.locator('.game-kit').boundingBox();
        assert.ok(frame.y + frame.height <= kit.y + 0.1, `${name}: whole frame clears the entire controls and tray area at scroll ${scroll}`);
        assert.equal(await game.locator('.game-kit').evaluate((el) => getComputedStyle(el).position), 'static');
      }
    }
  }
});

test('8×8 landscape square buttons fill the vertical gaps without shrinking the field', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  for (const viewport of [{ width: 780, height: 362 }, { width: 915, height: 412 }]) {
    await page.setViewportSize(viewport);
    for (const name of ['8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal']) {
      await game.locator('.frame-select').click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const frame = await game.locator('.game-frame').boundingBox();
      const boxes = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      for (const box of boxes) {
        assert.ok(Math.abs(box.width - box.height) < 1, `${name}: square buttons`);
        assert.ok(box.width > 76, `${name}: buttons expand beyond previous cap`);
      }
      for (const col of [[0, 2, 4], [1, 3, 5], [6, 8, 10], [7, 9, 11]]) {
        for (let i = 1; i < col.length; i++) {
          const gap = boxes[col[i]].top - boxes[col[i - 1]].bottom;
          assert.ok(gap >= 0 && gap <= 12, `${viewport.width} ${name}: compact vertical gap ${gap}`);
        }
      }
      assert.ok(frame.height >= viewport.height - 25, `${name}: board still fills height`);
      assert.ok(boxes.slice(0, 6).every((b) => b.right <= frame.x) && boxes.slice(6).every((b) => b.left >= frame.x + frame.width));
    }
  }
});

test('long boards turn upright in portrait with all choices on the left and retain gameplay', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, action } = tools(page);
  const draft = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), DRAFT_KEY);
  const choose = async (name) => {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
  };
  for (const [name, cols, rows] of [['3×20 Frame', 20, 3], ['4×15 Frame', 15, 4], ['5×12 Frame', 12, 5]]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await choose(name);
    const plane = game.locator('.game-plane');
    const board = await plane.boundingBox();
    const panel = await game.boundingBox();
    assert.ok(Math.abs(board.width / rows - board.height / cols) < 0.1, `${name}: vertical square cells`);
    assert.ok(board.x >= 0 && board.x + board.width <= 390 && board.y + board.height <= panel.y + panel.height, `${name}: field fits card`);
    const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    assert.ok(tiles.every((b) => b.right <= board.x), `${name}: all tiles to the left`);
    assert.equal(new Set(tiles.map((b) => b.x)).size, 1);
    assert.equal(new Set(tiles.map((b) => b.y)).size, 12);
    assert.ok(tiles.every((b) => Math.abs(b.width - b.height) < 0.1 && b.bottom <= 844));
    assert.ok(board.y + board.height <= 844, `${name}: board fits screen`);
    const topLeft = await cell((rows - 1) * cols).boundingBox();
    const bottomRight = await cell(cols - 1).boundingBox();
    assert.ok(topLeft.x < bottomRight.x && topLeft.y < bottomRight.y, 'cells map to clockwise-rotated visual positions');
    const f = await center(tile('F'));
    const destination = Math.floor(cols / 2) + (rows - 1) * cols;
    const target = await center(cell(destination));
    const old = await draft();
    const [gx, gy] = handleSquare(old.pieces.F.points);
    await page.mouse.move(f.x, f.y); await page.mouse.down(); await page.mouse.move(target.x, target.y, { steps: 4 });
    const ghost = page.locator('.drag-ghost');
    await ghost.waitFor();
    assert.match(await ghost.locator('g').first().getAttribute('transform'), /rotate\(90\)/);
    await page.mouse.up();
    const expected = placePiece(old, 'F', [destination % cols - gx, Math.floor(destination / cols) - gy]);
    assert.deepEqual((await draft()).pieces.F, expected.pieces.F, `${name}: drag maps to original grid coordinates`);
    const first = await game.locator('.field-piece[data-letter="F"] rect').first().boundingBox();
    const firstPoint = expected.pieces.F.points[0];
    const targetCell = await cell((expected.pieces.F.at[1] + firstPoint[1]) * cols + expected.pieces.F.at[0] + firstPoint[0]).boundingBox();
    assert.ok(Math.abs(first.x - targetCell.x) < 1 && Math.abs(first.y - targetCell.y) < 1, `${name}: drawn piece matches hit targets`);
    const preFlip = await draft();
    await action('Flip horizontal').click();
    assert.deepEqual(await draft(), turnPiece(preFlip, 'F', 'vertical'), 'button flips horizontally on the rotated screen');
    await cell(0).focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('[data-square]:focus').getAttribute('data-square'), '1', 'arrow keys follow screen direction');
    const saved = await draft();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => !document.querySelector('.game-plane')?.getAttribute('aria-label').includes('(rotated)'));
    assert.deepEqual(await draft(), saved, 'landscape change preserves piece coordinates');
    const landscape = await plane.boundingBox();
    assert.ok(Math.abs(landscape.width / cols - landscape.height / rows) < 0.1);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.deepEqual(await draft(), saved, 'return to portrait preserves draft');
    await page.reload();
    assert.deepEqual(await draft(), saved, 'rotated presentation does not change persisted draft');
    await action('Start over').click();
    await page.getByRole('dialog', { name: 'Start a new game?' }).getByRole('button', { name: 'Start new game' }).click();
  }
});

test('portrait rotated long-board touch gestures and tray returns work in screen coordinates', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell, action } = tools(page);
  await game.locator('.frame-select').tap();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '5×12 Frame' }).tap();
  const draft = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), DRAFT_KEY);
  const hit = () => game.locator('[data-piece="F"]').first();
  await tile('F').tap();
  let before = await draft();
  await (await hit()).tap();
  await game.getByText(/F rotated clockwise/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'rotate'));
  before = await draft();
  await (await hit()).tap(); await (await hit()).tap();
  await game.getByText(/F flipped top to bottom/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'horizontal'), 'vertical flip is relative to portrait screen');
  before = await draft();
  await (await hit()).tap(); await (await hit()).tap(); await (await hit()).tap();
  await game.getByText(/F flipped left to right/).waitFor({ state: 'attached' });
  assert.deepEqual(await draft(), turnPiece(before, 'F', 'vertical'), 'horizontal flip is relative to portrait screen');
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const startCell = await hit();
  const startIndex = Number(await startCell.getAttribute('data-square'));
  before = await draft();
  const grip = [startIndex % 12 - before.pieces.F.at[0], Math.floor(startIndex / 12) - before.pieces.F.at[1]];
  const source = await center(startCell), destination = await center(cell(45));
  await send('touchStart', [source]);
  await send('touchMove', [{ x: source.x + 5, y: source.y + 2 }]);
  const ghost = page.locator('.drag-ghost');
  await ghost.waitFor();
  const first = await ghost.boundingBox();
  await send('touchMove', [{ x: source.x + 11, y: source.y + 7 }]);
  const second = await ghost.boundingBox();
  assert.ok(Math.abs(second.x - first.x - 6) < 0.3 && Math.abs(second.y - first.y - 5) < 0.3, 'ghost follows the touch continuously');
  await send('touchMove', [destination]); await send('touchEnd');
  assert.deepEqual((await draft()).pieces.F, placePiece(before, 'F', [45 % 12 - grip[0], Math.floor(45 / 12) - grip[1]]).pieces.F);
  await send('touchStart', [await center(await hit())]); await send('touchMove', [await center(tile('W'))]); await send('touchEnd');
  assert.equal((await draft()).pieces.F.at, null, 'lower tray accepts a returned piece');
  await tile('W').tap();
  await send('touchStart', [await center(game.locator('[data-piece="W"]').first())]); await send('touchMove', [await center(tile('F'))]); await send('touchEnd');
  assert.equal((await draft()).pieces.W.at, null, 'upper tray accepts a returned piece');
  assert.ok(await action('Flip horizontal').isDisabled());
});

test('left portrait trays fit multiple phone sizes and accept drops in the gap between groups', async (t) => {
  const page = await openPhone(t);
  const { game, tile } = tools(page);
  for (const [width, height] of [[320, 640], [360, 780], [412, 915]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['3×20 Frame', '4×15 Frame', '5×12 Frame']) {
      await game.locator('.frame-select').click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      await page.evaluate(() => scrollTo(0, 0));
      const board = await game.locator('.game-plane').boundingBox();
      const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      assert.ok(board.x + board.width <= width && board.y + board.height <= height, `${width}×${height} ${name}: field fits`);
      assert.ok(tiles.every((r) => r.left >= 0 && r.right <= board.x && r.bottom <= height), `${width}×${height} ${name}: tiles fit`);
      assert.equal(new Set(tiles.map((r) => r.left)).size, 1);
      assert.equal(new Set(tiles.map((r) => r.top)).size, 12);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await game.locator('.frame-select').click();
  await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name: '3×20 Frame', exact: true }).click();
  await tile('F').tap();
  const tiles = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  const gap = { x: (tiles[5].left + tiles[5].right) / 2, y: (tiles[5].bottom + tiles[6].top) / 2 };
  const from = await center(game.locator('[data-piece="F"]').first());
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(gap.x, gap.y); await page.mouse.up();
  const draft = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), DRAFT_KEY);
  assert.equal(draft.pieces.F.at, null, 'gap between sixth and seventh buttons belongs to tray');
});

test('piece tray return action is beside the left-hand label on every frame and orientation', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  const names = ['3×20 Frame', '4×15 Frame', '5×12 Frame', '6×10 Frame', '8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal'];
  for (const viewport of [{ width: 390, height: 844 }, { width: 915, height: 412 }, { width: 480, height: 320 }]) {
    await page.setViewportSize(viewport);
    for (const name of names) {
      await game.locator('.frame-select').click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const heading = await game.locator('.tray-heading h3').boundingBox();
      const button = await game.getByRole('button', { name: 'Return to tray' }).boundingBox();
      const field = await game.locator('.game-frame').boundingBox();
      const selector = await game.locator('.frame-select').boundingBox();
      assert.ok(button.x >= heading.x + heading.width && button.x - (heading.x + heading.width) <= 12, `${name}: return beside label`);
      assert.ok(Math.abs((button.y + button.height / 2) - (heading.y + heading.height / 2)) < 4, `${name}: label and return aligned`);
      assert.ok(heading.x < viewport.width / 2 && button.x + button.width <= viewport.width, `${name}: heading on left and button visible`);
      const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
      assert.ok(!overlaps(button, field) && !overlaps(button, selector), `${name}: button does not cover field or selector`);
      if (viewport.width < viewport.height && ['3×20 Frame', '4×15 Frame', '5×12 Frame'].includes(name)) {
        const tile = await game.locator('.tray-piece').first().boundingBox();
        const panel = await game.boundingBox();
        const left = tile.x + tile.width + 4, right = panel.x + panel.width - 8;
        assert.ok(Math.abs((field.x + field.width / 2) - (left + right) / 2) < 2, `${name}: field centered between tray and right edge`);
      }
    }
  }
});

test('long landscape fields use the height freed by moving the tray heading', async (t) => {
  const page = await openPhone(t);
  await page.setViewportSize({ width: 915, height: 412 });
  const { game } = tools(page);
  for (const name of ['3×20 Frame', '4×15 Frame', '5×12 Frame']) {
    await game.locator('.frame-select').click();
    await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
    const field = await game.locator('.game-plane').boundingBox();
    const tray = await game.locator('.game-tray').boundingBox();
    assert.ok(field.height >= 100, `${name}: enlarged field (${field.height}px)`);
    assert.ok(field.y + field.height <= tray.y && tray.y + tray.height <= 413, `${name}: board and tray fit`);
  }
});

test('portrait classic and square frames have a screen-wide four by three square tray', async (t) => {
  const page = await openPhone(t);
  const { game, tile, cell } = tools(page);
  const frames = ['6×10 Frame', '8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal'];
  for (const viewport of [{ width: 320, height: 700 }, { width: 390, height: 844 }, { width: 412, height: 915 }]) {
    await page.setViewportSize(viewport);
    for (const name of frames) {
      await game.locator('.frame-select').click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const tray = await game.locator('.game-tray').boundingBox();
      const boxes = await game.locator('.tray-piece').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      assert.equal(new Set(boxes.map((b) => b.x)).size, 4, `${name}: four columns`);
      assert.equal(new Set(boxes.map((b) => b.y)).size, 3, `${name}: three rows`);
      assert.ok(boxes.every((b) => Math.abs(b.width - b.height) < 0.1 && b.left >= 0 && b.right <= viewport.width));
      assert.ok(boxes[0].width >= (tray.width - 16) / 4 - 0.1 && tray.width >= viewport.width - 70, `${name}: cards fill tray width`);
    }
  }
  await tile('F').click(); await cell(0).click();
  const from = await center(game.locator('[data-piece="F"]').first()), to = await center(tile('F'));
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up();
  assert.equal(await game.locator('.field-piece[data-letter="F"]').count(), 0, 'pieces can return to the resized tray');
});

test('portrait frame picker stays next to reset without a gamepad icon', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  const names = ['6×10 Frame', '5×12 Frame', '4×15 Frame', '3×20 Frame', '8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal'];
  for (const width of [320, 390, 412]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of names) {
      const picker = game.locator('.frame-select');
      await picker.click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const selector = await picker.boundingBox(), arrow = await picker.locator('svg').boundingBox();
      const reset = await game.getByRole('button', { name: 'Start over' }).boundingBox();
      const full = await game.getByRole('button', { name: 'Enter fullscreen' }).boundingBox();
      assert.ok(selector.x >= 0 && reset.x - (arrow.x + arrow.width) >= 0 && reset.x - (arrow.x + arrow.width) <= 22, `${name}: visible arrow beside reset`);
      assert.ok(reset.x - (selector.x + selector.width) <= 8 && full.x - (reset.x + reset.width) <= 8 && full.x + full.width <= width);
      assert.equal(await game.locator('.panel-heading .heading-icon').count(), 0);
    }
  }
});

test('frame selector typography matches across orientations without covering the field', async (t) => {
  const page = await openPhone(t);
  const { game } = tools(page);
  const names = ['6×10 Frame', '5×12 Frame', '4×15 Frame', '3×20 Frame', '8×8 · Center', '8×8 · Inner corners', '8×8 · Outer corners', '8×8 · Four corners', '8×8 · Diagonal'];
  const overlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  for (const full of [false, true]) {
    if (full) {
      // The browser's native fullscreen window cannot be resized by Playwright;
      // exercise orientation changes in the app's expanded-view fallback.
      await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false }));
      await game.getByRole('button', { name: 'Enter fullscreen' }).click();
      await game.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
    }
    for (const name of names) {
      await page.setViewportSize({ width: 390, height: 844 });
      const selector = game.locator('.frame-select');
      await selector.click();
      await page.getByRole('dialog', { name: 'Choose a gameboard' }).getByRole('button', { name, exact: true }).click();
      const fontSizes = () => selector.evaluate((el) => ({
        primary: getComputedStyle(el.querySelector('.frame-name > span')).fontSize,
        secondary: el.querySelector('small') ? getComputedStyle(el.querySelector('small')).fontSize : null,
      }));
      const portrait = await fontSizes();
      await page.setViewportSize({ width: 844, height: 390 });
      assert.deepEqual(await fontSizes(), portrait, `${name}: font sizes match`);
      const [pick, reset, field, title] = await Promise.all([
        selector.boundingBox(), game.getByRole('button', { name: 'Start over' }).boundingBox(),
        game.locator('.game-frame').boundingBox(), selector.locator('.frame-name').boundingBox(),
      ]);
      assert.ok(!overlap(pick, field), `${name}: selector clears field`);
      assert.ok(pick.x + pick.width <= reset.x + 1, `${name}: selector clears reset`);
      assert.ok(title.x >= pick.x && title.x + title.width <= pick.x + pick.width + 1, `${name}: text fits button`);
      assert.equal(await selector.locator('.frame-name > span').evaluate((el) => el.getClientRects().length), 1);
    }
    if (full) await game.getByRole('button', { name: 'Exit fullscreen' }).click();
  }
});
