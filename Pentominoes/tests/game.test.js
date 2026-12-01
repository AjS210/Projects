import test from 'node:test';
import assert from 'node:assert/strict';
import { BLANK, COLS, LETTERS, identify, pointsFor, validateBoard } from '../src/core/puzzle.js';
import {
  bringForward,
  pickPiece,
  gameCells,
  handleSquare,
  newGame,
  placePiece,
  transformed,
  turnPiece,
} from '../src/core/game.js';
import { readGameDraft, writeGameDraft } from '../src/core/gameDraft.js';
import { lookupSolution } from './fixtures/catalogue.js';

const indices = (p) => p.map(([x, y]) => x + COLS * y);

test('the tray contains one of each real piece, with occupied handles in every orientation', () => {
  const game = newGame();
  assert.deepEqual(Object.keys(game.pieces), LETTERS);
  assert.equal(gameCells(game), BLANK);
  for (const l of LETTERS) {
    const { at, points } = game.pieces[l];
    assert.equal(at, null);
    let p = points;
    for (let i = 0; i < 4; i++) {
      for (const q of [p, transformed(p, 'horizontal'), transformed(p, 'vertical')]) {
        assert.equal(identify(indices(q)), l);
        assert.ok(indices(q).includes(indices([handleSquare(q)])[0]));
        assert.deepEqual(transformed(transformed(q, 'horizontal'), 'horizontal'), q);
        assert.deepEqual(transformed(transformed(q, 'vertical'), 'vertical'), q);
        assert.deepEqual(transformed(transformed(q, 'rotateCCW'), 'rotate'), q);
      }
      p = transformed(p, 'rotate');
    }
    assert.deepEqual(p, points, 'four clockwise turns');
    assert.deepEqual(points, pointsFor(l), 'no mutation of starting shapes');
  }
  // Asymmetric F distinguishes the two mirrors and the direction of rotation.
  assert.deepEqual(indices(transformed(game.pieces.F.points, 'horizontal')), [0, 1, 11, 12, 21]);
  assert.deepEqual(indices(transformed(game.pieces.F.points, 'vertical')), [1, 10, 11, 21, 22]);
  assert.deepEqual(indices(transformed(game.pieces.F.points, 'rotate')), [1, 10, 11, 12, 22]);
});

test('temporary overlaps retain whole pieces; moves, turns and selections bring one to the front', () => {
  const empty = newGame();
  let game = placePiece(placePiece(empty, 'X', [0, 0]), 'I', [0, 1]);
  assert.equal(gameCells(empty), BLANK);
  assert.deepEqual(game.stack, ['X', 'I']);
  assert.equal(gameCells(game).slice(10, 15), 'IIIII');
  game = bringForward(game, 'X');
  assert.equal(gameCells(game).slice(10, 15), 'XXXII');
  const under = game.pieces.X;
  game = turnPiece(game, 'I', 'rotate');
  assert.equal(game.pieces.X, under);
  assert.deepEqual(game.stack, ['X', 'I']);
  assert.deepEqual(game.pieces.I.points, transformed(pointsFor('I'), 'rotate'));
  game = placePiece(game, 'I', null);
  assert.deepEqual(game.pieces.I, { points: pointsFor('I'), at: null });
  assert.equal([...gameCells(game)].filter((l) => l === 'X').length, 5);
  assert.equal(turnPiece(game, 'I', 'rotate'), game, 'never manipulate the tray');
  game = pickPiece(game, 'I');
  assert.ok(game.pieces.I.at, 'choosing a tray piece puts it on the field immediately');
  assert.equal(pickPiece(game, 'I'), game, 'choosing an on-board piece does not relocate it');
});

