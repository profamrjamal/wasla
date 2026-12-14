// Local persistence for settings. Nothing here ever leaves the device.
const KEY = 'wasla.settings.v1';

export const DEFAULTS = Object.freeze({
  language: 'ar',
  signLanguage: 'arsl',
  profile: { name: '', age: '', photo: '' },
  voice: { enabled: true, voiceURI: '', rate: 1, autoSpeak: true },
  access: { largeText: false, highContrast: false, simpleMode: false },
  health: { allergies: '', commInfo: '' },
});

let cache = null;

function clone(o) { return JSON.parse(JSON.stringify(o)); }

function merge(base, over) {
  const out = clone(base);
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(base)) {
    if (!(k in over)) continue;
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = merge(base[k], over[k]);
    else if (typeof over[k] === typeof base[k]) out[k] = over[k];
  }
  return out;
}

export function getSettings() {
  if (cache) return cache;
  try { cache = merge(DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch { cache = clone(DEFAULTS); }
  return cache;
}

/** Saves the full settings object. Returns true on success. */
export function saveSettings(next) {
  const merged = merge(DEFAULTS, next);
  try {
    localStorage.setItem(KEY, JSON.stringify(merged));
    cache = merged;
    applyAccessibility();
    return true;
  } catch (e) {
    console.error('save failed', e);
    return false;
  }
}

export function updateSettings(fn) {
  const draft = clone(getSettings());
  fn(draft);
  return saveSettings(draft);
}

export function resetSettings() {
  try { localStorage.removeItem(KEY); } catch {}
  cache = clone(DEFAULTS);
  applyAccessibility();
}

export function applyAccessibility(s = getSettings()) {
  const h = document.documentElement.classList;
  h.toggle('large-text', !!s.access.largeText);
  h.toggle('high-contrast', !!s.access.highContrast);
  h.toggle('simple-mode', !!s.access.simpleMode);
}

// Small flags (e.g. "camera explanation already shown")
export function flag(name, value) {
  const k = 'wasla.flag.' + name;
  try {
    if (value === undefined) return localStorage.getItem(k) === '1';
    localStorage.setItem(k, value ? '1' : '0');
  } catch {}
  return value;
}
