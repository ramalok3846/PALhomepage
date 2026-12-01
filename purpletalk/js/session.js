// PAL PurpleTalk — 세션 상태 (내 정보 · 요금제 · 사용자 캐시 · 이벤트)
import { LIMITS } from './env.js';
import { R, RAW, TS, get, set, update, onValue, onDisconnect, billing, isMinor, watch, val, plansList, isPurpleTalkPlan, now } from './db.js';
import { norm, fmtAgo } from './ui.js';

export const S = { user: null, me: null, prof: {}, plan: 'free', plus: false, limits: LIMITS.free, credits: 0, planName: '무료', minor: false, site: {}, blocks: {}, friends: {} };

// ---------- 간단한 이벤트 ----------
const subs = {};
export const on = (ev, fn) => { (subs[ev] = subs[ev] || new Set()).add(fn); return () => subs[ev].delete(fn); };
export const emit = (ev, a, b) => { (subs[ev] || []).forEach((f) => { try { f(a, b); } catch (e) { console.error(e); } }); };

// ---------- 사용자 캐시 ----------
const users = new Map(), unsubs = new Map(); let tick = 0;
export function userOf(uid) { return users.get(uid) || null; }
export function trackUser(uid) {
  if (!uid || unsubs.has(uid) || unsubs.size > 300) return;
  unsubs.set(uid, onValue(R('users/' + uid), (s) => {
    users.set(uid, s.exists() ? Object.assign({ uid }, s.val()) : { uid, name: '알 수 없음', gone: true });
    clearTimeout(tick); tick = setTimeout(() => emit('users'), 120);
  }, () => {}));
}
export function trackUsers(list) { (list || []).forEach(trackUser); }
export const nameOf = (uid) => (uid === S.me ? (S.prof.name || '나') : (users.get(uid) && users.get(uid).name) || '…');
const FRESH = 150000, GHOST = 30 * 60000; // 2분 30초 동안 신호가 없으면 자리 비움, 30분이면 오프라인으로 봐요
/** 'on' 온라인 · 'away' 자리 비움 · 'dnd' 방해 금지 · 'off' 오프라인 */
export function presenceState(u) {
  if (!u || u.gone || u.online !== true || u.presence === 'invisible') return 'off';
  const age = u.last ? now() - u.last : 0; if (age > GHOST) return 'off';
  if (u.presence === 'dnd') return 'dnd';
  return (u.presence === 'away' || age > FRESH) ? 'away' : 'on';
}
export const isOnline = (u) => presenceState(u) !== 'off';
export function presenceText(u) {
  if (!u) return '';
  const st = presenceState(u);
  if (st === 'dnd') return '방해 금지'; if (st === 'away') return '자리 비움'; if (st === 'on') return '온라인';
  if (u.presence === 'invisible' || !u.last) return '오프라인';
  return '오프라인 · ' + fmtAgo(u.last) + ' 접속';
}

// ---------- 프로필 ----------
export function palName(user) { return (user.displayName || (user.email || '').split('@')[0] || '회원').slice(0, 30); }
export async function ensureProfile(user) {
  const uid = user.uid, snap = await get(R('users/' + uid)); const cur = snap.val();
  const palPhoto = (user.photoURL || '').slice(0, 580);
  if (!cur) {
    const p = { name: palName(user), nameKey: norm(palName(user)), photo: palPhoto, presence: 'auto', accent: 'purple', ts: TS(), last: TS() };
    await set(R('users/' + uid), p);
    return Object.assign({}, p, { ts: Date.now() });
  }
  const up = {};
  if (!cur.photo || (!String(cur.photo).startsWith('data:') && cur.photo !== palPhoto && palPhoto)) up.photo = palPhoto;
  if (Object.keys(up).length) await update(R('users/' + uid), up);
  return Object.assign({}, cur, up);
}
export async function saveProfile(p) {
  const up = {};
  if (p.name != null) { up.name = p.name.trim().slice(0, 30) || S.prof.name; up.nameKey = norm(up.name); }
  for (const k of ['bio', 'status', 'photo', 'presence', 'accent', 'hidden', 'rcpt']) if (p[k] !== undefined) up[k] = p[k];
  await update(R('users/' + S.me), up);
  Object.assign(S.prof, up); emit('prof');
}
let presenceOn = false;
/** 접속 표시: 연결되면 온라인, 화면이 보이는 동안 45초마다 신호를 보내요. 숨겨지면 신호가 끊겨 곧 「자리 비움」, 끊기면 서버가 오프라인으로 바꿔요 */
export function startPresence() {
  if (presenceOn) return; presenceOn = true;
  const o = () => R('users/' + S.me + '/online'), l = () => R('users/' + S.me + '/last');
  const beat = () => { if (!S.me || document.visibilityState === 'hidden') return; set(o(), true).catch(() => {}); set(l(), TS()).catch(() => {}); };
  onValue(RAW('.info/connected'), (snap) => {
    if (snap.val() !== true || !S.me) return;
    onDisconnect(o()).set(false); onDisconnect(l()).set(TS()); set(o(), true); set(l(), TS());
  });
  setInterval(beat, 45000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') beat(); });
  window.addEventListener('online', beat); window.addEventListener('focus', beat);
  window.addEventListener('pagehide', () => { try { set(o(), false); } catch (_) {} });
  setInterval(() => emit('users'), 60000); // 「n분 전 접속」 · 자리 비움 표시 갱신
}

// ---------- 요금제 ----------
/** 요금제 · 멤버십 확인: ① PAL 요금제 중 「PurpleTalk」+「혜택」 문구가 있는 요금제 ② 관리자가 직접 부여한 멤버십 */
export async function loadPlan() {
  const [b, pl, g] = await Promise.all([billing(), plansList(), val('grants/' + S.me).catch(() => null)]);
  S.plan = 'free'; S.planName = '무료'; S.plus = false; S.credits = (b && b.credits) || 0; S.planUntil = 0; S.grant = null; S.planUnrecognized = false;
  const live = b && b.plan && b.plan !== 'free' && (!b.planUntil || b.planUntil > Date.now());
  if (live) { if (isPurpleTalkPlan(pl[b.plan])) { S.plan = b.plan; S.planName = (pl[b.plan] && pl[b.plan].name) || b.plan; S.plus = true; S.planUntil = b.planUntil || 0; } else S.planUnrecognized = true; }
  if (g && (!g.until || g.until > Date.now())) { S.grant = g; if (!S.plus) { S.plus = true; S.plan = 'grant'; S.planName = '관리자 부여 멤버십'; S.planUntil = g.until || 0; } }
  S.limits = S.plus ? LIMITS.plus : LIMITS.free;
  try { if (S.me) await update(R('users/' + S.me), { plus: S.plus }); } catch (_) {}
  emit('plan');
}
export async function loadMinor() { S.minor = await isMinor(S.me); }
export const siteWatch = (cb) => watch('site/pub', (v) => { S.site = v || {}; emit('site'); cb && cb(S.site); });
export const cachedUsers = () => Array.from(users.values());
