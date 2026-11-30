import React from 'react';
import { Settings2 } from 'lucide-react';

export function Settings({ settings, onChange }) {
  const options = [
    { key: 'touchControls', title: 'Touch controls', description: 'Tap a piece to rotate; double tap to flip vertically; triple tap to flip horizontally. Dragging and selecting pieces are always available.' },
    { key: 'buttonControls', title: 'Button controls', description: 'Show the flip and rotate buttons on the gameboard.' },
    { key: 'showXPositions', title: 'Show X-piece position diagrams', description: 'Show the X placement in Collection group cards. Leave off to avoid starting-position hints.' },
  ];
  return (
    <section className="panel settings-panel" aria-labelledby="settings-title">
      <div className="panel-heading"><div className="section-title"><span className="heading-icon"><Settings2 size={18} /></span><h1 id="settings-title">Settings</h1></div></div>
      <p className="settings-intro">Preferences are saved on this device.</p>
      <div className="settings-list">
        {options.map(({ key, title, description }) => (
          <label className="setting-row" key={key}>
            <span><strong>{title}</strong><small>{description}</small></span>
            <input type="checkbox" role="switch" aria-label={title} checked={settings[key]} onChange={(e) => onChange(key, e.target.checked)} />
          </label>
        ))}
      </div>
    </section>
  );
}
