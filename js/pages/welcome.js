import { t } from '../i18n.js';
import { h, iconEl, icons } from '../ui.js';
import { getSettings, updateSettings } from '../store.js';

export default function welcome(main) {
  const toggleLang = () => {
    updateSettings(s => { s.language = getSettings().language === 'ar' ? 'en' : 'ar'; });
    window.wasla.rerender();
  };
  main.append(
    h('section', { class: 'welcome' },
      h('button', { type: 'button', class: 'icon-btn lang-corner', onclick: toggleLang, 'aria-label': t('switchLang'), lang: getSettings().language === 'ar' ? 'en' : 'ar' },
        iconEl('globe'), h('span', {}, t('switchLang'))),
      h('a', { class: 'icon-btn settings-corner', href: '#/settings', 'aria-label': t('settings'), title: t('settings') }, iconEl('settings')),
      h('img', { class: 'logo', src: 'assets/logo.svg', alt: '' }),
      h('h1', {}, t('appName')),
      h('div', { class: 'sub', lang: getSettings().language === 'ar' ? 'en' : 'ar' }, t('appNameLatin')),
      h('p', { class: 'tagline' }, t('tagline')),
      h('a', { class: 'btn btn-primary btn-lg', href: '#/home' }, h('span', {}, t('start')),
        h('span', { class: 'flip-rtl', style: { display: 'inline-flex', transform: getSettings().language === 'ar' ? 'none' : 'scaleX(-1)' }, html: icons.back })),
      h('div', { class: 'features' },
        h('span', { class: 'chip' }, iconEl('hand'), t('featCamera')),
        h('span', { class: 'chip' }, iconEl('mic'), t('featVoice')),
        h('span', { class: 'chip' }, iconEl('shield'), t('featPrivate')),
      ),
    ),
  );
}
