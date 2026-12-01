// PAL PurpleTalk — 보이스톡 · 페이스톡 · 그룹 통화 (WebRTC 메시 + Firebase 시그널링)
//
//  저장 위치(모두 pt/ 아래)
//   calls/{dm|gr|ch}/{id}/info        { by, n, kind:'voice'|'video', ts, title }     통화가 시작됐다는 표시
//   calls/{…}/peers/{uid}             { ts, n, mic, cam, scr }                         지금 참여 중인 사람 (연결이 끊기면 자동 삭제)
//   calls/{…}/sig/{받는사람}/{id}      { from, type:'desc'|'cand'|'bye', data }        연결 정보 교환 (받으면 바로 지움)
//   ring/{uid}/{key}                  { from, n, kind, type, id, title, ts }           걸려 온 전화 알림 (1:1 · 그룹채팅)
//
//  연결 방식: 참가자마다 서로 1:1 연결(메시). 동시에 offer 를 보내도 꼬이지 않게 "perfect negotiation" 규칙을 써요.
//  (uid 가 큰 쪽이 polite — 충돌하면 양보)  한계: 음성 8명 · 영상 6명(유료 요금제), 무료는 음성 6명 · 영상 4명.
//  TURN 서버: 관리자 → 설정 → ICE 서버에 넣으면 엄격한 와이파이·학교망에서도 연결돼요(없으면 STUN 만 써요).
import { h, icon, toast, ringtone, fmtDur } from './ui.js';
import { STUN } from './env.js';
import { S, userOf, nameOf, trackUser } from './session.js';
import { R, TS, get, set, update, remove, push, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, onValue, now } from './db.js';

const PATH = { dm: (id) => 'calls/dm/' + id, gr: (id) => 'calls/gr/' + id, ch: (id) => 'calls/ch/' + id };
const RING_MS = 45000;
let sess = null, incoming = null, root = null;
export const Calls = { hooks: { target: null } };

function iceServers() {
  const extra = Array.isArray(S.site && S.site.ice) ? S.site.ice.filter((x) => x && typeof x === 'object' && /^(stun|turn|turns):/i.test(String([].concat(x.urls || [])[0] || ''))).slice(0, 6) : [];
  return STUN.concat(extra);
}
const hasMedia = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection);
const mobileUA = () => /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent);

export const inCall = () => !!sess;
export function callKeyOf(t) { return t.type + '/' + t.id; }

/** 방 화면용: 지금 이 방에서 통화 중인지 보는 구독 → cb({active, kind, by, count, joined}) */
Calls.watchRoom = (target, cb) => {
  const base = PATH[target.type](target.id); let info = null, peers = {};
  const fire = () => { const ids = Object.keys(peers || {}); cb({ active: !!info && ids.length > 0, kind: info && info.kind, by: info && info.n, count: ids.length, joined: !!(peers && peers[S.me]) }); };
  const a = onValue(R(base + '/info'), (s) => { info = s.val(); fire(); }, () => {});
  const b = onValue(R(base + '/peers'), (s) => { peers = s.val() || {}; fire(); }, () => {});
  return () => { a(); b(); };
};

