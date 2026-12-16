// 2D signing avatar. It replays recorded hand-landmark motion clips from the Sign Library:
// the hands it shows are the real recorded hand shapes and movements, attached to a drawn body
// that faces the viewer, framed like a webcam view (which is how the signs were captured).

// Relaxed open-hand template (wrist at origin, wrist→middle-knuckle = 1, fingers pointing up).
const TEMPLATE = [
  [0, 0], [-0.35, -0.2], [-0.6, -0.45], [-0.8, -0.65], [-0.95, -0.85],
  [-0.3, -0.95], [-0.35, -1.35], [-0.38, -1.6], [-0.4, -1.85],
  [0, -1], [0, -1.45], [0, -1.72], [0, -1.97],
  [0.27, -0.95], [0.3, -1.35], [0.32, -1.6], [0.33, -1.82],
  [0.5, -0.85], [0.58, -1.15], [0.62, -1.35], [0.65, -1.52],
];
function restHand(side) {
  // side 0 = canvas-left, 1 = canvas-right; hands hang down beside the body.
  const wx = side === 0 ? 0.25 : 0.75, wy = 0.97, s = 0.07, flip = side === 0 ? 1 : -1;
  return TEMPLATE.flatMap(([x, y]) => [wx + x * s * flip, wy - y * s]);
}
const REST = [restHand(0), restHand(1)];

// Clips hold raw camera coordinates: the picture a person facing the signer would see. The avatar
// also faces the viewer, so the same coordinates give the avatar the signer's own hand moving the
// signer's own way (a right hand moving outward to the right shows as the avatar's right hand,
// on the viewer's left, moving outward). No mirroring.
// Which arm a hand attaches to is decided from where the hand actually is in the clip, not from the
// tracker's left/right label (which can be wrong), so an arm never reaches across the body.
// Side 0 = canvas-left shoulder (the avatar's right), side 1 = canvas-right shoulder (the avatar's left).
export function handsBySide(frames) {
  const mean = [0, 1].map(k => {
    let sum = 0, n = 0;
    for (const f of frames) if (f[k]) { sum += f[k][0]; n++; }
    return n ? sum / n : null;
  });
  let swap;
  if (mean[0] !== null && mean[1] !== null) swap = mean[0] > mean[1];
  else if (mean[0] !== null) swap = mean[0] >= 0.5;   // lone hand on the right half belongs to side 1
  else if (mean[1] !== null) swap = mean[1] < 0.5;    // lone hand on the left half belongs to side 0
  else swap = false;
  return swap ? frames.map(f => [f[1], f[0]]) : frames;
}

const FINGERS = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const PALM = [0, 1, 5, 9, 13, 17];

const COLORS = { skin: '#e8b48f', skinDark: '#c98d66', shirt: '#0f8a5f', shirtDark: '#0b6e4b', hair: '#2b2b2b', bg: null };

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function lerpHand(a, b, t) { const o = new Array(42); for (let i = 0; i < 42; i++) o[i] = lerp(a[i], b[i], t); return o; }

