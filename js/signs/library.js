// Sign Library: the expandable vocabulary that both recognition (sign → text)
// and the avatar (text → sign) use. Stored locally; can be exported/imported as JSON
// so a sign-language teacher can record a library once and share it.
const KEY = 'wasla.signs.v1';
const MAX_SAMPLES = 240;       // per sign (oldest dropped)
export const READY_RECORDINGS = 3;

export const STARTER = [
  { id: 'hello', ar: 'مرحبا', en: 'hello', syn: ['السلام عليكم', 'اهلا', 'hi', 'مرحبًا'] },
  { id: 'thanks', ar: 'شكرا', en: 'thank you', syn: ['شكرًا', 'thanks', 'مشكور'] },
  { id: 'yes', ar: 'نعم', en: 'yes', syn: ['ايوه', 'اي', 'yeah'] },
  { id: 'no', ar: 'لا', en: 'no', syn: [] },
  { id: 'please', ar: 'من فضلك', en: 'please', syn: ['لو سمحت', 'رجاء'] },
  { id: 'help', ar: 'مساعدة', en: 'help', syn: ['ساعدني', 'اساعد', 'ساعد'] },
  { id: 'water', ar: 'ماء', en: 'water', syn: ['موية', 'مويه'] },
  { id: 'food', ar: 'طعام', en: 'food', syn: ['اكل', 'eat'] },
  { id: 'pain', ar: 'ألم', en: 'pain', syn: ['يوجعني', 'وجع', 'hurt'] },
  { id: 'doctor', ar: 'طبيب', en: 'doctor', syn: ['دكتور'] },
  { id: 'toilet', ar: 'حمام', en: 'toilet', syn: ['دورة المياه', 'bathroom', 'restroom'] },
  { id: 'love', ar: 'أحبك', en: 'I love you', syn: ['love you'] },
  { id: 'i', ar: 'أنا', en: 'I', syn: ['me', 'انا'] },
  { id: 'you', ar: 'أنت', en: 'you', syn: ['انت', 'انتي'] },
];

let lib = null;

function blank() {
  return { version: 1, signs: STARTER.map(s => ({ ...s, syn: [...s.syn], samples: [], recordings: 0, clip: null })) };
}

export function getLibrary() {
  if (lib) return lib;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    lib = raw && Array.isArray(raw.signs) ? raw : blank();
  } catch { lib = blank(); }
  return lib;
}

export function saveLibrary() {
  try { localStorage.setItem(KEY, JSON.stringify(lib)); return true; }
  catch (e) { console.error(e); return false; }
}

export function signStatus(s) {
  if (!s.samples.length) return 'untrained';
  return s.recordings >= READY_RECORDINGS ? 'ready' : 'partial';
}
export const trainedSigns = () => getLibrary().signs.filter(s => s.samples.length > 0);
export const getSign = (id) => getLibrary().signs.find(s => s.id === id);

export function addSign({ ar, en, syn }) {
  const L = getLibrary();
  const nar = normalize(ar);
  if (L.signs.some(s => normalize(s.ar) === nar)) return { error: 'duplicate' };
  const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const sign = { id, ar: ar.trim(), en: (en || '').trim(), syn: (syn || []).map(x => x.trim()).filter(Boolean), samples: [], recordings: 0, clip: null };
  L.signs.push(sign);
  return saveLibrary() ? { sign } : { error: 'storage' };
}

export function deleteSign(id) {
  const L = getLibrary();
  L.signs = L.signs.filter(s => s.id !== id);
  return saveLibrary();
}

export function clearSamples(id) {
  const s = getSign(id);
  if (!s) return false;
  s.samples = []; s.recordings = 0; s.clip = null;
  return saveLibrary();
}

