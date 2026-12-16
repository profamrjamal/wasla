import { t, lang } from '../i18n.js';
import { h, iconEl, btn, topbar, notice, toast, explainPermission, mediaErrorMessage, deniedHelp, icons } from '../ui.js';
import { getSettings } from '../store.js';
import { speak } from '../speech.js';
import { getLibrary, trainedSigns, getSign, signStatus } from '../signs/library.js';
import { SignClassifier } from '../signs/classifier.js';
import { loadHandLandmarker, startCamera, stopStream, detectLoop, fitStage, features, drawLandmarks } from '../signs/hands.js';

const WINDOW = 10, AGREE = 7;      // smoothing: 7 of the last 10 frames must agree
const UNKNOWN_FRAMES = 40;         // ~1.5 s of visible hands with no accepted sign → "not recognized"
const GONE_FRAMES = 8;             // hands absent this long → same sign may be repeated

export default function signToSpeech(main) {
  const trained = trainedSigns();
  const clf = new SignClassifier(trained);
  let stream = null, stopLoop = null, running = false;
  const words = [];  // sign ids

  const video = h('video', { class: 'mirror', playsinline: true, muted: true, 'aria-hidden': 'true' });
  const overlay = h('canvas', { class: 'overlay mirror', 'aria-hidden': 'true' });
  const placeholder = h('div', { class: 'placeholder' }, h('span', { html: icons.camera }), h('div', { style: { fontSize: '1.15rem', fontWeight: 700 } }, t('camOffHint')));
  const livePill = h('div', { class: 'live-pill', hidden: true }, h('span', { class: 'dot' }), t('live'));
  const statusPill = h('div', { class: 'status-pill', hidden: true, role: 'status', 'aria-live': 'assertive' });
  const stage = h('div', { class: 'stage' }, video, overlay, placeholder, livePill, statusPill);
  const meter = h('span');
  const meterWrap = h('div', { class: 'meter', 'aria-hidden': 'true', hidden: true }, meter);

  const resultBox = h('div', { class: 'result-box empty', 'aria-live': 'polite', 'aria-label': t('resultLabel') }, t('resultEmpty'));
  const msgArea = h('div');

  const startBtn = btn(t('startCamera'), { icon: 'camera', cls: 'btn-primary btn-lg', onclick: start });
  const doneBtn = btn(t('doneBtn'), { icon: 'check', cls: 'btn-secondary btn-lg', onclick: done, attrs: { disabled: true } });
  const speakBtn = btn(t('speak'), { icon: 'speaker', cls: 'btn-primary', onclick: () => speak(sentence()) });
  const undoBtn = btn(t('undo'), { icon: 'undo', cls: 'btn-ghost', onclick: () => { words.pop(); renderWords(); } });
  const clearBtn = btn(t('clear'), { icon: 'trash', cls: 'btn-danger-ghost', onclick: () => { words.length = 0; renderWords(); setStatus(running ? t('showHands') : '', ''); toast(t('cleared'), 'info'); } });

  const sentence = () => words.map(id => getSign(id)?.ar || '').join(' ');
  function renderWords() {
    resultBox.replaceChildren();
    if (!words.length) { resultBox.classList.add('empty'); resultBox.textContent = t('resultEmpty'); return; }
    resultBox.classList.remove('empty');
    resultBox.append(h('span', { lang: 'ar', dir: 'rtl' }, ...words.map(id => h('span', { class: 'word' }, getSign(id)?.ar))));
    if (lang() === 'en') resultBox.append(h('span', { class: 'gloss' }, words.map(id => getSign(id)?.en || '').join(' ')));
  }
  function setStatus(text, kind) {
    statusPill.hidden = !text;
    statusPill.textContent = text;
    statusPill.className = 'status-pill' + (kind ? ' ' + kind : '');
  }

  // ---- Recognition state ----
  let hist = [], lastCommitted = null, absent = 0, unknownRun = 0, flashUntil = 0;
  function onFrame(result, now) {
    if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) { overlay.width = video.videoWidth; overlay.height = video.videoHeight; fitStage(stage, video); }
    drawLandmarks(overlay.getContext('2d'), result);
    const v = features(result);
    if (!v) {
      absent++; hist = []; unknownRun = 0; meter.style.width = '0%';
      if (absent >= GONE_FRAMES) lastCommitted = null;
      if (now > flashUntil) setStatus(t('showHands'), '');
      return;
    }
    absent = 0;
    const p = clf.predict(v);
    hist.push(p.label); if (hist.length > WINDOW) hist.shift();
    const counts = {};
    for (const l of hist) if (l) counts[l] = (counts[l] || 0) + 1;
    const [topId, topN] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    meter.style.width = Math.round(Math.min(1, topN / AGREE) * 100) + '%';

    if (p.label) unknownRun = 0; else unknownRun++;

    if (topId && topN >= AGREE) {
      if (topId !== lastCommitted) {
        words.push(topId); lastCommitted = topId; renderWords();
        setStatus(t('recognized', { w: getSign(topId).ar }), 'ok'); flashUntil = now + 1200;
        if (navigator.vibrate) navigator.vibrate(40);
      }
      return;
    }
    if (unknownRun >= UNKNOWN_FRAMES) {
      setStatus(t('notRecognized'), 'bad'); flashUntil = now + 1800; unknownRun = 0; lastCommitted = null;
      return;
    }
    if (now > flashUntil) setStatus(t('handsSeen'), '');
  }

  async function start() {
    if (running) return;
    msgArea.replaceChildren();
    if (!clf.size) { toast(t('noTrained'), 'error'); return; }
    if (!(await explainPermission('camera'))) return;
    startBtn.disabled = true;
    placeholder.replaceChildren(h('div', { class: 'spinner' }), h('div', {}, t('loadingModel')));
    let landmarker;
    try {
      [landmarker, stream] = await Promise.all([loadHandLandmarker(), startCamera(video)]);
    } catch (e) {
      console.error(e);
      stopStream(stream); stream = null;
      const isMedia = e && /NotAllowed|NotFound|NotReadable|Security|Overconstrained/.test(e.name || '');
      const msg = isMedia ? mediaErrorMessage(e, 'camera') : t('modelFailed');
      msgArea.append(notice('error', 'alert', h('p', {}, msg), e?.name === 'NotAllowedError' ? deniedHelp() : null));
      toast(msg, 'error');
      placeholder.replaceChildren(h('span', { html: icons.camera }), h('div', {}, t('camOffHint')));
      startBtn.disabled = false;
      return;
    }
    if (!main.isConnected) { stopStream(stream); return; }
    running = true;
    placeholder.hidden = true; livePill.hidden = false; meterWrap.hidden = false;
    doneBtn.disabled = false;
    setStatus(t('showHands'), '');
    hist = []; lastCommitted = null; absent = 0; unknownRun = 0;
    stopLoop = detectLoop(landmarker, video, onFrame);
  }

  function stopCamera() {
    stopLoop?.(); stopLoop = null;
    stopStream(stream); stream = null; video.srcObject = null;
    running = false;
    overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height);
    placeholder.hidden = false; placeholder.replaceChildren(h('span', { html: icons.camera }), h('div', {}, t('camOffHint')));
    livePill.hidden = true; meterWrap.hidden = true; setStatus('', '');
    startBtn.disabled = false; doneBtn.disabled = true;
  }

  function done() {
    stopCamera();
    if (words.length) {
      toast(t('sentenceDone'));
      if (getSettings().voice.enabled && getSettings().voice.autoSpeak) speak(sentence());
    }
  }

  // ---- Layout ----
  const vocab = h('div', { class: 'vocab' }, getLibrary().signs.map(s =>
    h('span', { class: 'chip' + (s.samples.length ? '' : ' untrained'), title: s.en }, s.ar, signStatus(s) === 'ready' ? iconEl('check') : null)));

  main.append(h('div', { class: 'page' },
    topbar(t('s2spTitle')),
    !clf.size ? notice('warn', 'info', h('p', {}, h('strong', {}, t('noTrained'))), h('p', {}, t('noTrainedD')),
      h('a', { class: 'btn btn-primary', href: '#/signs' }, iconEl('book'), h('span', {}, t('goTrain')))) : null,
    h('div', { class: 'two-col' },
      h('section', {},
        stage,
        h('div', { style: { margin: '10px 0' } }, meterWrap),
        h('div', { class: 'btn-row' }, startBtn, doneBtn),
        msgArea,
      ),
      h('section', { class: 'card' },
        h('h2', {}, iconEl('text'), t('resultLabel')),
        resultBox,
        h('div', { class: 'btn-row', style: { marginTop: '14px' } }, speakBtn, undoBtn, clearBtn),
      ),
    ),
    h('section', { class: 'card advanced', style: { marginTop: '18px' } },
      h('div', { class: 'section-title', style: { marginTop: 0 } }, h('h2', {}, iconEl('book'), t('vocabTitle')),
        h('a', { class: 'btn btn-secondary', href: '#/signs' }, iconEl('plus'), h('span', {}, t('signLibrary')))),
      h('p', { class: 'muted small' }, t('vocabHint')),
      vocab,
      h('details', { class: 'explain' }, h('summary', {}, t('howItWorks')), h('p', {}, t('howItWorksBody')), h('p', { class: 'muted small' }, t('needInternet'))),
    ),
  ));

  return () => stopCamera();
}