/** 전화 걸기/참여.  target: { type:'dm'|'gr'|'ch', id, title, ringUids:[uid], log(text) } */
Calls.start = async (target, kind, opt = {}) => {
  if (sess) { toast('이미 통화 중이에요.', 'err'); if (sess.ui) sess.ui.show(); return; }
  if (!hasMedia()) { toast('이 브라우저는 통화를 지원하지 않아요. 최신 Chrome·Safari 를 써 주세요.', 'err'); return; }
  if (!window.isSecureContext) { toast('통화는 보안 연결(https)에서만 돼요.', 'err'); return; }
  const base = PATH[target.type](target.id);
  const [infoS, peersS] = await Promise.all([get(R(base + '/info')), get(R(base + '/peers'))]);
  const peersNow = peersS.val() || {}, info = infoS.val();
  const joining = !!info && Object.keys(peersNow).length > 0;
  if (joining) kind = info.kind;
  const cap = kind === 'video' ? S.limits.callVideo : S.limits.callVoice;
  if (Object.keys(peersNow).length >= cap && !peersNow[S.me]) { toast(`통화는 최대 ${cap}명까지예요.${S.plus ? '' : ' (유료 요금제는 더 많이 참여할 수 있어요)'}`, 'err'); return; }

  let stream = null, camOk = kind === 'video';
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try { stream = await navigator.mediaDevices.getUserMedia({ audio, video: kind === 'video' ? { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 30 } } : false }); }
  catch (e) {
    if (kind === 'video') { try { stream = await navigator.mediaDevices.getUserMedia({ audio }); camOk = false; toast('카메라를 쓸 수 없어 음성으로 참여해요.'); } catch (_) {} }
    if (!stream) { toast('마이크 권한을 허용해 주세요. (주소창 왼쪽 자물쇠 → 권한)', 'err'); return; }
  }
  const s = sess = {
    target, base, kind, stream, camTrack: stream.getVideoTracks()[0] || null, pcs: new Map(), offs: [], timers: [], peerData: {},
    caller: !joining, t0: Date.now(), connectedAt: 0, ringKeys: {}, facing: 'user', screen: null, analysers: new Map(), mic: true, cam: camOk && !!stream.getVideoTracks()[0], wake: null, myTs: 0, left: false
  };
  s.ui = buildUI(s);
  try {
    if (!joining) await set(R(base + '/info'), { by: S.me, n: S.prof.name, kind, ts: TS(), title: String(target.title || '').slice(0, 60) });
    await remove(R(base + '/sig/' + S.me)).catch(() => {});
    await set(R(base + '/peers/' + S.me), { ts: TS(), n: S.prof.name, mic: true, cam: s.cam });
    onDisconnect(R(base + '/peers/' + S.me)).remove();
    s.myTs = (await get(R(base + '/peers/' + S.me + '/ts'))).val() || Date.now();
  } catch (e) { console.error(e); toast('통화를 시작하지 못했어요. 권한이나 연결을 확인해 주세요.', 'err'); await cleanup(false); return; }

  // 참가자 · 신호 구독
  s.offs.push(onChildAdded(R(base + '/peers'), (sn) => {
    const uid = sn.key; if (uid === S.me || !sess) return;
    trackUser(uid); s.peerData[uid] = sn.val(); s.ui.addTile(uid); s.ui.update(uid);
    if (sn.val().ts && sn.val().ts <= s.myTs) ensurePeer(uid); // 나보다 먼저 있던 사람에게는 내가 연결을 걸어요
    s.ui.count();
  }));
  s.offs.push(onChildChanged(R(base + '/peers'), (sn) => { if (sn.key === S.me) return; s.peerData[sn.key] = sn.val(); s.ui.update(sn.key); }));
  s.offs.push(onChildRemoved(R(base + '/peers'), (sn) => {
    const uid = sn.key; if (uid === S.me) return;
    closePeer(uid); delete s.peerData[uid]; s.ui.removeTile(uid); s.ui.count();
    if (target.type === 'dm' && s.connectedAt) s.timers.push(setTimeout(() => { if (sess === s && !Object.keys(s.peerData).length) leave(); }, 1200));
  }));
  s.offs.push(onChildAdded(R(base + '/sig/' + S.me), (sn) => {
    const m = sn.val(); remove(sn.ref).catch(() => {});
    if (!m || !sess) return;
    if (m.type === 'bye') { if (target.type === 'dm' && !s.connectedAt) { toast('상대가 전화를 받지 않았어요.'); leave(); } return; }
    let d = null; try { d = JSON.parse(m.data); } catch (_) {} if (d) onSignal(m.from, d);
  }));

  // 걸려 온 전화로 알려 주기 (1:1 · 그룹채팅)
  if (!joining && (target.type === 'dm' || target.type === 'gr')) {
    for (const uid of (target.ringUids || [])) {
      if (uid === S.me) continue;
      const key = S.me.slice(0, 10) + '_' + Date.now().toString(36);
      s.ringKeys[uid] = key;
      set(R('ring/' + uid + '/' + key), { from: S.me, n: S.prof.name, kind, type: target.type, id: target.id, title: String(target.title || '').slice(0, 60), ts: TS() }).catch(() => {});
    }
    s.timers.push(setTimeout(() => { if (sess === s && !s.connectedAt && !Object.keys(s.peerData).length) { toast('받지 않아 통화를 종료했어요.'); leave(); } }, RING_MS));
    s.ringStop = ringtone('out');
  }
  s.timers.push(setInterval(() => s.ui.tick(), 1000));
  try { if (navigator.wakeLock) s.wake = await navigator.wakeLock.request('screen'); } catch (_) {}
  watchSpeaker(s, S.me, stream);
  Calls.onChange && Calls.onChange(true);
  if (window.PalAnalytics) try { window.PalAnalytics.event('pt-call-' + kind + '-' + target.type); } catch (_) {}
};

