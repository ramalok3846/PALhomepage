// PALAttend — PAL 아카데미 출결에 붙는 앱 전화 · ARS · 폭언 대응 서버 API (POST /api/pal-attend) — 유료 · 결제 기능은 없어요
// Vercel(api/pal-attend.js) · Cloudflare Worker(lib/worker-api.mjs) 가 같이 써요.
//
// 출결 · 학부모 알림 자체는 기존 PAL 아카데미 데이터를 그대로 써요 (키오스크 · 출석부 → data/{aid}/attend · checkins · pfeed). 여기서 하는 일:
//   · 앱 ↔ 앱 통화(WebRTC 신호 교환)  · ARS 설정  · 남긴 음성/글 메시지  · 폭언 대응 기록  · 시스템 관리자 기능
//   앱 전화는 학원이 설정(설정 › 출결 · 전화)에서 켜야 해요: data/{aid}/ui/calls === true
//
// 누가 부르나
//   학부모 앱(/palparents/)  본문에 token (/api/pal-parents 에서 받은 토큰 — 학생번호 · 전화번호 뒤 4자리 로그인 모두)  → config · poll · today · callStart · callPoll · callAccept · callEnd · signal · vm
//   학원 직원(/palacademy/)  Authorization: Bearer Firebase ID 토큰 + aid                                      → 아래 STAFF 목록
//   시스템 관리자            같은 Bearer, admins/{uid}=true — 어느 학원이든 직원처럼 쓸 수 있고adminList · adminSetConfig 를 써요
//
// 저장 위치 (palacademy/ 아래 — 데이터베이스 규칙에 없는 곳이라 브라우저는 못 읽고 서버만 읽고 써요)
//   attcfg                      {ice:[{urls,username?,credential?}], downloads:{parentApk,parentExe,attendApk,attendExe,ios}}   시스템 관리자가 정하는 연결 설정
//   att/{aid}/ars               ARS 설정 (sanitizeArs 참고)
//   att/{aid}/hb/{sid}          {at}      학부모 앱이 마지막으로 연결된 시간
//   att/{aid}/staffHb/{uid}     {at, name, rest}   직원 화면이 마지막으로 연결된 시간 · 휴식(업무 일시 중단) 끝나는 시간
//   att/{aid}/calls/{id}        통화 한 건 (신호 교환용)     att/{aid}/queue/{id} 상담원 대기열     att/{aid}/ring/{sid} 직원이 거는 중인 통화
//   att/{aid}/vm/{id}           {sid, name, text?, audio?, secs, at, read}   ARS 메시지 남기기 (글은 PAL 아카데미 메시지함에도 들어가요)
//   att/{aid}/incidents/{id}    {at, sid, name, step, note, uid}             폭언 대응 기록 (산업안전보건법 제41조 대응 자료)
//   att/{aid}/calls/{id}/rtd/{a|b}/{조각번호}  {d: 소리 조각(base64), at}   데이터 통화(중계) 소리 조각 — 최근 12개만 남기고 통화가 끝나면 지워요
//   att/{aid}/rec/{id}          {at, sid, name, dir, secs, parts, bytes, by}      통화 녹음 정보 (원장 · 실장만 듣기)    att/{aid}/recData/{id}/{n}  녹음 조각(base64, webm/opus)
//   att/{aid}/tts/{hash}        {a: mp3 base64, n, at, d?}   ARS 음성 팩 (학원 ARS 문구를 신경망 음성으로 미리 만든 것)    att/{aid}/ttsIdx/{hash}  1 | {d:1} (d = 즉석 생성)
// 음성 팩은 Google Cloud Text-to-Speech 로 만들어요: 환경변수 GOOGLE_TTS_API_KEY(키) 또는 서비스 계정(Cloud Text-to-Speech API 를 켜 두면 돼요). 없으면 기기 음성으로 읽어요.
'use strict';
const base = require('./admin-accounts-core.js');
const pp = require('./pal-parents-core.js');

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const AID_RE = /^[A-Za-z0-9]{6,24}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
const KST = 9 * 3600e3;
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const int = (v, a, b, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= a && n <= b ? n : d; };
const dayKey = pp.dayKey;
const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const hm = (t) => { const d = new Date(t + KST); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
const getv = async (db, p) => (await db.ref(p).get()).val();
const getLast = async (db, p, n) => { try { return (await db.ref(p).limitToLast(n).get()).val() || {}; } catch (e) { return (await getv(db, p)) || {}; } };
const softv = (db, p) => getv(db, p).catch((e) => { console.error('pal-attend soft read failed', p, e && e.message); return null; });
const entries = (o) => Object.keys(o || {}).map((k) => [k, o[k]]).filter(([, v]) => v && typeof v === 'object');
const ST = ['in', 'late', 'early', 'absent', 'excused'];
const RING_MS = 45e3, ONLINE_MS = 25e3;

/* ---------- ARS 기본 문구 · 산업안전보건법 제41조(고객응대근로자 보호) 대응 ----------
 * 법 제41조 · 시행규칙 제41조 제1호: 고객이 폭언 등을 하지 않도록 요청하는 문구를 게시하거나 음성으로 안내해야 해요.
 * 아래 문구는 참고용 기본값이에요. 학원 사정에 맞게 고칠 수 있고, 법률 자문은 아니에요. */
const LEGAL = {
  on: true,
  // 산업안전보건법 · 폭언 대응 · 통화 녹음 안내 (통화를 녹음할 때는 시작할 때 꼭 알려야 해요). 법률 자문이 아니니 학원 상황에 맞는지 확인하세요.
  notice: '산업안전보건법에 따라 상담 직원은 폭언 등으로부터 보호됩니다. 폭언, 욕설, 성희롱 등 과도한 언행이 계속되면 통화가 종료될 수 있으며, 상담 품질 관리와 직원 보호를 위해 이 통화는 녹음됩니다.',
  record: true, recordText: '이 통화는 녹음됩니다.', recDays: 30,
  warn1: '상담 직원 보호를 위해 안내드립니다. 폭언이나 욕설은 삼가 주세요. 계속되면 통화를 종료합니다.',
  warn2: '폭언이 계속되어 통화를 종료합니다. 차분히 말씀하실 수 있을 때 다시 연락해 주세요.',
};
function defaultArs(name) {
  return {
    enabled: true,
    greeting: `${name || 'PAL 아카데미'}에 전화 주셔서 감사합니다.`,
    hours: { on: false, start: '09:00', end: '22:00', days: [1, 2, 3, 4, 5, 6] },
    outOfHours: '지금은 상담 시간이 아닙니다. 메시지를 남겨 주시면 확인 후 연락드릴게요.',
    noStaff: '지금은 모든 상담 직원이 통화 중이거나 자리를 비웠습니다. 잠시 후 다시 걸어 주시거나 메시지를 남겨 주세요.',
    waitSec: 30, idleSec: 8, maxRepeat: 2, voice: { gender: 'female', rate: 1 },
    legal: Object.assign({}, LEGAL),
    nodes: {
      root: { say: '오늘 출결을 확인하시려면 1번, 학원 안내는 2번, 수업과 상담 문의는 3번, 메시지를 남기시려면 9번, 상담 직원 연결은 0번을 눌러 주세요.', keys: {
        '1': { label: '오늘 출결 확인', a: { t: 'attend' } },
        '2': { label: '학원 안내', a: { t: 'info', say: '학원 운영 시간과 위치는 학원 앱의 학원 정보에서 확인하실 수 있습니다.' } },
        '3': { label: '수업 · 상담 문의', a: { t: 'goto', to: 'consult' } },
        '9': { label: '메시지 남기기', a: { t: 'vm' } },
        '0': { label: '상담 직원 연결', a: { t: 'connect', dept: '' } },
      } },
      consult: { say: '상담 직원과 통화하시려면 1번, 메시지를 남기시려면 2번, 이전 메뉴로 돌아가시려면 별표를 눌러 주세요.', keys: {
        '1': { label: '상담 직원 연결', a: { t: 'connect', dept: '상담' } },
        '2': { label: '메시지 남기기', a: { t: 'vm' } },
      } },
    },
  };
}
/* 음성 팩 문구 목록: 학부모 앱 · 학원 화면이 ARS 에서 읽는 모든 문구. 화면 쪽 표준 문구(palattend/js/ars.js 의 STD)와 글자까지 똑같아야 미리 만든 음성을 써요. 다르면 즉석 생성/기기 음성으로 대신해요. */
const STD = { wrong: '잘못 누르셨습니다.', soon: '준비 중인 메뉴입니다.', idle: '입력이 없어 통화를 종료합니다. 이용해 주셔서 감사합니다.', thanks: '이용해 주셔서 감사합니다.', vmAsk: '삐 소리가 나면 메시지를 남겨 주세요. 말씀을 마치셨으면 샵 버튼을 눌러 주세요.', vmOk: '메시지가 전달되었습니다. 이용해 주셔서 감사합니다.', vmFail: '메시지를 남기지 못했습니다. 이용해 주셔서 감사합니다.', busy: '상담 직원이 지금 통화할 수 없습니다.', noAttend: '출결 정보를 불러오지 못했습니다.' };
/** 상담 직원 연결 안내. 부서 이름에 “상담”이 이미 들어 있으면 또 붙이지 않아요 (“상담 상담 직원” 처럼 겹쳐 들리던 문제). palattend/js/ars.js 의 connectSay 와 글자까지 같아야 해요 */
const connectSay = (dept) => { const d = String(dept || '').replace(/\s+/g, ' ').trim(); const who = !d ? '상담 직원' : /상담/.test(d) ? d.replace(/\s*(직원|담당자?|팀)$/, '') + ' 직원' : /(직원|담당자?|팀)$/.test(d) ? d : d + ' 상담 직원'; return `${who.replace(/상담( 상담)+/g, '상담')}${/팀$/.test(who) ? '을' : /직원$/.test(who) ? '을' : /담당자?$/.test(who) ? '를' : '을'} 연결합니다. 잠시만 기다려 주세요.`; };
const A_TYPES = ['goto', 'connect', 'info', 'vm', 'attend', 'hangup', 'repeat'];
function sanitizeArs(x, name) {
  const d = defaultArs(name); x = x && typeof x === 'object' ? x : {};
  const out = { enabled: x.enabled !== false, greeting: x.greeting === undefined || x.greeting === null ? d.greeting : str(x.greeting, 200), outOfHours: str(x.outOfHours || d.outOfHours, 300), noStaff: str(x.noStaff || d.noStaff, 300),
    waitSec: int(x.waitSec, 10, 60, d.waitSec), idleSec: int(x.idleSec, 4, 20, d.idleSec), maxRepeat: int(x.maxRepeat, 0, 5, d.maxRepeat) };
  const h = x.hours || {};
  out.hours = { on: !!h.on, start: toMin(h.start) === null ? '09:00' : str(h.start, 5), end: toMin(h.end) === null ? '22:00' : str(h.end, 5), days: (Array.isArray(h.days) ? h.days : d.hours.days).map(Number).filter((n) => n >= 0 && n <= 6).slice(0, 7) };
  const l = x.legal || {};
  out.legal = { on: l.on !== false, notice: str(l.notice || LEGAL.notice, 500), record: l.record !== false, recordText: str(l.recordText || LEGAL.recordText, 100), recDays: int(l.recDays, 7, 365, LEGAL.recDays), warn1: str(l.warn1 || LEGAL.warn1, 300), warn2: str(l.warn2 || LEGAL.warn2, 300) };
  const vo = x.voice || {}; out.voice = { gender: vo.gender === 'male' ? 'male' : 'female', rate: Math.min(1.25, Math.max(0.8, Number(vo.rate) || 1)) };
  const nodes = {}; const src = x.nodes && typeof x.nodes === 'object' ? x.nodes : d.nodes;
  Object.keys(src).filter((k) => KEY_RE.test(k)).slice(0, 20).forEach((k) => {
    const n = src[k] || {}, keys = {};
    Object.keys(n.keys || {}).filter((c) => /^[0-9*#]$/.test(c)).forEach((c) => {
      const e = n.keys[c] || {}, a = e.a || {}; if (!A_TYPES.includes(a.t)) return;
      keys[c] = { label: str(e.label, 40), a: { t: a.t } };
      if (a.t === 'goto') keys[c].a.to = str(a.to, 40);
      if (a.t === 'connect') keys[c].a.dept = str(a.dept, 20);
      if (a.t === 'info') keys[c].a.say = str(a.say, 400);
    });
    nodes[k] = { say: str(n.say, 500), keys };
  });
  if (!nodes.root) nodes.root = d.nodes.root;
  out.nodes = nodes; return out;
}
/* 키오스크(출석체크) 안내 문구. {이름} 자리에 학생 이름이 들어가요. 화면 쪽 기본값(palacademy/js/v-parents.js 의 KIOSK_SAY)과 글자까지 같아야 해요 */
const KSAY = { in: '{이름} 학생, 어서 오세요.', late: '{이름} 학생, 조금 늦었네요. 어서 오세요.', out: '{이름} 학생, 안녕히 가세요.', early: '{이름} 학생, 조퇴 처리했어요. 안녕히 가세요.', again: '{이름} 학생은 이미 등원했어요.', againOut: '{이름} 학생은 이미 하원했어요.', err: '다시 확인해 주세요.', notFound: '학생을 찾지 못했어요. 선생님께 말씀해 주세요.', pinErr: '잠금 번호가 맞지 않아요.', notQr: 'PAL 학생 카드가 아니에요. 학생 카드의 QR을 대 주세요.', short: '전화번호 뒤 네 자리를 모두 눌러 주세요.' };
/** 인터넷이 없을 때 쓰는, 이름을 뺀 문장 (미리 만들어 기기에 저장해 두는 음성) */
const noName = (t) => String(t || '').replace(/\{이름\}\s*(학생|님)?(은|는|이|가)?\s*[,，]?\s*/g, '').trim();
async function kioskPhrases(db, aid) {
  const k = (await getv(db, `palacademy/data/${aid}/kiosk`)) || {}; const say = k.say && typeof k.say === 'object' ? k.say : {}; const out = [];
  Object.keys(KSAY).forEach((key) => { const t = noName(typeof say[key] === 'string' && say[key].trim() ? say[key].slice(0, 120) : KSAY[key]); if (t) out.push(t); });
  return out;
}
function arsPhrases(a) {
  const set = new Set(); const add = (t) => { t = String(t || '').trim(); if (t && t.length <= 500) set.add(t); };
  add(a.greeting); add(a.outOfHours); add(a.noStaff); Object.values(STD).forEach(add);
  if (a.legal && a.legal.on) add(a.legal.notice); if (a.legal) { add(a.legal.warn1); add(a.legal.warn2); if (a.legal.record) add(a.legal.recordText); }
  Object.values(a.nodes || {}).forEach((n) => { add(n.say); Object.values(n.keys || {}).forEach((e) => { if (e.a.t === 'info') add(e.a.say || e.label); if (e.a.t === 'connect') add(connectSay(e.a.dept)); }); });
  return Array.from(set);
}
async function ttsHash(subtle, voice, text) {
  const h = await subtle.digest('SHA-256', new TextEncoder().encode(`${voice.gender}|${Number(voice.rate).toFixed(2)}|${text}`));
  return Array.from(new Uint8Array(h).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
}
/** 신경망 음성(MP3 base64)을 만들어요. 키가 없으면 서비스 계정으로, 둘 다 안 되면 502 → 화면은 기기 음성으로 읽어요 */
async function synth(ctx, text, voice) {
  const env = ctx.env; const f = ctx.fetch || globalThis.fetch;
  const body = { input: { text: String(text).slice(0, 500) }, voice: { languageCode: 'ko-KR', name: voice.gender === 'male' ? 'ko-KR-Neural2-C' : 'ko-KR-Neural2-A' }, audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000, speakingRate: voice.rate, effectsProfileId: ['telephony-class-application'] } };
  let url = 'https://texttospeech.googleapis.com/v1/text:synthesize'; const headers = { 'Content-Type': 'application/json' };
  if (env.GOOGLE_TTS_API_KEY) url += '?key=' + encodeURIComponent(env.GOOGLE_TTS_API_KEY);
  else { let tok; try { tok = await ctx.admin.app().options.credential.getAccessToken(); } catch (e) { tok = null; } const at = tok && (tok.access_token || tok); if (!at) throw new HttpError(502, 'tts_unavailable', '음성 만들기 설정이 안 돼 있어요 (GOOGLE_TTS_API_KEY 또는 Cloud Text-to-Speech API).'); headers.Authorization = 'Bearer ' + at; }
  let r; try { r = await f(url, { method: 'POST', headers, body: JSON.stringify(body) }); } catch (e) { throw new HttpError(502, 'tts_failed', '음성 서버에 연결하지 못했어요.'); }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok || !j || !j.audioContent) throw new HttpError(502, 'tts_failed', '음성을 만들지 못했어요' + (j && j.error && j.error.message ? ': ' + String(j.error.message).slice(0, 120) : ` (${r.status})`));
  return String(j.audioContent);
}
const sanitizeIce = (a) => (Array.isArray(a) ? a : []).slice(0, 4).map((s) => {
  const u = (Array.isArray(s && s.urls) ? s.urls : [s && s.urls]).map((x) => str(x, 200)).filter((x) => /^(stun|turn|turns):/.test(x)).slice(0, 3);
  if (!u.length) return null; const o = { urls: u }; if (s.username) o.username = str(s.username, 200); if (s.credential) o.credential = str(s.credential, 300); return o;
}).filter(Boolean);
const STUN_DEF = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

