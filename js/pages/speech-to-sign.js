import { t, lang } from '../i18n.js';
import { h, iconEl, btn, topbar, notice, toast, explainPermission, deniedHelp } from '../ui.js';
import { Recognizer, sttSupported } from '../speech.js';
import { textToSigns, getLibrary } from '../signs/library.js';
import { Avatar } from '../signs/avatar.js';

export default function speechToSign(main) {
  let speechLang = lang() === 'en' ? 'en-US' : 'ar-SA';
  let finalText = '', interim = '', rec = null, listening = false;
  let tokens = [];
  let chain = Promise.resolve(), gen = 0;

  const canvas = h('canvas', { role: 'img', 'aria-label': t('t_sp2s') });
  const caption = h('div', { class: 'avatar-caption', 'aria-live': 'polite' });
  const avatarStage = h('div', { class: 'avatar-stage' }, canvas, caption);
  const heard = h('div', { class: 'result-box empty', 'aria-live': 'polite' }, t('heardEmpty'));
  const tokenList = h('div', { class: 'token-list' });
  const micState = h('div', { class: 'mic-state' }, t('tapToSpeak'));
  const msgArea = h('div');

  const micBtn = h('button', { type: 'button', class: 'btn btn-primary btn-round', 'aria-label': t('startBtn'), onclick: () => listening ? stop() : start() }, iconEl('mic'));
  const startBtn = btn(t('startBtn'), { icon: 'mic', cls: 'btn-primary', onclick: () => start() });
  const stopBtn = btn(t('stopBtn'), { icon: 'stop', cls: 'btn-secondary', onclick: () => stop(), attrs: { disabled: true } });
  const clearBtn = btn(t('clearBtn'), { icon: 'trash', cls: 'btn-danger-ghost', onclick: clear });
  const replayBtn = btn(t('playSigns'), { icon: 'play', cls: 'btn-ghost', onclick: () => perform(finalText), attrs: { disabled: true } });

  const segBtns = [['ar-SA', t('arabic')], ['en-US', t('english')]].map(([code, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(code === speechLang), onclick: (e) => {
      speechLang = code; segBtns.forEach(b => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true');
      if (listening) { stop(); start(); }
    } }, label));

  const typed = h('input', { type: 'text', placeholder: t('typePh'), 'aria-label': t('typeInstead'),
    onkeydown: (e) => { if (e.key === 'Enter') performTyped(); } });

  let avatar = null;

  function renderHeard() {
    heard.replaceChildren();
    if (!finalText && !interim) { heard.classList.add('empty'); heard.textContent = t('heardEmpty'); return; }
    heard.classList.remove('empty');
    heard.append(finalText, interim ? h('span', { style: { color: '#7d9a90' } }, (finalText ? ' ' : '') + interim) : '');
  }
  function renderTokens(activeIdx = -1) {
    tokenList.replaceChildren(...tokens.map((tk, i) => h('span', {
      class: 'token ' + tk.kind + (i === activeIdx ? ' active' : ''),
      title: tk.kind === 'none' ? t('noSignFor', { w: tk.text }) : '',
    }, tk.text)));
  }

  async function perform(text) {
    tokens = textToSigns(text);
    renderTokens();
    replayBtn.disabled = !tokens.length;
    if (!tokens.length) return;
    const steps = [];
    tokens.forEach((tk, i) => {
      const onStart = () => { renderTokens(i); caption.textContent = tk.kind === 'none' ? `${tk.text} — ?` : tk.text; };
      if (tk.kind === 'sign') steps.push({ clip: tk.sign.clip, onStart });
      else if (tk.kind === 'spell') tk.letters.forEach((s, j) => steps.push({ clip: s.clip, short: true, onStart: j === 0 ? onStart : null }));
      else steps.push({ none: true, onStart });
    });
    const missing = tokens.filter(x => x.kind === 'none');
    if (missing.length === tokens.length) toast(t('noSignFor', { w: missing.map(m => m.text).join('، ') }), 'info', 4000);
    await avatar.play(steps);
    renderTokens(); caption.textContent = '';
  }

  function performTyped() {
    const v = typed.value.trim();
    if (!v) { typed.focus(); return; }
    finalText = v; interim = ''; renderHeard(); perform(v);
  }

  async function start() {
    msgArea.replaceChildren();
    if (!sttSupported) { msgArea.append(notice('warn', 'alert', h('p', {}, t('sttUnsupported')))); toast(t('sttUnsupported'), 'error'); return; }
    if (!(await explainPermission('microphone'))) return;
    gen++; chain = Promise.resolve();
    finalText = ''; interim = ''; renderHeard(); avatar.stop(); tokens = []; renderTokens();
    rec = new Recognizer({
      lang: speechLang,
      onResult: (fin, int, isFinal) => {
        if (isFinal) {
          finalText = (finalText + ' ' + fin).trim(); interim = '';
          const g = gen;   // queue each spoken chunk so signs play in order
          chain = chain.then(() => g === gen ? perform(fin) : null);
        }
        else interim = int;
        renderHeard();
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
  function stop() { rec?.stop(); rec = null; setListening(false); }
  function setListening(on) {
    listening = on;
    micBtn.classList.toggle('listening', on);
    micBtn.setAttribute('aria-label', on ? t('stopBtn') : t('startBtn'));
    micBtn.replaceChildren(iconEl(on ? 'stop' : 'mic'));
    micState.textContent = on ? t('listening') : (finalText ? t('stopped') : t('tapToSpeak'));
    micState.classList.toggle('on', on);
    startBtn.disabled = on; stopBtn.disabled = !on;
  }
  function clear() {
    stop(); gen++; chain = Promise.resolve();
    finalText = ''; interim = ''; tokens = []; typed.value = '';
    renderHeard(); renderTokens(); avatar.stop(); caption.textContent = ''; replayBtn.disabled = true;
    toast(t('cleared'), 'info');
  }

  const anyClips = getLibrary().signs.some(s => s.clip);

  main.append(h('div', { class: 'page' },
    topbar(t('sp2sTitle')),
    !sttSupported ? notice('warn', 'alert', h('p', {}, t('sttUnsupported'))) : null,
    !anyClips ? notice('warn', 'info', h('p', {}, h('strong', {}, t('noTrained'))), h('p', {}, t('avatarNote')),
      h('a', { class: 'btn btn-primary', href: '#/signs' }, iconEl('book'), h('span', {}, t('goTrain')))) : null,
    h('div', { class: 'two-col' },
      h('section', {}, avatarStage,
        h('div', { class: 'legend' }, h('span', { class: 'l-sign' }, t('legendSign')), h('span', { class: 'l-spell' }, t('legendSpell')), h('span', { class: 'l-none' }, t('legendNone'))),
        tokenList),
      h('section', { class: 'card' },
        h('div', { class: 'field' }, h('span', { class: 'label' }, t('speechLang')), h('div', { class: 'segmented', role: 'group', 'aria-label': t('speechLang') }, segBtns)),
        h('div', { class: 'mic-wrap' }, micBtn, micState),
        h('div', { class: 'btn-row' }, startBtn, stopBtn, clearBtn),
        msgArea,
        h('h2', { style: { marginTop: '18px' } }, t('heard')),
        heard,
        h('div', { class: 'btn-row', style: { marginTop: '12px' } }, replayBtn),
        h('div', { class: 'field advanced', style: { marginTop: '18px' } },
          h('label', {}, t('typeInstead')),
          h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } }, typed, btn(t('performSigns'), { icon: 'play', cls: 'btn-secondary', onclick: performTyped }))),
      ),
    ),
    h('p', { class: 'muted small advanced', style: { marginTop: '16px' } }, t('avatarNote')),
  ));

  avatar = new Avatar(canvas);
  return () => { rec?.abort(); avatar.destroy(); };
}
