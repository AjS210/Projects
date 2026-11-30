export const SETTINGS_KEY = 'pentolog.settings.v1';
export const DEFAULT_SETTINGS = Object.freeze({ touchControls: true, buttonControls: true, showXPositions: false });

export function readSettings(storage) {
  try {
    const value = JSON.parse((storage ?? localStorage).getItem(SETTINGS_KEY));
    return Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) =>
      [key, typeof value?.[key] === 'boolean' ? value[key] : fallback]));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function writeSettings(settings, storage) {
  try { (storage ?? localStorage).setItem(SETTINGS_KEY, JSON.stringify(settings)); }
  catch { /* Settings still work for the current session when storage is unavailable. */ }
}