/** Cloudflare TURN (선택): 환경변수 CF_TURN_KEY_ID · CF_TURN_API_TOKEN 이 있으면 하루짜리 TURN 자격증명을 받아 ice 에 더해요. 서로 다른 공유기 · 통신사에서도 통화가 연결돼요(직접 연결이 안 될 때 중계). 10분 동안 재사용 */
let turnCache = { at: 0, key: '', ice: [] };
async function turnOf(ctx) {
  const env = (ctx && ctx.env) || {}, id = env.CF_TURN_KEY_ID, tok = env.CF_TURN_API_TOKEN; if (!id || !tok) return [];
  const t = ctx.now(); if (turnCache.key === id && t - turnCache.at < 600000 && turnCache.ice.length) return turnCache.ice;
  try {
    const f = ctx.fetch || globalThis.fetch; const r = await f(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) });
    if (!r.ok) return []; const j = await r.json(); const arr = Array.isArray(j.iceServers) ? j.iceServers : (j.iceServers ? [j.iceServers] : []);
    const ice = arr.slice(0, 4).map((x) => { const urls = (Array.isArray(x.urls) ? x.urls : [x.urls]).filter((u) => typeof u === 'string' && /^(stun|turn|turns):/.test(u)).slice(0, 6); if (!urls.length) return null; const o = { urls }; if (x.username) { o.username = str(x.username, 200); o.credential = str(x.credential, 200); } return o; }).filter(Boolean);
    turnCache = { at: t, key: id, ice }; return ice;
  } catch (e) { return []; }
}
async function cfgOf(db) {
  const c = (await getv(db, 'palacademy/attcfg')) || {}, dl = c.downloads || {};
  const link = (v) => (/^https:\/\/[^\s]{4,300}$/.test(String(v || '')) ? String(v) : '');
  // 설치 파일 주소(https 만): 학부모 앱 · 출결 앱 각각 안드로이드(APK) · 윈도우(EXE). PWA 는 파일 없이 브라우저에서 바로 설치해요.
  return { ice: sanitizeIce(c.ice), downloads: { parentApk: link(dl.parentApk), parentExe: link(dl.parentExe), attendApk: link(dl.attendApk), attendExe: link(dl.attendExe), ios: link(dl.ios) } };
}
/** 이 학원이 앱 전화를 켰는지 (설정 › 출결 · 전화 › 앱 전화 사용) */
async function callsOn(db, aid) { return (await getv(db, `palacademy/data/${aid}/ui/calls`)) === true; }


