// PAL PurpleTalk — 보이스톡 · 페이스톡 · 그룹 통화 (삼성 통화 화면 기능: 스피커 · 볼륨 · 내 소리 차단 · 녹음 · 통화 자막 · 통화 어시스트 · 키패드 · 더보기 · 보류)
//
//  WebRTC · 중계(TURN) 서버를 쓰지 않아요. 목소리(μ-law 조각)와 영상(JPEG 프레임)을 Firebase DB 로 계속 주고받아요 → js/callmedia.js
//  저장 위치(pt/ 아래)
//   calls/{dm|gr|ch}/{id}/info     { by, n, kind, ts, title }                              통화가 시작됐다는 표시
//   calls/{…}/peers/{uid}          { ts, n, mic, cam, scr, hold, rec, cc }                  지금 참여 중인 사람 (연결이 끊기면 자동 삭제)
//   calls/{…}/au|vi|ev|cap/{uid}   목소리 · 영상 · 키패드/반응 · 자막                       (callmedia.js 설명 참고)
//   ring/{uid}/{key}               { from, n, kind, type, id, title, ts }                  걸려 온 전화 알림 (1:1 · 그룹채팅)
//  한계: 소리 지연 약 0.5~1초, 전화 품질 음성 · 작은 영상. 참가자가 늘면 받는 데이터도 늘어요(무료 음성 4 · 영상 3명, 유료 8 · 5명).
import { h, icon, toast, ringtone, fmtDur, sheet, dialog, confirmBox, fmtTime } from './ui.js';
import { S, userOf, nameOf, trackUser } from './session.js';
import { R, TS, get, set, update, remove, push, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, onValue, now } from './db.js';
import { CallMedia, QUALITY } from './callmedia.js';

const PATH = { dm: (id) => 'calls/dm/' + id, gr: (id) => 'calls/gr/' + id, ch: (id) => 'calls/ch/' + id };
const RING_MS = 45000;
let sess = null, incoming = null, root = null;
export const Calls = { hooks: { target: null } };

