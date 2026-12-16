// Real AI hand tracking with Google MediaPipe Hand Landmarker (runs in the browser via WebAssembly/WebGL).
// Model + runtime are fetched from public CDNs the first time, then cached by the browser.
const VERSION = '0.10.14';
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`;
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let landmarkerPromise = null;

export function loadHandLandmarker() {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const { FilesetResolver, HandLandmarker } = await import(BUNDLE);
    const fileset = await FilesetResolver.forVisionTasks(WASM);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try { return await HandLandmarker.createFromOptions(fileset, opts('GPU')); }
    catch (e) { console.warn('GPU delegate failed, using CPU', e); return await HandLandmarker.createFromOptions(fileset, opts('CPU')); }
  })();
  landmarkerPromise.catch(() => { landmarkerPromise = null; }); // allow retry
  return landmarkerPromise;
}

/** Put hands into fixed slots. MediaPipe labels assume a mirrored image; we feed the raw camera image,
 *  so the label "Left" is the signer's right hand. We only need consistency between training and use. */
export function slotHands(result) {
  const lms = result?.landmarks || [];
  const hd = result?.handedness || [];
  const slots = [null, null]; // [label Left, label Right]
  let duplicate = false;
  lms.forEach((lm, i) => {
    const label = hd[i]?.[0]?.categoryName === 'Right' ? 1 : 0;
    if (!slots[label]) slots[label] = lm;
    else if (!slots[1 - label]) { slots[1 - label] = lm; duplicate = true; }
  });
  if (duplicate && slots[0][0].x > slots[1][0].x) {
    // Two hands with identical labels: order by position (signer's right hand appears on the image's left).
    const [a, b] = slots; slots[0] = b; slots[1] = a;
  }
  return slots;
}

const POS_W = 2.0;   // weight of the hand's position in the frame
const PRES_W = 4.0;  // weight of "is this hand present"
export const FEATURE_LEN = 2 * (63 + 2 + 1);

/** Translation/scale-invariant hand-shape features + coarse position. Returns null when no hand. */
export function features(result) {
  const slots = slotHands(result);
  if (!slots[0] && !slots[1]) return null;
  const v = [];
  for (const lm of slots) {
    if (!lm) { for (let i = 0; i < 66; i++) v.push(0); continue; }
    const w = lm[0];
    const scale = Math.hypot(lm[9].x - w.x, lm[9].y - w.y) || 1e-3;
    for (const p of lm) v.push((p.x - w.x) / scale, (p.y - w.y) / scale, (p.z - w.z) / scale);
    v.push(w.x * POS_W, w.y * POS_W, PRES_W);
  }
  return v;
}

/** Compact 2D frame for the avatar: [leftSlot|null, rightSlot|null], each 42 numbers (x,y). */
export function clipFrame(result) {
  return slotHands(result).map(lm => lm ? lm.flatMap(p => [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000]) : null);
}

export const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export function drawLandmarks(ctx, result, color = '#19b27b') {
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  for (const lm of result?.landmarks || []) {
    ctx.lineWidth = Math.max(3, W / 160); ctx.strokeStyle = color; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [a, b] of CONNECTIONS) { ctx.moveTo(lm[a].x * W, lm[a].y * H); ctx.lineTo(lm[b].x * W, lm[b].y * H); }
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const p of lm) { ctx.beginPath(); ctx.arc(p.x * W, p.y * H, Math.max(3, W / 200), 0, Math.PI * 2); ctx.fill(); }
  }
}

/* ---------- Camera ---------- */
export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) { const e = new Error('getUserMedia unsupported'); e.name = window.isSecureContext ? 'NotFoundError' : 'SecurityError'; throw e; }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
  });
  video.srcObject = stream;
  video.muted = true; video.playsInline = true; video.setAttribute('playsinline', '');
  await video.play();
  return stream;
}
/** Shape the camera panel like the real camera picture (portrait on phones, landscape on laptops),
 *  so the whole view is shown and there is room to sign. */
export function fitStage(stage, video) {
  if (video.videoWidth && video.videoHeight) stage.style.setProperty('--cam-ar', String(video.videoWidth / video.videoHeight));
}
export function stopStream(stream) { stream?.getTracks().forEach(t => t.stop()); }

/** Runs detection on each new video frame; calls onFrame(result, now). Returns a stop function. */
export function detectLoop(landmarker, video, onFrame) {
  let raf = 0, last = -1, alive = true;
  const tick = () => {
    if (!alive) return;
    if (video.readyState >= 2 && video.currentTime !== last) {
      last = video.currentTime;
      const now = performance.now();
      try { onFrame(landmarker.detectForVideo(video, now), now); } catch (e) { console.error(e); }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(raf); };
}
