// PAL PurpleTalk — 공통 패널: 프로필 · 설정 · 요금제 · 사람/방 고르기 · 공유 · 신고 · 알림 목록
import { h, icon, avatar, sheet, dialog, confirmBox, alertBox, toast, shrinkImage, fmtAgo, num, norm, debounce } from './ui.js';
import { BASE, VERSION, LIMITS } from './env.js';
import { S, emit, userOf, nameOf, trackUser, saveProfile, presenceState, presenceText } from './session.js';
import { R, TS, query, orderByChild, startAt, endAt, limitToFirst, get, set, remove, newKey, plansList, purpleTalkPlans, logout, val } from './db.js';
import { D, postableRooms, dmRoom } from './store.js';

export const go = (hash) => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };
export const fld = (label, input, hint) => h('label', { class: 'fld' }, h('span', { text: label }), input, hint ? h('small', { class: 'muted', text: hint }) : null);
export const origin = () => location.origin + BASE;
export const copyText = async (t, ok = '복사했어요.') => { try { await navigator.clipboard.writeText(t); toast(ok); } catch (_) { window.prompt('복사해 주세요', t); } };
export async function shareLink({ title, text, url }) {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  copyText(url, '링크를 복사했어요. 원하는 곳에 붙여넣어 보내세요.');
}

