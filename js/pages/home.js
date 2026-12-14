import { t } from '../i18n.js';
import { h, iconEl, icons, topbar, modal, confirmDialog } from '../ui.js';
import { getSettings } from '../store.js';

export async function showEmergencyCard() {
  const s = getSettings();
  const { allergies, commInfo } = s.health;
  // Health info is private: show it only after the user explicitly confirms.
  if ((allergies || commInfo) && !(await confirmDialog(t('emergencyCard'), t('emergencyConfirm')))) return;
  const body = (allergies || commInfo)
    ? h('div', { style: { fontSize: '1.25rem' } },
        s.profile.name ? h('p', {}, h('strong', {}, s.profile.name), s.profile.age ? ` — ${s.profile.age} ${t('years')}` : '') : null,
        commInfo ? h('p', {}, h('strong', {}, t('commInfo').replace(/\s*\(.*\)/, '') + ': '), commInfo) : null,
        allergies ? h('p', {}, h('strong', {}, t('allergies').replace(/\s*\(.*\)/, '') + ': '), allergies) : null)
    : h('p', {}, t('emergencyEmpty'));
  return modal({ title: t('emergencyCard'), icon: 'heart', body, actions: [{ label: t('close'), value: true }] });
}

export default function home(main) {
  const s = getSettings();
  const tile = (href, icon, title, desc, alt = false) =>
    h('a', { class: 'tile' + (alt ? ' alt' : ''), href },
      h('span', { class: 'tile-icon', html: icons[icon] }),
      h('span', {}, h('span', { class: 'tile-title', style: { display: 'block' } }, title), h('span', { class: 'tile-desc', style: { display: 'block' } }, desc)));

  const hasHealth = s.health.allergies || s.health.commInfo;
  main.append(
    h('div', { class: 'page' },
      topbar(t('appName'), { showSettings: true }),
      h('p', { class: 'greeting' }, s.profile.name ? t('helloName', { name: s.profile.name.split(' ')[0] }) : t('hello')),
      h('p', { class: 'muted' }, t('homeQ')),
      h('nav', { class: 'tiles', 'aria-label': t('home') },
        tile('#/sign-to-speech', 'hand', t('t_s2sp'), t('t_s2sp_d')),
        tile('#/speech-to-sign', 'signer', t('t_sp2s'), t('t_sp2s_d')),
        tile('#/speech-to-text', 'text', t('t_sp2t'), t('t_sp2t_d')),
        tile('#/settings', 'settings', t('t_set'), t('t_set_d'), true),
      ),
      h('div', { class: 'home-links' },
        h('a', { class: 'btn btn-secondary', href: '#/signs' }, iconEl('book'), h('span', {}, t('signLibrary'))),
        hasHealth ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: showEmergencyCard }, iconEl('heart'), h('span', {}, t('emergencyCard'))) : null,
      ),
      h('footer', { class: 'app-foot' }, '© Wasla · وصلة'),
    ),
  );
}
