// The owner's phone, GTA style: P or the corner button brings it up from the
// bottom right. Its apps link to the public contact list in index.html and
// open the site's mailbox and photo studio.
import { icon } from './icons.js';
import { t } from '../lang.js';
import { config } from '../config.js';

// How each kind of account looks on the home screen: the app's real App Store
// icon where the account is an app, otherwise a tile colour with a pixel glyph
// or a word mark.
// Pick one with data-app on the contact list's <li>; anything else gets a grey
// tile with the first two letters of its name.
const app = name => new URL(`../assets/apps/${name}.webp`, import.meta.url).href;
const LOOKS = {
  jike: { tile: '#ffe411', ink: '#1d1d1f', img: app('jike') },
  x: { tile: '#0f0f10', img: app('x') },
  github: { tile: '#24292f', img: app('github') },
  blog: { tile: '#e08a3c', glyph: 'scroll' },
  mail: { tile: '#3b72d6', glyph: 'mail' },
  mailbox: { tile: '#41775e', glyph: 'chat' },
  camera: { tile: '#2c2c2e', glyph: 'camera' },
  bilibili: { tile: '#fb7299', word: 'B站' },
  xiaohongshu: { tile: '#ff2442', word: '小红书' },
  weibo: { tile: '#e6162d', word: '微博' },
  zhihu: { tile: '#0066ff', word: '知乎' },
  douyin: { tile: '#161823', word: '抖音' },
  wechat: { tile: '#07c160', word: '公众号' },
  youtube: { tile: '#ff0000', word: 'YouTube' },
  instagram: { tile: '#c13584', word: 'IG' },
  linkedin: { tile: '#0a66c2', word: 'in' },
  site: { tile: '#4b5563', glyph: 'map' },
};
// The phone keeps the weather city's time, or the visitor's own.
const zone = config.weather?.timezone ? { timeZone: config.weather.timezone } : {};
const clock = new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const today = new Intl.DateTimeFormat('zh-CN', { ...zone, month: 'long', day: 'numeric', weekday: 'long' });
const todayEn = new Intl.DateTimeFormat('en-US', { ...zone, month: 'long', day: 'numeric', weekday: 'long' });
const escape = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function tile(app) {
  const look = LOOKS[app.id] || { tile: '#6b7280', word: app.name.slice(0, 2) };
  if (look.img) return `<i aria-hidden="true" class="tile real" style="--tile:${look.tile};background-image:url(${look.img})"></i>`;
  const mark = look.glyph
    ? `<span style="background-image:url(${icon(look.glyph).url})"></span>`
    : `<b>${escape(look.word)}</b>`;
  return `<i aria-hidden="true" class="tile" style="--tile:${look.tile};--ink:${look.ink || '#fff'}">${mark}</i>`;
}

function appLabel(app) {
  return `${tile(app)}<span>${escape(app.name)}</span>`;
}

function accountApp(account) {
  const { name, href, handle } = account;
  const detail = href ? handle || href.replace(/^(https?:\/\/|mailto:)/, '') : t('尚未设置链接', 'Link not set');
  const tip = `<span class="app-tip" aria-hidden="true"><span>${escape(detail)}</span>${href ? '<span>↗</span>' : ''}</span>`;
  const label = `aria-label="${escape(detail === name ? name : `${name} ${detail}`)}"`;
  const content = appLabel(account) + tip;
  if (!href) return `<button type="button" class="app" aria-disabled="true" ${label}>${content}</button>`;
  const newTab = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '';
  return `<a class="app" href="${escape(href)}"${newTab} ${label}>${content}</a>`;
}

// accounts: [{ id, name, href, handle }]. The callbacks open site features.
export function createPhone(root, accounts = [], { close, write, photo } = {}) {
  root.setAttribute('role', 'region');
  root.tabIndex = -1;
  root.innerHTML = `<div class="screen">
    <i class="island"></i>
    <div class="status"><time></time><span class="signal"><i></i><i></i><i></i><i></i></span><span class="battery"></span></div>
    <div class="today"><span></span><b></b></div>
    <div class="apps"></div>
    <button type="button" class="bar"></button>
  </div>`;
  const apps = root.querySelector('.apps');
  const bar = root.querySelector('.bar');
  const small = root.querySelector('.status time'), date = root.querySelector('.today span'), big = root.querySelector('.today b');
  let up = false;

  function label() {
    root.setAttribute('aria-label', t('手机', 'Phone'));
    bar.setAttribute('aria-label', t('收起手机', 'Close phone'));
    const items = accounts.map(accountApp);
    if (write && accounts.some(account => account.href.startsWith('mailto:'))) {
      items.push(`<button type="button" class="app" data-action="mailbox">${appLabel({ id: 'mailbox', name: t('留言', 'Mailbox') })}</button>`);
    }
    if (photo) {
      items.push(`<button type="button" class="app" data-action="camera">${appLabel({ id: 'camera', name: t('相机', 'Camera') })}</button>`);
    }
    apps.innerHTML = items.join('');
    if (up) tick();
  }

  apps.addEventListener('click', e => {
    const action = e.target.closest('button.app')?.dataset.action;
    if (action === 'mailbox') write();
    if (action === 'camera') photo();
  });
  bar.addEventListener('click', () => close?.());
  // Keep the game's keyboard shortcuts from taking over native navigation.
  root.addEventListener('keydown', e => {
    if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });

  function tick() {
    const now = new Date(), time = clock.format(now);
    small.textContent = time; big.textContent = time;
    date.textContent = t(today.format(now).replace('星期', ' 星期'), todayEn.format(now));
  }
  function toggle(on = !up) {
    if (on === up) return up;
    up = on;
    if (up) tick();
    root.classList.toggle('up', up);
    if (up) root.focus({ preventScroll: true });
    return up;
  }

  label();
  function setAccounts(next) { accounts = next; label(); }

  return { toggle, tick, setAccounts, get up() { return up; } };
}