// ---------- 테마 (PAL 공통: localStorage pal_theme) ----------
export function getThemeMode() { try { const m = localStorage.getItem('pal_theme'); return m === 'light' || m === 'dark' ? m : 'auto'; } catch (_) { return 'auto'; } }
export function applyTheme(mode) {
  try { if (mode === 'auto') localStorage.removeItem('pal_theme'); else localStorage.setItem('pal_theme', mode); } catch (_) {}
  const r = document.documentElement; if (mode === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', mode);
  const dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', dark ? '#14102a' : '#7C5CFC');
}
export function applyAccent() {
  const yellowOk = S.plus || Object.values(D.spaces).some((s) => s.me && s.me.star);
  document.documentElement.dataset.accent = (S.prof.accent === 'yellow' && yellowOk) ? 'yellow' : 'purple';
}
export const hasStar = () => S.plus || Object.values(D.spaces).some((s) => s.me && s.me.star);

// ---------- 사람 검색 · 고르기 ----------
export async function searchUsers(q) {
  const k = norm(q); if (k.length < 1) return [];
  const snap = await get(query(R('users'), orderByChild('nameKey'), startAt(k), endAt(k + ''), limitToFirst(20)));
  const out = []; snap.forEach((c) => { const v = c.val(); if (c.key !== S.me && !v.hidden && v.name) out.push(Object.assign({ uid: c.key }, v)); });
  out.forEach((u) => trackUser(u.uid)); return out;
}
/** 사람 고르기 → Promise<[uid]|null>.  o: { title, multi, exclude:[uid], ok } */
export function pickPeople(o = {}) {
  return new Promise((resolve) => {
    const picked = new Map(), ex = new Set(o.exclude || []); let done = false, L;
    const chips = h('div', { class: 'pick-chips' }), res = h('div', { class: 'pick-list' });
    const q = h('input', { type: 'search', class: 'inp', placeholder: '이름으로 찾기 (2글자 이상)', 'aria-label': '사람 찾기', autocomplete: 'off' });
    const okBtn = h('button', { type: 'button', class: 'btn pri', disabled: true, onclick: () => { done = true; L.close(); resolve(Array.from(picked.keys())); } }, o.ok || '선택 완료');
    const row = (u) => {
      const on = picked.has(u.uid);
      return h('button', { type: 'button', class: 'pick-row' + (on ? ' on' : ''), onclick: () => {
        if (!o.multi) { done = true; L.close(); resolve([u.uid]); return; }
        picked.has(u.uid) ? picked.delete(u.uid) : picked.set(u.uid, u); paint();
      } }, avatar(u, 36, { dot: presenceState(u) }), h('span', { class: 'grow' }, h('b', { text: u.name }), h('small', { class: 'muted', text: u.status || presenceText(u) })), o.multi ? h('span', { class: 'chk' }, on ? icon('check', 16) : null) : null);
    };
    let found = [];
    const base = () => { const seen = new Set(); const list = [];
      [...Object.keys(D.friends || {}), ...Object.keys(D.dms || {}), ...Object.values(D.members).flatMap((m) => Object.keys(m || {})), ...Object.values(D.groups).flatMap((g) => Object.keys(g.members || {}))].forEach((uid) => { if (uid !== S.me && !ex.has(uid) && !seen.has(uid)) { seen.add(uid); list.push(uid); } });
      return list.map((uid) => userOf(uid) || { uid, name: '…' }).filter((u) => u.name && !u.gone); };
    function paint() {
      chips.replaceChildren(...Array.from(picked.values()).map((u) => h('button', { type: 'button', class: 'chip', onclick: () => { picked.delete(u.uid); paint(); } }, u.name, ' ', icon('x', 12))));
      okBtn.disabled = !picked.size;
      const kw = norm(q.value); let list = kw ? found.filter((u) => !ex.has(u.uid)) : base();
      if (kw) { const local = base().filter((u) => norm(u.name).includes(kw)); const ids = new Set(local.map((u) => u.uid)); list = local.concat(list.filter((u) => !ids.has(u.uid))); }
      res.replaceChildren(...(list.length ? [!kw ? h('div', { class: 'lbl', text: '친구 · 함께하는 사람' }) : null, ...list.map(row)] : [h('div', { class: 'empty-s', text: kw ? '검색 결과가 없어요' : '이름으로 사람을 찾아 보세요' })]));
    }
    q.addEventListener('input', debounce(async () => { const k = norm(q.value); found = k.length >= 1 ? await searchUsers(q.value).catch(() => []) : []; paint(); }, 250));
    L = sheet(o.title || '사람 고르기', h('div', { class: 'stack' }, q, o.multi ? chips : null, res, o.multi ? okBtn : null), { onClose: () => { if (!done) resolve(null); } });
    paint(); setTimeout(() => q.focus(), 50);
  });
}
/** 보낼 방 고르기 (전달) → Promise<room|null> */
export function pickRoom(exclude) {
  return new Promise((resolve) => {
    let done = false, L; const all = postableRooms().filter((x) => !exclude || x.room.key !== exclude.key);
    const q = h('input', { type: 'search', class: 'inp', placeholder: '방 이름 검색', 'aria-label': '방 검색' }), res = h('div', { class: 'pick-list' });
    const paint = () => { const k = norm(q.value); const list = all.filter((x) => !k || norm(x.label).includes(k));
      res.replaceChildren(...(list.length ? list.map((x) => h('button', { type: 'button', class: 'pick-row', onclick: () => { done = true; L.close(); resolve(x.room); } }, h('span', { class: 'kind', text: x.kind }), h('b', { class: 'grow', text: x.label }))) : [h('div', { class: 'empty-s', text: '보낼 수 있는 방이 없어요' })])); };
    q.addEventListener('input', paint); L = sheet('어디로 보낼까요?', h('div', { class: 'stack' }, q, res), { onClose: () => { if (!done) resolve(null); } }); paint();
  });
}

// ---------- 프로필 카드 / 편집 ----------
import { loadDeco, decoStage, decoEditor } from './deco.js';
export function profileCard(uid) {
  if (uid === S.me) return editProfile();
  trackUser(uid); const u = userOf(uid) || { name: '…' };
  const fav = !!(D.friends && D.friends[uid]), blocked = !!S.blocks[uid];
  let L; const act = (name, label, fn, cls = '') => h('button', { type: 'button', class: 'pc-act ' + cls, onclick: () => { fn(); } }, icon(name, 20), h('span', { text: label }));
  const top = h('div', { class: 'pc-top' }, avatar(u, 96, { dot: presenceState(u), star: u.plus }), h('h3', { text: u.name }),
    u.status ? h('p', { class: 'pc-status', text: u.status }) : null, u.bio ? h('p', { class: 'muted', text: u.bio }) : null,
    h('small', { class: 'muted', text: presenceText(u) }));
  loadDeco(uid).then((d) => { if (d) top.replaceChildren(decoStage(userOf(uid) || u, d), u.bio ? h('p', { class: 'muted', text: u.bio }) : null); });
  const body = h('div', { class: 'pcard' }, top,
    h('div', { class: 'pc-acts' },
      act('chat', '메시지', () => { L.close(); go('#/dm/' + uid); }),
      act('phone', '음성 통화', async () => { L.close(); go('#/dm/' + uid); const { Calls } = await import('./calls.js'); Calls.start(dmRoom(uid).callTarget(), 'voice'); }),
      act('video', '영상 통화', async () => { L.close(); go('#/dm/' + uid); const { Calls } = await import('./calls.js'); Calls.start(dmRoom(uid).callTarget(), 'video'); }),
      act('star', fav ? '친구 해제' : '친구 추가', async () => { try { fav ? await remove(R('friends/' + S.me + '/' + uid)) : await set(R('friends/' + S.me + '/' + uid), true); toast(fav ? '친구에서 뺐어요.' : '친구로 추가했어요.'); } catch (_) { toast('처리하지 못했어요.', 'err'); } L.close(); })),
    h('div', { class: 'pc-more' },
      h('button', { type: 'button', class: 'btn sm', onclick: () => { L.close(); toggleBlock(uid); } }, icon('ban', 14), blocked ? ' 차단 해제' : ' 차단'),
      h('button', { type: 'button', class: 'btn sm', onclick: () => { L.close(); reportUser(uid); } }, icon('flag', 14), ' 신고')));
  L = sheet('프로필', body);
}
export async function toggleBlock(uid) {
  const on = !!S.blocks[uid];
  if (!on && !(await confirmBox(nameOf(uid) + '님을 차단할까요?', '메시지·전화를 받지 않고, 상대의 글이 숨겨져요. 언제든 풀 수 있어요.', '차단', true))) return;
  try { on ? await remove(R('blocks/' + S.me + '/' + uid)) : await set(R('blocks/' + S.me + '/' + uid), true); toast(on ? '차단을 풀었어요.' : '차단했어요.'); } catch (_) { toast('처리하지 못했어요.', 'err'); }
}
export function editProfile() {
  const p = S.prof; let photo = p.photo || '', L;
  const prev = h('div', { class: 'ep-av' }), paintAv = () => prev.replaceChildren(avatar({ name: nameIn.value || p.name, photo, uid: S.me }, 96));
  const nameIn = h('input', { class: 'inp', maxlength: 30, value: p.name || '', oninput: paintAv, 'aria-label': '이름' });
  const status = h('input', { class: 'inp', maxlength: 40, value: p.status || '', placeholder: '예: 공부 중', 'aria-label': '상태 메시지' });
  const bio = h('textarea', { class: 'inp', maxlength: 120, rows: 2, placeholder: '나를 소개해 보세요', 'aria-label': '소개' }); bio.value = p.bio || '';
  const pres = h('select', { class: 'inp', 'aria-label': '접속 상태' }, [['auto', '자동 (온라인으로 표시)'], ['away', '자리 비움'], ['dnd', '방해 금지 (알림·전화 끄기)'], ['invisible', '오프라인으로 표시']].map(([v, t]) => h('option', { value: v, text: t, selected: (p.presence || 'auto') === v })));
  const hidden = h('input', { type: 'checkbox', checked: !!p.hidden }); 
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { let d = await shrinkImage(f, 256, 0.85, true); for (let q = 0.7; d.length > 55000 && q > 0.3; q -= 0.1) d = await shrinkImage(f, 200, q, true); photo = d; paintAv(); } catch (_) { toast('사진을 불러오지 못했어요.', 'err'); } } });
  const palPhoto = (window.PalSSO && window.PalSSO.user() && window.PalSSO.user().photoURL) || '';
  const save = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
    if (!nameIn.value.trim()) { toast('이름을 입력해 주세요.', 'err'); return; }
    save.disabled = true;
    try { await saveProfile({ name: nameIn.value, status: status.value.trim(), bio: bio.value.trim(), presence: pres.value, hidden: hidden.checked, photo }); toast('프로필을 저장했어요.'); L.close(); } catch (e) { console.warn(e); toast('저장하지 못했어요.', 'err'); save.disabled = false; }
  } }, '저장');
  paintAv();
  L = sheet('프로필 편집', h('div', { class: 'stack' },
    h('div', { class: 'ep-top' }, prev, h('div', { class: 'ep-btns' }, h('button', { type: 'button', class: 'btn sm', onclick: () => file.click() }, icon('camera', 14), ' 사진 바꾸기'), h('button', { type: 'button', class: 'btn sm', onclick: () => { photo = palPhoto || ''; paintAv(); } }, 'PAL 계정 사진 쓰기'), h('button', { type: 'button', class: 'btn sm', onclick: () => { photo = ''; paintAv(); } }, '사진 지우기'), file)),
    fld('이름', nameIn, '친구들에게 보이는 이름이에요. (PAL 계정 이름은 내 계정에서 바꿔요)'), fld('상태 메시지', status), fld('소개', bio), fld('접속 상태', pres),
    h('label', { class: 'check' }, hidden, h('span', { text: '이름 검색에서 나를 숨기기 (초대 링크·공간·그룹에서는 보여요)' })),
    h('div', { class: 'row-end' }, h('button', { type: 'button', class: 'btn', onclick: () => decoEditor() }, icon('palette', 14), ' 프로필 꾸미기'), h('a', { class: 'btn', href: '/account' }, '내 계정 열기'), save)));
}