/* ---------- 음성 팩 (ARS 문구를 신경망 음성으로 미리 만들어 저장 → 기기에 내려받아 인터넷 없이도 재생) ---------- */
const HASH_RE = /^[0-9a-f]{16}$/;
async function packOf(ctx, a, idx, extra) { const out = []; for (const t of Array.from(new Set(arsPhrases(a).concat(extra || [])))) { const h = await ttsHash(ctx.subtle, a.voice, t); out.push({ h, t, r: idx && idx[h] ? 1 : 0 }); } return out; }
async function ttsGetImpl(db, L, hashes) {
  const idx = (await getv(db, `${L}/ttsIdx`)) || {}; const out = {};
  for (const h of (Array.isArray(hashes) ? hashes : []).filter((x) => HASH_RE.test(String(x))).slice(0, 6)) { if (!idx[h]) continue; const a = await getv(db, `${L}/tts/${h}/a`); if (typeof a === 'string') out[h] = a; }
  return { audio: out };
}
/** 문구 하나를 즉석에서 음성으로 (출결 안내 문장처럼 미리 만들 수 없는 것). 같은 문장은 저장해 두고 다시 써요. 하루 호출 수를 제한해요 */
async function ttsSayImpl(ctx, aid, text, who, max) {
  const { db, now } = ctx; const t = now(); const L = `palacademy/att/${aid}`; text = String(text || '').trim(); if (!text || text.length > 200) throw new HttpError(400, 'bad_text', '읽을 문장이 없거나 너무 길어요.');
  const ac = await getv(db, `palacademy/academies/${aid}`); const ars = sanitizeArs(await getv(db, `${L}/ars`), str(ac && ac.name, 60));
  const h = await ttsHash(ctx.subtle, ars.voice, text); const hit = await getv(db, `${L}/tts/${h}/a`);
  if (typeof hit === 'string') return { h, a: hit };
  const lk = `${L}/ttsLim/${who}/${dayKey(t)}`; const used = num(await getv(db, lk)); if (used >= max) throw new HttpError(429, 'tts_limit', '오늘 만들 수 있는 음성 수를 넘었어요.');
  await db.ref(lk).set(used + 1);
  const a = await synth(ctx, text, ars.voice);
  await db.ref(`${L}/tts/${h}`).set({ a, n: a.length, at: t, d: 1 }); await db.ref(`${L}/ttsIdx/${h}`).set({ d: 1, at: t });
  return { h, a };
}
/* ---------- 통화 녹음: 원장 · 실장(과 시스템 관리자)만 듣고, 학원이 정한 기간(기본 30일)이 지나면 지워요 ---------- */
const REC_PART = 900000, REC_MAX_PARTS = 6;
function recAccess(s) { if (s.isAdmin) return; if (!s.member || !['owner', 'manager'].includes(s.member.role)) throw new HttpError(403, 'no_permission', '통화 녹음은 원장 · 실장만 들을 수 있어요.'); }
async function purgeRec(db, L, days) {
  const list = entries(await getv(db, `${L}/rec`)); const cut = Date.now() - days * 864e5; let n = 0;
  for (const [id, r] of list) { if (num(r.at) < cut && n < 10) { n++; const parts = int(r.parts, 1, REC_MAX_PARTS, 1); for (let i = 0; i < parts; i++) await db.ref(`${L}/recData/${id}/${i}`).remove(); await db.ref(`${L}/rec/${id}`).remove(); } }
}
const recDays = async (db, aid, name) => sanitizeArs(await getv(db, `palacademy/att/${aid}/ars`), name).legal.recDays;