test('rim turns and drops slide inside, even on occupied squares', () => {
  let game = placePiece(newGame(), 'I', [9, 5]);
  assert.deepEqual(game.pieces.I.at, [5, 5]);
  game = placePiece(game, 'X', [6, 3]);
  game = turnPiece(game, 'I', 'rotate');
  assert.deepEqual(game.pieces.I.at, [7, 1]);
  assert.equal(gameCells(game)[47], 'I');
  for (const turn of ['horizontal', 'vertical', 'rotate']) {
    game = turnPiece(game, 'I', turn);
    for (const [x, y] of game.pieces.I.points) {
      assert.ok(game.pieces.I.at[0] + x < 10 && game.pieces.I.at[1] + y < 6);
    }
  }
  for (const at of [[0.5, 0], [0, NaN], [0]]) assert.equal(placePiece(game, 'I', at), game);
});

test('a counterclockwise turn at the right edge pivots once and stays above overlapping pieces', () => {
  const game = placePiece(placePiece(newGame(), 'L', [8, 0]), 'I', [5, 2]);
  const next = turnPiece(game, 'L', 'rotateCCW');
  // Three clockwise turns would hit the rim mid-turn and shift the L one column left.
  assert.deepEqual(next.pieces.L.at, [6, 1]);
  assert.deepEqual(indices(next.pieces.L.points), [3, 10, 11, 12, 13]);
  assert.equal(gameCells(next).slice(25, 30), 'ILLLL');
  assert.equal(next.pieces.I, game.pieces.I);
  assert.deepEqual(next.stack, ['I', 'L']);
});

test('putting all twelve pieces on the board is not by itself a solution', () => {
  let game = newGame();
  for (const l of LETTERS) game = pickPiece(game, l);
  assert.equal(game.stack.length, 12);
  assert.ok(gameCells(game).includes('.'));
  assert.equal(lookupSolution(gameCells(game)), null);
  for (const l of LETTERS) {
    game = pickPiece(game, l);
    assert.equal(
      [...gameCells(game)].filter((c) => c === l).length,
      5,
      'even a buried piece is recoverable',
    );
  }
});

test('placing twelve whole pieces reconstructs official #1 without solving or renumbering it', () => {
  const actions = { H: 'horizontal', V: 'vertical', R: 'rotate' };
  let game = newGame();
  const plan = [
    ['F', 'H', 0, 0],
    ['I', '', 2, 0],
    ['L', 'HVR', 4, 0],
    ['N', 'HVR', 8, 1],
    ['P', 'VR', 0, 4],
    ['T', 'V', 2, 3],
    ['U', '', 7, 4],
    ['V', '', 0, 1],
    ['W', '', 4, 3],
    ['X', '', 5, 2],
    ['Y', '', 2, 1],
    ['Z', 'H', 7, 0],
  ];
  for (const [l, sequence, x, y] of plan) {
    assert.equal(lookupSolution(gameCells(game)), null, 'partial games never identify as solves');
    game = pickPiece(game, l);
    for (const op of sequence) game = turnPiece(game, l, actions[op]);
    game = placePiece(game, l, [x, y]);
  }
  const cells = gameCells(game);
  assert.equal(cells, 'FFIIIIILZZVFFYLLLLZNVFYYYYXZZNVVVTWXXXNNPPPTWWXUNUPPTTTWWUUU');
  assert.ok(validateBoard(cells).valid);
  assert.deepEqual(lookupSolution(cells), { number: 1, group: 'C4', name: 'Solution #1' });
});

