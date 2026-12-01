import { useRef, useState } from 'react';
import { getBoard } from '../core/boards.js';
import { boardOrigin, sizeOf } from '../core/game.js';

const inside = (r, x, y) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;

// Trays laid out with display: contents have no box of their own. Treat each
// six-card group as a drop region, including gaps without covering the board.
function overTray(tray, x, y) {
  if (getComputedStyle(tray).display !== 'contents') return inside(tray.getBoundingClientRect(), x, y);
  const cards = [...tray.querySelectorAll('.tray-piece')];
  const plane = tray.closest('.game-panel')?.querySelector('.game-plane')?.getBoundingClientRect();
  const allOnLeft = plane && cards.every((card) => card.getBoundingClientRect().right <= plane.left);
  return (allOnLeft ? [cards] : [cards.slice(0, 6), cards.slice(6)]).some((bank) => {
    if (!bank.length) return false;
    const rects = bank.map((card) => card.getBoundingClientRect());
    return inside({ left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) }, x, y);
  });
}

// Native pointer capture works for a finger, pen or mouse, including when the
// pointer leaves the tile. Keep the committed position intact until pointerup.
export function usePieceDrag({ rotated, getGame, plane, tray, select, drop, report, onDragStart }) {
  const active = useRef(null),
    suppressClick = useRef(false);
  const [preview, setPreview] = useState(null);
  function start(e, letter, grip, tap) {
    if (!e.isPrimary || e.button !== 0 || active.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const current = getGame();
    const { width, height } = getBoard(current.boardId);
    const r = plane.current.getBoundingClientRect();
    const at = current.pieces[letter].at;
    // Keep the exact point grabbed under the pointer, rather than jumping to
    // the center of the square. Tray cards use their marked square instead.
    const [, pieceHeight] = sizeOf(current.pieces[letter].points);
    const unit = r.width / (rotated ? height : width);
    const offset = at && e.currentTarget.hasAttribute('data-square')
      ? rotated
        ? [(e.clientX - r.left) / unit - (height - at[1] - pieceHeight), (e.clientY - r.top) / unit - at[0]]
        : [(e.clientX - r.left) / unit - at[0], (e.clientY - r.top) / unit - at[1]]
      : rotated ? [pieceHeight - grip[1] - 0.5, grip[0] + 0.5] : [grip[0] + 0.5, grip[1] + 0.5];
    active.current = {
      id: e.pointerId,
      letter,
      grip,
      offset,
      tap,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
  }
  function target(e, d) {
    const current = getGame();
    const { width, height } = getBoard(current.boardId);
    const r = plane.current.getBoundingClientRect(),
      unit = r.width / (rotated ? height : width);
    const onBoard = inside(r, e.clientX, e.clientY);
    const visualX = Math.floor((e.clientX - r.left) / unit);
    const visualY = Math.floor((e.clientY - r.top) / unit);
    const at = boardOrigin(current.pieces[d.letter].points, rotated
      ? [visualY - d.grip[0], height - 1 - visualX - d.grip[1]]
      : [visualX - d.grip[0], visualY - d.grip[1]], current.boardId);

    return {
      letter: d.letter,
      at,
      unit,
      onBoard,
      onTray: overTray(tray.current, e.clientX, e.clientY),
      // Follow the pointer continuously; only the eventual drop snaps to cells.
      left: e.clientX - d.offset[0] * unit,
      top: e.clientY - d.offset[1] * unit,
    };
  }
  function track(e, end) {
    const d = active.current;
    if (!d || d.id !== e.pointerId) return;
    const distance = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (!d.moved && distance >= 3) {
      d.moved = true;
      onDragStart();
      if (getGame().pieces[d.letter].at) select(d.letter);
    }
    if (!end) {
      // Show motion immediately, even before the small tap-jitter tolerance is
      // crossed. The tolerance only decides whether release is a tap or a drop.
      if (d.moved || distance > 0) setPreview(target(e, d));
      return;
    }
    active.current = null;
    setPreview(null);
    // A mobile browser can suppress the synthetic click immediately after a drag.
    // Commit the captured tap here, exactly once; native keyboard clicks still work.
    suppressClick.current = true;
    if (!d.moved) {
      d.tap();
      return;
    }
    const t = target(e, d); // final release position, not the last move event
    if (t.onBoard) drop(d.letter, t.at);
    else if (t.onTray && getGame().pieces[d.letter].at) drop(d.letter, null);
    else report('Move cancelled. Drop inside the frame or back in the tray.');
  }
  function cancel(e) {
    if (active.current?.id !== e.pointerId) return;
    suppressClick.current = true;
    active.current = null;
    setPreview(null);
  }
  return {
    start,
    preview,
    events: {
      onPointerMove: (e) => track(e, false),
      onPointerUp: (e) => track(e, true),
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onPointerDownCapture: () => {
        if (!active.current) suppressClick.current = false;
      },
      onClickCapture: (e) => {
        if (e.detail && (suppressClick.current || active.current)) e.stopPropagation();
      },
    },
  };
}
