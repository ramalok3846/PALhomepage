// PAL PurpleTalk — 프로필 꾸미기 (배경 · 사진 · 스티커 · 액자 · 문구). 저장 위치: pt/deco/{uid}
import { h, icon, avatar, sheet, toast, confirmBox, shrinkImage } from './ui.js';
import { S, presenceState, presenceText } from './session.js';
import { R, TS, get, set, remove } from './db.js';

/** 스티커 그림 (색을 바꿀 수 있는 단색 도형) */
export const STICKERS = {
  star: ['별', '<path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18l-6.5 4 1.7-7.4-5.7-5 7.5-.7z"/>'],
  heart: ['하트', '<path d="M12 21s-8.5-5.4-8.5-11.3A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 8.5 2.7C20.5 15.6 12 21 12 21z"/>'],
  sparkle: ['반짝', '<path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z"/>'],
  cloud: ['구름', '<path d="M7 19a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 19 9.5 4.8 4.8 0 0 1 18 19z"/>'],
  moon: ['달', '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'],
  sun: ['해', '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zM16.3 17.7l1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z"/>'],
  bolt: ['번개', '<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>'],
  flower: ['꽃', '<circle cx="12" cy="5" r="3.5"/><circle cx="19" cy="10" r="3.5"/><circle cx="16.5" cy="18.5" r="3.5"/><circle cx="7.5" cy="18.5" r="3.5"/><circle cx="5" cy="10" r="3.5"/><circle cx="12" cy="12" r="3" fill="#fff" fill-opacity=".85"/>'],
  crown: ['왕관', '<path d="M3 18h18l1-11-5 4-5-7-5 7-5-4zM3 20h18v2H3z"/>'],
  note: ['음표', '<path d="M9 3v12.3A3.5 3.5 0 1 0 11 18.5V8l8-2v7.3A3.5 3.5 0 1 0 21 16.5V2z"/>'],
  leaf: ['잎', '<path d="M20 3C9 3 4 9 4 15a6 6 0 0 0 .5 2.5C6 14 9 11 13 9c-3 3-5 6-6 10 8 1 13-5 13-16z"/>'],
  drop: ['물방울', '<path d="M12 2s7 7.5 7 12.5a7 7 0 0 1-14 0C5 9.5 12 2 12 2z"/>'],
  circle: ['동그라미', '<circle cx="12" cy="12" r="9"/>'],
  ring: ['고리', '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3"/>'],
  diamond: ['다이아', '<path d="M12 2l9 10-9 10-9-10z"/>'],
  triangle: ['세모', '<path d="M12 3l10 18H2z"/>'],
  bubble: ['말풍선', '<path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>'],
  badge: ['인증', '<path d="M12 1l3 2 3.6-.2 1.4 3.3L23 8.5l-1 3.5 1 3.5-3 2.2-1.4 3.3L15 21l-3 2-3-2-3.6.3-1.4-3.3L1 15.5l1-3.5-1-3.5 3-2.2L5.4 3.2 9 3z"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'],
  plus: ['더하기', '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>'],
  wave: ['물결', '<path d="M2 12c3-6 5-6 8 0s5 6 8 0 3-3 4-2" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'],
  paw: ['발바닥', '<circle cx="6" cy="10" r="2.2"/><circle cx="10" cy="5.5" r="2.2"/><circle cx="14" cy="5.5" r="2.2"/><circle cx="18" cy="10" r="2.2"/><path d="M12 11c-3.5 0-6 3-6 5.5 0 2 1.7 2.5 3 2.5 1.2 0 1.8-.5 3-.5s1.8.5 3 .5c1.3 0 3-.5 3-2.5 0-2.5-2.5-5.5-6-5.5z"/>']
};
export const BGS = {
  g0: ['보라', 'linear-gradient(160deg,#9B7BFF,#5B3FD6)'], g1: ['노을', 'linear-gradient(160deg,#FF9A8B,#FF6A88 55%,#FF99AC)'], g2: ['바다', 'linear-gradient(160deg,#43C6AC,#191654)'],
  g3: ['하늘', 'linear-gradient(180deg,#8EC5FC,#E0C3FC)'], g4: ['숲', 'linear-gradient(160deg,#B6E388,#2F7D5B)'], g5: ['밤', 'linear-gradient(160deg,#232526,#414345)'],
  g6: ['복숭아', 'linear-gradient(160deg,#FFE3D0,#FFB7A0)'], g7: ['레몬', 'linear-gradient(160deg,#FFF6B7,#F6416C)'], g8: ['민트', 'linear-gradient(160deg,#D4FC79,#96E6A1)'], g9: ['흑백', 'linear-gradient(160deg,#F4F4F8,#C9CAD6)']
};
export const PATS = { none: '없음', dots: '점', grid: '격자', stripes: '줄무늬', diag: '대각선' };
export const FRAMES = { none: '없음', ring: '실선', rainbow: '무지개', dashed: '점선', double: '이중', glow: '빛' };
const COLORS = ['#FFFFFF', '#FFC83D', '#FF6A88', '#7C5CFC', '#3F7AE0', '#2FA7A0', '#5B8C2A', '#232526'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
const cache = new Map();
/** 남의 꾸미기 불러오기 (1분 캐시). 없으면 null */
export async function loadDeco(uid, fresh) {
  const c = cache.get(uid); if (!fresh && c && Date.now() - c.t < 60000) return c.d;
  let d = null; try { d = (await get(R('deco/' + uid))).val() || null; } catch (_) { d = null; }
  cache.set(uid, { t: Date.now(), d }); return d;
}
export function stickerEl(st) {
  const def = STICKERS[st.g]; if (!def) return null;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', st.c || '#FFFFFF'); s.style.color = st.c || '#FFFFFF'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = def[1]; return s;
}
const place = (el, st) => { el.style.left = clamp(st.x, -10, 110) + '%'; el.style.top = clamp(st.y, -10, 110) + '%'; el.style.width = (12 * clamp(st.s || 1, 0.3, 4)) + 'cqw'; el.style.transform = 'translate(-50%,-50%) rotate(' + clamp(st.r || 0, -360, 360) + 'deg)'; };
/** 꾸민 프로필 화면 (보기·미리보기 공용). opt.editable 이면 스티커를 끌어 옮길 수 있어요 */
export function decoStage(u, d, opt = {}) {
  d = d || {}; const st = Array.isArray(d.st) ? d.st : Object.values(d.st || {});
  const bg = h('div', { class: 'dc-bg' }), stage = h('div', { class: 'dc-stage' + (opt.editable ? ' edit' : '') }, bg);
  bg.style.background = BGS[d.bg] ? BGS[d.bg][1] : BGS.g0[1];
  if (d.img) { const im = h('div', { class: 'dc-img' }); im.style.backgroundImage = 'url("' + d.img + '")'; im.style.backgroundSize = (clamp(d.iz || 1, 0.5, 4) * 100) + '%'; im.style.backgroundPosition = clamp(d.ix == null ? 50 : d.ix, -50, 150) + '% ' + clamp(d.iy == null ? 50 : d.iy, -50, 150) + '%'; stage.appendChild(im); }
  if (d.pat && d.pat !== 'none') stage.appendChild(h('div', { class: 'dc-pat p-' + d.pat }));
  const layer = h('div', { class: 'dc-layer' }); stage.appendChild(layer);
  const paintStickers = (list, sel) => { layer.replaceChildren(...list.map((s, i) => { const e = h('span', { class: 'dc-st' + (sel === i ? ' sel' : ''), 'data-i': i }, stickerEl(s)); place(e, s); return e; })); };
  paintStickers(st, -1);
  const fr = ['ring', 'rainbow', 'dashed', 'double', 'glow'].includes(d.frame) ? d.frame : 'none';
  const who = h('div', { class: 'dc-who' }, h('span', { class: 'dc-av fr-' + fr }, avatar(u, 96, { dot: presenceState(u), star: u.plus })), h('h3', { text: u.name || '…' }),
    (d.tag || u.status) ? h('p', { class: 'dc-tag', text: d.tag || u.status }) : null,
    (d.mu && d.mu.t) ? h('p', { class: 'dc-mu' }, icon('music', 14), h('span', { text: d.mu.t + (d.mu.a ? ' · ' + d.mu.a : '') })) : null,
    h('small', { class: 'dc-pres', text: presenceText(u) }));
  stage.appendChild(who);
  stage.paint = paintStickers; stage.layer = layer; return stage;
}

/** 내 프로필 꾸미기 편집기 */
export async function decoEditor(onSaved) {
  const cur = await loadDeco(S.me, true);
  const d = { bg: 'g0', pat: 'none', frame: 'none', tag: '', mu: { t: '', a: '' }, iz: 1, ix: 50, iy: 50 }; Object.assign(d, cur || {}); d.mu = Object.assign({ t: '', a: '' }, (cur && cur.mu) || {});
  let st = (cur && cur.st ? (Array.isArray(cur.st) ? cur.st : Object.values(cur.st)) : []).map((x) => Object.assign({ s: 1, r: 0, c: '#FFFFFF' }, x)); let sel = -1, L, tab = 'bg';
  const max = S.plus ? 20 : 8, holder = h('div', { class: 'dc-hold' }), panel = h('div', { class: 'stack dc-panel' }), tabs = h('div', { class: 'tabs' });
  const u = Object.assign({ uid: S.me }, S.prof);
  let stage;
  const draw = () => { d.st = st; stage = decoStage(u, d, { editable: true }); stage.paint(st, sel); bindDrag(); holder.replaceChildren(stage); };
  const bindDrag = () => {
    stage.layer.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.dc-st'); if (!el) { sel = -1; draw(); drawPanel(); return; } const i = Number(el.dataset.i); sel = i; stage.paint(st, sel); drawPanel();
      const r = stage.getBoundingClientRect(); const mv = (ev) => { st[i].x = Math.round(clamp(((ev.clientX - r.left) / r.width) * 100, -5, 105)); st[i].y = Math.round(clamp(((ev.clientY - r.top) / r.height) * 100, -5, 105)); const t = stage.layer.children[i]; if (t) place(t, st[i]); };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); e.preventDefault();
    });
  };
  const range = (label, min, max_, step, get_, set_) => { const i = h('input', { type: 'range', min, max: max_, step, value: get_(), 'aria-label': label, oninput: () => { set_(Number(i.value)); refreshStage(); } }); return h('label', { class: 'fld row-fld' }, h('span', { text: label }), i); };
  const refreshStage = () => { const keep = sel; draw(); sel = keep; stage.paint(st, sel); };
  const swatches = (list, cur_, on_, cls) => h('div', { class: 'swatches' }, list.map(([k, bgv, label]) => h('button', { type: 'button', class: (cls || 'dc-sw') + (cur_ === k ? ' on' : ''), style: { background: bgv }, title: label, 'aria-label': label, onclick: () => { on_(k); drawPanel(); refreshStage(); } })));
  const chips = (obj, cur_, on_) => h('div', { class: 'dc-chips' }, Object.entries(obj).map(([k, t]) => h('button', { type: 'button', class: 'chip' + (cur_ === k ? ' on' : ''), onclick: () => { on_(k); drawPanel(); refreshStage(); } }, t)));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { let q = 0.8, img = await shrinkImage(f, 720, q); while (img.length > 140000 && q > 0.3) { q -= 0.1; img = await shrinkImage(f, 640, q); } if (img.length > 150000) { toast('사진이 너무 커요. 다른 사진을 골라 주세요.', 'err'); return; } d.img = img; d.iz = 1; d.ix = 50; d.iy = 50; drawPanel(); refreshStage(); } catch (_) { toast('사진을 불러오지 못했어요.', 'err'); } } });
  const panels = {
    bg: () => h('div', { class: 'stack' }, h('div', { class: 'lbl', text: '배경 색' }), swatches(Object.entries(BGS).map(([k, v]) => [k, v[1], v[0]]), d.bg, (k) => { d.bg = k; }),
      h('div', { class: 'lbl', text: '배경 사진' }), h('div', { class: 'row-c' }, h('button', { type: 'button', class: 'btn sm', onclick: () => file.click() }, icon('camera', 14), d.img ? ' 사진 바꾸기' : ' 사진 올리기'), d.img ? h('button', { type: 'button', class: 'btn sm', onclick: () => { delete d.img; drawPanel(); refreshStage(); } }, '사진 빼기') : null),
      d.img ? h('div', { class: 'stack' }, range('확대', 0.5, 3, 0.05, () => d.iz || 1, (v) => { d.iz = v; }), range('좌우 위치', 0, 100, 1, () => d.ix == null ? 50 : d.ix, (v) => { d.ix = v; }), range('상하 위치', 0, 100, 1, () => d.iy == null ? 50 : d.iy, (v) => { d.iy = v; })) : null,
      h('div', { class: 'lbl', text: '무늬' }), chips(PATS, d.pat || 'none', (k) => { d.pat = k; })),
    st: () => h('div', { class: 'stack' }, h('div', { class: 'lbl', text: '스티커 (' + st.length + '/' + max + ') · 화면에서 끌어 옮겨요' }),
      h('div', { class: 'dc-pal' }, Object.entries(STICKERS).map(([k, v]) => h('button', { type: 'button', class: 'dc-pick', title: v[0], 'aria-label': v[0] + ' 추가', onclick: () => { if (st.length >= max) { toast('스티커는 ' + max + '개까지 붙일 수 있어요.' + (S.plus ? '' : ' (멤버십은 20개)'), 'err'); return; } st.push({ g: k, c: '#FFFFFF', x: 50, y: 30 + (st.length % 5) * 8, s: 1, r: 0 }); sel = st.length - 1; drawPanel(); refreshStage(); } }, stickerEl({ g: k, c: '#7C5CFC' })))),
      sel >= 0 && st[sel] ? h('div', { class: 'stack dc-sel' }, h('b', { text: '선택한 스티커: ' + STICKERS[st[sel].g][0] }), range('크기', 0.4, 3, 0.05, () => st[sel].s, (v) => { st[sel].s = v; }), range('회전', -180, 180, 1, () => st[sel].r, (v) => { st[sel].r = v; }),
        h('div', { class: 'swatches' }, COLORS.map((c) => h('button', { type: 'button', class: 'dc-sw' + (st[sel].c === c ? ' on' : ''), style: { background: c }, 'aria-label': '색 ' + c, onclick: () => { st[sel].c = c; drawPanel(); refreshStage(); } }))),
        h('button', { type: 'button', class: 'btn sm danger', onclick: () => { st.splice(sel, 1); sel = -1; drawPanel(); refreshStage(); } }, icon('trash', 14), ' 스티커 지우기')) : h('p', { class: 'muted small', text: '스티커를 누르면 크기·회전·색을 바꿀 수 있어요.' })),
    fr: () => h('div', { class: 'stack' }, h('div', { class: 'lbl', text: '프로필 사진 액자' }), chips(FRAMES, d.frame || 'none', (k) => { d.frame = k; })),
    tx: () => { const tag = h('input', { class: 'inp', maxlength: 40, value: d.tag || '', placeholder: '프로필에 크게 보일 한 줄 (비우면 상태 메시지)', 'aria-label': '한 줄 문구', oninput: () => { d.tag = tag.value.trim(); refreshStage(); } });
      const mt = h('input', { class: 'inp', maxlength: 40, value: d.mu.t, placeholder: '요즘 듣는 노래 제목', 'aria-label': '노래 제목', oninput: () => { d.mu.t = mt.value.trim(); refreshStage(); } }), ma = h('input', { class: 'inp', maxlength: 40, value: d.mu.a, placeholder: '가수', 'aria-label': '가수', oninput: () => { d.mu.a = ma.value.trim(); refreshStage(); } });
      return h('div', { class: 'stack' }, h('label', { class: 'fld' }, h('span', { text: '한 줄 문구' }), tag), h('label', { class: 'fld' }, h('span', { text: '요즘 듣는 노래' }), mt), ma); }
  };
  const drawPanel = () => { tabs.replaceChildren(...[['bg', '배경'], ['st', '스티커'], ['fr', '액자'], ['tx', '문구·노래']].map(([k, t]) => h('button', { type: 'button', class: tab === k ? 'on' : '', onclick: () => { tab = k; drawPanel(); } }, t))); panel.replaceChildren(panels[tab]()); };
  const save = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    save.disabled = true;
    const o = { ts: TS(), bg: BGS[d.bg] ? d.bg : 'g0', pat: d.pat || 'none', frame: d.frame || 'none' };
    if (d.img) { o.img = d.img; o.iz = clamp(d.iz || 1, 0.5, 4); o.ix = clamp(d.ix == null ? 50 : d.ix, -50, 150); o.iy = clamp(d.iy == null ? 50 : d.iy, -50, 150); }
    if (d.tag) o.tag = String(d.tag).slice(0, 40); if (d.mu.t) o.mu = { t: d.mu.t.slice(0, 40), a: (d.mu.a || '').slice(0, 40) };
    if (st.length) { o.st = {}; st.forEach((s, i) => { o.st[i] = { g: s.g, c: s.c, x: Math.round(s.x), y: Math.round(s.y), s: Math.round((s.s || 1) * 100) / 100, r: Math.round(s.r || 0) }; }); }
    try { await set(R('deco/' + S.me), o); cache.delete(S.me); toast('프로필을 꾸몄어요.'); L.close(); onSaved && onSaved(); } catch (e) { console.warn(e); toast('저장하지 못했어요.', 'err'); save.disabled = false; }
  } }, '저장');
  const reset = h('button', { type: 'button', class: 'btn', onclick: async () => { if (!(await confirmBox('꾸미기를 모두 지울까요?', '배경·스티커·액자·문구가 기본으로 돌아가요.', '지우기', true))) return; try { await remove(R('deco/' + S.me)); cache.delete(S.me); toast('초기화했어요.'); L.close(); onSaved && onSaved(); } catch (_) { toast('지우지 못했어요.', 'err'); } } }, '초기화');
  draw(); drawPanel();
  L = sheet('프로필 꾸미기', h('div', { class: 'stack dc-editor' }, holder, tabs, panel, file, h('div', { class: 'row-end' }, reset, save)), { wide: true });
}