// ---------- 연결(perfect negotiation) ----------
function ensurePeer(uid) {
  const s = sess; if (!s) return null;
  let st = s.pcs.get(uid); if (st) return st;
  const pc = new RTCPeerConnection({ iceServers: iceServers(), iceCandidatePoolSize: 2 });
  st = { pc, polite: S.me > uid, making: false, ignore: false, pending: [], stream: null };
  s.pcs.set(uid, st);
  const local = s.stream;
  local.getTracks().forEach((t) => pc.addTrack(t, local));
  if (!local.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'recvonly' });
  if (s.kind === 'video' && !local.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' });
  pc.onicecandidate = (e) => { if (e.candidate) signal(uid, 'cand', { candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
  pc.ontrack = (e) => { st.stream = (e.streams && e.streams[0]) || st.stream || new MediaStream(); if (!e.streams || !e.streams[0]) st.stream.addTrack(e.track); s.ui.setStream(uid, st.stream); watchSpeaker(s, uid, st.stream); e.track.onunmute = () => s.ui.setStream(uid, st.stream); };
  pc.onnegotiationneeded = async () => {
    try { st.making = true; await pc.setLocalDescription(); signal(uid, 'desc', { description: pc.localDescription }); }
    catch (e) { console.warn('negotiation', e); } finally { st.making = false; }
  };
  const state = () => {
    const c = pc.connectionState || pc.iceConnectionState;
    if (c === 'connected' || c === 'completed') { if (!s.connectedAt) { s.connectedAt = Date.now(); if (s.ringStop) { s.ringStop(); s.ringStop = null; } clearRing(s); } s.ui.status(uid, true); }
    else if (c === 'failed') { s.ui.status(uid, false); try { pc.restartIce(); } catch (_) {} }
    else if (c === 'disconnected') s.ui.status(uid, false);
  };
  pc.onconnectionstatechange = state; pc.oniceconnectionstatechange = state;
  return st;
}
function closePeer(uid) {
  const s = sess; if (!s) return; const st = s.pcs.get(uid); if (!st) return;
  try { st.pc.onicecandidate = st.pc.ontrack = st.pc.onnegotiationneeded = null; st.pc.close(); } catch (_) {}
  s.pcs.delete(uid); const a = s.analysers.get(uid); if (a) { a.stop(); s.analysers.delete(uid); }
}
async function signal(uid, type, payload) {
  const s = sess; if (!s) return;
  try { await push(R(s.base + '/sig/' + uid), { from: S.me, type, data: JSON.stringify(payload) }); } catch (e) { console.warn('signal', e); }
}
async function onSignal(from, d) {
  const s = sess; if (!s) return;
  const st = s.pcs.get(from) || ensurePeer(from); if (!st) return; const pc = st.pc;
  try {
    if (d.description) {
      const collision = d.description.type === 'offer' && (st.making || pc.signalingState !== 'stable');
      st.ignore = !st.polite && collision; if (st.ignore) return;
      await pc.setRemoteDescription(d.description);
      for (const c of st.pending.splice(0)) { try { await pc.addIceCandidate(c); } catch (_) {} }
      if (d.description.type === 'offer') { await pc.setLocalDescription(); signal(from, 'desc', { description: pc.localDescription }); }
    } else if (d.candidate) {
      if (!pc.remoteDescription) st.pending.push(d.candidate);
      else { try { await pc.addIceCandidate(d.candidate); } catch (e) { if (!st.ignore) console.warn('ice', e); } }
    }
  } catch (e) { console.warn('onSignal', e); }
}

// ---------- 말하는 사람 표시 ----------
function watchSpeaker(s, uid, stream) {
  if (s.analysers.has(uid) || !stream.getAudioTracks().length) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const src = ac.createMediaStreamSource(new MediaStream([stream.getAudioTracks()[0]]));
    const an = ac.createAnalyser(); an.fftSize = 256; src.connect(an); const buf = new Uint8Array(an.frequencyBinCount);
    const iv = setInterval(() => { an.getByteFrequencyData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i]; s.ui.speaking(uid, sum / buf.length > 18 && (uid !== S.me || s.mic)); }, 180);
    s.analysers.set(uid, { stop: () => { clearInterval(iv); try { ac.close(); } catch (_) {} } });
  } catch (_) {}
}

// ---------- 조작 ----------
async function setFlag(s, patch) { try { await update(R(s.base + '/peers/' + S.me), patch); } catch (_) {} }
Calls.toggleMic = () => { const s = sess; if (!s) return; s.mic = !s.mic; s.stream.getAudioTracks().forEach((t) => { t.enabled = s.mic; }); setFlag(s, { mic: s.mic }); s.ui.self(); };
async function swapVideo(s, track) {
  for (const { pc } of s.pcs.values()) {
    const tr = pc.getTransceivers().find((x) => x.receiver && x.receiver.track && x.receiver.track.kind === 'video' && (!x.sender.track || x.sender.track.kind === 'video'));
    if (tr) { try { await tr.sender.replaceTrack(track); if (track && tr.direction !== 'sendrecv') tr.direction = 'sendrecv'; } catch (e) { console.warn(e); } }
    else if (track) { try { pc.addTrack(track, s.stream); } catch (e) { console.warn(e); } }
  }
}
Calls.toggleCam = async () => {
  const s = sess; if (!s) return;
  if (s.cam) { if (s.camTrack) { s.camTrack.enabled = false; } s.cam = false; setFlag(s, { cam: false }); s.ui.self(); return; }
  try {
    if (!s.camTrack || s.camTrack.readyState === 'ended') {
      const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: s.facing, width: { ideal: 960 }, height: { ideal: 540 } } });
      s.camTrack = v.getVideoTracks()[0]; s.stream.getVideoTracks().forEach((t) => s.stream.removeTrack(t)); s.stream.addTrack(s.camTrack);
      if (!s.screen) await swapVideo(s, s.camTrack);
    }
    s.camTrack.enabled = true; s.cam = true; setFlag(s, { cam: true }); s.ui.self();
  } catch (e) { toast('카메라를 켤 수 없어요. 권한을 확인해 주세요.', 'err'); }
};
Calls.flip = async () => {
  const s = sess; if (!s || !s.cam) return;
  try {
    s.facing = s.facing === 'user' ? 'environment' : 'user';
    const old = s.camTrack; if (old) old.stop();
    const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: s.facing }, width: { ideal: 960 }, height: { ideal: 540 } } });
    s.camTrack = v.getVideoTracks()[0]; s.stream.getVideoTracks().forEach((t) => s.stream.removeTrack(t)); s.stream.addTrack(s.camTrack);
    if (!s.screen) await swapVideo(s, s.camTrack); s.ui.self();
  } catch (e) { toast('카메라를 바꿀 수 없어요.', 'err'); }
};
Calls.share = async () => {
  const s = sess; if (!s) return;
  if (s.screen) { stopShare(s); return; }
  if (!navigator.mediaDevices.getDisplayMedia) { toast('이 기기에서는 화면 공유를 지원하지 않아요.', 'err'); return; }
  try {
    const d = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false });
    s.screen = d.getVideoTracks()[0]; s.screen.onended = () => stopShare(s);
    await swapVideo(s, s.screen); setFlag(s, { scr: true, cam: true }); s.ui.self();
  } catch (e) { if (e && e.name !== 'NotAllowedError') toast('화면 공유를 시작하지 못했어요.', 'err'); }
};
async function stopShare(s) {
  if (!s.screen) return; try { s.screen.stop(); } catch (_) {} s.screen = null;
  await swapVideo(s, s.cam && s.camTrack ? s.camTrack : null); setFlag(s, { scr: false, cam: s.cam }); s.ui.self();
}
Calls.hangup = () => leave();

