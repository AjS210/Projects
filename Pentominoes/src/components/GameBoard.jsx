import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../game.css';
import {
  Check,
  ChevronDown,
  FlipHorizontal2,
  FlipVertical2,
  Hand,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-react';
import { LETTERS, pointsFor } from '../core/puzzle.js';
import { pieceAppearance } from '../core/themes.js';
import { getBoard } from '../core/boards.js';
import { FramePicker } from './FramePicker.jsx';
import {
  bringForward,
  gameCells,
  handleSquare,
  newGame,
  pickPiece,
  placePiece,
  sizeOf,
  turnPiece,
} from '../core/game.js';
import { Blocks } from './Artwork.jsx';
import { Dialog } from './Dialog.jsx';
import { SolutionResult } from './SolutionResult.jsx';
import { usePieceDrag } from './usePieceDrag.js';

const UNIT = 8; // artwork units per cell
const transforms = [
  {
    action: 'horizontal',
    label: 'Flip horizontal',
    compact: 'Flip H',
    Icon: FlipVertical2,
    result: 'flipped left to right',
  },
  {
    action: 'vertical',
    label: 'Flip vertical',
    compact: 'Flip V',
    Icon: FlipHorizontal2,
    result: 'flipped top to bottom',
  },
  {
    action: 'rotateCCW',
    label: '90° left',
    compact: 'Left',
    name: 'Rotate 90° left (counterclockwise)',
    Icon: RotateCcw,
    result: 'rotated counterclockwise',
  },
  {
    action: 'rotate',
    label: '90° right',
    compact: 'Right',
    name: 'Rotate 90° right (clockwise)',
    Icon: RotateCw,
    result: 'rotated clockwise',
  },
];
const rowLabel = (y) => String.fromCharCode(65 + y);
const locationName = (x, y) => `${rowLabel(y)}${x + 1}`;
function TrayPiece({ letter, points, theme, wood }) {
  const [x, y] = handleSquare(points);
  return (
    <>
      <Blocks letter={letter} points={points} unit={UNIT} theme={theme} wood={wood} />
      <circle cx={(x + 0.5) * UNIT} cy={(y + 0.5) * UNIT} r="1.1" fill={pieceAppearance(letter, theme, wood).ink} />
    </>
  );
}

function DragGhost({ points, preview, container, rotated, theme, wood, board }) {
  const [w, h] = sizeOf(points);
  return createPortal(
    <div className="game-drag-layer" aria-hidden="true">
      <svg
        className="drag-ghost"
        style={{
          left: preview.left,
          top: preview.top,
          width: (rotated ? h : w) * preview.unit,
          height: (rotated ? w : h) * preview.unit,
        }}
        viewBox={`0 0 ${(rotated ? h : w) * UNIT} ${(rotated ? w : h) * UNIT}`}
      >
        <g transform={rotated ? `translate(${h * UNIT} 0) rotate(90)` : undefined}><Blocks letter={preview.letter} points={points} unit={UNIT} gridLines={false} theme={theme} wood={wood} textureSpace={{ width: board.width, height: board.height, x: preview.at[0], y: preview.at[1] }} /></g>
      </svg>
    </div>,
    container ?? document.body,
  );
}

export function GameBoard({ game, onChange, onSwitchFrame, collection, onSave, onView, settings = { touchControls: true, buttonControls: true } }) {
  const plane = useRef(null),
    tray = useRef(null),
    panel = useRef(null);
  const [selected, setSelected] = useState(null),
    [aim, setAim] = useState(false),
    [focus, setFocus] = useState(0),
    [message, report] = useState(''),
    [reset, setReset] = useState(false),
    [boardPicker, setBoardPicker] = useState(false),
    [fullscreen, setFullscreen] = useState(false),
    [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === panel.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) { setExpanded(false); report(''); }
    };
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      document.body.style.overflow = previous;
    };
  }, [expanded]);
  async function toggleFullscreen() {
    if (expanded) { setExpanded(false); report(''); return; }
    if (document.fullscreenElement === panel.current) {
      try { await document.exitFullscreen(); }
      catch { report('Could not exit fullscreen. Use your device’s back or fullscreen control.'); }
      return;
    }
    try {
      if (!panel.current?.requestFullscreen || !document.fullscreenEnabled) throw new Error('Fullscreen unavailable');
      await panel.current.requestFullscreen();
    } catch {
      setExpanded(true);
      report('Fullscreen is unavailable here. Expanded view is open; system bars may remain visible.');
    }
  }
  const [fieldHeight, setFieldHeight] = useState(0);
  useEffect(() => {
    const field = plane.current?.closest('.game-field');
    if (!field) return;
    const observer = new ResizeObserver(([entry]) => setFieldHeight(entry.contentRect.height));
    observer.observe(field);
    return () => observer.disconnect();
  }, [game.boardId]);
  const board = getBoard(game.boardId);
  const [portrait, setPortrait] = useState(() => window.matchMedia('(orientation: portrait)').matches);
  useEffect(() => {
    const media = window.matchMedia('(orientation: portrait)');
    const change = (event) => setPortrait(event.matches);
    media.addEventListener('change', change);
    setPortrait(media.matches);
    return () => media.removeEventListener('change', change);
  }, []);
  const rotated = portrait && ['3x20', '4x15', '5x12'].includes(board.id);
  // Reserve only the actual chrome above the upright field. This lets the
  // board use the available height with controls on or off, in either view.
  useEffect(() => {
    const root = panel.current;
    const field = plane.current?.closest('.game-field');
    if (!rotated || !root || !field) return;
    const measure = () => {
      const top = field.getBoundingClientRect().top + (fullscreen || expanded ? root.scrollTop : window.scrollY);
      root.style.setProperty('--portrait-top', `${Math.max(0, top)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    [root, root.querySelector('.panel-heading'), root.querySelector('.game-transforms'), root.querySelector('.tray-heading'), document.querySelector('.site-header')].filter(Boolean).forEach((el) => observer.observe(el));
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); root.style.removeProperty('--portrait-top'); };
  }, [rotated, board.id, fullscreen, expanded, settings.buttonControls]);
  const COLS = board.width, ROWS = board.height;
  const { pieces, stack: placed } = game;
  const cells = gameCells(game);
  const blocked = new Set(board.blocked.map(([x, y]) => y * COLS + x));
  const covered = [...cells].filter((c, i) => !blocked.has(i) && c !== '.').length;
  const complete = placed.length === 12 && covered === 60;
  const overlap = !complete && covered < placed.length * 5;
  // A short delay distinguishes single, double and triple taps without
  // applying an earlier action before the sequence is complete. Use the latest game so
  // intervening controls cannot overwrite a pending turn.
  const latest = useRef({ game, onChange });
  latest.current = { game, onChange };
  const pendingTap = useRef(null);
  function clearPending() {
    if (pendingTap.current) clearTimeout(pendingTap.current.timer);
    pendingTap.current = null;
  }
  function applyTap(letter, action) {
    const current = latest.current.game;
    if (!current.pieces[letter]?.at) return;
    const next = turnPiece(current, letter, rotated && action === 'vertical' ? 'horizontal' : rotated && action === 'horizontal' ? 'vertical' : action);
    latest.current.game = next;
    latest.current.onChange(next);
    setSelected(letter);
    setAim(false);
    report(`${letter} ${action === 'rotate' ? 'rotated clockwise' : action === 'vertical' ? 'flipped top to bottom' : 'flipped left to right'}.`);
  }
  function flushPending() {
    const pending = pendingTap.current;
    if (!pending) return;
    clearPending();
    applyTap(pending.letter, pending.count === 2 ? 'vertical' : 'rotate');
  }
  function tapPiece(letter) {
    if (!settings.touchControls) { select(letter); return; }
    const previous = pendingTap.current;
    if (previous && previous.letter !== letter) flushPending();
    const count = previous?.letter === letter ? previous.count + 1 : 1;
    clearPending();
    if (count === 3) { applyTap(letter, 'horizontal'); return; }
    const current = latest.current.game;
    const raised = bringForward(current, letter);
    if (raised !== current) {
      latest.current.game = raised;
      latest.current.onChange(raised);
    }
    setSelected(letter);
    setAim(false);
    pendingTap.current = { letter, count, timer: setTimeout(flushPending, 320) };
  }

  useEffect(() => () => clearPending(), [game.boardId]);
  function select(l) {
    const current = latest.current.game;
    const next = bringForward(current, l);
    if (next !== current) { latest.current.game = next; onChange(next); }
    setSelected(l);
    setAim(false);
    report('');
  }
  function choose(l, keyboard) {
    const current = latest.current.game;
    const next = pickPiece(current, l);
    if (next !== current) { latest.current.game = next; onChange(next); }
    setSelected(l);
    setAim(true);
    report(`${l} on top. Drag it or tap an empty square to move it there.`);
    if (keyboard) {
      const { at, points } = next.pieces[l];
      const [x, y] = handleSquare(points);
      focusCell(Math.min(ROWS - 1, at[1] + y) * COLS + Math.min(COLS - 1, at[0] + x));
    }
  }
  function drop(l, at) {
    const next = placePiece(latest.current.game, l, at);
    latest.current.game = next;
    onChange(next);
    setSelected(at ? l : null);
    setAim(false);
    if (!at) report(`${l} returned to the tray.`);
    else {
      const piece = next.pieces[l];
      const [x, y] = handleSquare(piece.points);
      report(
        next.stack.length === 12 && [...gameCells(next)].filter((c, i) => !blocked.has(i) && c !== '.').length === 60
          ? 'All twelve pieces fit! Your solution is ready below.'
          : `${l} placed at ${locationName(piece.at[0] + x, piece.at[1] + y)}.`,
      );
    }
  }
  function turn({ action, result }) {
    if (!latest.current.game.pieces[selected]?.at) return;
    const next = turnPiece(latest.current.game, selected, rotated && action === 'vertical' ? 'horizontal' : rotated && action === 'horizontal' ? 'vertical' : action);
    latest.current.game = next;
    onChange(next);
    report(`${selected} ${result}.`);
  }
  const { start, preview, events } = usePieceDrag({ rotated, getGame: () => latest.current.game, plane, tray, select, drop, report, onDragStart: flushPending });
  function activateCell(i) {
    if (!aim && cells[i] !== '.' && cells[i] !== '#') select(cells[i]);
    else if (selected) {
      const [gx, gy] = handleSquare(pieces[selected].points);
      drop(selected, [(i % COLS) - gx, Math.floor(i / COLS) - gy]);
    } else report('Choose a piece from the tray first.');
  }
  function focusCell(i) {
    plane.current?.querySelector(`[data-square="${i}"]`)?.focus();
  }
  function boardKey(e, i) {
    const x = i % COLS,
      y = Math.floor(i / COLS);
    const next = (rotated ? {
      ArrowLeft: y < ROWS - 1 ? i + COLS : i,
      ArrowRight: y > 0 ? i - COLS : i,
      ArrowUp: x > 0 ? i - 1 : i,
      ArrowDown: x < COLS - 1 ? i + 1 : i,
    } : {
      ArrowLeft: x > 0 ? i - 1 : i,
      ArrowRight: x < COLS - 1 ? i + 1 : i,
      ArrowUp: y > 0 ? i - COLS : i,
      ArrowDown: y < ROWS - 1 ? i + COLS : i,
    })[e.key];
    if (next !== undefined) {
      e.preventDefault();
      focusCell(next);
    }
  }
  const activeLetter = preview?.letter ?? selected;
  const feedback = preview
    ? preview.onBoard
      ? `Release to place ${preview.letter}.`
      : preview.onTray && pieces[preview.letter].at
        ? 'Release to return this piece to the tray.'
        : 'Drag into the frame to place this piece.'
    : message ||
      (selected
        ? settings.touchControls ? `${selected} selected. Tap to rotate, double or triple tap to flip, or drag to move.` : `${selected} selected. Drag to move.`
        : 'Drag a piece onto the board, or tap its card to add it in the middle.');
  return (
    <section ref={panel} className={`panel game-panel ${fullscreen ? 'game-fullscreen' : ''} ${expanded ? 'game-expanded' : ''} ${settings.buttonControls ? 'buttons-on' : 'buttons-off'}`} data-board={board.id} aria-label="Game board" style={{ '--board-cols': COLS, '--board-rows': ROWS, '--field-height': `${fieldHeight}px` }} {...events}
      onPointerDownCapture={(e) => {
        events.onPointerDownCapture(e);
        const square = e.target.closest('[data-square]');
        if (!square || square.dataset.piece === '.' || square.dataset.piece === '#') flushPending();
      }}
      onKeyDownCapture={() => flushPending()}
    >
      <div className="panel-heading">
        <div className="game-heading-row">
        <div className="game-heading-actions">
        <div className="section-title">
          <h2 id="game-title"><button className="frame-select" type="button" aria-label={`Choose gameboard frame: ${board.name}`} aria-haspopup="dialog" onClick={() => setBoardPicker(true)}><span className="frame-name"><span>{board.id.startsWith('8x8') ? '8×8 Frame' : board.name}</span>{board.id.startsWith('8x8') && <small>{board.name.split(' · ')[1]}</small>}</span><ChevronDown size={16} aria-hidden="true" /></button></h2>
        </div>
        <button className="btn btn-light game-icon-button" type="button" aria-label="Start over" title="Start over" disabled={!selected && !placed.length} onClick={() => setReset(true)}><RotateCcw size={16} aria-hidden="true" /></button>
        <button className="btn btn-light game-icon-button game-fullscreen-toggle" type="button" onClick={toggleFullscreen} aria-label={fullscreen || expanded ? 'Exit fullscreen' : 'Enter fullscreen'}>
          {fullscreen || expanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        </button>
        </div>
        </div>
      </div>
      <div className="game-content">
        <div className="game-field">
          <div className="game-frame-scroll"><div className="game-frame" style={{ minWidth: COLS > 12 && board.id !== '3x20' && board.id !== '4x15' ? COLS * 20 + 30 : undefined }}>
            <span className="ruler-cross" aria-hidden="true">
              +
            </span>
            <div className="col-ruler" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${rotated ? ROWS : COLS}, 1fr)` }}>
              {Array.from({ length: rotated ? ROWS : COLS }, (_, x) => (
                <span key={x}>{rotated ? rowLabel(ROWS - 1 - x) : x + 1}</span>
              ))}
            </div>
            <div className="row-ruler" aria-hidden="true" style={{ gridTemplateRows: `repeat(${rotated ? COLS : ROWS}, 1fr)` }}>
              {Array.from({ length: rotated ? COLS : ROWS }, (_, y) => (
                <span key={y}>{rotated ? y + 1 : rowLabel(y)}</span>
              ))}
            </div>
            <div
              ref={plane}
              className="game-plane"
              style={{ aspectRatio: rotated ? `${ROWS} / ${COLS}` : `${COLS} / ${ROWS}` }}
              role="group"
              aria-label={rotated ? `Playing field: ${COLS} rows, ${ROWS} columns (rotated)` : `Playing field: ${ROWS} rows, ${COLS} columns`}
              aria-describedby="play-hint"
            >
              <svg
                aria-hidden="true"
                className="field-art"
                viewBox={`0 0 ${(rotated ? ROWS : COLS) * UNIT} ${(rotated ? COLS : ROWS) * UNIT}`}
              >
                <defs>
                  <pattern
                    id="field-squares"
                    width={UNIT}
                    height={UNIT}
                    patternUnits="userSpaceOnUse"
                  >
                    <path d="M8 0H0V8" fill="none" stroke="var(--line-strong)" strokeWidth=".28" />
                    <circle cx="4" cy="4" r=".17" fill="var(--line-strong)" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#field-squares)" />
                <g transform={rotated ? `translate(${ROWS * UNIT} 0) rotate(90)` : undefined}>
                {board.blocked.map(([x, y]) => <rect key={`${x}-${y}`} x={x * UNIT} y={y * UNIT} width={UNIT} height={UNIT} className="blocked-square" />)}
                {placed.map((l) => (
                  <g
                    key={l}
                    data-letter={l}
                    className={`field-piece ${l === activeLetter ? 'selected' : ''}`}
                    opacity={preview?.letter === l ? 0 : 1}
                    transform={`translate(${pieces[l].at[0] * UNIT} ${pieces[l].at[1] * UNIT})`}
                  >
                    <Blocks letter={l} points={pieces[l].points} unit={UNIT} gridLines={false} theme={settings.theme} wood={settings.wood} textureSpace={{ width: COLS, height: ROWS, x: pieces[l].at[0], y: pieces[l].at[1] }} />
                  </g>
                ))}
                </g>
              </svg>
              {!placed.length && !activeLetter && ROWS > 2 && (
                <div className="field-prompt" aria-hidden="true">
                  <span>
                    <Hand size={16} />
                    Drag a piece here or tap its card
                  </span>
                </div>
              )}
              <div className="field-targets" style={{ gridTemplate: `repeat(${rotated ? COLS : ROWS}, minmax(0, 1fr)) / repeat(${rotated ? ROWS : COLS}, minmax(0, 1fr))` }}>
                {Array.from(cells, (l, i) => {
                  const x = i % COLS,
                    y = Math.floor(i / COLS);
                  return (
                    <button
                      key={i}
                      type="button"
                      style={rotated ? { gridColumn: ROWS - y, gridRow: x + 1 } : undefined}
                      data-square={i}
                      data-piece={l}
                      aria-label={`${locationName(x, y)}: ${l === '.' ? 'empty' : l === '#' ? 'blocked' : l + ' piece'}${blocked.has(i) && l !== '#' ? ', over blocked square' : ''}`}
                      tabIndex={focus === i ? 0 : -1}
                      onFocus={() => setFocus(i)}
                      onKeyDown={(e) => boardKey(e, i)}
                      onPointerDown={
                        (l === '.' || l === '#')
                          ? undefined
                          : (e) =>
                              start(e, l, [x - pieces[l].at[0], y - pieces[l].at[1]], () =>
                                tapPiece(l),
                              )
                      }
                      onClick={() => activateCell(i)}
                    />
                  );
                })}
              </div>
            </div>
          </div></div>
        </div>
        <div className="game-kit">
          {settings.buttonControls && <><div className="turn-caption">
            Board controls{' '}
            <span>
              {preview
                ? `${preview.letter} moving`
                : selected
                  ? `${selected} selected`
                  : 'Choose a piece'}
            </span>
          </div>
          <div className="game-transforms" role="group" aria-label="Turn selected board piece">
            {transforms.map((control) => {
              const { action, label, compact, name = label, Icon } = control;
              return (
                <button
                  key={action}
                  className="btn btn-light"
                  aria-label={name}
                  title={name}
                  disabled={!pieces[selected]?.at || Boolean(preview)}
                  onClick={() => turn(control)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="turn-label-full">{label}</span>
                  <span className="turn-label-compact">{compact}</span>
                </button>
              );
            })}
          </div>
          </>}
          <div className="tray-heading">
            <h3>Piece tray</h3>
            <button
              className="text-btn"
              disabled={!pieces[selected]?.at || Boolean(preview)}
              onClick={() => drop(selected, null)}
            >
              <Undo2 size={14} />
              Return to tray
            </button>
          </div>
          <div
            className={`game-tray ${preview?.onTray ? 'over-tray' : ''}`}
            ref={tray}
            role="group"
            aria-label="Pentomino pieces"
          >
            {LETTERS.map((l) => {
              const { at } = pieces[l],
                points = pointsFor(l),
                [w, h] = sizeOf(points);
              return (
                <button
                  key={l}
                  aria-label={`${l} piece, ${at ? 'on board' : 'in tray'}`}
                  aria-pressed={activeLetter === l}
                  className={`tray-piece ${at ? 'on-board' : ''}`}
                  onPointerDown={(e) =>
                    start(e, l, handleSquare(pieces[l].points), () => choose(l, false))
                  }
                  onClick={(e) => choose(l, e.detail === 0)}
                >
                  {at && <Check size={12} className="tray-check" />}
                  <svg aria-hidden="true" viewBox="0 0 44 44">
                    <g transform={`translate(${(44 - w * UNIT) / 2} ${(44 - h * UNIT) / 2})`}>
                      <TrayPiece letter={l} points={points} theme={settings.theme} wood={settings.wood} />
                    </g>
                  </svg>
                </button>
              );
            })}
          </div>
        </div>
        <p className="visually-hidden" id="play-hint" role="status">{feedback} {overlap && `Overlap · ${covered}/60 squares covered.`}</p>
      </div>
      {complete && (
        <SolutionResult cells={cells} boardId={board.id} collection={collection} onSave={onSave} onView={onView} />
      )}
      {preview && <DragGhost points={pieces[preview.letter].points} rotated={rotated} preview={preview} theme={settings.theme} wood={settings.wood} board={board} container={fullscreen || expanded ? panel.current : null} />}
      {boardPicker && (
        <FramePicker current={board.id} description="Each frame keeps its most recent game. Choose a frame to resume it."
          onClose={() => setBoardPicker(false)} onChoose={(id) => {
            if (id !== board.id) {
              onSwitchFrame(id);
              setSelected(null); setAim(false); setFocus(0); report('');
            }
            setBoardPicker(false);
          }} />
      )}
      {reset && (
        <Dialog
          title="Start a new game?"
          eyebrow="GAME BOARD"
          description="Return all twelve pieces on this frame to the tray. Other frames, uploads and saved solutions won’t change."
          onClose={() => setReset(false)}
        >
          <div className="dialog-actions">
            <button className="btn btn-light" onClick={() => setReset(false)}>
              Keep playing
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                clearPending();
                onChange(newGame(board.id));
                setSelected(null);
                setAim(false);
                report('');
                setReset(false);
              }}
            >
              Start new game
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
