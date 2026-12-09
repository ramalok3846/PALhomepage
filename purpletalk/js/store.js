// PAL PurpleTalk — 앱 데이터 저장소 (내 공간 · 채널 · 그룹채팅 · 오픈채팅 · 1:1 · 읽음) + 방 descriptor
import { S, emit, trackUser, trackUsers, userOf, nameOf, presenceText, presenceState } from './session.js';
import { R, TS, watch, del, set, get, remove, now, shallowKeys } from './db.js';
import { h, avatar, roomIcon, icon } from './ui.js';
import { dmPair, postMessage, isUnread } from './rooms.js';
import { has, can, isManager } from './perms.js';

export const D = { spaces: {}, groups: {}, open: {}, dms: {}, reads: {}, rk: {}, hid: {}, members: {}, openCount: {}, mute: {}, ready: false, friends: {} };
const subs = { rk: null, hid: null, mine: null, g: null, o: null, dms: null, reads: null, friends: null, blocks: null, per: new Map() };
const seen = {}; let startedAt = 0;
let notifyFn = null; export const setNotifier = (f) => { notifyFn = f; };

function sub(key, off) { const old = subs.per.get(key); if (old) old(); if (off) subs.per.set(key, off); else subs.per.delete(key); }
const denied = (e) => !!e && /permission/i.test(String(e.code || e.message || ''));
const bump = (() => { let t = 0; return () => { clearTimeout(t); t = setTimeout(() => emit('data'), 60); }; })();

function fireLast(key, last, nav, title, kind) {
  if (!last || !last.ts) return;
  const prev = seen[key]; seen[key] = last.ts;
  if (prev === undefined && last.ts < startedAt - 2000) return; // 앱을 열기 전에 온 글은 알림 없이 목록에만
  if (prev !== undefined && last.ts <= prev) return;
  if (last.u === S.me) return;
  notifyFn && notifyFn({ key, last, nav, title, kind });
}

export function start() {
  startedAt = Date.now(); const me = S.me;
  subs.mine = watch('mine/' + me, (v) => {
    const want = new Set(Object.keys(v || {}));
    for (const sid of Object.keys(D.spaces)) if (!want.has(sid)) { delete D.spaces[sid]; sub('s:' + sid); sub('c:' + sid); sub('m:' + sid); }
    for (const sid of want) if (!subs.per.has('s:' + sid)) watchSpace(sid);
    bump();
  });
  subs.g = watch('mineG/' + me, (v) => {
    const want = new Set(Object.keys(v || {}));
    for (const gid of Object.keys(D.groups)) if (!want.has(gid)) { delete D.groups[gid]; sub('g:' + gid); sub('gm:' + gid); }
    for (const gid of want) if (!subs.per.has('g:' + gid)) watchGroup(gid);
    bump();
  });
  subs.o = watch('mineOpen/' + me, (v) => {
    const want = new Set(Object.keys(v || {}));
    for (const oid of Object.keys(D.open)) if (!want.has(oid)) { delete D.open[oid]; sub('o:' + oid); }
    for (const oid of want) if (!subs.per.has('o:' + oid)) watchOpen(oid);
    bump();
  });
  subs.dms = watch('dms/' + me, (v) => {
    D.dms = v || {}; trackUsers(Object.keys(D.dms));
    for (const [uid, last] of Object.entries(D.dms)) fireLast('d~' + uid, last, '#/dm/' + uid, nameOf(uid), 'dm');
    bump(); D.ready = true;
  });
  subs.rk = watch('readkeys/' + me, (v) => { D.rk = v || {}; bump(); });
  subs.hid = watch('hid/' + me, (v) => { D.hid = v || {}; emit('hid'); });
  subs.reads = watch('reads/' + me, (v) => { D.reads = v || {}; bump(); });
  subs.friends = watch('friends/' + me, (v) => { D.friends = v || {}; S.friends = D.friends; trackUsers(Object.keys(D.friends)); bump(); });
  subs.blocks = watch('blocks/' + me, (v) => { S.blocks = v || {}; emit('blocks'); bump(); });
}
export function stop() { Object.values(subs).forEach((o) => { if (typeof o === 'function') o(); }); subs.per.forEach((f) => f()); subs.per.clear(); }