/* ---------- 호출한 사람 확인 ---------- */
async function staffCtx(ctx, b, o) {
  o = o || {}; const { admin, db, now } = ctx;
  const m = /^Bearer (.+)$/.exec(ctx.headers.authorization || ctx.headers.Authorization || '');
  if (!m) throw new HttpError(401, 'missing_token');
  let caller; try { caller = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
  const isAdmin = (await getv(db, `admins/${caller.uid}`)) === true;
  if (o.adminOnly) { if (!isAdmin) throw new HttpError(403, 'forbidden', '시스템 관리자만 쓸 수 있어요.'); return { caller, uid: caller.uid, isAdmin, name: str(caller.name || caller.email, 30) }; }
  const aid = String(b.aid || ''); if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy', '학원을 먼저 골라 주세요.');
  const mem = await getv(db, `palacademy/members/${aid}/${caller.uid}`);
  if (!mem && !isAdmin) throw new HttpError(403, 'not_member', '이 학원의 구성원만 쓸 수 있어요.');
  if (mem && !isAdmin) {
    const can = mem.role === 'owner' || (mem.perm && typeof mem.perm.students === 'boolean' ? mem.perm.students : ['manager', 'teacher', 'staff'].includes(mem.role));
    if (!can) throw new HttpError(403, 'no_permission', "'학생 관리' 권한이 있어야 출결 시스템을 쓸 수 있어요.");
  }
  return { caller, aid, uid: caller.uid, isAdmin, member: mem, name: str((mem && mem.name) || caller.name || caller.email || '직원', 30) };
}
async function parentCtx(ctx, b) {
  const p = await pp.authParent(ctx, b.token, ctx.now()); // 학생번호 · 전화번호 로그인 모두 (/api/pal-parents 에서 받은 토큰)
  return { aid: p.a, sid: p.s };
}

/* ---------- 액션: 직원 ---------- */
async function staffAction(action, b, ctx) {
  const { db, now } = ctx; const t = now();
  if (action === 'status') { const s = await staffCtx(ctx, b); const cfg = await cfgOf(db); return { isAdmin: s.isAdmin, downloads: cfg.downloads, calls: await callsOn(db, s.aid) }; }
  if (action === 'adminList') {
    await staffCtx(ctx, b, { adminOnly: true });
    const [ac, cfg] = await Promise.all([getv(db, 'palacademy/academies'), cfgOf(db)]);
    return { academies: entries(ac).slice(0, 300).map(([id, a]) => ({ id, name: str(a.name, 60), owner: str(a.owner, 40) })), cfg, turnAuto: !!((ctx.env || {}).CF_TURN_KEY_ID && (ctx.env || {}).CF_TURN_API_TOKEN), turnNow: (await turnOf(ctx)).length > 0, now: t };
  }
  if (action === 'adminSetConfig') {
    const s = await staffCtx(ctx, b, { adminOnly: true });
    const cur = (await getv(db, 'palacademy/attcfg')) || {}; const dl = b.downloads || {};
    const next = { ice: b.ice === undefined ? sanitizeIce(cur.ice) : sanitizeIce(b.ice), downloads: b.downloads === undefined ? (cur.downloads || {}) : { parentApk: str(dl.parentApk, 300), parentExe: str(dl.parentExe, 300), attendApk: str(dl.attendApk, 300), attendExe: str(dl.attendExe, 300), ios: str(dl.ios, 300) } };
    await db.ref('palacademy/attcfg').set(next); await base.logAudit(db, s.caller, 'attend.config', 'attcfg', '앱 전화 연결 설정 · 설치 파일 주소');
    return { cfg: await cfgOf(db) };
  }
  const s = await staffCtx(ctx, b); const aid = s.aid, L = `palacademy/att/${aid}`, D = `palacademy/data/${aid}`;
  switch (action) {
    case 'roster': {
      // 시스템 관리자가 (학원 구성원이 아니어도) 오늘 출결을 보고 고칠 수 있게 서버가 대신 읽어요. 학원 직원은 화면에서 직접 읽어요.
      const day = dayKey(t);
      const [ac, stu, cls, ci, hb, shb, cfg0] = await Promise.all([softv(db, `palacademy/academies/${aid}`), softv(db, `${D}/students`), softv(db, `${D}/classes`), softv(db, `${D}/checkins/${day}`), softv(db, `${L}/hb`), softv(db, `${L}/staffHb`), cfgOf(db).catch(() => ({ ice: [], downloads: {} }))]);
      return {
        ice: (cfg0.ice.length ? cfg0.ice : STUN_DEF).concat(await turnOf(ctx)), downloads: cfg0.downloads,
        academy: { name: str(ac && ac.name, 60), phone: str(ac && ac.phone, 30) }, isAdmin: s.isAdmin, day, now: t,
        students: entries(stu).slice(0, 600).filter(([, x]) => x.status !== 'left').map(([id, x]) => ({ id, name: str(x.name, 30), grade: str(x.grade, 20), school: str(x.school, 40), classes: Object.keys(x.classes || {}).filter((c) => x.classes[c]).slice(0, 10) })),
        classes: entries(cls).filter(([, c]) => !c.archived).map(([id, c]) => ({ id, name: str(c.name, 40) })),
        today: Object.fromEntries(entries(ci).map(([sid, r]) => [sid, { in: num(r.in), out: num(r.out) }])),
        online: Object.fromEntries(entries(hb).filter(([, h]) => t - num(h.at) < 60e3).map(([sid]) => [sid, true])),
        staffOnline: entries(shb).filter(([, h]) => t - num(h.at) < ONLINE_MS).map(([uid, h]) => ({ uid, name: str(h.name, 30), rest: num(h.rest) > t })),
      };
    }
    case 'mark': {
      // 시스템 관리자용 출결 직접 수정 (PAL 아카데미 출결 데이터에 바로 기록 + 학부모 앱 소식)
      const sid = String(b.sid || ''), cid = String(b.cid || ''), st = String(b.st || ''); if (!KEY_RE.test(sid) || !KEY_RE.test(cid)) throw new HttpError(400, 'invalid_student');
      if (b.day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.day))) throw new HttpError(400, 'invalid_day');
      const day = b.day || dayKey(t);
      if (st !== 'clear' && !ST.includes(st)) throw new HttpError(400, 'invalid_status');
      const stu = await getv(db, `${D}/students/${sid}`); if (!stu) throw new HttpError(404, 'student_gone');
      const rec = st === 'clear' ? null : { st, cid, at: t, by: s.name, note: str(b.note, 80) };
      await db.ref(`${D}/attend/${sid}/${day}/${cid}`).set(rec);
      if (rec && b.notify !== false && day === dayKey(t)) { const W = { in: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유 결석' }; await db.ref(`${D}/pfeed/${sid}`).push({ t: 'note', text: `${W[st]} 처리됐어요${rec.note ? ' · ' + rec.note : ''}`, at: t }); }
      return { marked: { sid, day, st } };
    }
    case 'arsGet': { const ac = await getv(db, `palacademy/academies/${aid}`); const cur = await getv(db, `${L}/ars`); const ars = sanitizeArs(cur, str(ac && ac.name, 60)); const pack = await packOf(ctx, ars, await getv(db, `${L}/ttsIdx`), await kioskPhrases(db, aid)); return { ars, defaults: sanitizeArs(null, str(ac && ac.name, 60)), pack, ttsReady: pack.filter((x) => x.r).length, ttsTotal: pack.length }; }
    case 'arsSet': { const ac = await getv(db, `palacademy/academies/${aid}`); const v = sanitizeArs(b.ars, str(ac && ac.name, 60)); await db.ref(`${L}/ars`).set(v); return { ars: v }; }
    case 'staffPoll': {
      const rest = b.rest === undefined ? undefined : int(b.rest, 0, 120, 0);
      const cur = (await getv(db, `${L}/staffHb/${s.uid}`)) || {}; const restUntil = rest === undefined ? num(cur.rest) : (rest ? t + rest * 60e3 : 0);
      await db.ref(`${L}/staffHb/${s.uid}`).set({ at: t, name: s.name, rest: restUntil });
      const q = await getv(db, `${L}/queue`);
      return { now: t, rest: restUntil > t ? restUntil : 0, queue: restUntil > t ? [] : entries(q).filter(([, c]) => t - num(c.at) < RING_MS).map(([id, c]) => ({ id, sid: str(c.sid, 64), name: str(c.name, 30), kind: c.kind === 'video' ? 'video' : 'voice', dept: str(c.dept, 20), at: num(c.at) })) };
    }
    case 'vmList': { const v = await getv(db, `${L}/vm`); return { items: entries(v).sort((a, c) => num(c[1].at) - num(a[1].at)).slice(0, 30).map(([id, x]) => ({ id, sid: str(x.sid, 64), name: str(x.name, 30), text: str(x.text, 500), secs: num(x.secs), hasAudio: !!x.audio, at: num(x.at), read: !!x.read })) }; }
    case 'vmGet': { const id = String(b.id || ''); if (!KEY_RE.test(id)) throw new HttpError(400, 'invalid_id'); const x = await getv(db, `${L}/vm/${id}`); if (!x) throw new HttpError(404, 'not_found'); await db.ref(`${L}/vm/${id}/read`).set(true); return { audio: typeof x.audio === 'string' ? x.audio : '' }; }
    case 'vmDel': { const id = String(b.id || ''); if (!KEY_RE.test(id)) throw new HttpError(400, 'invalid_id'); await db.ref(`${L}/vm/${id}`).remove(); return { deleted: id }; }
    case 'incidents': { const v = await getv(db, `${L}/incidents`); return { items: entries(v).sort((a, c) => num(c[1].at) - num(a[1].at)).slice(0, 50).map(([id, x]) => ({ id, at: num(x.at), sid: str(x.sid, 64), name: str(x.name, 30), step: num(x.step), note: str(x.note, 200), by: str(x.by, 30) })) }; }
    case 'warn': return callWarn(ctx, b, s);
    case 'ttsBuild': { // 음성 팩 만들기: 한 번에 몇 개씩 (Cloudflare 요청 한도 때문에) — 화면이 끝날 때까지 이어서 불러요
      recAccess(s); const ac = await getv(db, `palacademy/academies/${aid}`); const ars = sanitizeArs(await getv(db, `${L}/ars`), str(ac && ac.name, 60));
      const idx = (await getv(db, `${L}/ttsIdx`)) || {}; const pack = await packOf(ctx, ars, idx, await kioskPhrases(db, aid)); const need = pack.filter((x) => !x.r);
      let built = 0, failed = 0, error = ''; const max = int(b.max, 1, 8, 5);
      for (const x of need.slice(0, max)) { try { const a = await synth(ctx, x.t, ars.voice); await db.ref(`${L}/tts/${x.h}`).set({ a, n: a.length, at: t }); await db.ref(`${L}/ttsIdx/${x.h}`).set(1); built++; } catch (e) { failed++; error = e.message; if (e.code === 'tts_unavailable') break; } }
      const left = need.length - built; if (!need.length) { const keep = new Set(pack.map((x) => x.h)); let n = 0; for (const k of Object.keys(idx)) { const dyn = idx[k] && idx[k].d; if (n < 10 && (dyn ? t - num(idx[k].at) > 30 * 864e5 : !keep.has(k))) { n++; await db.ref(`${L}/tts/${k}`).remove(); await db.ref(`${L}/ttsIdx/${k}`).remove(); } } }
      return { total: pack.length, ready: pack.length - left, left, built, failed, error };
    }
    case 'ttsGet': return ttsGetImpl(db, L, b.hashes);
    case 'ttsSay': return ttsSayImpl(ctx, aid, b.text, 's_' + s.uid, 300);
    case 'ttsBatch': { // 학생 이름 같은 짧은 문구를 미리 만들어 둬요 (출석체크가 이름을 바로 읽도록). 한 번에 6개까지 · 직원당 하루 1500개
      const out = []; for (const t of (Array.isArray(b.texts) ? b.texts : []).slice(0, 6)) { const text = String(t || '').trim(); if (!text || text.length > 40) continue; try { const r = await ttsSayImpl(ctx, aid, text, 's_' + s.uid, 1500); out.push({ t: text, h: r.h, a: r.a }); } catch (e) { if (e.code === 'tts_limit' || e.code === 'tts_unavailable' || e.status === 502) break; } } return { items: out }; }
    case 'ttsPreview': { // 저장하기 전 문구 · 목소리 미리 듣기 (저장하지 않아요)
      const text = String(b.text || '').trim(); if (!text || text.length > 300) throw new HttpError(400, 'bad_text');
      const lk = `${L}/ttsLim/preview/${dayKey(t)}`; const used = num(await getv(db, lk)); if (used >= 120) throw new HttpError(429, 'tts_limit', '오늘 미리 듣기 횟수를 넘었어요.'); await db.ref(lk).set(used + 1);
      const voice = { gender: b.gender === 'male' ? 'male' : 'female', rate: Math.min(1.25, Math.max(0.8, Number(b.rate) || 1)) };
      return { a: await synth(ctx, text, voice) };
    }
    case 'recUpload': {
      const id = String(b.id || ''), part = int(b.part, 0, REC_MAX_PARTS - 1, -1), total = int(b.total, 1, REC_MAX_PARTS, 0), data = typeof b.data === 'string' ? b.data : '';
      if (!KEY_RE.test(id) || part < 0 || !total || part >= total || !/^[A-Za-z0-9+/=]+$/.test(data) || data.length > REC_PART + 4) throw new HttpError(400, 'bad_recording', '녹음 파일이 올바르지 않아요.');
      const c = await loadCall(db, aid, id); if (!c.rec) throw new HttpError(409, 'rec_off', '이 통화는 녹음하지 않는 통화예요.');
      if (!(c.staff && c.staff.uid === s.uid)) throw new HttpError(403, 'not_your_call');
      await db.ref(`${L}/recData/${id}/${part}`).set(data);
      if (part === total - 1) { await db.ref(`${L}/rec/${id}`).set({ at: num(c.at), sid: str(c.sid, 64), name: str(c.name, 30), dir: c.dir === 's2p' ? 's2p' : 'p2s', secs: int(b.secs, 0, 7200, 0), parts: total, by: s.name, up: t }); await purgeRec(db, L, await recDays(db, aid, '')); }
      return { saved: part === total - 1 };
    }
    case 'recList': { recAccess(s); const days = await recDays(db, aid, ''); await purgeRec(db, L, days); return { days, items: entries(await getv(db, `${L}/rec`)).sort((a, c) => num(c[1].at) - num(a[1].at)).slice(0, 60).map(([id, r]) => ({ id, name: str(r.name, 30), at: num(r.at), secs: num(r.secs), dir: str(r.dir, 4), by: str(r.by, 30) })) }; }
    case 'recGet': { recAccess(s); const id = String(b.id || ''); if (!KEY_RE.test(id)) throw new HttpError(400, 'invalid_id'); const r = await getv(db, `${L}/rec/${id}`); if (!r) throw new HttpError(404, 'not_found'); let all = ''; for (let i = 0; i < int(r.parts, 1, REC_MAX_PARTS, 1); i++) all += (await getv(db, `${L}/recData/${id}/${i}`)) || ''; return { audio: 'data:audio/webm;base64,' + all, secs: num(r.secs), name: str(r.name, 30), at: num(r.at) }; }
    case 'recDel': { recAccess(s); const id = String(b.id || ''); if (!KEY_RE.test(id)) throw new HttpError(400, 'invalid_id'); const r = await getv(db, `${L}/rec/${id}`); if (r) { for (let i = 0; i < int(r.parts, 1, REC_MAX_PARTS, 1); i++) await db.ref(`${L}/recData/${id}/${i}`).remove(); await db.ref(`${L}/rec/${id}`).remove(); } return { deleted: id }; }
    case 'callStart': return callStart(ctx, b, { staff: s });
    case 'callPoll': case 'callAccept': case 'callEnd': case 'signal': case 'rtStart': case 'rtSync': return callAction(action, ctx, b, { staff: s });
    default: throw new HttpError(400, 'unknown_action');
  }
}

/* ---------- 통화 (WebRTC 신호 교환) ----------
 * 통화 한 건 = att/{aid}/calls/{id}. 건 사람이 'a', 받는 사람이 'b'.  offer/answer = {seq, by, sdp} (영상 켜기 같은 재협상은 seq 가 올라가요)
 * 상태: queue(ARS → 상담원 대기) · ringing(직원이 학부모에게 거는 중) · active · ended */
async function loadCall(db, aid, id) {
  if (!KEY_RE.test(String(id || ''))) throw new HttpError(400, 'invalid_id');
  const c = await getv(db, `palacademy/att/${aid}/calls/${id}`); if (!c) throw new HttpError(404, 'call_gone', '통화를 찾지 못했어요.'); return c;
}
const sideOf = (c, who) => (who === 'staff' ? (c.dir === 's2p' ? 'a' : 'b') : (c.dir === 'p2s' ? 'a' : 'b'));
async function endCall(db, aid, id, c, by, reason, t) {
  const up = { [`att/${aid}/calls/${id}/state`]: 'ended', [`att/${aid}/calls/${id}/endBy`]: by, [`att/${aid}/calls/${id}/reason`]: reason, [`att/${aid}/calls/${id}/endAt`]: t, [`att/${aid}/queue/${id}`]: null };
  await db.ref('palacademy').update(up);
  try { await db.ref(`palacademy/att/${aid}/calls/${id}/rtd`).remove(); } catch (e) {} // 데이터 통화 소리 조각 정리
  const ring = await getv(db, `palacademy/att/${aid}/ring/${c.sid}`); if (ring && ring.id === id) await db.ref(`palacademy/att/${aid}/ring/${c.sid}`).remove();
  if (c.dir === 's2p' && c.state === 'ringing' && (reason === 'noanswer' || reason === 'cancel')) await db.ref(`palacademy/data/${aid}/pfeed/${c.sid}`).push({ t: 'note', text: `${hm(num(c.at))} 학원에서 전화가 왔어요 (부재중)`, at: t });
}
async function callStart(ctx, b, who) {
  const { db, now } = ctx; const t = now(); const kind = b.kind === 'video' ? 'video' : 'voice';
  if (!(await callsOn(db, who.parent ? who.parent.aid : who.staff.aid))) throw new HttpError(409, 'calls_off', '이 학원은 아직 앱 전화를 켜지 않았어요. (설정 › 출결 · 전화 › 앱 전화 사용)');
  const aid0 = who.parent ? who.parent.aid : who.staff.aid; const acn = await getv(db, `palacademy/academies/${aid0}/name`); const rec = sanitizeArs(await getv(db, `palacademy/att/${aid0}/ars`), str(acn, 60)).legal.record === true;
  if (who.parent) {
    const { aid, sid } = who.parent; const L = `palacademy/att/${aid}`;
    const shb = await getv(db, `${L}/staffHb`); const online = entries(shb).some(([, h]) => t - num(h.at) < ONLINE_MS && !(num(h.rest) > t));
    if (!online) return { queued: false, reason: 'no_staff' };
    const stu = await getv(db, `palacademy/data/${aid}/students/${sid}`);
    const id = (await db.ref(`${L}/calls`).push({ dir: 'p2s', state: 'queue', sid, name: str(stu && stu.name, 30) + ' 학부모', kind, dept: str(b.dept, 20), at: t, rec })).key;
    await db.ref(`${L}/queue/${id}`).set({ sid, name: str(stu && stu.name, 30) + ' 학부모', kind, dept: str(b.dept, 20), at: t, rec });
    return { queued: true, id, kind, rec };
  }
  const s = who.staff, sid = String(b.sid || ''); if (!KEY_RE.test(sid)) throw new HttpError(400, 'invalid_student');
  const L = `palacademy/att/${s.aid}`; const stu = await getv(db, `palacademy/data/${s.aid}/students/${sid}`); if (!stu) throw new HttpError(404, 'student_gone', '학생을 찾지 못했어요.');
  const hb = await getv(db, `${L}/hb/${sid}`);
  const id = (await db.ref(`${L}/calls`).push({ dir: 's2p', state: 'ringing', sid, name: str(stu.name, 30) + ' 학부모', kind, at: t, rec, staff: { uid: s.uid, name: s.name } })).key;
  await db.ref(`${L}/ring/${sid}`).set({ id, at: t });
  return { id, kind, rec, parentOnline: !!hb && t - num(hb.at) < ONLINE_MS * 2 };
}
async function callAction(action, ctx, b, who) {
  const { db, now } = ctx; const t = now(); const aid = who.parent ? who.parent.aid : who.staff.aid; const me = who.parent ? 'parent' : 'staff';
  let c = await loadCall(db, aid, b.id); const id = String(b.id);
  if (who.parent && c.sid !== who.parent.sid) throw new HttpError(403, 'not_your_call');
  const mine = sideOf(c, me), other = mine === 'a' ? 'b' : 'a';
  if ((c.state === 'queue' || c.state === 'ringing') && t - num(c.at) > RING_MS) { await endCall(db, aid, id, c, 'system', 'noanswer', t); c = Object.assign({}, c, { state: 'ended', reason: 'noanswer' }); }
  const P = `palacademy/att/${aid}/calls/${id}`;
  if (action === 'callAccept') {
    if (c.state !== 'queue' && c.state !== 'ringing') throw new HttpError(409, 'not_ringing', '이미 끝났거나 다른 직원이 받았어요.');
    if (mine === 'a') throw new HttpError(400, 'caller_cannot_accept');
    const up = { state: 'active', ansAt: t }; if (me === 'staff') up.staff = { uid: who.staff.uid, name: who.staff.name };
    await db.ref(P).update(up); await db.ref('palacademy').update({ [`att/${aid}/queue/${id}`]: null });
    const ring = await getv(db, `palacademy/att/${aid}/ring/${c.sid}`); if (ring && ring.id === id) await db.ref(`palacademy/att/${aid}/ring/${c.sid}`).remove();
    return { accepted: true };
  }
  if (action === 'callEnd') { if (c.state !== 'ended') await endCall(db, aid, id, c, me, str(b.reason, 20) || 'hangup', t); return { ended: true }; }
  if (action === 'signal') {
    if (c.state === 'ended') throw new HttpError(409, 'call_ended');
    const type = String(b.type || ''), data = b.data;
    if (type === 'cand') { const s = JSON.stringify(data || null); if (s.length > 2000) throw new HttpError(400, 'too_big'); await db.ref(`${P}/c${mine}`).push({ d: s, at: t }); return { ok: true }; }
    if (type !== 'offer' && type !== 'answer') throw new HttpError(400, 'invalid_type');
    const sdp = str(data && data.sdp, 20000), seq = int(data && data.seq, 0, 1000, 0); if (!sdp) throw new HttpError(400, 'empty_sdp');
    await db.ref(`${P}/${type}`).set({ seq, by: mine, sdp }); return { ok: true };
  }
  if (action === 'rtStart') { // 데이터 통화(중계)로 전환: 직접 연결(WebRTC)이 안 될 때 소리를 서버(데이터베이스)로 주고받아요. 양쪽이 같은 모드로 바꾸도록 표시해 둬요
    if (c.state !== 'active') throw new HttpError(409, 'not_active'); if (c.rt !== true) await db.ref(P).update({ rt: true, rtAt: t }); return { rt: true };
  }
  if (action === 'rtSync') { // 한 번에: 내 소리 조각 올리기(선택) + 상대가 올린 새 조각 받기. 조각 = 약 0.4초 소리(IMA-ADPCM 4비트 · 8kHz · 조각마다 독립 복원)
    if (c.state === 'ended') return { state: 'ended', reason: str(c.reason, 20), endBy: str(c.endBy, 10) };
    if (c.state !== 'active') throw new HttpError(409, 'not_active'); const KEY = (n) => String(n).padStart(8, '0');
    const data = typeof b.data === 'string' ? b.data : ''; const seq = int(b.seq, 0, 99999999, -1);
    if (data) {
      if (seq < 0 || data.length > 8000 || !/^[A-Za-z0-9+/=]+$/.test(data)) throw new HttpError(400, 'bad_chunk');
      await db.ref(`${P}/rtd/${mine}/${KEY(seq)}`).set({ d: data, at: t });
      if (seq >= 12) await db.ref(`${P}/rtd/${mine}/${KEY(seq - 12)}`).remove(); // 오래된 조각은 지워요 (통화 소리를 남겨 두지 않아요)
    }
    const since = int(b.since, -1, 99999999, -1); const got = await getLast(db, `${P}/rtd/${other}`, 5);
    const items = Object.keys(got).sort().map((k) => [Number(k), got[k] && got[k].d]).filter(([n, d]) => n > since && typeof d === 'string').slice(0, 5);
    return { state: c.state, items, now: t };
  }
  // callPoll
  const other_c = c['c' + other] || {};
  return { state: c.state, kind: c.kind, dir: c.dir, name: str(c.name, 40), staff: c.staff ? str(c.staff.name, 30) : '', offer: c.offer || null, answer: c.answer || null, cands: Object.keys(other_c).map((k) => [k, other_c[k].d]), warn: num(c.warn), rt: c.rt === true, rec: c.rec === true, reason: str(c.reason, 20), endBy: str(c.endBy, 10), mine, now: t };
}
async function callWarn(ctx, b, s) {
  const { db, now } = ctx; const t = now(); const c = await loadCall(db, s.aid, b.id); const id = String(b.id);
  if (c.state !== 'active') throw new HttpError(409, 'not_active');
  const step = num(c.warn) + 1; const P = `palacademy/att/${s.aid}/calls/${id}`;
  await db.ref(`palacademy/att/${s.aid}/incidents`).push({ at: t, sid: str(c.sid, 64), name: str(c.name, 30), step: Math.min(step, 2), note: str(b.note, 200), by: s.name, uid: s.uid });
  if (step >= 2) { await db.ref(P).update({ warn: step }); await endCall(db, s.aid, id, c, 'staff', 'abuse', t); return { step: 2, ended: true }; }
  await db.ref(P).update({ warn: step, warnAt: t }); return { step, ended: false };
}

/* ---------- 액션: 학부모 ---------- */
async function parentAction(action, b, ctx) {
  const { db, now } = ctx; const t = now();
  const p = await parentCtx(ctx, b); const { aid, sid } = p; const L = `palacademy/att/${aid}`, D = `palacademy/data/${aid}`;
  const today = async () => {
    const day = dayKey(t); const [ci, at, st] = await Promise.all([getv(db, `${D}/checkins/${day}/${sid}`), getv(db, `${D}/attend/${sid}/${day}`), getv(db, `${D}/students/${sid}`)]);
    const ids = Object.keys(at || {}).filter((c) => at[c] && typeof at[c] === 'object').slice(0, 8);
    const cl = await Promise.all(ids.map((c) => getv(db, `${D}/classes/${c}/name`)));
    return { day, in: num(ci && ci.in), out: num(ci && ci.out), items: ids.map((c, i) => ({ cls: str(cl[i], 40), st: str(at[c].st, 10), min: num(at[c].min) })) };
  };
  switch (action) {
    case 'config': {
      const [ac, st, cur, cfg, shb] = await Promise.all([getv(db, `palacademy/academies/${aid}`), getv(db, `${D}/students/${sid}`), getv(db, `${L}/ars`), cfgOf(db), getv(db, `${L}/staffHb`)]);
      const name = str(ac && ac.name, 60); const ars0 = sanitizeArs(cur, name);
      return { academy: { name, phone: str(ac && ac.phone, 30), address: str(ac && ac.address, 120) }, child: { name: str(st && st.name, 30), grade: str(st && st.grade, 20) }, enabled: await callsOn(db, aid), ars: sanitizeArs(cur, name),
        voice: ars0.voice, pack: await packOf(ctx, ars0, await getv(db, `${L}/ttsIdx`)), ice: (cfg.ice.length ? cfg.ice : STUN_DEF).concat(await turnOf(ctx)), downloads: cfg.downloads, staffOnline: entries(shb).some(([, h]) => t - num(h.at) < ONLINE_MS && !(num(h.rest) > t)), now: t };
    }
    case 'poll': { // 학원이 거는 전화가 있는지 (앱이 켜져 있는 동안 3초마다) + 앱이 연결돼 있다고 표시
      const [hb, ring] = await Promise.all([getv(db, `${L}/hb/${sid}`), getv(db, `${L}/ring/${sid}`)]);
      if (!hb || t - num(hb.at) > 15e3) await db.ref(`${L}/hb/${sid}`).set({ at: t });
      let incoming = null;
      if (ring && t - num(ring.at) < RING_MS) { const c = await getv(db, `${L}/calls/${ring.id}`); if (c && c.state === 'ringing') incoming = { id: ring.id, kind: c.kind === 'video' ? 'video' : 'voice', name: str(c.staff && c.staff.name, 30) || '학원', at: num(c.at) }; }
      return { now: t, incoming, today: b.today ? await today() : undefined };
    }
    case 'today': return { today: await today() };
    case 'ttsGet': return ttsGetImpl(db, L, b.hashes);
    case 'ttsSay': return ttsSayImpl(ctx, aid, b.text, 'p_' + sid, 60);
    case 'callStart': return callStart(ctx, b, { parent: p });
    case 'callPoll': case 'callAccept': case 'callEnd': case 'signal': case 'rtStart': case 'rtSync': return callAction(action, ctx, b, { parent: p });
    case 'vm': {
      const audio = typeof b.audio === 'string' && /^data:audio\/[a-z0-9.+-]+(;[a-z0-9=.+-]+)*;base64,[A-Za-z0-9+/=]+$/i.test(b.audio) && b.audio.length < 400000 ? b.audio : '';
      const text = str(b.text, 500).trim(); if (!audio && !text) throw new HttpError(400, 'empty', '남길 메시지가 없어요.');
      const st = await getv(db, `${D}/students/${sid}`);
      const last = await getv(db, `${L}/vmLast/${sid}`); if (last && t - num(last) < 5000) throw new HttpError(429, 'too_fast', '조금 천천히 보내 주세요.');
      await db.ref(`${L}/vmLast/${sid}`).set(t);
      const secs = int(b.secs, 0, 120, 0);
      const id = (await db.ref(`${L}/vm`).push({ sid, name: str(st && st.name, 30) + ' 학부모', text, audio, secs, at: t, read: false })).key;
      // PAL 아카데미 메시지함에도 보여요 (음성은 학원 › 학부모 · 출석체크 › 전화 에서 들어요)
      const line = '[전화 메시지] ' + (text || `음성 메시지 ${secs}초`);
      await db.ref(`${D}/msgs/${sid}`).push({ from: 'parent', text: line, at: t, by: '학부모' });
      await db.ref(`${D}/msgMeta/${sid}`).transaction((cur) => Object.assign({}, cur || {}, { last: line.slice(0, 80), lastAt: t, lastFrom: 'parent', unreadA: num(cur && cur.unreadA) + 1 }));
      return { id };
    }
    default: throw new HttpError(400, 'unknown_action');
  }
}

const STAFF = new Set(['ttsBatch', 'status', 'roster', 'mark', 'arsGet', 'arsSet', 'staffPoll', 'vmList', 'vmGet', 'vmDel', 'incidents', 'warn', 'ttsBuild', 'ttsPreview', 'recUpload', 'recList', 'recGet', 'recDel', 'adminList', 'adminSetConfig']);
const SHARED = new Set(['callStart', 'callPoll', 'callAccept', 'callEnd', 'signal', 'rtStart', 'rtSync', 'ttsGet', 'ttsSay']);
const PARENT = new Set(['config', 'poll', 'today', 'vm']);

function createHandler(getAdmin, getEnv, now, deps) {
  const envOf = getEnv || (() => process.env); const clock = now || (() => Date.now()); const d = deps || {};
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0'); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization'); res.setHeader('Access-Control-Max-Age', '86400');
    const send = (s, b) => res.status(s).json(b);
    if (req.method === 'OPTIONS') return send(200, { ok: true });
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf(); const missing = base.missingEnv(env); if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const admin = getAdmin(env), db = admin.database();
      const subtle = d.subtle || (globalThis.crypto && globalThis.crypto.subtle);
      const b = (req.body && typeof req.body === 'object') ? req.body : {}; const action = String(b.action || '');
      const ctx = { admin, db, env, now: clock, subtle, headers: req.headers || {}, fetch: d.fetch };
      let out;
      if (action === 'time') out = { t: clock() }; // 서버 시계 (앱이 컴퓨터 시계가 틀려도 정확한 시간을 쓰도록 · 연결 지연(핑) 재기도 해요)
      else if (STAFF.has(action)) out = await staffAction(action, b, ctx);
      else if (SHARED.has(action)) out = b.token ? await parentAction(action, b, ctx) : await staffAction(action, b, ctx);
      else if (PARENT.has(action)) out = await parentAction(action, b, ctx);
      else throw new HttpError(400, 'unknown_action');
      send(200, Object.assign({ ok: true }, out));
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      if (err && err.status && err.code) return send(err.status, { error: err.code, message: err.message });
      console.error('pal-attend error:', action_of(req), err && err.code, err && err.message, err && err.stack && err.stack.split('\n')[1]); send(500, { error: 'server_error', message: '서버 오류: ' + String((err && (err.code || err.name)) || 'unknown').slice(0, 40) + ' · ' + String((err && err.message) || '').replace(/[\r\n]+/g, ' ').slice(0, 140) });
    }
  };
}
const action_of = (req) => String((req && req.body && req.body.action) || '');
module.exports = { createHandler, defaultArs, sanitizeArs, LEGAL };