function clearRing(s) { for (const [uid, key] of Object.entries(s.ringKeys)) remove(R('ring/' + uid + '/' + key)).catch(() => {}); s.ringKeys = {}; }
async function leave() { return cleanup(true); }
async function cleanup(log) {
  const s = sess; if (!s || s.left) return; s.left = true; sess = null;
  s.timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); s.offs.forEach((f) => { try { f(); } catch (_) {} });
  if (s.ringStop) s.ringStop(); clearRing(s);
  for (const uid of Array.from(s.pcs.keys())) { sess = s; closePeer(uid); sess = null; }
  s.analysers.forEach((a) => a.stop());
  try { s.stream.getTracks().forEach((t) => t.stop()); if (s.camTrack) s.camTrack.stop(); if (s.screen) s.screen.stop(); } catch (_) {}
  try { if (s.wake) s.wake.release(); } catch (_) {}
  const sec = s.connectedAt ? (Date.now() - s.connectedAt) / 1000 : 0;
  try {
    await onDisconnect(R(s.base + '/peers/' + S.me)).cancel().catch(() => {});
    await remove(R(s.base + '/peers/' + S.me)); await remove(R(s.base + '/sig/' + S.me)).catch(() => {});
    const left = (await get(R(s.base + '/peers'))).val() || {};
    if (!Object.keys(left).length) {
      await remove(R(s.base + '/info')).catch(() => {}); await remove(R(s.base + '/sig')).catch(() => {});
      if (log && s.target.log) { // 마지막으로 나가는 사람이 통화 기록 한 줄을 남겨요
        const label = s.kind === 'video' ? '영상 통화' : '음성 통화';
        if (sec > 0) s.target.log(label + ' ' + fmtDur((Date.now() - s.t0) / 1000) + ' · 종료');
        else if (s.caller) s.target.log('부재중 ' + label);
      }
    }
  } catch (e) { console.warn('leave', e); }
  s.ui.close(); Calls.onChange && Calls.onChange(false);
}