// ---------- 신고 ----------
export async function reportMsg(room, m) {
  const reasons = ['욕설·괴롭힘', '스팸·도배', '부적절한 내용', '개인정보 노출', '기타']; const sel = h('select', { class: 'inp', 'aria-label': '신고 사유' }, reasons.map((r) => h('option', { value: r, text: r })));
  const memo = h('textarea', { class: 'inp', rows: 3, maxlength: 250, placeholder: '자세한 내용을 적어 주세요 (선택)' });
  if (!(await dialog({ title: '메시지 신고', text: '신고한 메시지 내용은 관리자에게 전달돼요. 1:1 대화는 신고한 내용만 전달돼요.', body: h('div', { class: 'stack' }, sel, memo), ok: '신고하기' }))) return;
  try {
    await set(R('reports/' + newKey('reports')), { by: S.me, byName: S.prof.name, kind: room.type === 'dm' ? 'dm' : room.type === 'open' ? 'open' : 'channel', ref: room.path, mid: m.id, u: m.u, n: m.n, text: (m.t || (m.img ? '[사진]' : m.file ? '[파일] ' + m.file.name : '')).slice(0, 600), why: (sel.value + (memo.value ? ' — ' + memo.value : '')).slice(0, 300), ts: TS(), st: 'new' });
    toast('신고했어요. 확인 후 조치할게요.');
  } catch (_) { toast('신고하지 못했어요.', 'err'); }
}
export async function reportUser(uid) {
  const memo = h('textarea', { class: 'inp', rows: 3, maxlength: 250, placeholder: '신고 이유를 적어 주세요' });
  if (!(await dialog({ title: nameOf(uid) + '님 신고', body: memo, ok: '신고하기', validate: () => (memo.value.trim().length < 3 ? '이유를 적어 주세요.' : '') }))) return;
  try { await set(R('reports/' + newKey('reports')), { by: S.me, byName: S.prof.name, kind: 'user', ref: 'users/' + uid, u: uid, n: nameOf(uid), why: memo.value.trim().slice(0, 300), ts: TS(), st: 'new' }); toast('신고했어요.'); } catch (_) { toast('신고하지 못했어요.', 'err'); }
}
export const reportRoom = (room) => reportMsg(room, { id: '', u: '', n: room.titleText || '', t: '[대화방 전체 신고] ' + (typeof room.title === 'function' ? room.title() : room.title) });

