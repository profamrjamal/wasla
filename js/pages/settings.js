import { t } from '../i18n.js';
import { h, iconEl, btn, topbar, notice, toast, confirmDialog, modal, deniedHelp, mediaErrorMessage, explainPermission } from '../ui.js';
import { getSettings, saveSettings, resetSettings, applyAccessibility, flag } from '../store.js';
import { getVoices, onVoicesChanged, speak, ttsSupported } from '../speech.js';
import { showEmergencyCard } from './home.js';

export default function settings(main) {
  let draft = JSON.parse(JSON.stringify(getSettings()));
  let savedJSON = JSON.stringify(getSettings());
  const dirty = () => JSON.stringify(draft) !== savedJSON;
  const cleanups = [];

  /* ---------- small builders ---------- */
  const section = (id, icon, title, ...content) => h('section', { class: 'card', id: 'sec-' + id }, h('h2', {}, iconEl(icon), title), ...content);
  const switchRow = (title, desc, get, set) => {
    const id = 'sw' + Math.random().toString(36).slice(2, 8);
    const input = h('input', { type: 'checkbox', id, role: 'switch', onchange: (e) => { set(e.target.checked); onChange(); } });
    input.checked = !!get();
    return h('div', { class: 'switch-row' },
      h('label', { class: 'txt', for: id }, h('strong', {}, title), desc ? h('span', { class: 'muted small' }, desc) : null),
      h('span', { class: 'switch' }, input, h('span', { class: 'track', 'aria-hidden': 'true' })));
  };
  function onChange() {
    applyAccessibility(draft);   // live preview of accessibility modes
  }

  /* ---------- Personal information ---------- */
  const nameIn = h('input', { type: 'text', id: 'f-name', autocomplete: 'name', value: draft.profile.name, oninput: (e) => { draft.profile.name = e.target.value; } });
  const ageIn = h('input', { type: 'number', id: 'f-age', min: '1', max: '120', inputmode: 'numeric', value: draft.profile.age, oninput: (e) => { draft.profile.age = e.target.value; } });
  const pic = h('div', { class: 'profile-pic' });
  const renderPic = () => { pic.replaceChildren(draft.profile.photo ? h('img', { src: draft.profile.photo, alt: t('profilePic') }) : iconEl('user')); removePicBtn.hidden = !draft.profile.photo; };
  const picIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = picIn.files[0]; picIn.value = '';
    if (!f) return;
    try { draft.profile.photo = await resizeImage(f, 256); renderPic(); }
    catch { toast(t('picTooBig'), 'error'); }
  } });
  const removePicBtn = btn(t('removePic'), { icon: 'trash', cls: 'btn-danger-ghost', onclick: () => { draft.profile.photo = ''; renderPic(); } });
  const validAge = () => draft.profile.age === '' || (/^\d+$/.test(String(draft.profile.age)) && +draft.profile.age >= 1 && +draft.profile.age <= 120);

  const saveProfile = () => {
    if (!validAge()) { toast(t('ageInvalid'), 'error'); ageIn.focus(); return; }
    draft.profile.name = draft.profile.name.trim();
    const current = JSON.parse(savedJSON);
    current.profile = { ...draft.profile };
    if (saveSettings(current)) { savedJSON = JSON.stringify(getSettings()); toast(t('profileSaved')); }
    else toast(t('storageFailed'), 'error');
  };

  const secProfile = section('profile', 'user', t('secProfile'),
    h('div', { class: 'profile-row' }, pic,
      h('div', { class: 'btn-row' }, btn(t('choosePic'), { icon: 'upload', cls: 'btn-secondary', onclick: () => picIn.click() }), removePicBtn), picIn),
    h('div', { class: 'grid-2' },
      h('div', { class: 'field' }, h('label', { for: 'f-name' }, t('fullName')), nameIn),
      h('div', { class: 'field' }, h('label', { for: 'f-age' }, t('age')), ageIn)),
    btn(t('saveProfile'), { icon: 'save', cls: 'btn-primary', onclick: saveProfile }));
  renderPic();

  /* ---------- Language ---------- */
  const langBtns = [['ar', 'العربية'], ['en', 'English']].map(([code, label]) =>
    h('button', { type: 'button', lang: code, 'aria-pressed': String(draft.language === code), onclick: (e) => {
      draft.language = code; langBtns.forEach(b => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
    } }, label));
  const signSel = h('select', { id: 'f-sl', onchange: (e) => { draft.signLanguage = e.target.value; } },
    h('option', { value: 'arsl' }, t('arsl')),
    ...[['asl', 'American Sign Language (ASL)'], ['bsl', 'British Sign Language (BSL)'], ['lsf', 'Langue des signes française (LSF)']]
      .map(([v, l]) => h('option', { value: v, disabled: true }, t('otherSoon', { l }))));
  signSel.value = draft.signLanguage;
  const secLang = section('language', 'globe', t('secLanguage'),
    h('div', { class: 'field' }, h('span', { class: 'label' }, t('appLanguage')), h('div', { class: 'segmented', role: 'group', 'aria-label': t('appLanguage') }, langBtns)),
    h('div', { class: 'field' }, h('label', { for: 'f-sl' }, t('signLanguage')), signSel));

  /* ---------- Voice ---------- */
  const voiceSel = h('select', { id: 'f-voice', onchange: (e) => { draft.voice.voiceURI = e.target.value; } });
  const voiceHint = h('div', { class: 'hint' });
  function fillVoices() {
    const voices = getVoices().filter(v => /^(ar|en)/i.test(v.lang));
    voices.sort((a, b) => (a.lang.startsWith('ar') ? 0 : 1) - (b.lang.startsWith('ar') ? 0 : 1) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    voiceSel.replaceChildren(h('option', { value: '' }, t('autoVoice')),
      ...voices.map(v => h('option', { value: v.voiceURI }, `${v.name} (${v.lang})`)));
    voiceSel.value = voices.some(v => v.voiceURI === draft.voice.voiceURI) ? draft.voice.voiceURI : '';
    const appLang = draft.language;
    voiceHint.textContent = !ttsSupported ? t('ttsUnsupported') : voices.some(v => v.lang.toLowerCase().startsWith(appLang)) ? '' : t('noVoices');
  }
  fillVoices();
  cleanups.push(onVoicesChanged(fillVoices));
  const rateOut = h('output', { for: 'f-rate' }, draft.voice.rate.toFixed(1) + '×');
  const rateIn = h('input', { type: 'range', id: 'f-rate', min: '0.5', max: '2', step: '0.1', value: String(draft.voice.rate),
    oninput: (e) => { draft.voice.rate = Number(e.target.value); rateOut.textContent = draft.voice.rate.toFixed(1) + '×'; } });
  const secVoice = section('voice', 'speaker', t('secVoice'),
    switchRow(t('soundOn'), t('soundOnD'), () => draft.voice.enabled, v => { draft.voice.enabled = v; }),
    switchRow(t('autoSpeak'), '', () => draft.voice.autoSpeak, v => { draft.voice.autoSpeak = v; }),
    h('div', { class: 'field', style: { marginTop: '14px' } }, h('label', { for: 'f-voice' }, t('voice')), voiceSel, voiceHint),
    h('div', { class: 'field' }, h('label', { for: 'f-rate' }, t('rate'), ' ', rateOut), rateIn),
    btn(t('testVoice'), { icon: 'speaker', cls: 'btn-secondary', onclick: () => {
      const phrase = draft.language === 'en' ? 'Hello, I am Wasla. I am here to help you communicate.' : 'مرحبًا، أنا وصلة. أنا هنا لمساعدتك على التواصل.';
      speak(phrase, { force: true, voiceURI: draft.voice.voiceURI, rate: draft.voice.rate });
      if (!draft.voice.enabled) toast(t('soundOff'), 'info');
    } }));

  /* ---------- Accessibility ---------- */
  const secAccess = section('access', 'access', t('secAccess'),
    switchRow(t('largeText'), t('largeTextD'), () => draft.access.largeText, v => { draft.access.largeText = v; }),
    switchRow(t('highContrast'), t('highContrastD'), () => draft.access.highContrast, v => { draft.access.highContrast = v; }),
    switchRow(t('simpleMode'), t('simpleModeD'), () => draft.access.simpleMode, v => { draft.access.simpleMode = v; }));

  /* ---------- Camera & microphone ---------- */
  const permHelp = h('div');
  const permRow = (kind, label, icon) => {
    const badge = h('span', { class: 'badge unknown' }, t('unknown'));
    const update = async () => {
      let st = 'unknown';
      if (!navigator.mediaDevices?.getUserMedia) st = 'unsupported';
      else {
        try {
          const p = await navigator.permissions.query({ name: kind });
          st = p.state;
          p.onchange = () => update();
        } catch { st = flag('granted.' + kind) ? 'granted' : 'unknown'; }
      }
      badge.className = 'badge ' + st;
      badge.textContent = t(st === 'unsupported' ? 'unsupportedB' : st);
      if (st === 'denied') permHelp.replaceChildren(notice('error', 'alert', h('p', {}, t(kind === 'camera' ? 'camDenied' : 'micDenied')), deniedHelp()));
    };
    const request = async () => {
      if (!(await explainPermission(kind))) return;
      try {
        const s = await navigator.mediaDevices.getUserMedia(kind === 'camera' ? { video: true } : { audio: true });
        s.getTracks().forEach(tr => tr.stop());   // we only wanted the permission; nothing is recorded
        flag('granted.' + kind, true);
        toast(t('permGranted'));
        permHelp.replaceChildren();
      } catch (e) {
        const msg = mediaErrorMessage(e, kind);
        toast(msg, 'error');
        permHelp.replaceChildren(notice('error', 'alert', h('p', {}, msg), e?.name === 'NotAllowedError' ? deniedHelp() : null));
      }
      update();
    };
    update();
    return { el: h('div', { class: 'perm-row' }, h('strong', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, iconEl(icon), label), badge,
      btn(t('request'), { icon: 'check', cls: 'btn-secondary', onclick: request })), update };
  };
  const camRow = permRow('camera', t('camera'), 'camera');
  const micRow = permRow('microphone', t('microphone'), 'mic');
  const secPerms = section('perms', 'camera', t('secPerms'),
    h('p', { class: 'muted' }, t('permUse')),
    !window.isSecureContext ? notice('warn', 'alert', h('p', {}, t('insecure'))) : null,
    camRow.el, micRow.el, permHelp,
    btn(t('checkAgain'), { icon: 'refresh', cls: 'btn-ghost', onclick: () => { permHelp.replaceChildren(); camRow.update(); micRow.update(); } }));

  /* ---------- Health & emergency ---------- */
  const allergiesIn = h('textarea', { id: 'f-all', placeholder: t('allergiesPh'), oninput: (e) => { draft.health.allergies = e.target.value; } });
  allergiesIn.value = draft.health.allergies;
  const commIn = h('textarea', { id: 'f-comm', placeholder: t('commInfoPh'), oninput: (e) => { draft.health.commInfo = e.target.value; } });
  commIn.value = draft.health.commInfo;
  const secHealth = section('health', 'heart', t('secHealth'),
    notice('ok', 'lock', h('p', {}, t('healthPrivate'))),
    h('div', { class: 'field' }, h('label', { for: 'f-comm' }, t('commInfo')), commIn),
    h('div', { class: 'field' }, h('label', { for: 'f-all' }, t('allergies')), allergiesIn),
    btn(t('showEmergency'), { icon: 'heart', cls: 'btn-ghost', onclick: () => {
      if (dirty()) toast(t('unsaved'), 'info');
      showEmergencyCard();
    } }));

  /* ---------- Privacy ---------- */
  const secPrivacy = section('privacy', 'shield', t('secPrivacy'),
    h('ul', { style: { margin: 0, paddingInlineStart: '1.2em' } }, h('li', {}, t('privacy1')), h('li', {}, t('privacy2')), h('li', {}, t('privacy3'))));

  /* ---------- Save / reset ---------- */
  function saveAll({ quiet = false } = {}) {
    if (!validAge()) { toast(t('ageInvalid'), 'error'); document.getElementById('sec-profile')?.scrollIntoView({ behavior: 'smooth' }); ageIn.focus(); return false; }
    draft.profile.name = draft.profile.name.trim();
    const langChanged = draft.language !== getSettings().language;
    if (!saveSettings(draft)) { toast(t('storageFailed'), 'error'); return false; }
    savedJSON = JSON.stringify(getSettings());
    if (!quiet) toast(t('saved'));
    if (langChanged && !quiet) window.wasla.rerender();
    return true;
  }
  async function resetAll() {
    const ok = await confirmDialog(t('resetConfirmTitle'), t('resetConfirm'), { danger: true, okLabel: t('resetAll') });
    if (!ok) return;
    resetSettings();
    toast(t('resetDone'));
    window.wasla.rerender();
  }

  const nav = h('nav', { class: 'settings-nav', 'aria-label': t('setTitle') },
    [['profile', 'secProfile'], ['language', 'secLanguage'], ['voice', 'secVoice'], ['access', 'secAccess'], ['perms', 'secPerms'], ['health', 'secHealth'], ['privacy', 'secPrivacy']]
      .map(([id, k]) => h('a', { href: '#sec-' + id, onclick: (e) => { e.preventDefault(); document.getElementById('sec-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, t(k))));

  main.append(h('div', { class: 'page' },
    topbar(t('setTitle'), { showSettings: false }),
    nav,
    secProfile, secLang, secVoice, secAccess, secPerms, secHealth, secPrivacy,
    h('div', { class: 'save-bar' },
      btn(t('saveAll'), { icon: 'save', cls: 'btn-primary btn-lg', onclick: () => saveAll() }),
      btn(t('resetAll'), { icon: 'refresh', cls: 'btn-danger-ghost btn-lg', onclick: resetAll })),
  ));

  // Ask before leaving with unsaved changes.
  window.wasla.setLeaveGuard(async () => {
    if (!dirty()) return true;
    const choice = await modal({ title: t('unsaved'), icon: 'save', body: '',
      actions: [{ label: t('save'), value: 'save', icon: 'save' }, { label: t('notNow'), value: 'discard', cls: 'btn-ghost' }, { label: t('cancel'), value: null, cls: 'btn-ghost' }] });
    if (choice === 'save') { const ok = saveAll({ quiet: true }); if (ok) toast(t('saved')); return ok; }
    if (choice === 'discard') { applyAccessibility(getSettings()); return true; }
    return false;
  });

  return () => { cleanups.forEach(f => f?.()); applyAccessibility(getSettings()); };
}

function resizeImage(file, max) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}