const hasMedia = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
const mobileUA = () => /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent);
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const pref = (k, d) => { try { const v = localStorage.getItem('pt_call_' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
const setPref = (k, v) => { try { localStorage.setItem('pt_call_' + k, JSON.stringify(v)); } catch (_) {} };
export const inCall = () => !!sess;
export function callKeyOf(t) { return t.type + '/' + t.id; }
Calls.debug = () => sess;

/** 방 화면용: 지금 이 방에서 통화 중인지 보는 구독 → cb({active, kind, by, count, joined}) */
Calls.watchRoom = (target, cb) => {
  const base = PATH[target.type](target.id); let info = null, peers = {};
  const fire = () => { const ids = Object.keys(peers || {}); cb({ active: !!info && ids.length > 0, kind: info && info.kind, by: info && info.n, count: ids.length, joined: !!(peers && peers[S.me]) }); };
  const a = onValue(R(base + '/info'), (s) => { info = s.val(); fire(); }, () => {});
  const b = onValue(R(base + '/peers'), (s) => { peers = s.val() || {}; fire(); }, () => {});
  return () => { a(); b(); };
};

/** 전화 걸기/참여.  target: { type:'dm'|'gr'|'ch', id, title, ringUids:[uid], log(text) } */
Calls.start = async (target, kind) => {
  if (sess) { toast('이미 통화 중이에요.', 'err'); if (sess.ui) sess.ui.show(); return; }
  if (!hasMedia()) { toast('이 브라우저는 통화를 지원하지 않아요. 최신 Chrome · Safari 를 써 주세요.', 'err'); return; }
  if (!window.isSecureContext) { toast('통화는 보안 연결(https)에서만 돼요.', 'err'); return; }
  const base = PATH[target.type](target.id);
  const [infoS, peersS] = await Promise.all([get(R(base + '/info')), get(R(base + '/peers'))]);
  const peersNow = peersS.val() || {}, info = infoS.val();
  const joining = !!info && Object.keys(peersNow).length > 0;
  if (joining) kind = info.kind;
  const cap = kind === 'video' ? S.limits.callVideo : S.limits.callVoice;
  if (Object.keys(peersNow).length >= cap && !peersNow[S.me]) { toast(`통화는 최대 ${cap}명까지예요.${S.plus ? '' : ' (유료 요금제는 더 많이 참여할 수 있어요)'}`, 'err'); return; }

  const audio = { echoCancellation: pref('ec', true), noiseSuppression: pref('ns', true), autoGainControl: pref('agc', true), channelCount: 1 };
  let mic = null, camStream = null, camTrack = null;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio }); }
  catch (e) { toast('마이크 권한을 허용해 주세요. (주소창 왼쪽 자물쇠 → 권한)', 'err'); return; }
  if (kind === 'video') { try { camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 24 } } }); camTrack = camStream.getVideoTracks()[0]; } catch (_) { toast('카메라를 쓸 수 없어 음성으로 참여해요.'); } }
  const s = sess = {
    target, base, kind, mic, camStream, camTrack, offs: [], timers: [], peerData: {}, caller: !joining, t0: Date.now(), connectedAt: 0, ringKeys: {}, facing: 'user', screen: null, screenStream: null,
    muted: false, hold: false, cam: !!camTrack, speaker: pref('spk', false), volume: pref('vol', 1), rec: false, cc: false, ccLang: pref('ccLang', 'ko-KR'), ccSize: pref('ccSize', 'm'), transcript: [], memo: '', myTs: 0, left: false, wake: null,
    sr: null, srWanted: false, asked: new Set(), quality: pref('q', 'std'), mirror: pref('mirror', true), keys: '', last: null
  };
  s.media = new CallMedia({
    base, me: S.me, stream: mic,
    onSpeak: (uid, on) => s.ui && s.ui.speaking(uid, on), onFrame: (uid, url, w, h) => s.ui && s.ui.frame(uid, url),
    onEvent: (uid, ev) => onEvent(s, uid, ev), onCaption: (uid, c) => onCaption(s, uid, c), onStats: (st) => { s.last = st; s.ui && s.ui.stats(st); }
  });
  try { await s.media.start(); } catch (e) { console.warn(e); toast('통화를 시작하지 못했어요. (소리 장치를 열 수 없어요)', 'err'); await cleanup(false); return; }
  s.media.setQuality(s.quality); s.media.setVolume(s.volume); s.media.setSpeaker(s.speaker);
  s.ui = buildUI(s);
  try {
    if (!joining) await set(R(base + '/info'), { by: S.me, n: S.prof.name, kind, ts: TS(), title: String(target.title || '').slice(0, 60) });
    await set(R(base + '/peers/' + S.me), { ts: TS(), n: S.prof.name, mic: true, cam: s.cam });
    for (const k of ['peers', 'au', 'vi', 'ev', 'cap']) onDisconnect(R(base + '/' + k + '/' + S.me)).remove();
  } catch (e) { console.error(e); toast('통화를 시작하지 못했어요. 권한이나 연결을 확인해 주세요.', 'err'); await cleanup(false); return; }
  if (s.camTrack) await s.media.setCamera(s.camTrack);

  s.offs.push(onChildAdded(R(base + '/peers'), (sn) => {
    const uid = sn.key; if (uid === S.me || !sess) return;
    trackUser(uid); s.peerData[uid] = sn.val(); s.media.addPeer(uid); s.ui.addTile(uid); s.ui.update(uid); s.ui.count(); markConnected(s); clearRingFor(s, uid); peerFlags(s, uid, {});
  }));
  s.offs.push(onChildChanged(R(base + '/peers'), (sn) => { if (sn.key === S.me) return; const prev = s.peerData[sn.key] || {}; s.peerData[sn.key] = sn.val(); s.ui.update(sn.key); peerFlags(s, sn.key, prev); }));
  s.offs.push(onChildRemoved(R(base + '/peers'), (sn) => {
    const uid = sn.key; if (uid === S.me) return;
    s.media.removePeer(uid); delete s.peerData[uid]; s.ui.removeTile(uid); s.ui.count(); updateCaptionNeed(s);
    if (target.type === 'dm' && s.connectedAt) s.timers.push(setTimeout(() => { if (sess === s && !Object.keys(s.peerData).length) leave(); }, 1200));
  }));

  if (!joining && (target.type === 'dm' || target.type === 'gr')) { ringAll(s); s.timers.push(setTimeout(() => { if (sess === s && !s.connectedAt && !Object.keys(s.peerData).length) { toast('받지 않아 통화를 종료했어요.'); leave(); } else if (sess === s) clearRing(s); }, RING_MS)); s.ringStop = ringtone('out'); }
  s.timers.push(setInterval(() => s.ui.tick(), 1000));
  try { if (navigator.wakeLock) s.wake = await navigator.wakeLock.request('screen'); } catch (_) {}
  Calls.onChange && Calls.onChange(true);
  if (window.PalAnalytics) try { window.PalAnalytics.event('pt-call-' + kind + '-' + target.type); } catch (_) {}
};
function ringAll(s) {
  const t = s.target; for (const uid of (t.ringUids || [])) {
    if (uid === S.me || s.peerData[uid]) continue; const key = S.me.slice(0, 10) + '_' + Date.now().toString(36); s.ringKeys[uid] = key;
    set(R('ring/' + uid + '/' + key), { from: S.me, n: S.prof.name, kind: s.kind, type: t.type, id: t.id, title: String(t.title || '').slice(0, 60), ts: TS() }).catch(() => {});
  }
}
// 누군가 받으면 벨소리(발신음)만 멈춰요. 아직 받지 않은 다른 멤버의 벨은 그대로 두고(제한 시간 뒤 정리), 받은 사람의 벨만 지워요
function markConnected(s) { if (s.connectedAt) return; s.connectedAt = Date.now(); if (s.ringStop) { s.ringStop(); s.ringStop = null; } s.ui && s.ui.tick(); }
function clearRingFor(s, uid) { const key = s.ringKeys[uid]; if (key) { remove(R('ring/' + uid + '/' + key)).catch(() => {}); delete s.ringKeys[uid]; } }
// 상대가 바꾼 상태(녹음 · 자막 요청 · 보류)에 반응
function peerFlags(s, uid, prev) {
  const d = s.peerData[uid] || {}, name = d.n || nameOf(uid);
  if (d.rec && !prev.rec) toast(name + '님이 통화 녹음을 시작했어요.'); if (!d.rec && prev.rec) toast(name + '님이 녹음을 끝냈어요.');
  s.ui.badges();
  if (d.cc && !prev.cc) askCaption(s, uid, name);
  if (!d.cc && prev.cc) updateCaptionNeed(s);
}
// ---------- 통화 자막: 각자 자기 말만 받아써서 보내요 (브라우저 음성 인식) ----------
async function askCaption(s, uid, name) {
  if (!SR() || s.srWanted || s.asked.has(uid)) return; s.asked.add(uid);
  const ok = await dialog({ title: '통화 자막 요청', text: name + '님이 통화 자막을 켰어요. 내 말을 글자로 바꿔 모두에게 보여 줄까요? 소리는 브라우저의 음성 인식 서비스(예: Chrome 은 Google)로 처리돼요.', ok: '허용', cancel: '허용 안 함' });
  if (ok && sess === s) { s.srWanted = true; startSR(s); }
}
function updateCaptionNeed(s) { const need = s.cc || Object.values(s.peerData).some((d) => d.cc); if (!need && s.srWanted) { s.srWanted = false; stopSR(s); } }
function startSR(s) {
  const C = SR(); if (!C || s.sr) return;
  const r = new C(); r.lang = s.ccLang; r.continuous = true; r.interimResults = true; s.sr = r; let lastSend = 0;
  r.onresult = (e) => {
    let text = '', fin = false; for (let i = e.resultIndex; i < e.results.length; i++) { text += e.results[i][0].transcript; if (e.results[i].isFinal) fin = true; }
    text = text.trim(); if (!text || s.muted || s.hold) return; const t = Date.now();
    if (fin || t - lastSend > 450) { lastSend = t; s.media.sendCaption(text, fin); }
    onCaption(s, S.me, { t: text, f: fin });
  };
  r.onend = () => { s.sr = null; if (sess === s && s.srWanted) setTimeout(() => startSR(s), 250); };
  r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { s.srWanted = false; toast('음성 인식을 쓸 수 없어요. 권한을 확인해 주세요.', 'err'); } };
  try { r.start(); } catch (_) {}
}
function stopSR(s) { const r = s.sr; s.sr = null; if (r) { r.onend = null; try { r.stop(); } catch (_) {} } }
function onCaption(s, uid, c) {
  const name = uid === S.me ? '나' : ((s.peerData[uid] && s.peerData[uid].n) || nameOf(uid));
  if (c.f) s.transcript.push({ uid, name, t: c.t, ts: Date.now() });
  s.ui && s.ui.caption(uid, name, c.t, !!c.f);
}
function onEvent(s, uid, ev) {
  const name = (s.peerData[uid] && s.peerData[uid].n) || nameOf(uid);
  if (ev.k === 'dtmf') { s.media.tone(ev.v); s.ui.flash(name + ' · 키패드 ' + ev.v); }
}

