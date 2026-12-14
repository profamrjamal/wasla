// Wasla — app entry: router, navigation stack, page lifecycle.
import { applyLanguage, t } from './i18n.js';
import { applyAccessibility } from './store.js';
import { toast } from './ui.js';
import { stopSpeaking } from './speech.js';

import welcome from './pages/welcome.js';
import home from './pages/home.js';
import signToSpeech from './pages/sign-to-speech.js';
import speechToSign from './pages/speech-to-sign.js';
import speechToText from './pages/speech-to-text.js';
import settings from './pages/settings.js';
import signLibrary from './pages/sign-library.js';

const ROUTES = {
  '/welcome': welcome,
  '/home': home,
  '/sign-to-speech': signToSpeech,
  '/speech-to-sign': speechToSign,
  '/speech-to-text': speechToText,
  '/settings': settings,
  '/signs': signLibrary,
};

const main = document.getElementById('main');
let cleanup = null;
let current = null;        // path currently rendered
const stack = [];          // in-app history for the Back button
let popping = false;       // true while navigating backwards
let leaveGuard = null;     // page may ask before leaving (unsaved changes)

const pathOf = () => (location.hash || '').replace(/^#/, '').split('?')[0] || '/welcome';

async function mount(path) {
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  leaveGuard = null;
  stopSpeaking();
  applyLanguage();
  main.replaceChildren();
  window.scrollTo(0, 0);
  try {
    cleanup = (await ROUTES[path](main)) || null;
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="page"><div class="notice error" style="margin-top:24px">${String(e.message || e)}</div><a class="btn btn-primary" href="#/home">${t('home')}</a></div>`;
  }
  main.focus({ preventScroll: true });
}

async function onRoute() {
  const path = pathOf();
  const wasPopping = popping; popping = false;
  if (path === current) return;
  if (!ROUTES[path]) {
    toast(t('pageNotFound'), 'error');
    location.replace('#/home');
    return;
  }
  if (leaveGuard && current) {
    const ok = await leaveGuard();
    if (!ok) {
      if (wasPopping) stack.push(path);
      history.replaceState(null, '', '#' + current);
      return;
    }
  }
  if (current && !wasPopping) stack.push(current);
  if (stack.length > 50) stack.shift();
  current = path;
  await mount(path);
}

window.wasla = {
  back() {
    const prev = stack.pop();
    if (prev) { popping = true; location.hash = '#' + prev; return; }
    location.hash = current === '/home' ? '#/welcome' : '#/home';
  },
  setLeaveGuard(fn) { leaveGuard = fn; },
  /** Re-render the current page (e.g. after changing the language). */
  rerender() { return mount(current); },
};

window.addEventListener('hashchange', onRoute);
applyAccessibility();
applyLanguage();
if (!location.hash) history.replaceState(null, '', '#/welcome');
onRoute();
