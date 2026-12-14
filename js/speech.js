// Text-to-speech (speechSynthesis) and speech recognition (Web Speech API) wrappers.
import { getSettings } from './store.js';
import { t } from './i18n.js';
import { toast } from './ui.js';

/* ---------------- Text to speech ---------------- */
export const ttsSupported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

let voicesCache = [];
export function getVoices() {
  if (!ttsSupported) return [];
  const v = speechSynthesis.getVoices();
  if (v.length) voicesCache = v;
  return voicesCache;
}
export function onVoicesChanged(cb) {
  if (!ttsSupported) return () => {};
  const fn = () => { getVoices(); cb(); };
  speechSynthesis.addEventListener?.('voiceschanged', fn);
  return () => speechSynthesis.removeEventListener?.('voiceschanged', fn);
}
if (ttsSupported) { getVoices(); speechSynthesis.addEventListener?.('voiceschanged', getVoices); }

export const isArabic = (s) => /[؀-ۿ]/.test(s);

function pickVoice(text, overrideURI) {
  const s = getSettings();
  const uri = overrideURI !== undefined ? overrideURI : s.voice.voiceURI;
  const voices = getVoices();
  const want = isArabic(text) ? 'ar' : 'en';
  if (uri) {
    const chosen = voices.find(v => v.voiceURI === uri);
    // Only use the chosen voice if it can speak this text's language.
    if (chosen && chosen.lang.toLowerCase().startsWith(want)) return chosen;
  }
  return voices.find(v => v.lang.toLowerCase().startsWith(want) && v.default)
      || voices.find(v => v.lang.toLowerCase().startsWith(want))
      || null;
}

/** Speak text. Returns a promise that resolves when finished (or immediately if unavailable). */
export function speak(text, { force = false, voiceURI, rate } = {}) {
  text = (text || '').trim();
  if (!text) { toast(t('nothingToSpeak'), 'error'); return Promise.resolve(false); }
  if (!ttsSupported) { toast(t('ttsUnsupported'), 'error'); return Promise.resolve(false); }
  const s = getSettings();
  if (!s.voice.enabled && !force) { toast(t('soundOff'), 'info'); return Promise.resolve(false); }
  return new Promise(resolve => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(text, voiceURI);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = isArabic(text) ? 'ar-SA' : 'en-US';
    u.rate = Math.min(2, Math.max(0.5, Number(rate ?? s.voice.rate) || 1));
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.speak(u);
  });
}
export function stopSpeaking() { if (ttsSupported) speechSynthesis.cancel(); }

/* ---------------- Speech recognition ---------------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const sttSupported = !!SR;

/**
 * Continuous recognizer that restarts itself when the browser ends a session
 * (Chrome stops after silence) until stop() is called.
 */
export class Recognizer {
  constructor({ lang = 'ar-SA', onResult, onState, onError }) {
    this.lang = lang; this.onResult = onResult; this.onState = onState; this.onError = onError;
    this.want = false; this.rec = null; this.finalText = '';
  }
  start() {
    if (!SR) { this.onError?.(t('sttUnsupported'), 'unsupported'); return; }
    this.want = true;
    this._spawn();
    this.onState?.(true);
  }
  _spawn() {
    const rec = new SR();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.onResult?.(r[0].transcript.trim(), '', true);
        else interim += r[0].transcript;
      }
      if (interim) this.onResult?.('', interim.trim(), false);
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return; // harmless; onend restarts
      this.want = false;
      const msg = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? t('micDenied')
        : e.error === 'network' ? t('sttNetwork')
        : e.error === 'audio-capture' ? t('noMic')
        : t('sttError', { e: e.error });
      this.onError?.(msg, e.error);
    };
    rec.onend = () => {
      if (this.want) { try { rec.start(); return; } catch { /* fall through and respawn */ } setTimeout(() => this.want && this._spawn(), 250); return; }
      this.onState?.(false);
    };
    this.rec = rec;
    try { rec.start(); } catch (err) { this.onError?.(String(err.message || err)); }
  }
  stop() {
    this.want = false;
    try { this.rec?.stop(); } catch {}
    this.onState?.(false);
  }
  abort() { this.want = false; try { this.rec?.abort(); } catch {} }
}