// ---------- 조작 ----------
async function setFlag(s, patch) { try { await update(R(s.base + '/peers/' + S.me), patch); } catch (_) {} }
Calls.toggleMic = () => { const s = sess; if (!s) return; s.muted = !s.muted; s.media.setMuted(s.muted); s.mic.getAudioTracks().forEach((t) => { t.enabled = !s.muted; }); setFlag(s, { mic: !s.muted }); s.ui.self(); };
Calls.toggleSpeaker = () => { const s = sess; if (!s) return; s.speaker = !s.speaker; s.media.setSpeaker(s.speaker); setPref('spk', s.speaker); s.ui.self(); toast(s.speaker ? '스피커 켜짐 (소리를 크게 들려요)' : '스피커 꺼짐'); };
Calls.toggleHold = () => { const s = sess; if (!s) return; s.hold = !s.hold; s.media.setHold(s.hold); setFlag(s, { hold: s.hold }); s.ui.self(); toast(s.hold ? '통화를 보류했어요. 서로 소리가 들리지 않아요.' : '보류를 풀었어요.'); };
Calls.toggleCam = async () => {
  const s = sess; if (!s) return;
  if (s.cam) { s.cam = false; if (!s.screen) s.media.setCamera(null); if (s.camTrack) s.camTrack.enabled = false; setFlag(s, { cam: false }); s.ui.self(); return; }
  try {
    if (!s.camTrack || s.camTrack.readyState === 'ended') { s.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: s.facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 24 } } }); s.camTrack = s.camStream.getVideoTracks()[0]; }
    s.camTrack.enabled = true; s.cam = true; if (!s.screen) await s.media.setCamera(s.camTrack); setFlag(s, { cam: true }); s.ui.self();
  } catch (e) { toast('카메라를 켤 수 없어요. 권한을 확인해 주세요.', 'err'); }
};
Calls.flip = async () => {
  const s = sess; if (!s || !s.cam) return;
  try { s.facing = s.facing === 'user' ? 'environment' : 'user'; if (s.camTrack) s.camTrack.stop(); s.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: s.facing }, width: { ideal: 640 }, height: { ideal: 480 } } }); s.camTrack = s.camStream.getVideoTracks()[0]; if (!s.screen) await s.media.setCamera(s.camTrack); s.ui.self(); } catch (e) { toast('카메라를 바꿀 수 없어요.', 'err'); }
};
Calls.share = async () => {
  const s = sess; if (!s) return;
  if (s.screen) return stopShare(s);
  if (!navigator.mediaDevices.getDisplayMedia) { toast('이 기기에서는 화면 공유를 지원하지 않아요.', 'err'); return; }
  try { s.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5 } }, audio: false }); s.screen = s.screenStream.getVideoTracks()[0]; s.screen.onended = () => stopShare(s); s.media.screen = true; await s.media.setCamera(s.screen); setFlag(s, { scr: true, cam: true }); s.ui.self(); }
  catch (e) { if (e && e.name !== 'NotAllowedError') toast('화면 공유를 시작하지 못했어요.', 'err'); }
};
async function stopShare(s) { if (!s.screen) return; try { s.screen.stop(); } catch (_) {} s.screen = null; s.media.screen = false; await s.media.setCamera(s.cam && s.camTrack ? s.camTrack : null); setFlag(s, { scr: false, cam: s.cam }); s.ui.self(); }
Calls.toggleRecord = async () => {
  const s = sess; if (!s) return;
  if (!s.rec) {
    if (!(await confirmBox('통화를 녹음할까요?', '참가자 모두에게 「녹음 중」이 표시돼요. 파일은 이 기기에만 저장돼요. 상대의 동의 없이 녹음·공유하면 법적 문제가 될 수 있어요.', '녹음 시작'))) return;
    if (!s.media.startRecord()) { toast('이 브라우저는 녹음을 지원하지 않아요.', 'err'); return; }
    s.rec = true; setFlag(s, { rec: true }); s.ui.self(); s.ui.badges(); toast('녹음을 시작했어요.');
  } else await stopRec(s);
};
async function stopRec(s) {
  if (!s.rec) return; s.rec = false; setFlag(s, { rec: false }); const r = await s.media.stopRecord(); s.ui && (s.ui.self(), s.ui.badges());
  if (!r || !r.blob.size) { toast('녹음된 내용이 없어요.', 'err'); return; }
  const d = new Date(), pad = (n) => String(n).padStart(2, '0'), name = `purpletalk-call_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.${r.ext}`;
  const url = URL.createObjectURL(r.blob), a = h('a', { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('녹음 파일을 저장했어요 (' + fmtDur(r.sec) + ')');
}
Calls.toggleCaptions = () => {
  const s = sess; if (!s) return; s.cc = !s.cc; setFlag(s, { cc: s.cc }); s.ui.self(); s.ui.badges();
  if (s.cc) { if (SR()) { s.srWanted = true; startSR(s); toast('통화 자막을 켰어요. 말하는 사람이 허용하면 글자가 나타나요.'); } else toast('이 브라우저는 내 말 받아쓰기를 지원하지 않아요. 상대가 보낸 자막만 보여요.'); }
  else { updateCaptionNeed(s); s.ui.clearCaptions(); }
};
Calls.hangup = () => leave();
Calls.sendDigit = (d) => { const s = sess; if (!s) return; s.media.tone(d); s.media.sendEvent('dtmf', d); s.keys += d; s.ui.keys(); };

function clearRing(s) { for (const [uid, key] of Object.entries(s.ringKeys)) remove(R('ring/' + uid + '/' + key)).catch(() => {}); s.ringKeys = {}; }
async function leave() { return cleanup(true); }
async function cleanup(log) {
  const s = sess; if (!s || s.left) return; s.left = true; sess = null;
  s.timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); s.offs.forEach((f) => { try { f(); } catch (_) {} });
  if (s.ringStop) s.ringStop(); clearRing(s); stopSR(s);
  if (s.rec) { try { sess = s; await stopRec(s); } finally { sess = null; } }
  try { if (s.media) await s.media.stop(); } catch (_) {}
  try { [s.mic, s.camStream, s.screenStream].forEach((st) => st && st.getTracks().forEach((t) => t.stop())); } catch (_) {}
  try { if (s.wake) s.wake.release(); } catch (_) {}
  const sec = s.connectedAt ? (Date.now() - s.connectedAt) / 1000 : 0;
  try {
    for (const k of ['peers', 'au', 'vi', 'ev', 'cap']) await onDisconnect(R(s.base + '/' + k + '/' + S.me)).cancel().catch(() => {});
    await remove(R(s.base + '/peers/' + S.me));
    const left = (await get(R(s.base + '/peers'))).val() || {};
    if (!Object.keys(left).length) {
      await remove(R(s.base + '/info')).catch(() => {});
      if (log && s.target.log) { // 마지막으로 나가는 사람이 통화 기록 한 줄을 남겨요
        const label = s.kind === 'video' ? '영상 통화' : '음성 통화';
        if (sec > 0) s.target.log(label + ' ' + fmtDur((Date.now() - s.t0) / 1000) + ' · 종료'); else if (s.caller) s.target.log('부재중 ' + label);
      }
    }
  } catch (e) { console.warn('leave', e); }
  s.ui && s.ui.close(); Calls.onChange && Calls.onChange(false);
}

// ---------- 통화 화면 ----------
function ensureRoot() { if (!root) { root = h('div', { id: 'call-root' }); document.body.appendChild(root); } return root; }
const avatarEl = (u, size) => { const d = h('div', { class: 'avatar', style: { width: size + 'px', height: size + 'px', fontSize: size / 2.4 + 'px' } }); if (u && u.photo) d.appendChild(h('img', { src: u.photo, alt: '', referrerpolicy: 'no-referrer' })); else d.textContent = ((u && u.name) || '?').charAt(0).toUpperCase(); return d; };
const pct = (v) => Math.round(v * 100) + '%';
function buildUI(s) {
  const tiles = new Map(), capLines = new Map(); let spot = '', keypadOpen = false, fnOpen = false, infoEl = null;
  const grid = h('div', { class: 'call-grid', 'data-n': '1' });
  const sub = h('small', { class: 'call-sub', text: '연결 중…' });
  const badges = h('div', { class: 'call-badges' });
  const flashEl = h('div', { class: 'call-flash', hidden: true });
  const capBar = h('div', { class: 'cap-bar cap-sz-' + s.ccSize, 'aria-live': 'polite' });
  const keyDisp = h('div', { class: 'kp-disp', text: ' ' });
  const kp = h('div', { class: 'keypad', hidden: true }, h('div', { class: 'kp-top' }, keyDisp, h('button', { type: 'button', class: 'kp-x', 'aria-label': '지우기', onclick: () => { s.keys = s.keys.slice(0, -1); api.keys(); } }, icon('x', 18))),
    h('div', { class: 'kp-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((d) => h('button', { type: 'button', class: 'kp-k', text: d, onclick: () => Calls.sendDigit(d) }))), h('button', { type: 'button', class: 'btn kp-close', onclick: () => api.keypad(false) }, '닫기'));
  const fb = (name, label, fn) => { const b = h('button', { type: 'button', class: 'fn', onclick: fn }, h('span', { class: 'fn-ic' }, icon(name, 24)), h('span', { class: 'fn-l', text: label })); b.setIcon = (n) => { b.querySelector('.fn-ic').replaceChildren(icon(n, 24)); }; b.setLabel = (t) => { b.querySelector('.fn-l').textContent = t; }; return b; };
  const B = {
    speaker: fb('speaker', '스피커', Calls.toggleSpeaker), volume: fb('volume', '볼륨', () => volumeSheet(s)), mute: fb('mic', '내 소리 차단', Calls.toggleMic), rec: fb('rec', '녹음', Calls.toggleRecord),
    cc: fb('cc', '통화 자막', Calls.toggleCaptions), assist: fb('wand', '통화 어시스트', () => assistSheet(s, api)), keypad: fb('keypad', '키패드', () => api.keypad(true)), more: fb('more', '더보기', () => moreSheet(s, api)), video: fb('video', '영상 통화', Calls.toggleCam)
  };
  const fnGrid = h('div', { class: 'fn-grid' }, Object.values(B));
  const q = (name, label, fn, cls = '') => h('button', { type: 'button', class: 'cbtn ' + cls, 'aria-label': label, title: label, onclick: fn }, icon(name, 22));
  const qMic = q('mic', '내 소리 차단', Calls.toggleMic), qCam = q('video', '카메라', Calls.toggleCam), qFlip = mobileUA() ? q('flip', '카메라 전환', Calls.flip) : null;
  const qShare = (!mobileUA() && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) ? q('screen', '화면 공유', Calls.share) : null, qFn = q('grid', '기능', () => { fnOpen = !fnOpen; el.classList.toggle('fn-open', fnOpen); });
  const quick = h('div', { class: 'quick' }, qMic, qCam, qFlip, qShare, qFn);
  const end = h('button', { type: 'button', class: 'cbtn end big', 'aria-label': '통화 종료', title: '통화 종료', onclick: () => leave() }, icon('phoneOff', 28));
  const mini = h('button', { type: 'button', class: 'cbtn ghost', 'aria-label': '작게 보기', title: '작게 보기', onclick: () => api.hide() }, icon('back', 22));
  const el = h('div', { class: 'call voice-ui', role: 'dialog', 'aria-label': '통화 화면' },
    h('div', { class: 'call-top' }, mini, h('div', { class: 'call-title' }, h('b', { text: s.target.title || '통화' }), sub), badges, h('span', { class: 'call-n' })), flashEl, grid, capBar, kp, h('div', { class: 'call-ctl' }, fnGrid, quick, h('div', { class: 'end-row' }, end)));
  const pill = h('button', { type: 'button', class: 'call-pill', onclick: () => api.show() }, icon('phone', 16), h('span', { class: 'call-pill-t', text: '통화 중' }), h('span', { class: 'call-pill-x', text: '열기' }));
  ensureRoot().append(el, pill); pill.hidden = true;

  function tile(uid) {
    if (tiles.has(uid)) return tiles.get(uid);
    const me = uid === S.me, vid = me ? h('video', { class: 'vid', autoplay: true, playsinline: true, muted: true }) : h('img', { class: 'vid', alt: '' }); if (me) vid.muted = true;
    const av = h('div', { class: 'tile-av' }, avatarEl(me ? S.prof : userOf(uid), 84));
    const name = h('div', { class: 'tile-name' }, h('span', { class: 'tn', text: me ? '나' : nameOf(uid) }), h('span', { class: 'tmic', hidden: true }, icon('micOff', 14)), h('span', { class: 'thold', hidden: true }, icon('pause', 14)), h('span', { class: 'trec', hidden: true }, icon('rec', 14)));
    const t = h('div', { class: 'tile' + (me ? ' self' : '') + ' cam-off', 'data-uid': uid, onclick: () => { spot = spot === uid ? '' : uid; grid.dataset.spot = spot; tiles.forEach((x, id) => x.el.classList.toggle('spot', spot === id)); } }, vid, av, name);
    tiles.set(uid, { el: t, vid, av, name }); grid.appendChild(t); return tiles.get(uid);
  }
  const anyCam = () => s.cam || s.screen || Object.values(s.peerData).some((d) => d.cam);
  function relayout() { const n = tiles.size; grid.dataset.n = String(Math.min(n, 9)); grid.classList.toggle('pip', n === 2 && anyCam()); el.classList.toggle('video-ui', anyCam()); el.classList.toggle('voice-ui', !anyCam()); }
  const api = {
    show() { el.hidden = false; el.classList.add('on'); pill.hidden = true; },
    hide() { el.classList.remove('on'); setTimeout(() => { if (sess) { el.hidden = true; pill.hidden = false; } }, 200); },
    close() { el.remove(); pill.remove(); },
    addTile(uid) { tile(uid); relayout(); },
    removeTile(uid) { const t = tiles.get(uid); if (t) { t.el.remove(); tiles.delete(uid); } if (spot === uid) { spot = ''; grid.dataset.spot = ''; } const c = capLines.get(uid); if (c) { c.remove(); capLines.delete(uid); } relayout(); },
    frame(uid, url) { const t = tiles.get(uid); if (!t) return; if (url) { t.vid.src = url; t.el.classList.add('has-frame'); } else t.el.classList.remove('has-frame'); },
    speaking(uid, on) { const t = tiles.get(uid); if (t) t.el.classList.toggle('speaking', !!on); },
    update(uid) {
      const d = s.peerData[uid] || {}, t = tile(uid), u = userOf(uid);
      t.name.querySelector('.tn').textContent = d.n || (u && u.name) || '참가자'; t.name.querySelector('.tmic').hidden = d.mic !== false; t.name.querySelector('.thold').hidden = !d.hold; t.name.querySelector('.trec').hidden = !d.rec;
      t.el.classList.toggle('cam-off', !d.cam); t.el.classList.toggle('scr', !!d.scr); t.el.classList.toggle('held', !!d.hold); t.av.replaceChildren(avatarEl(u || { name: d.n }, 84)); relayout();
    },
    self() {
      const t = tile(S.me), showVid = (s.cam && s.camTrack) || s.screen;
      const want = s.screen ? new MediaStream([s.screen]) : (s.cam && s.camTrack ? new MediaStream([s.camTrack]) : null); if (t.vid.srcObject !== want && (want || t.vid.srcObject)) t.vid.srcObject = want; if (want && t.vid.play) t.vid.play().catch(() => {});
      t.el.classList.toggle('cam-off', !showVid); t.el.classList.toggle('scr', !!s.screen); t.el.classList.toggle('mirror', s.mirror && !s.screen); t.el.classList.toggle('held', s.hold);
      t.name.querySelector('.tmic').hidden = !s.muted ? true : false; t.name.querySelector('.thold').hidden = !s.hold; t.name.querySelector('.trec').hidden = !s.rec;
      const on = (b, v) => b.classList.toggle('on', !!v);
      B.speaker.setIcon(s.speaker ? 'speaker' : 'speakerOff'); on(B.speaker, s.speaker); B.volume.setLabel('볼륨 ' + pct(s.media.volume)); B.mute.setIcon(s.muted ? 'micOff' : 'mic'); B.mute.setLabel(s.muted ? '내 소리 차단 중' : '내 소리 차단'); on(B.mute, s.muted);
      B.rec.setLabel(s.rec ? '녹음 중' : '녹음'); on(B.rec, s.rec); B.rec.classList.toggle('rec-on', s.rec); on(B.cc, s.cc); B.cc.setLabel(s.cc ? '자막 켜짐' : '통화 자막'); B.video.setIcon(s.cam ? 'video' : 'videoOff'); B.video.setLabel(s.cam ? '카메라 끄기' : '영상 통화'); on(B.video, s.cam);
      qMic.replaceChildren(icon(s.muted ? 'micOff' : 'mic', 22)); qMic.classList.toggle('off', s.muted); qCam.replaceChildren(icon(s.cam ? 'video' : 'videoOff', 22)); qCam.classList.toggle('off', !s.cam); if (qShare) qShare.classList.toggle('on', !!s.screen);
      el.classList.toggle('held-me', s.hold); relayout(); api.badges();
    },
    badges() {
      const b = []; const rec = s.rec || Object.values(s.peerData).some((d) => d.rec), cc = s.cc || Object.values(s.peerData).some((d) => d.cc);
      if (rec) b.push(h('span', { class: 'cb rec' }, icon('rec', 12), ' REC')); if (cc) b.push(h('span', { class: 'cb' }, 'CC')); if (s.hold) b.push(h('span', { class: 'cb' }, '보류')); if (s.quality === 'save') b.push(h('span', { class: 'cb' }, '절약'));
      badges.replaceChildren(...b);
    },
    count() { el.querySelector('.call-n').textContent = (Object.keys(s.peerData).length + 1) + '명'; relayout(); },
    tick() {
      const t = s.connectedAt ? fmtDur((Date.now() - s.connectedAt) / 1000) : (s.caller && !Object.keys(s.peerData).length ? '상대를 기다리는 중…' : '연결 중…');
      sub.textContent = (s.kind === 'video' ? '영상 · ' : '음성 · ') + t + (s.hold ? ' · 보류 중' : ''); pill.querySelector('.call-pill-t').textContent = (s.target.title || '통화') + ' · ' + t;
    },
    stats(st) { if (infoEl && infoEl.isConnected) infoEl.update(st); },
    setInfo(e) { infoEl = e; },
    flash(text) { flashEl.textContent = text; flashEl.hidden = false; clearTimeout(flashEl.t); flashEl.t = setTimeout(() => { flashEl.hidden = true; }, 2500); },
    keypad(open) { keypadOpen = open; kp.hidden = !open; el.classList.toggle('kp-open', open); },
    keys() { keyDisp.textContent = s.keys.slice(-18) || ' '; },
    caption(uid, name, text, fin) {
      let l = capLines.get(uid); if (!l) { l = h('div', { class: 'cap-l' }, h('b', { class: 'cap-n' }), h('span', { class: 'cap-t' })); capLines.set(uid, l); capBar.appendChild(l); }
      l.querySelector('.cap-n').textContent = name; l.querySelector('.cap-t').textContent = text; l.classList.toggle('fin', fin); clearTimeout(l.t); l.t = setTimeout(() => { l.remove(); capLines.delete(uid); }, fin ? 5000 : 7000);
    },
    clearCaptions() { capLines.forEach((l) => l.remove()); capLines.clear(); }
  };
  tile(S.me); api.self(); api.count(); api.tick(); el.classList.add('on'); return api;
}

// ---------- 시트: 볼륨 · 어시스트 · 더보기 · 정보 ----------
function volumeSheet(s) {
  const val = h('b', { text: pct(s.media.volume) }), rng = h('input', { type: 'range', min: 0, max: 200, step: 5, value: Math.round(s.media.volume * 100), 'aria-label': '볼륨', oninput: () => { s.volume = rng.value / 100; s.media.setVolume(s.volume); setPref('vol', s.volume); val.textContent = pct(s.volume); s.ui.self(); } });
  const spk = h('input', { type: 'checkbox', class: 'switch', checked: s.speaker, onchange: (e) => { if (e.target.checked !== s.speaker) Calls.toggleSpeaker(); } });
  sheet('볼륨', h('div', { class: 'stack' }, h('div', { class: 'srow' }, icon('volume', 20), rng, val), h('label', { class: 'srow' }, h('div', null, h('b', { text: '스피커 (큰 소리)' }), h('small', { class: 'muted', text: '켜면 상대 소리를 더 크게 들어요. 이어폰·헤드셋을 쓰면 울림이 줄어요.' })), spk)));
}
function assistSheet(s, api) {
  const sw = (label, sub, on, fn) => h('label', { class: 'srow' }, h('div', null, h('b', { text: label }), h('small', { class: 'muted', text: sub })), h('input', { type: 'checkbox', class: 'switch', checked: on, onchange: (e) => fn(e.target.checked) }));
  const applyC = (k, v) => { setPref(k, v); const tr = s.mic.getAudioTracks()[0]; if (tr && tr.applyConstraints) tr.applyConstraints({ echoCancellation: pref('ec', true), noiseSuppression: pref('ns', true), autoGainControl: pref('agc', true) }).catch(() => {}); };
  const memo = h('textarea', { class: 'inp', rows: 3, maxlength: 1500, placeholder: '통화 중 메모' }); memo.value = s.memo; memo.addEventListener('input', () => { s.memo = memo.value; });
  const size = h('div', { class: 'seg' }, [['s', '작게'], ['m', '보통'], ['l', '크게']].map(([k, t]) => h('button', { type: 'button', class: s.ccSize === k ? 'on' : '', onclick: (e) => { s.ccSize = k; setPref('ccSize', k); e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); document.querySelector('.cap-bar').className = 'cap-bar cap-sz-' + k; } }, t)));
  const lang = h('select', { class: 'inp', 'aria-label': '자막 언어', onchange: () => { s.ccLang = lang.value; setPref('ccLang', s.ccLang); if (s.sr) { stopSR(s); if (s.srWanted) startSR(s); } } }, [['ko-KR', '한국어'], ['en-US', 'English'], ['ja-JP', '日本語'], ['zh-CN', '中文']].map(([v, t]) => h('option', { value: v, text: t, selected: s.ccLang === v })));
  const text = () => s.transcript.map((x) => `[${fmtTime(x.ts)}] ${x.name}: ${x.t}`).join('\n');
  const post = (t, label) => { if (!t.trim()) { toast('남길 내용이 없어요.', 'err'); return; } if (s.target.post) { s.target.post(t.slice(0, 1900)).then(() => toast(label + '을 대화방에 남겼어요.')).catch(() => toast('남기지 못했어요.', 'err')); } else toast('이 방에는 남길 수 없어요.', 'err'); };
  sheet('통화 어시스트', h('div', { class: 'stack' },
    sw('소음 제거', '배경 소음을 줄여요', pref('ns', true), (v) => applyC('ns', v)), sw('에코 제거', '스피커 소리가 마이크로 다시 들어가는 걸 줄여요', pref('ec', true), (v) => applyC('ec', v)), sw('자동 볼륨', '내 목소리 크기를 알맞게 맞춰요', pref('agc', true), (v) => applyC('agc', v)),
    sw('작은 소리 키우기', '상대 목소리가 작을 때 더 또렷하게 들려요', s.media.boost, (v) => s.media.setBoost(v)), h('hr'),
    h('div', { class: 'srow' }, h('div', null, h('b', { text: '자막 글자 크기' }), h('small', { class: 'muted', text: SR() ? '통화 자막 버튼으로 켜요' : '이 브라우저는 내 말 받아쓰기를 지원하지 않아요' })), size), h('label', { class: 'fld' }, h('span', { text: '내 말 받아쓰기 언어' }), lang), h('hr'),
    h('label', { class: 'fld' }, h('span', { text: '통화 메모' }), memo),
    h('div', { class: 'row-c' }, h('button', { type: 'button', class: 'btn', onclick: () => post('[통화 메모]\n' + memo.value, '메모') }, '메모를 대화방에 남기기'), h('button', { type: 'button', class: 'btn', onclick: () => post('[통화 자막 기록]\n' + text(), '자막 기록') }, '자막 기록을 대화방에 남기기'),
      h('button', { type: 'button', class: 'btn', onclick: () => { const t = text() || '(자막 기록이 없어요)'; const u = URL.createObjectURL(new Blob([t], { type: 'text/plain;charset=utf-8' })), a = h('a', { href: u, download: 'purpletalk-captions.txt' }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); } }, '자막 기록 저장')),
    h('p', { class: 'muted small', text: '실시간 통역은 번역 서비스 연결이 필요해 아직 지원하지 않아요.' })), { wide: true });
}
function moreSheet(s, api) {
  let L; const it = (name, label, fn) => h('button', { type: 'button', class: 'more-i', onclick: () => { L.close(); fn(); } }, icon(name, 22), h('span', { text: label }));
  const grid = h('div', { class: 'more-grid' },
    it('info', '통화 정보', () => infoSheet(s, api)), it('settings', '음질 · 화질', () => qualitySheet(s)), it('headset', '소리 장치', () => deviceSheet(s)), it('users', '참가자 · 개별 볼륨', () => peersSheet(s)),
    it('pause', s.hold ? '보류 풀기' : '보류', Calls.toggleHold), it('userPlus', '다시 부르기', () => { ringAll(s); toast('아직 들어오지 않은 사람에게 다시 전화를 걸었어요.'); }),
    (!mobileUA() && navigator.mediaDevices.getDisplayMedia) ? it('screen', s.screen ? '화면 공유 끄기' : '화면 공유', Calls.share) : null, it('flip', s.mirror ? '거울 모드 끄기' : '거울 모드', () => { s.mirror = !s.mirror; setPref('mirror', s.mirror); s.ui.self(); }),
    mobileUA() ? it('flip', '카메라 전환', Calls.flip) : null, it('chat', '대화방 보기', () => s.ui.hide()), document.fullscreenEnabled ? it('screen', '전체 화면', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }) : null);
  L = sheet('더보기', grid, { wide: true });
}
function infoSheet(s, api) {
  const rows = { lat: h('b'), up: h('b'), down: h('b'), peers: h('b'), fps: h('b') };
  const row = (l, e) => h('div', { class: 'srow' }, h('span', { class: 'muted', text: l }), e);
  const box = h('div', { class: 'stack' }, row('소리 지연', rows.lat), row('보내는 데이터', rows.up), row('받는 데이터', rows.down), row('참가자', rows.peers), row('내 영상 프레임', rows.fps), h('p', { class: 'muted small', text: '중계 서버 없이 Firebase DB 로 소리·영상 조각을 주고받아요. 지연은 약 0.5~1초, 사용량은 참가자 수와 음질·화질에 따라 늘어요.' }));
  box.update = (st) => { rows.lat.textContent = st.lat ? Math.round(st.lat) + ' ms' : '-'; rows.up.textContent = st.up.toFixed(1) + ' KB/s'; rows.down.textContent = st.down.toFixed(1) + ' KB/s'; rows.peers.textContent = st.peers + '명'; rows.fps.textContent = st.fps + ' 장/초'; };
  box.update(s.last || { lat: 0, up: 0, down: 0, peers: s.media.peers.size, fps: 0 }); api.setInfo(box); sheet('통화 정보', box);
}
function qualitySheet(s) {
  let L; const row = (k) => h('button', { type: 'button', class: 'pick-row' + (s.quality === k ? ' on' : ''), onclick: () => { s.quality = k; setPref('q', k); s.media.setQuality(k); s.ui.badges(); L.close(); toast('음질·화질: ' + QUALITY[k].label); } }, h('span', { class: 'grow' }, h('b', { text: QUALITY[k].label }), h('small', { class: 'muted', text: ({ save: '전화 음질(8kHz) · 작은 영상 4장/초 · 데이터 가장 적게', std: '표준 음질(16kHz) · 영상 6장/초', high: '표준 음질 · 영상 10장/초 · 데이터 많이' })[k] })), s.quality === k ? icon('check', 18) : null);
  L = sheet('음질 · 화질', h('div', { class: 'pick-list' }, ['save', 'std', 'high'].map(row)));
}
async function deviceSheet(s) {
  let devs = []; try { devs = await navigator.mediaDevices.enumerateDevices(); } catch (_) {}
  const outs = devs.filter((d) => d.kind === 'audiooutput'), ins = devs.filter((d) => d.kind === 'audioinput'); let L;
  const sel = (list, label, fn) => h('label', { class: 'fld' }, h('span', { text: label }), h('select', { class: 'inp', onchange: (e) => fn(e.target.value) }, list.map((d, i) => h('option', { value: d.deviceId, text: d.label || (label + ' ' + (i + 1)) }))));
  const body = h('div', { class: 'stack' },
    ins.length ? sel(ins, '마이크', async (id) => { try { const st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, echoCancellation: pref('ec', true), noiseSuppression: pref('ns', true), autoGainControl: pref('agc', true) } }); s.mic.getTracks().forEach((t) => t.stop()); s.mic = st; s.media.replaceMic(st); st.getAudioTracks().forEach((t) => { t.enabled = !s.muted; }); toast('마이크를 바꿨어요.'); } catch (_) { toast('마이크를 바꿀 수 없어요.', 'err'); } }) : null,
    (outs.length && s.media.audioEl && s.media.audioEl.setSinkId) ? sel(outs, '스피커 · 이어폰', async (id) => { try { await s.media.setSink(id); toast('소리 나오는 곳을 바꿨어요.'); } catch (_) { toast('바꿀 수 없어요.', 'err'); } }) : h('p', { class: 'muted small', text: '이 브라우저는 소리 나오는 곳을 고를 수 없어요. 기기 설정에서 바꿔 주세요.' }));
  L = sheet('소리 장치', body);
}
function peersSheet(s) {
  const ids = Object.keys(s.peerData); const rows = ids.length ? ids.map((uid) => {
    const d = s.peerData[uid], u = userOf(uid) || { name: d.n }, P = s.media.peers.get(uid) || {};
    const rng = h('input', { type: 'range', min: 0, max: 200, step: 10, value: Math.round((P.vol == null ? 1 : P.vol) * 100), 'aria-label': (d.n || '') + ' 볼륨', oninput: () => s.media.setPeerVolume(uid, rng.value / 100) });
    const mute = h('button', { type: 'button', class: 'btn sm', onclick: (e) => { const m = !(s.media.peers.get(uid) || {}).muted; s.media.setPeerMuted(uid, m); e.currentTarget.textContent = m ? '소리 켜기' : '소리 끄기'; } }, P.muted ? '소리 켜기' : '소리 끄기');
    return h('div', { class: 'mrow' }, avatarEl(u, 38), h('div', { class: 'grow' }, h('b', { text: d.n || u.name }), rng), mute);
  }) : [h('div', { class: 'empty-s', text: '아직 다른 참가자가 없어요' })];
  sheet('참가자 · 개별 볼륨', h('div', { class: 'mlist' }, rows));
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