function watchSpace(sid) {
  const offs = [];
  offs.push(watch('spaces/' + sid, (v, err) => {
    if (!v) { if (!err || denied(err)) remove(R('mine/' + S.me + '/' + sid)).catch(() => {}); delete D.spaces[sid]; bump(); return; }
    D.spaces[sid] = Object.assign(D.spaces[sid] || { channels: {}, me: null }, v, { sid }); bump();
  }));
  offs.push(watch('channels/' + sid, (v) => {
    const sp = D.spaces[sid] || (D.spaces[sid] = { sid, channels: {}, me: null }); sp.channels = v || {};
    for (const [cid, c] of Object.entries(sp.channels)) fireLast('c~' + sid + '~' + cid, c.last, '#/s/' + sid + '/' + cid, '# ' + c.name + ' · ' + (sp.name || ''), 'ch');
    bump();
  }));
  offs.push(watch('members/' + sid + '/' + S.me, (v) => { const sp = D.spaces[sid] || (D.spaces[sid] = { sid, channels: {}, me: null }); sp.me = v; bump(); }));
  offs.push(watchMute('sp', sid));
  sub('s:' + sid, () => offs.forEach((f) => f())); subs.per.set('c:' + sid, () => {}); subs.per.set('m:' + sid, () => {});
}
function watchGroup(gid) {
  const offs = [];
  offs.push(watch('groups/' + gid, (v, err) => {
    if (!v) { if (!err || denied(err)) remove(R('mineG/' + S.me + '/' + gid)).catch(() => {}); delete D.groups[gid]; bump(); return; }
    D.groups[gid] = Object.assign(D.groups[gid] || { members: {} }, v, { gid });
    fireLast('g~' + gid, v.last, '#/g/' + gid, v.name, 'gr'); bump();
  }));
  offs.push(watch('gm/' + gid, (v) => { const g = D.groups[gid] || (D.groups[gid] = { gid, members: {} }); g.members = v || {}; trackUsers(Object.keys(v || {})); bump(); }));
  offs.push(watchMute('gr', gid));
  sub('g:' + gid, () => offs.forEach((f) => f())); subs.per.set('gm:' + gid, () => {});
}
function watchOpen(oid) {
  const offs = [];
  offs.push(watch('open/' + oid, (v, err) => {
    if (!v) { if (err && !denied(err)) return; remove(R('mineOpen/' + S.me + '/' + oid)).catch(() => {}); delete D.open[oid]; bump(); return; }
    D.open[oid] = Object.assign({ me: (D.open[oid] || {}).me || null }, v, { oid }); fireLast('o~' + oid, v.last, '#/o/' + oid, v.name, 'open'); bump();
  }));
  offs.push(watch('openMembers/' + oid + '/' + S.me, (v) => { if (D.open[oid]) { D.open[oid].me = v || null; bump(); } }));
  offs.push(watchMute('op', oid));
  sub('o:' + oid, () => offs.forEach((f) => f()));
}
function watchMute(kind, id) {
  return watch('mute/' + kind + '/' + id + '/' + S.me, (v) => {
    const k = kind + '/' + id;
    if (v && v.until) { D.mute[k] = v; const w = v.until - Date.now(); if (w > 0 && w < 2147000000) setTimeout(bump, w + 500); } else delete D.mute[k];
    bump();
  });
}
/** 공간 멤버 전체(이름·역할·멤버십) 구독 */
export function watchMembers(sid, cb) {
  return watch('members/' + sid, (v) => { D.members[sid] = v || {}; trackUsers(Object.keys(v || {})); cb && cb(D.members[sid]); bump(); });
}

