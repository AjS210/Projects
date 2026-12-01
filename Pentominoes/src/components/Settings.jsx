import React from 'react';
import { Settings2 } from 'lucide-react';
import { THEMES, WOODS, pieceAppearance, woodById } from '../core/themes.js';
import { LETTERS } from '../core/puzzle.js';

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
        <fieldset className="theme-card">
          <legend>Themes</legend>
          <p>Choose a look for your gameboard pieces. Your games and collection stay the same.</p>
          <div className="theme-options">
            {THEMES.map((theme) => (
              <div className={`theme-option ${theme.id === 'wood' ? 'theme-option-wood' : ''} ${settings.theme === theme.id ? 'is-selected' : ''}`} key={theme.id}>
                <label className="theme-choice">
                  <input type="radio" name="piece-theme" value={theme.id} checked={settings.theme === theme.id} onChange={() => onChange('theme', theme.id)} />
                  <span className="theme-label"><strong>{theme.name}</strong>
                    <span className="theme-swatches" aria-hidden="true">{LETTERS.map((letter) => {
                      const appearance = pieceAppearance(letter, theme.id, settings.wood);
                      return <i key={letter} style={{ backgroundColor: appearance.color, backgroundImage: appearance.texture ? `linear-gradient(${theme.id === 'wood' ? 'transparent, transparent' : `${appearance.color}aa, ${appearance.color}aa`}), url('${import.meta.env.BASE_URL}textures/${appearance.texture}.jpg')` : undefined }} />;
                    })}</span>
                  </span>
                </label>
                {theme.id === 'wood' && <div className="wood-details">
                  <div className="wood-select">
                    <label htmlFor="wood-species">Wood species</label>
                    <select id="wood-species" value={settings.wood} onChange={(e) => onChange('wood', e.target.value, { theme: 'wood' })}>
                      {WOODS.map((wood) => <option value={wood.id} key={wood.id}>{wood.name}</option>)}
                    </select>
                  </div>
                  {settings.theme === 'wood' && woodById(settings.wood).approximation && <p className="wood-note">{woodById(settings.wood).name} is an approximation using {woodById(settings.wood).approximation} texture.</p>}
                  <p className="theme-credits">Textures adapted from <a href="https://polyhaven.com/" target="_blank" rel="noreferrer">Poly Haven</a> (CC0) and <a href="https://commons.wikimedia.org/wiki/File:Purpleheart_wood.jpg" target="_blank" rel="noreferrer">Purpleheart wood</a> by Abarmot and <a href="https://commons.wikimedia.org/wiki/File:Pappel-Maser_Holz.JPG" target="_blank" rel="noreferrer">poplar burl</a> by Philipp Zinger (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>; cropped and resized, poplar tinted). <a href="https://commons.wikimedia.org/wiki/File:Macassar-Ebenholz_Furnier.JPG" target="_blank" rel="noreferrer">Macassar ebony</a> by Philipp Zinger (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>; cropped, resized, darkened and recolored).</p>
                </div>}
              </div>
            ))}
          </div>
        </fieldset>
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