test('tab drafts round-trip overlapping layers, accept old placements and reject corrupt geometry/order', () => {
  let text;
  const storage = {
    getItem: () => text,
    setItem: (_, v) => {
      text = v;
    },
  };
  let game = placePiece(placePiece(newGame(), 'X', [1, 0]), 'I', [0, 1]);
  game = turnPiece(game, 'X', 'rotate');
  writeGameDraft(game, storage);
  assert.deepEqual(readGameDraft(storage), game);
  const legacy = {
    ...newGame().pieces,
    F: { points: transformed(pointsFor('F'), 'rotate'), at: [1, 1] },
    T: { points: transformed(pointsFor('T'), 'vertical'), at: null },
  };
  text = JSON.stringify(legacy);
  const migrated = readGameDraft(storage);
  assert.deepEqual(migrated.stack, ['F']);
  assert.deepEqual(migrated.pieces.F, legacy.F);
  assert.deepEqual(migrated.pieces.T.points, pointsFor('T'));
  const badPiece = (changes) => ({ ...game, pieces: { ...game.pieces, ...changes } });
  for (const bad of [
    null,
    '{',
    '{}',
    ...[
      { ...game, stack: ['I', 'I'] },
      { ...game, stack: ['X'] },
      { ...game, stack: ['I', 'T'] },
      badPiece({ T: { points: pointsFor('I'), at: null } }),
      badPiece({ X: { ...game.pieces.X, at: [9, 5] } }),
    ].map((v) => JSON.stringify(v)),
  ]) {
    text = bad;
    assert.deepEqual(readGameDraft(storage), newGame());
  }
  const fail = () => {
    throw new Error('storage unavailable');
  };
  const blocked = { getItem: fail, setItem: fail };
  assert.doesNotThrow(() => writeGameDraft(game, blocked));
  assert.deepEqual(readGameDraft(blocked), newGame());
});

test('all board layouts have 60 playable squares and drafts retain their chosen frame', async () => {
  const { BOARDS } = await import('../src/core/boards.js');
  for (const board of BOARDS) {
    const game = newGame(board.id);
    assert.equal(board.width * board.height - board.blocked.length, 60, board.name);
    assert.equal(gameCells(game).length, board.width * board.height);
    assert.equal([...gameCells(game)].filter((c) => c === '#').length, board.blocked.length);
    const played = turnPiece(pickPiece(game, 'X'), 'X', 'rotate');
    const store = { value: null, setItem(_k, value) { this.value = value; }, getItem() { return this.value; } };
    writeGameDraft(played, store);
    assert.deepEqual(readGameDraft(store), played, board.name);
    assert.equal(gameCells(played).length, board.width * board.height, 'oversized pieces do not extend the cell array');
  }
});

test('a piece can overlap blocked squares and be moved or turned without losing the layout', () => {
  let game = placePiece(newGame('8x8-center'), 'X', [2, 2]);
  assert.equal(gameCells(game)[3 * 8 + 3], 'X');
  game = turnPiece(game, 'X', 'rotate');
  game = placePiece(game, 'X', null);
  assert.equal([...gameCells(game)].filter((c) => c === '#').length, 4);
  assert.equal(game.boardId, '8x8-center');
});

test('frame drafts migrate the old tab draft and retain independent games across sessions', async () => {
  const { readFrameDrafts, writeFrameDrafts, FRAME_DRAFTS_KEY, DRAFT_KEY } = await import('../src/core/gameDraft.js');
  const memory = () => {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  };
  const local = memory(), tab = memory();
  let long = placePiece(newGame('3x20'), 'X', [4, 0]);
  long = placePiece(long, 'I', [3, 1]);
  const center = turnPiece(placePiece(newGame('8x8-center'), 'L', [2, 2]), 'L', 'rotate');
  tab.setItem(DRAFT_KEY, JSON.stringify(long));
  let state = readFrameDrafts(local, tab);
  assert.equal(state.active, '3x20');
  assert.deepEqual(state.games['3x20'], long, 'legacy tab draft is migrated');
  state = { active: '8x8-center', games: { ...state.games, '8x8-center': center } };
  writeFrameDrafts(state, local, tab);
  assert.deepEqual(readFrameDrafts(local, memory()), state, 'new tab reads all saved frames');
  assert.deepEqual(readFrameDrafts(local, tab), state, 'tab reload retains all frames');
  const reset = { ...state, games: { ...state.games, '8x8-center': newGame('8x8-center') } };
  writeFrameDrafts(reset, local, tab);
  assert.deepEqual(readFrameDrafts(local, memory()).games['3x20'], long, 'reset leaves other frames intact');
  const saved = JSON.parse(local.getItem(FRAME_DRAFTS_KEY));
  saved.games['8x8-center'].pieces.X = null;
  local.setItem(FRAME_DRAFTS_KEY, JSON.stringify(saved));
  const recovered = readFrameDrafts(local, memory());
  assert.deepEqual(recovered.games['3x20'], long, 'corruption in one frame does not erase others');
  assert.deepEqual(recovered.games['8x8-center'], newGame('8x8-center'));
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.doesNotThrow(() => writeFrameDrafts(state, blocked, blocked));
  assert.equal(readFrameDrafts(blocked, blocked).active, '6x10');
});