// ---------- 알림 목록 ----------
export function notifPanel(list, onClear) {
  let L; const body = list.length ? h('div', { class: 'notif-list' }, list.map((n) => h('button', { type: 'button', class: 'notif-i' + (n.read ? '' : ' new'), onclick: () => { L.close(); n.nav && go(n.nav); } }, h('b', { text: n.title }), h('span', { text: n.body }), h('small', { class: 'muted', text: fmtAgo(n.ts) })))) : h('div', { class: 'empty-s', text: '새 알림이 없어요' });
  L = sheet('알림', h('div', { class: 'stack' }, body, list.length ? h('button', { type: 'button', class: 'btn sm', onclick: () => { onClear(); L.close(); } }, '모두 지우기') : null));
}

// ---------- 설정 화면 (메인 영역) ----------
let installEvt = null; window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; emit('installable'); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('앱이 설치됐어요! 홈 화면에서 열어 보세요.'); emit('installable'); });
export const canInstall = () => !!installEvt;
export async function installApp() {
  if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (_) {} installEvt = null; emit('installable'); return; }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  alertBox('앱으로 설치하기', ios ? 'Safari 아래쪽 공유 버튼(□↑)을 누르고 「홈 화면에 추가」를 선택하세요.' : '브라우저 주소창 오른쪽의 설치 아이콘(⊕) 또는 메뉴의 「앱 설치」를 눌러 주세요. 이미 설치했다면 홈 화면에서 열 수 있어요.');
}
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function prefs() { try { return JSON.parse(localStorage.getItem('pt_prefs') || '{}'); } catch (_) { return {}; } }
export function setPref(k, v) { const p = prefs(); p[k] = v; try { localStorage.setItem('pt_prefs', JSON.stringify(p)); } catch (_) {} S.sound = p.sound !== false; }

