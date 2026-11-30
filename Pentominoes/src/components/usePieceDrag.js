import { useEffect, useRef, useState } from 'react';
import { getBoard } from '../core/boards.js';
import { boardOrigin } from '../core/game.js';

const inside = (r, x, y) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;

// Native pointer capture works for a finger, pen or mouse, including when the
// pointer leaves the tile. Keep the committed position intact until pointerup.
export function usePieceDrag({ game, plane, tray, select, drop, report, onHold }) {
  const active = useRef(null),
    suppressClick = useRef(false);
  const [preview, setPreview] = useState(null);
  useEffect(() => () => clearTimeout(active.current?.timer), []);
  function start(e, letter, grip, tap, holdToDrag = false) {
    if (!e.isPrimary || e.button !== 0 || active.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = {
      id: e.pointerId,
      letter,
      grip,
      tap,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      holdToDrag,
      held: false,
      cancelled: false,
    };
    if (holdToDrag) {
      const d = active.current;
      d.timer = setTimeout(() => {
        if (active.current !== d || d.cancelled) return;
        d.held = true;
        onHold();
        select(d.letter);
      }, 300);
    }
  }
  function target(e, d) {
    const { width, height } = getBoard(game.boardId);
    const r = plane.current.getBoundingClientRect(),
      unit = r.width / width;
    const onBoard = inside(r, e.clientX, e.clientY);
    const at = boardOrigin(game.pieces[d.letter].points, [
      Math.floor((e.clientX - r.left) / unit) - d.grip[0],
      Math.floor(((e.clientY - r.top) * height) / r.height) - d.grip[1],
    ], game.boardId);
    return {
      letter: d.letter,
      at,
      unit,
      onBoard,
      onTray: inside(tray.current.getBoundingClientRect(), e.clientX, e.clientY),
      left: onBoard ? r.left + at[0] * unit : e.clientX - (d.grip[0] + 0.5) * unit,
      top: onBoard ? r.top + at[1] * unit : e.clientY - (d.grip[1] + 0.5) * unit,
    };
  }
  function track(e, end) {
    const d = active.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 8) {
      if (d.holdToDrag && !d.held) {
        d.cancelled = true;
        clearTimeout(d.timer);
      } else {
        d.moved = true;
        if (!d.holdToDrag && game.pieces[d.letter].at) select(d.letter);
      }
    }
    if (!end) {
      if (d.moved) setPreview(target(e, d));
      return;
    }
    clearTimeout(d.timer);
    active.current = null;
    setPreview(null);
    // A mobile browser can suppress the synthetic click immediately after a drag.
    // Commit the captured tap here, exactly once; native keyboard clicks still work.
    suppressClick.current = true;
    if (!d.moved) {
      if (!d.cancelled && !d.held) d.tap();
      return;
    }
    const t = target(e, d); // final release position, not the last move event
    if (t.onBoard) drop(d.letter, t.at);
    else if (t.onTray && game.pieces[d.letter].at) drop(d.letter, null);
    else report('Move cancelled. Drop inside the frame or back in the tray.');
  }
  function cancel(e) {
    if (active.current?.id !== e.pointerId) return;
    clearTimeout(active.current.timer);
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
