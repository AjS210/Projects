import { THEMES, WOODS } from './themes.js';

export const SETTINGS_KEY = 'pentolog.settings.v1';
export const DEFAULT_SETTINGS = Object.freeze({ touchControls: true, buttonControls: true, showXPositions: false, theme: 'rainbow', wood: 'oak' });

export function readSettings(storage) {
  try {
    const value = JSON.parse((storage ?? localStorage).getItem(SETTINGS_KEY));
    return {
      ...Object.fromEntries(['touchControls', 'buttonControls', 'showXPositions'].map((key) =>
        [key, typeof value?.[key] === 'boolean' ? value[key] : DEFAULT_SETTINGS[key]])),
      theme: value?.theme === 'wood' ? 'wood-tones' : value?.theme === 'stained-glass' ? 'animal-prints' : THEMES.some((t) => t.id === value?.theme) ? value.theme : DEFAULT_SETTINGS.theme,
      wood: WOODS.some((w) => w.id === value?.wood) ? value.wood : DEFAULT_SETTINGS.wood,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function writeSettings(settings, storage) {
  try { (storage ?? localStorage).setItem(SETTINGS_KEY, JSON.stringify(settings)); }
  catch { /* Settings still work for the current session when storage is unavailable. */ }
}
