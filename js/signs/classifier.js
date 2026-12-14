// k-nearest-neighbours classifier over hand-landmark features, with an
// "unknown" rejection threshold learned per sign. It never forces a guess:
// if the pose is not close enough to a trained sign, predict() returns label=null.
const DEFAULT_THRESHOLD = 1.6;
const MIN_T = 0.9, MAX_T = 3.2;

function dist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}
function median(arr) { const a = [...arr].sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }

export class SignClassifier {
  constructor(signs) {
    this.items = [];     // { v, id }
    this.threshold = {}; // id -> distance
    for (const s of signs) {
      if (!s.samples.length) continue;
      for (const smp of s.samples) this.items.push({ v: smp.v, id: s.id });
      this.threshold[s.id] = this._learnThreshold(s.samples);
    }
    this.labels = Object.keys(this.threshold);
  }

  // Typical distance between different recordings of the same sign → how much variation to accept.
  _learnThreshold(samples) {
    const byRec = new Map();
    for (const s of samples) { if (!byRec.has(s.r)) byRec.set(s.r, []); byRec.get(s.r).push(s.v); }
    if (byRec.size < 2) return DEFAULT_THRESHOLD;
    const nn = [];
    for (const [r, vs] of byRec) {
      const others = samples.filter(s => s.r !== r);
      for (let i = 0; i < vs.length; i += Math.max(1, Math.floor(vs.length / 8))) {
        let best = Infinity;
        for (const o of others) best = Math.min(best, dist(vs[i], o.v));
        nn.push(best);
      }
    }
    return Math.min(MAX_T, Math.max(MIN_T, median(nn) * 1.9));
  }

  get size() { return this.labels.length; }

  /** Returns { label|null, confidence 0..1, distance } */
  predict(v, k = 7) {
    if (!this.items.length || !v) return { label: null, confidence: 0, distance: Infinity };
    const best = [];
    for (const it of this.items) {
      const d = dist(v, it.v);
      if (best.length < k) { best.push({ d, id: it.id }); best.sort((a, b) => a.d - b.d); }
      else if (d < best[k - 1].d) { best[k - 1] = { d, id: it.id }; best.sort((a, b) => a.d - b.d); }
    }
    const votes = {};
    for (const b of best) votes[b.id] = (votes[b.id] || 0) + 1 / (b.d + 1e-3);
    let top = null, topW = 0, total = 0;
    for (const [id, w] of Object.entries(votes)) { total += w; if (w > topW) { topW = w; top = id; } }
    const nearest = best.find(b => b.id === top).d;
    const confidence = topW / total;
    const accepted = nearest <= this.threshold[top] && confidence >= 0.6;
    return { label: accepted ? top : null, confidence: accepted ? confidence : 0, distance: nearest, candidate: top };
  }
}
