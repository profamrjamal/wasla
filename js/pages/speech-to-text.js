import { t, lang } from '../i18n.js';
import { h, iconEl, btn, topbar, notice, toast, explainPermission, deniedHelp, copyText } from '../ui.js';
import { Recognizer, sttSupported, speak } from '../speech.js';

export default function speechToText(main) {
  let speechLang = lang() === 'en' ? 'en-US' : 'ar-SA';
  let finalText = '', interim = '', rec = null, listening = false, size = 2;

  const box = h('div', { class: 'transcript size-2', role: 'log', 'aria-live': 'polite', tabindex: '0', 'aria-label': t('sp2tTitle') });
  const micState = h('div', { class: 'mic-state' }, t('tapToSpeak'));
  const msgArea = h('div');
  const micBtn = h('button', { type: 'button', class: 'btn btn-primary btn-round', 'aria-label': t('startRec'), onclick: () => listening ? stop() : start() }, iconEl('mic'));
  const startBtn = btn(t('startRec'), { icon: 'mic', cls: 'btn-primary btn-lg', onclick: () => start() });
  const stopBtn = btn(t('stopRec'), { icon: 'stop', cls: 'btn-secondary btn-lg', onclick: () => stop(), attrs: { disabled: true } });

  function render() {
    box.replaceChildren();
    box.dir = /[؀-ۿ]/.test(finalText + interim) || (!finalText && speechLang.startsWith('ar')) ? 'rtl' : 'ltr';
    if (!finalText && !interim) { box.append(h('span', { class: 'placeholder' }, t('transcriptEmpty'))); return; }
    box.append(finalText);
    if (interim) box.append(h('span', { class: 'interim' }, (finalText ? ' ' : '') + interim));
    box.scrollTop = box.scrollHeight;
  }

  const segBtns = [['ar-SA', t('arabic')], ['en-US', t('english')]].map(([code, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(code === speechLang), onclick: (e) => {
      speechLang = code; segBtns.forEach(b => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
      if (listening) { stop(); start(); } else render();
    } }, label));

  const sizeBtns = [1, 2, 3, 4].map(n => h('button', { type: 'button', 'aria-pressed': String(n === size), 'aria-label': `${t('textSize')} ${n}`,
    style: { fontSize: (0.8 + n * 0.2) + 'rem', flex: '1 1 56px' },
    onclick: (e) => { size = n; box.className = 'transcript size-' + n; sizeBtns.forEach(b => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); } }, 'A'));

  async function start() {
    msgArea.replaceChildren();
    if (!sttSupported) { msgArea.append(notice('warn', 'alert', h('p', {}, t('sttUnsupported')))); toast(t('sttUnsupported'), 'error'); return; }
    if (!(await explainPermission('microphone'))) return;
    rec = new Recognizer({
      lang: speechLang,
      onResult: (fin, int, isFinal) => {
        if (isFinal) { finalText = (finalText ? finalText + ' ' : '') + fin; interim = ''; }
        else interim = int;
        render();
      },
      onState: (on) => setListening(on),
      onError: (msg, code) => {
        setListening(false);
        msgArea.replaceChildren(notice('error', 'alert', h('p', {}, msg), code === 'not-allowed' ? deniedHelp() : null));
        toast(msg, 'error');
      },
    });
    rec.start();
  }
  function stop() {
    rec?.stop(); rec = null;
    if (interim) { finalText = (finalText ? finalText + ' ' : '') + interim; interim = ''; render(); }
    setListening(false);
  }
  function setListening(on) {
    listening = on;
    micBtn.classList.toggle('listening', on);
    micBtn.setAttribute('aria-label', on ? t('stopRec') : t('startRec'));
    micBtn.replaceChildren(iconEl(on ? 'stop' : 'mic'));
    micState.textContent = on ? t('listening') : (finalText ? t('stopped') : t('tapToSpeak'));
    micState.classList.toggle('on', on);
    startBtn.disabled = on; stopBtn.disabled = !on;
  }
  const fullText = () => (finalText + (interim ? ' ' + interim : '')).trim();

  main.append(h('div', { class: 'page' },
    topbar(t('sp2tTitle')),
    !sttSupported ? notice('warn', 'alert', h('p', {}, t('sttUnsupported'))) : null,
    h('div', { class: 'grid-2' },
      h('div', { class: 'field' }, h('span', { class: 'label' }, t('speechLang')), h('div', { class: 'segmented', role: 'group', 'aria-label': t('speechLang') }, segBtns)),
      h('div', { class: 'field advanced' }, h('span', { class: 'label' }, t('textSize')), h('div', { class: 'segmented', role: 'group', 'aria-label': t('textSize') }, sizeBtns)),
    ),
    h('div', { class: 'mic-wrap' }, micBtn, micState),
    h('div', { class: 'btn-row' }, startBtn, stopBtn),
    msgArea,
    h('div', { style: { marginTop: '18px' } }, box),
    h('div', { class: 'btn-row', style: { marginTop: '14px' } },
      btn(t('copy'), { icon: 'copy', cls: 'btn-ghost', onclick: () => copyText(fullText()) }),
      btn(t('speak'), { icon: 'speaker', cls: 'btn-secondary', onclick: () => speak(fullText()) }),
      btn(t('clear'), { icon: 'trash', cls: 'btn-danger-ghost', onclick: () => { stop(); finalText = ''; interim = ''; render(); toast(t('cleared'), 'info'); } }),
    ),
    h('p', { class: 'muted small advanced', style: { marginTop: '16px' } }, t('micWhy2')),
  ));
  render();
  return () => rec?.abort();
}
