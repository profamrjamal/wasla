import { t } from '../i18n.js';
import { h, iconEl, btn, topbar, notice, toast, confirmDialog, modal, explainPermission, mediaErrorMessage, deniedHelp, icons } from '../ui.js';
import { getLibrary, signStatus, addSign, deleteSign, clearSamples, addRecording, exportLibrary, importLibrary, resetLibrary, getSign, READY_RECORDINGS } from '../signs/library.js';
import { loadHandLandmarker, startCamera, stopStream, detectLoop, fitStage, features, clipFrame, drawLandmarks } from '../signs/hands.js';
import { Avatar } from '../signs/avatar.js';

const RECORD_MS = 2000, COUNTDOWN = 3, CLIP_FPS = 20;

export default function signLibrary(main) {
  const list = h('div', { class: 'sign-list' });
  const trainerSlot = h('div');
  let trainer = null;

  function renderList() {
    const signs = getLibrary().signs;
    list.replaceChildren(...signs.map(s => {
      const st = signStatus(s);
      return h('div', { class: 'sign-item' },
        h('span', { class: 'status-dot ' + st, title: t(st), 'aria-hidden': 'true' }),
        h('div', { class: 'names' },
          h('div', { class: 'ar', lang: 'ar' }, s.ar),
          h('div', { class: 'en', lang: 'en' }, s.en || '—'),
          h('div', { class: 'count muted' }, `${t(st)} · ${t('sessions', { n: s.recordings })}/${READY_RECORDINGS} · ${t('samples', { n: s.samples.length })}`)),
        h('div', { class: 'actions' },
          btn(t('train'), { icon: 'camera', cls: 'btn-primary', onclick: () => openTrainer(s.id) }),
          s.clip ? btn(t('playSign'), { icon: 'play', cls: 'btn-ghost', onclick: () => preview(s.id) }) : null,
          s.samples.length ? h('button', { type: 'button', class: 'btn btn-ghost advanced', 'aria-label': t('clearSamples') + ' ' + s.ar, title: t('clearSamples'), onclick: async () => {
            if (await confirmDialog(t('clearSamples'), t('confirmClearSamples', { w: s.ar }), { danger: true })) {
              clearSamples(s.id) ? toast(t('samplesCleared')) : toast(t('storageFailed'), 'error'); renderList();
            } } }, iconEl('refresh')) : null,
          h('button', { type: 'button', class: 'btn btn-danger-ghost advanced', 'aria-label': t('delete') + ' ' + s.ar, title: t('delete'), onclick: async () => {
            if (await confirmDialog(t('delete'), t('confirmDeleteSign', { w: s.ar }), { danger: true, okLabel: t('delete') })) {
              if (trainer?.id === s.id) closeTrainer();
              deleteSign(s.id) ? toast(t('signDeleted')) : toast(t('storageFailed'), 'error'); renderList();
            } } }, iconEl('trash')),
        ));
    }));
  }

  /* ---------- Training panel ---------- */
  async function openTrainer(id) {
    closeTrainer();
    const sign = getSign(id);
    if (!sign) return;
    if (!(await explainPermission('camera'))) return;
    const video = h('video', { class: 'mirror', playsinline: true, muted: true });
    const overlay = h('canvas', { class: 'overlay mirror' });
    const countdown = h('div', { class: 'countdown', 'aria-live': 'assertive' });
    const status = h('div', { class: 'status-pill', role: 'status' }, t('loadingModel'));
    const stage = h('div', { class: 'stage' }, video, overlay, countdown, status);
    const recBtn = btn(t('recordNow'), { icon: 'camera', cls: 'btn-primary btn-lg', onclick: record, attrs: { disabled: true } });
    const closeBtn = btn(t('done'), { icon: 'check', cls: 'btn-secondary btn-lg', onclick: () => { closeTrainer(); renderList(); } });
    const progress = h('p', { class: 'muted' });
    const card = h('section', { class: 'card', style: { marginBottom: '18px', borderColor: 'var(--green-500)', borderWidth: '2px' } },
      h('h2', {}, iconEl('hand'), t('trainingTitle', { w: sign.ar + (sign.en ? ` (${sign.en})` : '') })),
      h('p', {}, t('trainStep')),
      h('div', { style: { maxWidth: '880px', marginInline: 'auto' } }, stage),
      progress,
      h('div', { class: 'btn-row', style: { maxWidth: '880px', marginInline: 'auto' } }, recBtn, closeBtn));
    trainerSlot.replaceChildren(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });

    const tr = trainer = { id, stream: null, stop: null, recording: null, last: null };
    const showProgress = () => { const s = getSign(id); progress.textContent = s ? `${t('sessions', { n: s.recordings })}/${READY_RECORDINGS} · ${t('samples', { n: s.samples.length })}` : ''; };
    showProgress();

    let landmarker;
    try {
      [landmarker, tr.stream] = await Promise.all([loadHandLandmarker(), startCamera(video)]);
    } catch (e) {
      stopStream(tr.stream);
      const isMedia = e && /NotAllowed|NotFound|NotReadable|Security|Overconstrained/.test(e.name || '');
      const msg = isMedia ? mediaErrorMessage(e, 'camera') : t('modelFailed');
      card.insertBefore(notice('error', 'alert', h('p', {}, msg), e?.name === 'NotAllowedError' ? deniedHelp() : null), stage.parentNode);
      status.textContent = msg; status.className = 'status-pill bad';
      toast(msg, 'error');
      return;
    }
    if (trainer !== tr) { stopStream(tr.stream); return; }
    status.textContent = t('showHands'); recBtn.disabled = false;
    tr.stop = detectLoop(landmarker, video, (result, now) => {
      if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) { overlay.width = video.videoWidth; overlay.height = video.videoHeight; fitStage(stage, video); }
      drawLandmarks(overlay.getContext('2d'), result);
      if (tr.recording) {
        const v = features(result);
        if (v) tr.recording.vectors.push(v);
        tr.recording.frames.push({ t: now, f: clipFrame(result) });
      } else if (!countdown.textContent) {
        status.textContent = (result.landmarks?.length ? t('handsSeen') : t('showHands'));
        status.className = 'status-pill' + (result.landmarks?.length ? ' ok' : '');
      }
    });

    async function record() {
      recBtn.disabled = true; closeBtn.disabled = true;
      for (let n = COUNTDOWN; n > 0; n--) { countdown.textContent = n; await sleep(800); if (trainer !== tr) return; }
      countdown.textContent = '';
      status.textContent = t('recording'); status.className = 'status-pill bad';
      tr.recording = { vectors: [], frames: [] };
      await sleep(RECORD_MS);
      if (trainer !== tr) return;
      const recd = tr.recording; tr.recording = null;
      recBtn.disabled = false; closeBtn.disabled = false;
      if (recd.vectors.length < 5) {
        status.textContent = t('noHandsRecorded'); status.className = 'status-pill bad';
        toast(t('noHandsRecorded'), 'error');
        return;
      }
      const ok = addRecording(id, recd.vectors, resampleClip(recd.frames));
      if (!ok) { toast(t('storageFailed'), 'error'); return; }
      status.textContent = t('recorded', { n: recd.vectors.length }); status.className = 'status-pill ok';
      toast(t('recorded', { n: recd.vectors.length }));
      showProgress(); renderList();
    }
  }

  function closeTrainer() {
    if (!trainer) return;
    trainer.stop?.(); stopStream(trainer.stream);
    trainer = null;
    trainerSlot.replaceChildren();
  }

  /* ---------- Preview with avatar ---------- */
  function preview(id) {
    const s = getSign(id);
    if (!s?.clip) return;
    const canvas = h('canvas', { style: { width: '100%', height: '100%' } });
    const box = h('div', { class: 'avatar-stage', style: { maxWidth: '420px', margin: '0 auto' } }, canvas);
    const p = modal({ title: s.ar + (s.en ? ` — ${s.en}` : ''), icon: 'signer', body: box,
      actions: [{ label: t('close'), value: true, cls: 'btn-secondary' }] });
    requestAnimationFrame(() => {
      const av = new Avatar(canvas);
      const loop = async () => { while (canvas.isConnected) { await av.play([{ clip: s.clip }]); await sleep(400); } av.destroy(); };
      loop();
      p.then(() => av.stop());
    });
  }

  /* ---------- Add sign form ---------- */
  const arIn = h('input', { type: 'text', id: 'new-ar', lang: 'ar', dir: 'rtl', autocomplete: 'off' });
  const enIn = h('input', { type: 'text', id: 'new-en', lang: 'en', dir: 'ltr', autocomplete: 'off' });
  const synIn = h('input', { type: 'text', id: 'new-syn', autocomplete: 'off' });
  const addForm = h('form', { class: 'card', onsubmit: (e) => {
    e.preventDefault();
    if (!arIn.value.trim()) { toast(t('fieldRequired'), 'error'); arIn.focus(); return; }
    const r = addSign({ ar: arIn.value, en: enIn.value, syn: synIn.value.split(/[,،]/) });
    if (r.error === 'duplicate') { toast(t('duplicateSign'), 'error'); return; }
    if (r.error) { toast(t('storageFailed'), 'error'); return; }
    toast(t('signAdded')); arIn.value = enIn.value = synIn.value = '';
    renderList(); openTrainer(r.sign.id);
  } },
    h('h2', {}, iconEl('plus'), t('addSign')),
    h('div', { class: 'grid-2' },
      h('div', { class: 'field' }, h('label', { for: 'new-ar' }, t('arLabel') + ' *'), arIn),
      h('div', { class: 'field' }, h('label', { for: 'new-en' }, t('enLabel')), enIn)),
    h('div', { class: 'field' }, h('label', { for: 'new-syn' }, t('synonyms')), synIn),
    h('button', { type: 'submit', class: 'btn btn-primary' }, iconEl('plus'), h('span', {}, t('addSign'))));

  /* ---------- Import / export ---------- */
  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    const f = fileIn.files[0]; fileIn.value = '';
    if (!f) return;
    try { const n = importLibrary(await f.text()); toast(t('imported', { n })); renderList(); }
    catch (e) { toast(e.message === 'storage' ? t('storageFailed') : t('importFailed'), 'error'); }
  } });
  const doExport = () => {
    const url = URL.createObjectURL(new Blob([exportLibrary()], { type: 'application/json' }));
    const a = h('a', { href: url, download: `wasla-sign-library-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  main.append(h('div', { class: 'page' },
    topbar(t('libTitle')),
    notice('ok', 'info', h('p', {}, t('libIntro'))),
    h('details', { class: 'explain advanced', style: { margin: '0 0 18px' } }, h('summary', {}, t('howItWorks')), h('p', {}, t('starterNote')), h('p', {}, t('howItWorksBody')), h('p', { class: 'muted small' }, t('needInternet'))),
    trainerSlot,
    h('div', { class: 'section-title' }, h('h2', {}, t('vocabTitle'))),
    list,
    h('div', { style: { marginTop: '18px' } }, addForm),
    h('section', { class: 'card advanced' },
      h('div', { class: 'btn-row' },
        btn(t('exportLib'), { icon: 'download', cls: 'btn-ghost', onclick: doExport }),
        btn(t('importLib'), { icon: 'upload', cls: 'btn-ghost', onclick: () => fileIn.click() }),
        btn(t('resetLib'), { icon: 'refresh', cls: 'btn-danger-ghost', onclick: async () => {
          if (await confirmDialog(t('resetLib'), t('confirmResetLib'), { danger: true })) {
            closeTrainer(); resetLibrary() ? toast(t('libReset')) : toast(t('storageFailed'), 'error'); renderList();
          } } })),
      fileIn),
  ));
  renderList();
  return () => closeTrainer();
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** Resample recorded frames to a fixed frame rate and trim hand-less frames at both ends. */
function resampleClip(frames) {
  let a = 0, b = frames.length - 1;
  while (a <= b && !frames[a].f[0] && !frames[a].f[1]) a++;
  while (b >= a && !frames[b].f[0] && !frames[b].f[1]) b--;
  if (a > b) return null;
  const src = frames.slice(a, b + 1);
  const t0 = src[0].t, t1 = src[src.length - 1].t;
  const out = [];
  let j = 0;
  for (let tt = t0; tt <= t1 + 1; tt += 1000 / CLIP_FPS) {
    while (j < src.length - 1 && Math.abs(src[j + 1].t - tt) <= Math.abs(src[j].t - tt)) j++;
    out.push(src[j].f);
  }
  return { fps: CLIP_FPS, frames: out };
}