export function settingsView() {
  const root = h('div', { class: 'settings' });
  const sec = (title, ...kids) => h('section', { class: 'card' }, h('h2', { text: title }), ...kids);
  const row = (label, sub, ctl) => h('div', { class: 'srow' }, h('div', null, h('b', { text: label }), sub ? h('small', { class: 'muted', text: sub }) : null), ctl);
  const sw = (checked, fn) => h('input', { type: 'checkbox', class: 'switch', checked, onchange: (e) => fn(e.target.checked) });
  const pr = prefs();
  const draw = () => {
    const p = S.prof;
    const themeSel = h('div', { class: 'seg' }, [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']].map(([v, t]) => h('button', { type: 'button', class: getThemeMode() === v ? 'on' : '', onclick: () => { applyTheme(v); draw(); } }, t)));
    const accSel = h('div', { class: 'seg' }, [['purple', '보라'], ['yellow', '노랑']].map(([v, t]) => h('button', { type: 'button', class: (p.accent || 'purple') === v ? 'on' : '', onclick: async () => { if (v === 'yellow' && !hasStar()) { toast('노랑 테마는 유료 요금제 또는 공간 멤버십 회원이 쓸 수 있어요.', 'err'); return; } await saveProfile({ accent: v }); applyAccent(); draw(); } }, t)));
    const notifState = 'Notification' in window ? Notification.permission : 'unsupported';
    root.replaceChildren(
      h('div', { class: 'set-head' }, h('div', { class: 'set-me' }, avatar(p, 64, { star: S.plus }), h('div', null, h('h1', { text: p.name }), h('small', { class: 'muted', text: p.status || presenceText(p) }))), h('button', { type: 'button', class: 'btn pri', onclick: editProfile }, icon('edit', 16), ' 프로필 편집')),
      sec('알림', row('알림 소리', '새 메시지가 오면 소리를 내요', sw(pr.sound !== false, (v) => setPref('sound', v))),
        row('바탕화면 알림', notifState === 'granted' ? '켜져 있어요 (창이 가려져 있을 때 알려 줘요)' : notifState === 'denied' ? '브라우저에서 막혀 있어요. 주소창 자물쇠에서 허용해 주세요' : notifState === 'unsupported' ? '이 브라우저는 지원하지 않아요' : '창이 가려져 있을 때도 알려 줘요',
          notifState === 'default' ? h('button', { type: 'button', class: 'btn sm', onclick: async () => { await Notification.requestPermission(); draw(); } }, '켜기') : h('span', { class: 'pill', text: notifState === 'granted' ? '켜짐' : '꺼짐' })),
        row('방해 금지', '알림음과 걸려 오는 전화를 끄고 자리를 비워요', sw(p.presence === 'dnd', async (v) => { await saveProfile({ presence: v ? 'dnd' : 'auto' }); draw(); })),
        row('읽음 표시', '내가 읽었는지 상대에게 보이고, 상대가 읽었는지도 볼 수 있어요. 끄면 서로 안 보여요 (오픈채팅은 원래 없어요)', sw(p.rcpt !== false, async (v) => { await saveProfile({ rcpt: v }); draw(); }))),
      noinviteCard(),
      sec('화면', row('테마', 'PAL 모든 서비스에 같이 적용돼요', themeSel), row('포인트 색', S.plus ? '유료 요금제 회원은 노랑 테마를 쓸 수 있어요' : '유료 요금제 · 멤버십 회원은 노랑을 고를 수 있어요', accSel)),
      planCard(), 
      sec('앱 설치', h('p', { class: 'muted', text: '홈 화면·바탕화면에 앱처럼 설치하면 더 빠르게 열리고, 오프라인에서도 화면이 열려요.' }), isStandalone() ? h('span', { class: 'pill', text: '설치된 앱으로 실행 중' }) : h('button', { type: 'button', class: 'btn pri', onclick: installApp }, icon('install', 16), canInstall() ? ' 앱 설치하기' : ' 설치 방법 보기')),
      sec('계정 · 정보', h('div', { class: 'links' }, h('a', { class: 'btn', href: '/account' }, 'PAL 내 계정'), h('a', { class: 'btn', href: '/billing' }, '요금제 · 크레딧'), h('a', { class: 'btn', href: '/support' }, '고객지원'), h('a', { class: 'btn', href: '/terms' }, '이용약관'), h('a', { class: 'btn', href: '/privacy' }, '개인정보처리방침')),
        h('p', { class: 'muted small', text: 'PAL PurpleTalk v' + VERSION + ' · 로그인은 PAL 통합 계정(SSO)을 써요.' }),
        h('button', { type: 'button', class: 'btn danger', onclick: async () => { if (await confirmBox('로그아웃할까요?', '이 기기에서 PAL 전체가 로그아웃돼요.', '로그아웃')) { await logout(); location.href = BASE; } } }, icon('logout', 16), ' 로그아웃')));
  };
  function noinviteCard() {
    const box = sec('초대 차단', h('p', { class: 'muted small', text: '그룹을 나갈 때 「다시 초대받지 않기」를 고른 그룹이에요. 해제하면 다시 초대받을 수 있어요.' }), h('div', { class: 'stack' }, h('small', { class: 'muted', text: '불러오는 중…' })));
    const list = box.querySelector('.stack');
    val('noinvite/' + S.me).then((v) => { const ids = Object.keys(v || {}); list.replaceChildren(...(ids.length ? ids.map((gid) => h('div', { class: 'srow' }, h('b', { text: v[gid].n || '그룹' }), h('button', { type: 'button', class: 'btn sm', onclick: (e) => { remove(R('noinvite/' + S.me + '/' + gid)).then(() => { e.currentTarget.closest('.srow').remove(); toast('초대 차단을 해제했어요.'); }).catch(() => toast('해제하지 못했어요.', 'err')); } }, '해제'))) : [h('small', { class: 'muted', text: '초대를 차단한 그룹이 없어요' })])); }).catch(() => list.replaceChildren(h('small', { class: 'muted', text: '불러오지 못했어요' })));
    return box;
  }
  function planCard() {
    const note = S.grant ? h('p', { class: 'muted small', text: '관리자가 부여한 멤버십이에요' + (S.grant.until ? ' (' + new Date(S.grant.until).toLocaleDateString('ko-KR') + '까지)' : '') + (S.grant.note ? ' · ' + S.grant.note : '') }) : (S.planUnrecognized ? h('p', { class: 'muted small', text: '지금 쓰는 PAL 요금제에는 PurpleTalk 혜택이 포함돼 있지 않아요. 아래 요금제에 가입하면 한도가 늘어요.' }) : null);
    const list = h('div', { class: 'stack' });
    const box = sec('요금제 · 멤버십', h('div', { class: 'planbox' }, h('div', { class: 'plan-now' }, h('small', { class: 'muted', text: '내 PurpleTalk 요금제' }), h('b', { class: 'big', text: S.plus ? (S.planName || S.plan) : '무료' }), S.planUntil ? h('small', { class: 'muted', text: new Date(S.planUntil).toLocaleDateString('ko-KR') + '까지' }) : null), h('div', { class: 'plan-now' }, h('small', { class: 'muted', text: '보유 크레딧' }), h('b', { class: 'big', text: num(S.credits) }))), note,
      perkTable(), list, h('div', { class: 'links' }, h('a', { class: 'btn pri', href: '/billing' }, icon('coin', 16), ' 요금제 보기·변경'), h('a', { class: 'btn', href: '/billing#coupon' }, '쿠폰 등록')));
    plansList().then((pl) => { const ids = purpleTalkPlans(pl); list.replaceChildren(...(ids.length ? [h('b', { text: 'PurpleTalk 혜택이 포함된 요금제' }), ...ids.map((k) => h('div', { class: 'srow' }, h('div', null, h('b', { text: pl[k].name || k }), h('small', { class: 'muted', text: (pl[k].perks || []).filter((l) => /purpletalk/i.test(l) && l.includes('혜택')).join(' · ') })), h('b', { text: pl[k].price ? num(pl[k].price) + '원' : '무료' })))] : [h('small', { class: 'muted', text: '지금 판매 중인 PurpleTalk 포함 요금제가 없어요.' })])); }).catch(() => {});
    return box;
  }
  const un = [() => {}];
  draw(); return { el: root, redraw: draw };
}
export function perkTable() {
  const F = LIMITS.free, P = LIMITS.plus; const r = (a, b, c) => h('tr', null, h('th', { text: a }), h('td', { text: b }), h('td', { class: 'plus', text: c }));
  return h('table', { class: 'perks' }, h('thead', null, h('tr', null, h('th'), h('th', { text: '무료' }), h('th', { class: 'plus', text: '유료 요금제' }))),
    h('tbody', null, r('내가 만드는 팀 공간', F.spaces + '개', P.spaces + '개'), r('그룹채팅', F.groups + '개', P.groups + '개'), r('내가 여는 오픈채팅', F.open + '개', P.open + '개'),
      r('보내는 파일 크기', F.fileKB + 'KB', P.fileKB + 'KB'), r('사진 해상도', F.imgPx + 'px', P.imgPx + 'px'), r('음성 통화 인원', F.callVoice + '명', P.callVoice + '명'), r('영상 통화 인원', F.callVideo + '명', P.callVideo + '명'), r('노랑 테마 · 별 배지', '—', '제공')));
}
