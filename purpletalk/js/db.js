// PAL PurpleTalk — Firebase Realtime Database 얇은 래퍼 (PAL 통합 DB 의 pt/ 아래만 써요)
import { app } from '/js/firebase-init.js?v=20261104d';
import { getDatabase, ref, get, set, update, push, remove, onValue, onChildAdded, onChildChanged, onChildRemoved, query, orderByChild, limitToLast, limitToFirst, startAt, endAt, equalTo, serverTimestamp, onDisconnect, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

export const db = getDatabase(app);
export const R = (p) => ref(db, 'pt/' + p);
export const RAW = (p) => ref(db, p);
export const TS = () => serverTimestamp();
export { get, set, update, push, remove, onValue, onChildAdded, onChildChanged, onChildRemoved, query, orderByChild, limitToLast, limitToFirst, startAt, endAt, equalTo, onDisconnect, runTransaction };

export const val = async (p) => (await get(R(p))).val();
export const put = (p, v) => set(R(p), v);
export const patch = (p, v) => update(R(p), v);
export const del = (p) => remove(R(p));
export const newKey = (p) => push(R(p)).key;

/** 값 구독 → 해제 함수. 권한이 없거나 오류면 cb(null, error) */
export function watch(p, cb) {
  return onValue(R(p), (s) => cb(s.val(), null), (e) => cb(null, e));
}
/** 자식 추가·변경·삭제 구독(메시지 목록용). q: 쿼리 */
export function watchChildren(q, on) {
  const offs = [
    onChildAdded(q, (s) => on('add', s.key, s.val())),
    onChildChanged(q, (s) => on('change', s.key, s.val())),
    onChildRemoved(q, (s) => on('remove', s.key, s.val()))
  ];
  return () => offs.forEach((f) => { try { f(); } catch (_) {} });
}

// 서버 시계와의 차이 (기기 시계가 틀려도 예약·통화 시간이 맞게)
let skew = 0;
onValue(ref(db, '.info/serverTimeOffset'), (s) => { skew = s.val() || 0; });
export const now = () => Date.now() + skew;

// ---------- 로그인(SSO) ----------
export function authReady() {
  return new Promise((res) => {
    if (window.palAuth) return res(window.palAuth);
    window.addEventListener('pal-firebase-ready', () => res(window.palAuth), { once: true });
    setTimeout(() => res(window.palAuth || null), 8000);
  });
}
export async function currentUser() {
  const P = await authReady(); if (!P) return null;
  return new Promise((res) => {
    let done = false; const fin = (u) => { if (!done) { done = true; res(u); } };
    P.onAuthStateChanged((u) => fin(u));
    setTimeout(() => fin(P.currentUser()), 4500);
  });
}
export function onAuth(cb) { authReady().then((P) => P && P.onAuthStateChanged(cb)); }
export const token = async (force) => { const P = await authReady(); return P.getIdToken(!!force); };
export function login(redirect) {
  if (window.PalSSO) return window.PalSSO.login({ popup: true, service: 'purpletalk', redirect: redirect || location.href });
  location.href = '/login?redirect=' + encodeURIComponent(redirect || location.href);
  return Promise.resolve(null);
}
export async function logout() { try { if (window.PalSSO) await window.PalSSO.logout({ page: true, redirect: location.origin + '/purpletalk/', service: 'purpletalk' }); else await window.palAuth.signOut(); } catch (_) {} }

// ---------- 요금제 · 크레딧 (PAL 통합 요금) ----------
export async function billing() {
  try {
    const t = await token();
    const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ action: 'me' }) });
    const j = await r.json().catch(() => null);
    if (r.ok && j && j.ok) return j.billing || null;
  } catch (_) {}
  return null;
}
/** REST 주소 (앱이 연결한 DB 를 그대로 따라요: 운영 · 에뮬레이터) */
export function restUrl(path, params = '') {
  const [base, q] = String(app.options.databaseURL).split('?');
  return base.replace(/\/$/, '') + '/' + path + '.json?' + [q, params].filter(Boolean).join('&');
}
export async function plansList() {
  try { const r = await fetch(restUrl('plans'), { cache: 'no-store' }); const j = await r.json(); return j && !j.error ? j : {}; } catch (_) { return {}; }
}
export async function isMinor(uid) { try { return (await get(RAW('minors/' + uid))).exists(); } catch (_) { return false; } }
export async function isPalAdmin(uid) { try { return (await get(RAW('admins/' + uid))).val() === true; } catch (_) { return false; } }
export { isPurpleTalkPlan, purpleTalkPlans } from './plan.js';
export const sitePub = async () => (await val('site/pub').catch(() => null)) || {};

/** 경로 아래 키 목록만 가져오기(REST shallow). 실패하면 null */
export async function shallowKeys(path) {
  try { const t = await token(); const r = await fetch(restUrl('pt/' + path, 'shallow=true&auth=' + encodeURIComponent(t))); const j = await r.json(); return j && !j.error ? Object.keys(j) : (j && j.error ? null : []); } catch (_) { return null; }
}
