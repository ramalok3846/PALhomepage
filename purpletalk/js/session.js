// PAL PurpleTalk — 세션 상태 (내 정보 · 요금제 · 사용자 캐시 · 이벤트)
import { LIMITS } from './env.js';
import { R, RAW, TS, get, set, update, onValue, onDisconnect, billing, isMinor, watch } from './db.js';
import { norm } from './ui.js';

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
export const isOnline = (u) => !!(u && u.online === true && u.presence !== 'invisible');
export function presenceText(u) {
  if (!u) return '';
  if (u.presence === 'dnd') return '방해 금지';
  if (isOnline(u)) return u.presence === 'away' ? '자리 비움' : '온라인';
  return '오프라인';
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
export function startPresence() {
  if (presenceOn) return; presenceOn = true;
  onValue(RAW('.info/connected'), (snap) => {
    if (snap.val() !== true || !S.me) return;
    const o = R('users/' + S.me + '/online'), l = R('users/' + S.me + '/last');
    onDisconnect(o).set(false); onDisconnect(l).set(TS());
    set(o, true); set(l, TS());
  });
}

// ---------- 요금제 ----------
export async function loadPlan() {
  const b = await billing();
  if (b) {
    const live = b.plan && b.plan !== 'free' && (!b.planUntil || b.planUntil > Date.now());
    S.plan = live ? b.plan : 'free'; S.plus = !!live; S.credits = b.credits || 0; S.planUntil = b.planUntil || 0;
  } else { S.plan = 'free'; S.plus = false; }
  S.limits = S.plus ? LIMITS.plus : LIMITS.free;
  try { if (S.me) await update(R('users/' + S.me), { plus: S.plus }); } catch (_) {}
  emit('plan');
}
export async function loadMinor() { S.minor = await isMinor(S.me); }
export const siteWatch = (cb) => watch('site/pub', (v) => { S.site = v || {}; emit('site'); cb && cb(S.site); });
export const cachedUsers = () => Array.from(users.values());