// ---------- 통화 화면 ----------
function ensureRoot() { if (!root) { root = h('div', { id: 'call-root' }); document.body.appendChild(root); } return root; }
function buildUI(s) {
  const tiles = new Map();
  const grid = h('div', { class: 'call-grid', 'data-n': '1' });
  const title = h('div', { class: 'call-title' }, h('b', { text: s.target.title || '통화' }), h('small', { class: 'call-sub', text: '연결 중…' }));
  const mkBtn = (name, label, fn, cls = '') => { const b = h('button', { type: 'button', class: 'cbtn ' + cls, 'aria-label': label, title: label, onclick: fn }, icon(name, 22)); return b; };
  const bMic = mkBtn('mic', '마이크', Calls.toggleMic), bCam = mkBtn(s.cam ? 'video' : 'videoOff', '카메라', Calls.toggleCam);
  const bShare = (!mobileUA() && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) ? mkBtn('screen', '화면 공유', Calls.share) : null;
  const bFlip = mobileUA() ? mkBtn('flip', '카메라 전환', Calls.flip) : null;
  const bEnd = mkBtn('phoneOff', '통화 종료', () => leave(), 'end');
  const mini = mkBtn('back', '작게 보기', () => api.hide(), 'ghost');
  const bar = h('div', { class: 'call-bar' }, bMic, bCam, bShare, bFlip, bEnd);
  const el = h('div', { class: 'call', role: 'dialog', 'aria-label': '통화 화면' }, h('div', { class: 'call-top' }, mini, title, h('span', { class: 'call-n' })), grid, bar);
  const pill = h('button', { type: 'button', class: 'call-pill', onclick: () => api.show() }, icon('phone', 16), h('span', { class: 'call-pill-t', text: '통화 중' }), h('span', { class: 'call-pill-x', text: '열기' }));
  ensureRoot().append(el, pill); pill.hidden = true;

  function tile(uid) {
    if (tiles.has(uid)) return tiles.get(uid);
    const me = uid === S.me, vid = h('video', { autoplay: true, playsinline: true, muted: me }); if (me) vid.muted = true;
    const u = me ? S.prof : userOf(uid);
    const av = h('div', { class: 'tile-av' }, avatarEl(me ? S.prof : u, 72));
    const name = h('div', { class: 'tile-name' }, h('span', { class: 'tn', text: me ? '나' : nameOf(uid) }), h('span', { class: 'tmic', hidden: true }, icon('micOff', 14)));
    const wait = h('div', { class: 'tile-wait', text: '연결 중…', hidden: me });
    const t = h('div', { class: 'tile' + (me ? ' self' : ''), 'data-uid': uid, onclick: () => { grid.dataset.spot = grid.dataset.spot === uid ? '' : uid; tiles.forEach((x, id) => x.el.classList.toggle('spot', grid.dataset.spot === id)); } }, vid, av, wait, name);
    tiles.set(uid, { el: t, vid, av, name, wait }); grid.appendChild(t); return tiles.get(uid);
  }
  function avatarEl(u, size) {
    const d = h('div', { class: 'avatar', style: { width: size + 'px', height: size + 'px', fontSize: size / 2.4 + 'px' } });
    if (u && u.photo) d.appendChild(h('img', { src: u.photo, alt: '', referrerpolicy: 'no-referrer' })); else d.textContent = ((u && u.name) || '?').charAt(0).toUpperCase();
    return d;
  }
  const api = {
    show() { el.hidden = false; el.classList.add('on'); pill.hidden = true; },
    hide() { el.classList.remove('on'); setTimeout(() => { if (sess) { el.hidden = true; pill.hidden = false; } }, 200); },
    close() { el.remove(); pill.remove(); },
    addTile(uid) { tile(uid); relayout(); },
    removeTile(uid) { const t = tiles.get(uid); if (t) { t.el.remove(); tiles.delete(uid); } if (grid.dataset.spot === uid) grid.dataset.spot = ''; relayout(); },
    setStream(uid, stream) { const t = tile(uid); if (t.vid.srcObject !== stream) t.vid.srcObject = stream; t.vid.play && t.vid.play().catch(() => {}); t.wait.hidden = true; relayout(); },
    status(uid, ok) { const t = tiles.get(uid); if (t) { t.wait.hidden = ok; t.wait.textContent = ok ? '' : '연결이 불안정해요…'; } if (ok) updSub(); },
    speaking(uid, on) { const t = tiles.get(uid); if (t) t.el.classList.toggle('speaking', !!on); },
    update(uid) { const d = s.peerData[uid] || {}; const t = tile(uid); const u = userOf(uid);
      t.name.querySelector('.tn').textContent = (d.n || (u && u.name) || '참가자'); t.name.querySelector('.tmic').hidden = d.mic !== false;
      t.el.classList.toggle('cam-off', !d.cam); t.el.classList.toggle('scr', !!d.scr); t.av.replaceChildren(avatarEl(u || { name: d.n }, 72)); },
    self() { const t = tile(S.me); const showVid = (s.cam && s.camTrack) || s.screen;
      t.vid.srcObject = s.screen ? new MediaStream([s.screen]) : s.stream;
      t.el.classList.toggle('cam-off', !showVid); t.el.classList.toggle('scr', !!s.screen); t.name.querySelector('.tmic').hidden = s.mic;
      bMic.replaceChildren(icon(s.mic ? 'mic' : 'micOff', 22)); bMic.classList.toggle('off', !s.mic);
      bCam.replaceChildren(icon(s.cam ? 'video' : 'videoOff', 22)); bCam.classList.toggle('off', !s.cam);
      if (bShare) bShare.classList.toggle('on', !!s.screen); },
    count() { const n = Object.keys(s.peerData).length + 1; el.querySelector('.call-n').textContent = n + '명'; relayout(); },
    tick() { updSub(); }
  };
  function relayout() { const n = tiles.size; grid.dataset.n = String(Math.min(n, 9)); grid.classList.toggle('pip', n === 2); }
  function updSub() {
    const sub = el.querySelector('.call-sub'), pillT = pill.querySelector('.call-pill-t');
    const t = s.connectedAt ? fmtDur((Date.now() - s.connectedAt) / 1000) : (s.caller && !Object.keys(s.peerData).length ? '상대를 기다리는 중…' : '연결 중…');
    sub.textContent = (s.kind === 'video' ? '영상 · ' : '음성 · ') + t; pillT.textContent = (s.target.title || '통화') + ' · ' + t;
  }
  tile(S.me); api.self(); api.count(); updSub(); el.classList.add('on');
  return api;
}

