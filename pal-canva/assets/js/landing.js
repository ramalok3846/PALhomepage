import { onUser } from './firebase.js';
import { icon } from './ui.js';
import { PRESETS } from './shapes.js';

document.querySelectorAll('[data-ic]').forEach((el) => (el.innerHTML = icon(el.dataset.ic, 24)));
const chips = document.getElementById('sizeChips');
PRESETS.forEach((p) => {
  const s = document.createElement('span');
  s.className = 'chip';
  s.textContent = `${p.name} · ${p.w}×${p.h}`;
  chips.appendChild(s);
});

onUser((u) => {
  if (!u) return;
  const dash = '/pal-canva/dashboard/';
  const login = document.getElementById('navLogin');
  login.textContent = '내 디자인';
  login.href = dash;
  const start = document.getElementById('navStart');
  start.textContent = '새로 만들기';
  start.href = dash;
  ['heroStart', 'bandStart'].forEach((id) => {
    const a = document.getElementById(id);
    a.href = dash;
    a.textContent = '내 디자인 열기';
  });
});
