import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

// The photo-review controls only exist after a real upload. These labeled,
// non-interactive previews explain that later screen without fabricating a scan.
export const GUIDE_TOURS = {
  play: {
    title: 'Play the board', tab: 'workspace', steps: [
      { title: 'Choose a frame', text: 'Tap the frame name to choose a board. Each frame keeps its own in-progress game.', target: '.game-panel .frame-select' },
      { title: 'Pick a piece', text: 'Drag a tray piece onto the board, or tap its card to place it near the middle.', target: '.game-tray .tray-piece:first-child' },
      { title: 'Move pieces freely', text: 'Drag a piece or select it and tap its destination. Overlap is allowed while you work; select a piece to bring it on top.', target: '.game-plane' },
      { title: 'Turn or flip', text: 'Select a placed piece, then use the board controls. Touch gestures also work when enabled in Settings.', target: '.game-transforms', fallback: '.tray-heading' },
      { title: 'Finish your board', text: 'Cover every available square without overlap. Use Return to tray to remove a selected piece; a completed solution can be saved.', target: '.tray-heading' },
    ],
  },
  capture: {
    title: 'Capture your board', tab: 'workspace', steps: [
      { title: 'Find Collection Upload', text: 'Below the gameboard, Collection Upload lets you scan a physical puzzle or a screenshot.', target: '#upload-title' },
      { title: 'Choose an image', text: 'Tap Upload a photo or screenshot. Choose a file or use your camera if your device offers it.', target: '.upload-zone' },
      { title: 'Frame the whole board', text: 'For a photo, include the entire 6 × 10 board in even light. Screenshots can contain multiple complete boards.', target: '.upload-zone' },
      { title: 'Review before saving', text: 'The app reads your image and opens Review upload. Nothing is saved until you confirm it.', target: '.upload-zone', preview: 'review' },
    ],
  },
  check: {
    title: 'Check the grid', tab: 'workspace', steps: [
      { title: 'Open a photo', text: 'Choose an image here first. The controls shown in the following steps appear in Review upload after your photo is read.', target: '.upload-zone', preview: 'review' },
      { title: 'Adjust the frame', text: 'In Review upload, choose Adjust grid. Drag the frame or its corners to align it with the board.', target: '.upload-zone', preview: 'adjust' },
      { title: 'Read the grid again', text: 'In the adjustment window, choose Read grid to rescan the area inside the frame.', target: '.upload-zone', preview: 'read' },
      { title: 'Correct and save', text: 'Use Edit cells to fix individual letters. Once the reading is correct, save it to your collection or cancel without saving.', target: '.upload-zone', preview: 'edit' },
    ],
  },
  collection: {
    title: 'Keep only the originals', tab: 'collection', steps: [
      { title: 'Choose a collection frame', text: 'Your collection is organized by frame. Choose the frame whose saved solutions you want to see.', target: '.collection-frame-select' },
      { title: 'Explore X-piece groups', text: 'Open X-piece groups to filter your saved finds. The counts show your progress for the chosen frame.', target: '.x-groups summary' },
      { title: 'Only your saved finds', text: 'Verified equivalent orientations within a frame count as one solution. Only solutions you save or import appear here.', target: '.collection-list .entry-card', fallback: '.empty-collection' },
      { title: 'Back up your collection', text: 'Your collection stays on this device. Use Export to back it up, and Import grids to restore or add solutions.', target: '.collection-tools' },
    ],
  },
};

function ReviewPreview({ type }) {
  if (!type) return null;
  return <div className="tour-preview" aria-label="Illustration of a later screen, not an active control">
    <span className="tour-preview-label">{type === 'read' ? 'Preview · Adjust board frame' : 'Preview · Review upload'}</span>
    <div className="tour-preview-actions" aria-hidden="true">
      {(type === 'read' ? ['Read grid'] : ['Adjust grid', 'Edit cells', 'Save to collection']).map((label) => (
        <span key={label} className={label === (type === 'adjust' ? 'Adjust grid' : type === 'read' ? 'Read grid' : type === 'edit' ? 'Edit cells' : '') ? 'is-highlighted' : ''}>{label}</span>
      ))}
    </div>
  </div>;
}

export function GuideTour({ id, onClose, onMenu }) {
  const tour = GUIDE_TOURS[id], [index, setIndex] = useState(0), [rect, setRect] = useState(null);
  const panel = useRef(null), step = tour.steps[index];
  // Prevent interaction with the app behind the tutorial, but keep the real
  // screen visible. No board moves, uploads, or collection changes are made.
  useEffect(() => {
    const sections = [...document.querySelectorAll('.site-header, #main')];
    const previous = sections.map((el) => el.inert);
    sections.forEach((el) => { el.inert = true; });
    return () => sections.forEach((el, i) => { el.inert = previous[i]; });
  }, []);
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key !== 'Tab') return;
      const buttons = [...panel.current.querySelectorAll('button:not([disabled])')];
      if (!buttons.length) return;
      const first = buttons[0], last = buttons.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  useLayoutEffect(() => {
    let target = document.querySelector(step.target);
    if ((!target || !target.getClientRects().length) && step.fallback) target = document.querySelector(step.fallback);
    const update = () => {
      if (!target?.getClientRects().length) { setRect(null); return; }
      const r = target.getBoundingClientRect();
      setRect({ left: Math.max(4, r.left - 5), top: Math.max(4, r.top - 5), width: Math.min(window.innerWidth - 8, r.width + 10), height: Math.min(window.innerHeight - 8, r.height + 10) });
    };
    if (target) {
      const r = target.getBoundingClientRect();
      const cardHeight = panel.current?.getBoundingClientRect().height ?? 230;
      const available = Math.max(90, window.innerHeight - cardHeight - 36);
      window.scrollBy({ top: r.top - Math.max(12, (available - Math.min(r.height, available)) / 2), behavior: 'instant' });
    }
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const frame = requestAnimationFrame(() => panel.current?.querySelector('.tour-close')?.focus({ preventScroll: true }));
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [id, index, step]);
  if (!tour) return null;
  return createPortal(
    <div className="tour-layer">
      <div className="tour-shade" aria-hidden="true" />
      {rect && <div className="tour-spotlight" aria-hidden="true" style={rect} />}
      <section className="tour-card" ref={panel} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description">
        <div className="tour-top"><span className="tour-kicker">{tour.title} · {index + 1} / {tour.steps.length}</span><button type="button" className="icon-button tour-close" onClick={onClose} aria-label="Close tutorial"><X size={18} /></button></div>
        <div className="tour-progress" aria-hidden="true">{tour.steps.map((_, i) => <span key={i} className={i <= index ? 'active' : ''} />)}</div>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-description" aria-live="polite">{step.text}</p>
        <ReviewPreview type={step.preview} />
        <div className="tour-actions">
          <button type="button" className="text-btn" onClick={onMenu}>All guides</button>
          <div><button type="button" className="btn btn-light" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft size={15} /> Back</button>
          <button type="button" className="btn btn-primary" onClick={() => index === tour.steps.length - 1 ? onClose() : setIndex(index + 1)}>{index === tour.steps.length - 1 ? 'Done' : 'Next'} {index === tour.steps.length - 1 ? <Check size={15} /> : <ArrowRight size={15} />}</button></div>
        </div>
      </section>
    </div>, document.body,
  );
}