// ---------- 도우미 ----------
export const mySpaceRole = (sid) => (D.spaces[sid] && D.spaces[sid].me && D.spaces[sid].me.role) || '';
export const isSpaceMod = (sid) => ['owner', 'admin'].includes(mySpaceRole(sid));
export const myGroupRole = (gid) => (D.groups[gid] && D.groups[gid].members && D.groups[gid].members[S.me] && D.groups[gid].members[S.me].role) || '';
const mdoc = (kind, id) => (kind === 'sp' ? D.spaces[id] : kind === 'gr' ? D.groups[id] : D.open[id]);
const mrec = (kind, id) => (kind === 'sp' ? (D.spaces[id] && D.spaces[id].me) : kind === 'gr' ? (D.groups[id] && D.groups[id].members && D.groups[id].members[S.me]) : (D.open[id] && D.open[id].me)) || null;
/** 방 종류: sp 팀 공간 · gr 그룹 · op 오픈채팅 */
export const roomDoc = mdoc;
export const roomRec = mrec;
export const roomHas = (kind, id, perm) => has(mdoc(kind, id), mrec(kind, id), S.me, perm);
export const roomCan = (kind, id, perm) => can(mdoc(kind, id), mrec(kind, id), S.me, perm, !!mrec(kind, id));
export const roomMgr = (kind, id) => isManager(mdoc(kind, id), mrec(kind, id), S.me);
export const roomOwner = (kind, id) => { const d = mdoc(kind, id); return !!d && d.owner === S.me; };
export const isMuted = (kind, id) => { const m = D.mute[kind + '/' + id]; return !!(m && m.until > Date.now()); };
export const spaceList = () => Object.values(D.spaces).filter((s) => s.name).sort((a, b) => (a.ts || 0) - (b.ts || 0));
export const channelList = (sid) => Object.entries((D.spaces[sid] && D.spaces[sid].channels) || {}).map(([cid, c]) => Object.assign({ cid }, c)).sort((a, b) => (a.ord || 0) - (b.ord || 0) || (a.ts || 0) - (b.ts || 0));
export const groupList = () => Object.values(D.groups).filter((g) => g.name);
export const openList = () => Object.values(D.open).filter((o) => o.name);
export const unreadCh = (sid, cid) => { const c = D.spaces[sid] && D.spaces[sid].channels[cid]; return isUnread(c && c.last, D.reads, 'c~' + sid + '~' + cid); };
export const unreadSpace = (sid) => channelList(sid).some((c) => unreadCh(sid, c.cid));
export const unreadDm = (uid) => isUnread(D.dms[uid], D.reads, 'd~' + uid);
export const unreadGroup = (gid) => isUnread(D.groups[gid] && D.groups[gid].last, D.reads, 'g~' + gid);
export const unreadOpen = (oid) => isUnread(D.open[oid] && D.open[oid].last, D.reads, 'o~' + oid);
export const unreadChats = () => Object.keys(D.dms).some(unreadDm) || Object.keys(D.groups).some(unreadGroup);
export const unreadTeams = () => Object.keys(D.spaces).some(unreadSpace);
export const unreadOpens = () => Object.keys(D.open).some(unreadOpen);

// ---------- 안 읽은 메시지 개수(목록의 숫자 배지) ----------
// 마지막으로 읽은 메시지 키(readkeys)보다 뒤에 있는 메시지 키를 세요 (키만 가져오므로 사진이 있어도 가벼워요)
const ucache = new Map(), upend = new Set();
const UPATH = { dm: (id) => 'dm/' + dmPair(S.me, id), gr: (id) => 'gmsg/' + id, ch: (id) => 'cm/' + id, open: (id) => 'om/' + id };
const UKEY = { dm: (id) => 'd~' + id, gr: (id) => 'g~' + id, ch: (id) => 'c~' + String(id).replace('/', '~'), open: (id) => 'o~' + id };
/** 0 = 모두 읽음, 숫자 = 안 읽은 개수(최대 99), null = 계산 중 */
export function unreadNum(kind, id, last) {
  if (!last || last.u === S.me) return 0; const rkey = UKEY[kind](id), rt = D.reads[rkey] || 0; if (!(last.ts > rt)) return 0;
  const rk = D.rk[rkey] || '', sig = last.ts + ':' + rt + ':' + rk, c = ucache.get(rkey); if (c && c.sig === sig) return c.n;
  const id2 = rkey + '|' + sig;
  if (!upend.has(id2)) { upend.add(id2); shallowKeys(UPATH[kind](id)).then((keys) => { const n = keys == null ? 1 : (rk ? keys.filter((k) => k > rk).length : keys.length); ucache.set(rkey, { sig, n: Math.max(1, Math.min(n, 99)) }); upend.delete(id2); bump(); }); }
  return c ? c.n : null;
}

