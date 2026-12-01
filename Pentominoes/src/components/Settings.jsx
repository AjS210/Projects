import React from 'react';
import { Settings2 } from 'lucide-react';
import { THEMES, pieceAppearance } from '../core/themes.js';
import { LETTERS } from '../core/puzzle.js';
import { textureUrl } from './textureUrl.js';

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
              <div className={`theme-option ${theme.id === 'wood-tones' ? 'theme-option-wood' : ''} ${settings.theme === theme.id ? 'is-selected' : ''}`} key={theme.id}>
                <label className="theme-choice">
                  <input type="radio" name="piece-theme" value={theme.id} checked={settings.theme === theme.id} onChange={() => onChange('theme', theme.id)} />
                  <span className="theme-label"><strong>{theme.name}</strong>
                    <span className="theme-swatches" aria-hidden="true">{LETTERS.map((letter) => {
                      const appearance = pieceAppearance(letter, theme.id, settings.wood);
                      const alpha = Math.round((1 - (appearance.textureOpacity ?? 0.36)) * 255).toString(16).padStart(2, '0');
                      return <i key={letter} style={{ boxShadow: theme.id === 'stained-glass' ? 'inset 0 0 0 2px #b9bcc0' : theme.id === 'sea-glass' ? 'inset 0 0 4px 1px #102c37aa' : theme.id === 'arcade' ? 'inset 2px 2px 0 #ffffff55, inset -2px -2px 0 #08102066' : undefined, backgroundColor: appearance.color, backgroundImage: appearance.texture ? `linear-gradient(${appearance.wood || appearance.photo ? 'transparent, transparent' : `${appearance.color}${alpha}, ${appearance.color}${alpha}`}), url('${textureUrl(appearance.texture)}')` : undefined }} />;
                    })}</span>
                  </span>
                </label>

              </div>
            ))}
          </div>
          <p className="wood-info"><a href={`${import.meta.env.BASE_URL}wood-details.html`} target="_blank" rel="noreferrer">Texture details &amp; credits</a></p>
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