// ---------- 걸려 온 전화 ----------
Calls.listenRing = () => {
  onChildAdded(R('ring/' + S.me), (sn) => {
    const r = sn.val(); if (!r) return; r.key = sn.key;
    if (now() - (r.ts || 0) > RING_MS) { remove(sn.ref).catch(() => {}); return; }
    trackUser(r.from);
    if (S.prof.presence === 'dnd') { remove(sn.ref).catch(() => {}); Calls.onMissed && Calls.onMissed(r); return; }
    if (sess || incoming) { remove(sn.ref).catch(() => {}); Calls.onMissed && Calls.onMissed(r, true); return; }
    showIncoming(r, sn.ref);
  }, () => {});
  onChildRemoved(R('ring/' + S.me), (sn) => { if (incoming && incoming.key === sn.key) closeIncoming(true); }, () => {});
};
function closeIncoming(missed) {
  if (!incoming) return; const i = incoming; incoming = null; i.stop(); clearTimeout(i.timer); i.el.remove();
  if (missed) Calls.onMissed && Calls.onMissed(i.r);
}
function showIncoming(r, refn) {
  const u = userOf(r.from) || { name: r.n };
  const group = r.type === 'gr';
  const av = h('div', { class: 'avatar xl' }); if (u.photo) av.appendChild(h('img', { src: u.photo, alt: '' })); else av.textContent = (r.n || '?').charAt(0).toUpperCase();
  const accept = h('button', { type: 'button', class: 'cbtn ok', 'aria-label': '수락' }, icon(r.kind === 'video' ? 'video' : 'phone', 26));
  const decline = h('button', { type: 'button', class: 'cbtn end', 'aria-label': '거절' }, icon('phoneOff', 26));
  const el = h('div', { class: 'ring-ov', role: 'alertdialog', 'aria-label': '걸려 온 전화' },
    h('div', { class: 'ring-box' }, av, h('h2', { text: group ? (r.title || '그룹') : (r.n || '전화') }),
      h('p', { text: (group ? (r.n || '') + '님이 ' : '') + (r.kind === 'video' ? '영상' : '음성') + ' 통화' + (group ? '를 시작했어요' : '를 걸고 있어요') }),
      h('div', { class: 'ring-act' }, h('div', null, decline, h('small', { text: '거절' })), h('div', null, accept, h('small', { text: '받기' })))));
  ensureRoot().appendChild(el);
  const stop = ringtone('in');
  incoming = { key: r.key, r, el, stop, timer: setTimeout(() => { remove(refn).catch(() => {}); closeIncoming(true); }, RING_MS) };
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') { try { new Notification((r.n || '전화') + ' · PAL PurpleTalk', { body: '걸려 온 ' + (r.kind === 'video' ? '영상' : '음성') + ' 통화', tag: 'pt-call', icon: '/purpletalk/img/icon-192.png' }); } catch (_) {} }
  decline.onclick = async () => { closeIncoming(false); await remove(refn).catch(() => {}); if (r.type === 'dm') { try { await push(R(PATH.dm(r.id) + '/sig/' + r.from), { from: S.me, type: 'bye', data: '{}' }); } catch (_) {} } };
  accept.onclick = async () => {
    closeIncoming(false); await remove(refn).catch(() => {});
    const t = Calls.hooks.target ? Calls.hooks.target(r.type, r.id, r.title) : null;
    if (t) Calls.start(t, r.kind); else toast('통화방을 찾지 못했어요.', 'err');
  };
}