// ---------- 방 descriptor ----------
/** 방 공지(pin) 읽기/쓰기: path 는 pin 이 저장된 곳 */
function pinApi(path, canPin) {
  const mk = (t, id, n) => set(R(path), { id: id || '-', t: String(t).slice(0, 600), n: String(n || S.prof.name).slice(0, 30), by: S.me, ts: TS() });
  return {
    pinPath: path, canPin, watchPin: (cb) => watch(path, (v) => cb(v)),
    pin: (m) => mk(m.t || '', m.id, m.n), setNotice: (t) => mk(t, '-', S.prof.name), unpin: () => del(path)
  };
}
const keyOf = (type, id) => type + '~' + String(id).replace(/\//g, '~');
export function dmRoom(other) {
  const pair = dmPair(S.me, other); trackUser(other);
  const room = {
    type: 'dm', id: pair, key: keyOf('dm', pair), other, path: 'dm/' + pair, readKey: 'd~' + other, call: true, canPost: true, canModerate: false, startNote: '대화를 시작해 보세요',
    title: () => nameOf(other), titleText: nameOf(other), sub: () => { const u = userOf(other); return (u && u.status) ? u.status : presenceText(u); },
    headAvatar: () => avatar(userOf(other) || { name: '?' }, 36, { dot: presenceState(userOf(other)) }),
    myName: () => S.prof.name, boardPath: 'bd/dm/' + pair, boardMod: false, rrPath: 'rr/dm/' + pair, memberUids: () => [S.me, other], hiddenTs: () => D.hid['d~' + other] || 0,
    callTarget: () => ({ type: 'dm', id: pair, title: nameOf(other), ringUids: [other], log: (t) => postMessage(room, { t, k: 'call' }), post: (t) => postMessage(room, { t }) }),
    members: () => [{ uid: other, name: nameOf(other) }]
  };
  return room;
}
export function groupRoom(gid) {
  const g = D.groups[gid]; if (!g) return null;
  const mem = () => Object.keys(g.members || {});
  const room = {
    type: 'gr', id: gid, key: keyOf('gr', gid), path: 'gmsg/' + gid, lastPath: 'groups/' + gid + '/last', readKey: 'g~' + gid, call: roomCan('gr', gid, 'call'), canPost: !!(g.members && g.members[S.me]) && roomCan('gr', gid, 'post') && !isMuted('gr', gid),
    canModerate: roomHas('gr', gid, 'delmsg'), canPoll: roomCan('gr', gid, 'poll'), canMedia: roomCan('gr', gid, 'media'), canBoard: roomCan('gr', gid, 'board'), canInvite: roomCan('gr', gid, 'invite'), muted: isMuted('gr', gid), kind: 'gr', startNote: '그룹 대화의 시작이에요',
    title: () => (D.groups[gid] || g).name, titleText: g.name, sub: () => mem().length + '명 참여 중',
    headAvatar: () => roomIcon(D.groups[gid] || g, 36), myName: () => S.prof.name, rrPath: 'rr/gr/' + gid, memberUids: () => mem(), boardPath: 'bd/gr/' + gid, boardMod: roomHas('gr', gid, 'delmsg'), ...pinApi('groups/' + gid + '/pin', roomCan('gr', gid, 'notice')),
    members: () => mem().map((uid) => ({ uid, name: nameOf(uid) })),
    callTarget: () => ({ type: 'gr', id: gid, title: (D.groups[gid] || g).name, ringUids: mem().filter((u) => u !== S.me), log: (t) => postMessage(room, { t, k: 'call' }), post: (t) => postMessage(room, { t }) })
  };
  return room;
}
export function channelRoom(sid, cid) {
  const sp = D.spaces[sid], ch = sp && sp.channels && sp.channels[cid]; if (!sp || !ch) return null;
  const mod = roomHas('sp', sid, 'delmsg'), announce = ch.kind === 'announce', noticer = roomHas('sp', sid, 'notice');
  const room = {
    type: 'ch', id: sid + '/' + cid, sid, cid, key: keyOf('ch', sid + '/' + cid), path: 'cm/' + sid + '/' + cid, lastPath: 'channels/' + sid + '/' + cid + '/last', readKey: 'c~' + sid + '~' + cid,
    call: roomCan('sp', sid, 'call'), canPost: !!sp.me && (!announce || noticer) && !isMuted('sp', sid), canModerate: mod, canPin: roomCan('sp', sid, 'notice'), canPoll: roomCan('sp', sid, 'poll'), canMedia: roomCan('sp', sid, 'media'), canBoard: roomCan('sp', sid, 'board'), muted: isMuted('sp', sid), kind: 'sp', startNote: '# ' + ch.name + ' 채널의 시작이에요',
    title: () => ((D.spaces[sid] && D.spaces[sid].channels[cid] && D.spaces[sid].channels[cid].name) || ch.name), titleText: '# ' + ch.name + ' · ' + sp.name,
    sub: () => ((D.spaces[sid] || sp).name + ((ch.desc) ? ' · ' + ch.desc : '')),
    headAvatar: () => h('span', { class: 'chan-ic ' + (announce ? 'ann' : '') }, icon(announce ? 'megaphone' : 'hash', 20)),
    myName: () => (sp.me && sp.me.nick) || S.prof.name,
    nickOf: (uid, fallback) => { const m = (D.members[sid] || {})[uid]; return (m && m.nick) || (userOf(uid) && userOf(uid).name) || fallback; },
    members: () => Object.keys(D.members[sid] || {}).map((uid) => ({ uid, name: nameOf(uid) })),
    rrPath: 'rr/ch/' + sid + '/' + cid, memberUids: () => Object.keys(D.members[sid] || {}), watchMemberList: (cb) => watchMembers(sid, cb), boardPath: 'bd/ch/' + sid + '/' + cid, boardMod: mod, ...pinApi('channels/' + sid + '/' + cid + '/pin', roomCan('sp', sid, 'notice')),
    callTarget: () => ({ type: 'ch', id: sid + '/' + cid, title: '# ' + ch.name + ' · ' + sp.name, log: (t) => postMessage(room, { t, k: 'call' }), post: (t) => postMessage(room, { t }) })
  };
  return room;
}
export function openRoom(oid) {
  const o = D.open[oid]; if (!o) return null;
  const room = {
    type: 'open', id: oid, key: keyOf('open', oid), path: 'om/' + oid, lastPath: 'open/' + oid + '/last', readKey: 'o~' + oid, call: false, canPost: roomCan('op', oid, 'post') && !isMuted('op', oid), canPoll: roomCan('op', oid, 'poll'), canMedia: roomCan('op', oid, 'media'), canBoard: roomCan('op', oid, 'board'), muted: isMuted('op', oid), kind: 'op',
    canModerate: roomHas('op', oid, 'delmsg'), startNote: '오픈채팅방의 시작이에요. 서로 예의를 지켜 주세요',
    title: () => (D.open[oid] || o).name, titleText: o.name, sub: () => (D.openCount[oid] != null ? D.openCount[oid] + '명 참여 중' : '오픈채팅'),
    headAvatar: () => roomIcon(D.open[oid] || o, 36), myName: () => S.prof.name, members: () => [], boardPath: 'bd/op/' + oid, boardMod: roomHas('op', oid, 'delmsg'), ...pinApi('open/' + oid + '/pin', roomCan('op', oid, 'notice'))
  };
  return room;
}
/** 전달(공유) 선택 목록: 내가 쓸 수 있는 방들 */
export function postableRooms() {
  const out = [];
  Object.keys(D.dms).forEach((uid) => { const r = dmRoom(uid); out.push({ label: nameOf(uid), kind: '1:1', room: r }); });
  groupList().forEach((g) => { const r = groupRoom(g.gid); r && out.push({ label: g.name, kind: '그룹', room: r }); });
  spaceList().forEach((sp) => channelList(sp.sid).forEach((c) => { const r = channelRoom(sp.sid, c.cid); if (r && r.canPost) out.push({ label: '# ' + c.name + ' · ' + sp.name, kind: '팀', room: r }); }));
  openList().forEach((o) => { const r = openRoom(o.oid); r && out.push({ label: o.name, kind: '오픈', room: r }); });
  out.forEach((x) => { x.room.titleText = x.label; });
  return out;
}
export function targetFor(type, id, title) {
  if (type === 'dm') { const other = String(id).split('~').find((u) => u !== S.me); return other ? dmRoom(other).callTarget() : null; }
  if (type === 'gr') { const r = groupRoom(id); return r ? r.callTarget() : null; }
  if (type === 'ch') { const [sid, cid] = String(id).split('/'); const r = channelRoom(sid, cid); return r ? r.callTarget() : null; }
  return null;
}
export const countWatch = (oid, cb) => watch('openMembers/' + oid, (v) => { D.openCount[oid] = v ? Object.keys(v).length : 0; cb && cb(D.openCount[oid], v || {}); });