export class Avatar {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pose = REST.map(h => [...h]);
    this.queue = null;
    this.raf = 0;
    this.blink = 0;
    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
    this.resize();
    this._idle();
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(200, Math.round(r.width * dpr));
    this.canvas.height = Math.max(200, Math.round(r.height * dpr));
    this.draw();
  }
  destroy() { cancelAnimationFrame(this.raf); this.raf = 0; this.stopped = true; window.removeEventListener('resize', this._resize); }

  _idle() {
    const loop = (ts) => {
      if (this.stopped) return;
      if (!this.playing) { this.blink = (Math.sin(ts / 1700) > 0.985) ? 1 : 0; this.draw(); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Play a list of steps: { clip, label, onStart } or { label, none: true, onStart }. Resolves when done. */
  async play(steps, { speed = 1 } = {}) {
    const token = {}; this.token = token; this.playing = true;
    const alive = () => this.token === token && !this.stopped;
    for (const step of steps) {
      if (!alive()) break;
      step.onStart?.();
      if (step.none || !step.clip) {
        await this._transition(REST, 250, alive);
        await this._wait(900 / speed, alive);
        continue;
      }
      const frames = handsBySide(step.clip.frames.map(f => [f[0] || null, f[1] || null]));
      if (!frames.length) continue;
      const fill = (f, prev) => [f[0] || prev[0], f[1] || prev[1]];
      // Missing hand in a frame → keep that hand at rest (it was not used for this sign).
      const first = fill(frames[0], REST);
      await this._transition(first, step.short ? 180 : 300, alive);
      const dt = 1000 / (step.clip.fps || 20) / speed;
      for (const f of frames) {
        if (!alive()) break;
        this.pose = [f[0] || REST[0], f[1] || REST[1]].map(h => [...h]);
        this.draw();
        await this._wait(dt, alive);
      }
      await this._wait((step.short ? 150 : 350) / speed, alive);
    }
    if (alive()) { await this._transition(REST, 350, alive); this.playing = false; }
  }
  stop() { this.token = null; this.playing = false; this.pose = REST.map(h => [...h]); this.draw(); }

  _wait(ms, alive) { return new Promise(r => { const end = performance.now() + ms; const tick = () => (!alive() || performance.now() >= end) ? r() : setTimeout(tick, 16); tick(); }); }
  _transition(target, ms, alive) {
    const from = this.pose.map(h => [...h]);
    const t0 = performance.now();
    return new Promise(res => {
      const step = () => {
        if (!alive()) return res();
        const t = Math.min(1, (performance.now() - t0) / ms);
        const e = ease(t);
        this.pose = [lerpHand(from[0], target[0], e), lerpHand(from[1], target[1], e)];
        this.draw();
        t < 1 ? requestAnimationFrame(step) : res();
      };
      step();
    });
  }

  draw() {
    const { ctx } = this; const W = this.canvas.width, H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    const P = (x, y) => [x * W, y * H];
    // Body (webcam-style framing)
    const headC = P(0.5, 0.27), headR = 0.115 * W;
    const shL = P(0.31, 0.5), shR = P(0.69, 0.5);
    // torso
    ctx.fillStyle = COLORS.shirt;
    ctx.beginPath();
    ctx.moveTo(shL[0] - 0.04 * W, shL[1] + 0.03 * H);
    ctx.quadraticCurveTo(0.5 * W, 0.42 * H, shR[0] + 0.04 * W, shR[1] + 0.03 * H);
    ctx.lineTo(0.78 * W, H); ctx.lineTo(0.22 * W, H); ctx.closePath(); ctx.fill();
    // neck
    ctx.fillStyle = COLORS.skinDark; ctx.fillRect(0.46 * W, 0.36 * H, 0.08 * W, 0.08 * H);
    ctx.fillStyle = COLORS.shirtDark; ctx.beginPath(); ctx.ellipse(0.5 * W, 0.445 * H, 0.07 * W, 0.025 * H, 0, 0, Math.PI); ctx.fill();
    // head
    ctx.fillStyle = COLORS.skin; ctx.beginPath(); ctx.arc(headC[0], headC[1], headR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.hair; ctx.beginPath(); ctx.arc(headC[0], headC[1] - headR * 0.15, headR * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    // face
    ctx.fillStyle = '#2b2b2b';
    const eyeY = headC[1] + headR * 0.05, eyeDX = headR * 0.38;
    if (this.blink) { ctx.fillRect(headC[0] - eyeDX - headR * 0.1, eyeY, headR * 0.2, headR * 0.04); ctx.fillRect(headC[0] + eyeDX - headR * 0.1, eyeY, headR * 0.2, headR * 0.04); }
    else { for (const dx of [-eyeDX, eyeDX]) { ctx.beginPath(); ctx.arc(headC[0] + dx, eyeY, headR * 0.09, 0, Math.PI * 2); ctx.fill(); } }
    ctx.strokeStyle = '#8a4b2f'; ctx.lineWidth = headR * 0.07; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(headC[0], headC[1] + headR * 0.3, headR * 0.3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

    // arms + hands
    for (const side of [0, 1]) {
      const hand = this.pose[side];
      const sh = side === 0 ? shL : shR;
      const wrist = P(hand[0], hand[1]);
      this._arm(sh, wrist, side, W);
      this._hand(hand, W, H);
    }
  }

  _arm(sh, wr, side, W) {
    const { ctx } = this;
    const dx = wr[0] - sh[0], dy = wr[1] - sh[1];
    const d = Math.hypot(dx, dy) || 1;
    const L = Math.max(0.2 * W, d / 2 + 1);
    const mx = (sh[0] + wr[0]) / 2, my = (sh[1] + wr[1]) / 2;
    const off = Math.sqrt(Math.max(0, L * L - (d / 2) * (d / 2)));
    // perpendicular, choose the one pointing outward/downward
    let px = -dy / d, py = dx / d;
    const outward = side === 0 ? -1 : 1;
    if (px * outward + py * 0.6 < 0) { px = -px; py = -py; }
    const el = [mx + px * off, my + py * off];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORS.shirtDark; ctx.lineWidth = 0.075 * W;
    ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(el[0], el[1]); ctx.stroke();
    ctx.strokeStyle = COLORS.shirt; ctx.lineWidth = 0.065 * W;
    ctx.beginPath(); ctx.moveTo(el[0], el[1]); ctx.lineTo(wr[0], wr[1]); ctx.stroke();
  }

  _hand(hand, W, H) {
    const { ctx } = this;
    const pt = (i) => [hand[i * 2] * W, hand[i * 2 + 1] * H];
    const size = Math.hypot(pt(9)[0] - pt(0)[0], pt(9)[1] - pt(0)[1]) || 0.05 * W;
    ctx.fillStyle = COLORS.skin; ctx.strokeStyle = COLORS.skin;
    ctx.beginPath(); PALM.forEach((i, k) => { const [x, y] = pt(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill();
    ctx.lineWidth = size * 0.42; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineCap = 'round';
    FINGERS.forEach((f, fi) => {
      ctx.strokeStyle = COLORS.skinDark; ctx.lineWidth = size * (fi === 0 ? 0.34 : 0.3) + 2;
      ctx.beginPath(); f.forEach((i, k) => { const [x, y] = pt(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      ctx.strokeStyle = COLORS.skin; ctx.lineWidth = size * (fi === 0 ? 0.34 : 0.3);
      ctx.beginPath(); f.forEach((i, k) => { const [x, y] = pt(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
    });
  }
}