test('lid textures are piece-bound through turns, flips, movement and drafts', async () => {
  const { ORIENTATIONS, inferOrientation, textureTransform } = await import('../src/core/pieceTexture.js');
  const { SAMPLE, COLS } = await import('../src/core/puzzle.js');
  for (const letter of LETTERS) {
    const cells = [...SAMPLE].flatMap((l, i) => l === letter ? [[i % COLS, Math.floor(i / COLS)]] : []);
    const x = Math.min(...cells.map(([a]) => a)), y = Math.min(...cells.map(([, b]) => b));
    const points = cells.map(([a,b]) => [a-x,b-y]);
    const ori = inferOrientation(letter, points);
    assert.deepEqual(textureTransform(letter, points, ori), [1,0,0,1,-x*8 || 0,-y*8 || 0], `${letter} lines up in lid layout`);
    let game = placePiece(newGame(), letter, [1,1]);
    const original = textureTransform(letter, game.pieces[letter].points, game.pieces[letter].textureOrientation);
    game = placePiece(game, letter, [3,2]);
    assert.deepEqual(textureTransform(letter, game.pieces[letter].points, game.pieces[letter].textureOrientation), original);
    // Every source-image point follows exactly the same affine operation as the piece.
    for (const [action, [a,b,c,d]] of Object.entries({ rotate: [0,1,-1,0], rotateCCW: [0,-1,1,0], horizontal: [-1,0,0,1], vertical: [1,0,0,-1] })) {
      const before = game.pieces[letter];
      const oldMap = textureTransform(letter, before.points, before.textureOrientation, 1);
      const centers = before.points.map(([px,py]) => [a*(px+.5)+c*(py+.5), b*(px+.5)+d*(py+.5)]);
      const dx = .5-Math.min(...centers.map(([px]) => px)), dy = .5-Math.min(...centers.map(([,py]) => py));
      const after = turnPiece(game, letter, action).pieces[letter];
      const actual = textureTransform(letter, after.points, after.textureOrientation, 1);
      const expected = [a*oldMap[0]+c*oldMap[1], b*oldMap[0]+d*oldMap[1], a*oldMap[2]+c*oldMap[3], b*oldMap[2]+d*oldMap[3], a*oldMap[4]+c*oldMap[5]+dx, b*oldMap[4]+d*oldMap[5]+dy].map((n) => n || 0);
      assert.deepEqual(actual, expected, `${letter}: texture follows ${action}`);
    }
    for (let i=0; i<4; i++) game = turnPiece(game, letter, 'rotate');
    assert.deepEqual(textureTransform(letter, game.pieces[letter].points, game.pieces[letter].textureOrientation), original);
    game = turnPiece(turnPiece(game, letter, 'horizontal'), letter, 'horizontal');
    assert.deepEqual(textureTransform(letter, game.pieces[letter].points, game.pieces[letter].textureOrientation), original);
  }
  assert.equal(ORIENTATIONS.length, 8);
  let x = turnPiece(placePiece(newGame(), 'X', [1,1]), 'X', 'rotate');
  const rotated = textureTransform('X', x.pieces.X.points, x.pieces.X.textureOrientation);
  assert.notDeepEqual(rotated, textureTransform('X', pointsFor('X')));
  let data;
  const store = { setItem: (_, v) => { data = v; }, getItem: () => data };
  writeGameDraft(x, store);
  const loaded = readGameDraft(store);
  assert.deepEqual(loaded, x, 'symmetric rotations persist');
  x = placePiece(loaded, 'X', [3,3]);
  assert.deepEqual(textureTransform('X', x.pieces.X.points, x.pieces.X.textureOrientation), rotated);
});