/** Add one training recording: feature vectors (for recognition) + a motion clip (for the avatar). */
export function addRecording(id, vectors, clip) {
  const s = getSign(id);
  if (!s || !vectors.length) return false;
  const r = s.recordings;
  for (const v of vectors) s.samples.push({ r, v: v.map(x => Math.round(x * 1000) / 1000) });
  if (s.samples.length > MAX_SAMPLES) s.samples.splice(0, s.samples.length - MAX_SAMPLES);
  s.recordings += 1;
  if (clip && clip.frames.length) s.clip = clip;
  const ok = saveLibrary();
  if (!ok) { s.samples.splice(-vectors.length); s.recordings -= 1; }
  return ok;
}

export function resetLibrary() {
  lib = blank();
  return saveLibrary();
}

export function exportLibrary() {
  return JSON.stringify({ app: 'wasla', kind: 'sign-library', signLanguage: 'arsl', ...getLibrary() });
}

export function importLibrary(text) {
  const data = JSON.parse(text);
  if (!data || data.kind !== 'sign-library' || !Array.isArray(data.signs)) throw new Error('invalid');
  const L = getLibrary();
  let n = 0;
  for (const inc of data.signs) {
    if (!inc || typeof inc.ar !== 'string' || !Array.isArray(inc.samples)) continue;
    const clean = {
      id: String(inc.id || ('s' + Math.random().toString(36).slice(2))),
      ar: inc.ar, en: String(inc.en || ''), syn: Array.isArray(inc.syn) ? inc.syn.map(String) : [],
      samples: inc.samples.filter(x => x && Array.isArray(x.v)).map(x => ({ r: Number(x.r) || 0, v: x.v.map(Number) })),
      recordings: Number(inc.recordings) || 0,
      clip: inc.clip && Array.isArray(inc.clip.frames) ? inc.clip : null,
    };
    const existing = L.signs.find(s => normalize(s.ar) === normalize(clean.ar));
    if (existing) Object.assign(existing, { ...clean, id: existing.id });
    else L.signs.push(clean);
    n++;
  }
  if (!saveLibrary()) throw new Error('storage');
  return n;
}

/* ---------- Text matching (for speech → sign) ---------- */
export function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')   // tashkeel + tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PREFIXES = ['وال', 'بال', 'فال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب'];

/**
 * Split text into tokens and map each to a sign (longest phrase first).
 * Returns [{ text, sign?, letters?: [sign], kind: 'sign'|'spell'|'none' }]
 */
export function textToSigns(text) {
  const L = getLibrary();
  const index = new Map();
  for (const s of L.signs) {
    if (!s.clip) continue;  // avatar can only perform signs that have a recorded motion
    for (const p of [s.ar, s.en, ...(s.syn || [])]) { const k = normalize(p); if (k && !index.has(k)) index.set(k, s); }
  }
  const letters = new Map();
  for (const s of L.signs) { const k = normalize(s.ar); if (s.clip && [...k].length === 1) letters.set(k, s); }

  const words = String(text || '').split(/\s+/).filter(Boolean);
  const norm = words.map(normalize);
  const out = [];
  for (let i = 0; i < words.length;) {
    let matched = false;
    for (let n = Math.min(4, words.length - i); n >= 1; n--) {
      const phrase = norm.slice(i, i + n).join(' ');
      let s = index.get(phrase);
      if (!s && n === 1) for (const p of PREFIXES) {
        if (phrase.startsWith(p) && phrase.length - p.length >= 2) { s = index.get(phrase.slice(p.length)); if (s) break; }
      }
      if (s) { out.push({ text: words.slice(i, i + n).join(' '), sign: s, kind: 'sign' }); i += n; matched = true; break; }
    }
    if (matched) continue;
    const chars = [...norm[i]].filter(c => c.trim());
    if (chars.length && letters.size && chars.every(c => letters.has(c))) {
      out.push({ text: words[i], letters: chars.map(c => letters.get(c)), kind: 'spell' });
    } else if (norm[i]) {
      out.push({ text: words[i], kind: 'none' });
    }
    i++;
  }
  return out;
}
