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
    title: 'Capture your board & check the grid', tab: 'workspace', steps: [
      { title: 'Find Collection Upload', text: 'Below the gameboard, Collection Upload lets you scan a physical puzzle or a screenshot.', target: '#upload-title' },
      { title: 'Choose an image', text: 'Tap Upload a photo or screenshot. Choose a file or use your camera if your device offers it.', target: '.upload-zone' },
      { title: 'Frame the whole board', text: 'Photograph the entire 6 × 10 board in even light. Keep all four edges visible. Screenshots can contain multiple complete boards.', preview: 'photo' },
      { title: 'Review before saving', text: 'The app reads the image and opens Review upload. Compare the colored cells and letters with your board; nothing is saved automatically.', preview: 'review' },
      { title: 'Adjust the frame', text: 'Choose Adjust grid. Drag the frame or its corner handles until the grid lines match your board, keeping the puzzle rim outside.', preview: 'adjust' },
      { title: 'Read the grid again', text: 'Choose Read grid to scan the area inside the adjusted frame. You will return to the review screen to check the new reading.', preview: 'read' },
      { title: 'Correct and save', text: 'Choose Edit cells to correct individual letters, then apply your changes. Save to collection only when the reading is right, or cancel without saving.', preview: 'edit' },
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

// Illustrations are deliberately fictional: they do not reveal a catalogue solution,
// import a photo, or change a user's game or collection.
function ExampleBoard({ frame = false, photo = false }) {
  const colors = ['#de8478', '#e4bd6c', '#82aaa7', '#9fa3cb', '#a8bb8c', '#cb9abb'];
  return <svg viewBox="0 0 300 180" className="tour-example-board" aria-hidden="true">
    <rect width="300" height="180" rx="5" fill={photo ? '#b9a997' : '#202829'} />
    {photo && <rect x="28" y="14" width="244" height="152" rx="5" fill="#796756" />}
    <g transform="translate(35 21)">
      {Array.from({ length: 60 }, (_, i) => <g key={i}>
        <rect x={(i % 10) * 23} y={Math.floor(i / 10) * 23} width="23" height="23" fill={colors[(Math.floor(i / 5) + Math.floor(i / 10)) % colors.length]} stroke="#33403d" strokeWidth="1" />
        {!photo && <text x={(i % 10) * 23 + 11.5} y={Math.floor(i / 10) * 23 + 15} textAnchor="middle" fill="#24302e" fontSize="10" fontWeight="bold">{'FILNPT'[(Math.floor(i / 5) + Math.floor(i / 10)) % colors.length]}</text>}
      </g>)}
    </g>
    {frame && <g fill="none" stroke="#63e5b2" strokeWidth="2.5">
      <rect x="35" y="21" width="230" height="138" />
      {[[35,21],[265,21],[265,159],[35,159]].map(([x,y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#fff" />)}
      <path d="M244 42 L260 26 M252 26 H260 V34" stroke="#fff" strokeWidth="2" />
    </g>}
  </svg>;
}
function ReviewPreview({ type }) {
  if (!type) return null;
  const photo = type === 'photo' || type === 'adjust' || type === 'read';
  const heading = type === 'photo' ? 'Example photo' : type === 'adjust' || type === 'read' ? 'Adjust board frame' : type === 'edit' ? 'Edit cells' : 'Review upload';
  const selected = type === 'adjust' ? 'Adjust grid' : type === 'read' ? 'Read grid' : type === 'edit' ? 'Edit cells' : '';
  return <div className="tour-preview" role="img" aria-label={`Illustration: ${heading}. This example is not an active control or a saved solution.`}>
    <div className="tour-preview-heading"><span>{heading}</span><small>ILLUSTRATION</small></div>
    <div className="tour-preview-body">
      <ExampleBoard photo={photo} frame={type === 'adjust' || type === 'read'} />
      <div className="tour-preview-side">
        <strong>{type === 'photo' ? 'Keep all four edges in view' : type === 'adjust' ? 'Drag the frame and corners' : type === 'read' ? 'Rescan the framed area' : type === 'edit' ? 'Choose a letter, then a cell' : 'Compare the reading to your board'}</strong>
        {type === 'edit' && <div className="tour-preview-palette" aria-hidden="true"><span>F</span><span>I</span><span>L</span><span>N</span></div>}
        <div className="tour-preview-actions" aria-hidden="true">
          {(type === 'photo' ? [] : type === 'adjust' ? ['Adjust grid'] : type === 'read' ? ['Read grid'] : type === 'edit' ? ['Edit cells', 'Apply changes', 'Save to collection'] : ['Adjust grid', 'Edit cells', 'Save to collection']).map((label) => <span key={label} className={label === selected ? 'is-highlighted' : ''}>{label}</span>)}
        </div>
      </div>
    </div>
  </div>;
}

export function GuideTour({ id, onClose, onMenu }) {
  const tour = GUIDE_TOURS[id], [index, setIndex] = useState(0), [rect, setRect] = useState(null), [placement, setPlacement] = useState({});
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
    let target = step.target ? document.querySelector(step.target) : null;
    if ((!target || !target.getClientRects().length) && step.fallback) target = document.querySelector(step.fallback);
    const update = () => {
      const card = panel.current;
      if (!card) return;
      const vw = window.innerWidth, vh = window.innerHeight, gap = 12;
      const w = card.offsetWidth, h = card.offsetHeight;
      if (!target?.getClientRects().length) {
        setRect(null);
        setPlacement({ left: Math.max(gap, (vw - w) / 2), top: Math.max(gap, (vh - h) / 2) });
        return;
      }
      const r = target.getBoundingClientRect();
      const left = Math.max(4, r.left - 5), top = Math.max(4, r.top - 5);
      const right = Math.min(vw - 4, r.right + 5), bottom = Math.min(vh - 4, r.bottom + 5);
      setRect(right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null);
      const clamp = (value, max) => Math.max(gap, Math.min(Math.max(gap, max - gap), value));
      const centeredX = clamp((vw - w) / 2, vw - w), centeredY = clamp((vh - h) / 2, vh - h);
      const candidates = [
        { left: centeredX, top: gap }, { left: centeredX, top: Math.max(gap, vh - h - gap) },
        { left: gap, top: centeredY }, { left: Math.max(gap, vw - w - gap), top: centeredY },
      ];
      const overlap = (p) => Math.max(0, Math.min(p.left + w, right) - Math.max(p.left, left)) * Math.max(0, Math.min(p.top + h, bottom) - Math.max(p.top, top));
      candidates.sort((a, b) => overlap(a) - overlap(b));
      setPlacement(candidates[0]);
    };
    // Centering the target gives the placement algorithm room on either side;
    // at the page edge it instead chooses whichever side remains visible.
    if (target) {
      const r = target.getBoundingClientRect();
      window.scrollBy({ top: r.top + r.height / 2 - window.innerHeight / 2, behavior: 'instant' });
    }
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const observer = new ResizeObserver(update);
    if (panel.current) observer.observe(panel.current);
    const frame = requestAnimationFrame(() => panel.current?.querySelector('.tour-close')?.focus({ preventScroll: true }));
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [id, index, step]);
  if (!tour) return null;
  return createPortal(
    <div className="tour-layer">
      <div className="tour-shade" aria-hidden="true" />
      {rect && <div className="tour-spotlight" aria-hidden="true" style={rect} />}
      <section className="tour-card" style={placement} ref={panel} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description">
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
