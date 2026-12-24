// 만 14세 미만 회원의 PAL Drive 자녀 보호 — 법정대리인이 아이 관리 화면(/guardian-mail)에서 정해요. 저장(서버 전용): paldrive/guardian/{uid}
//   mode: basic(기본 — 내 파일만, 공유 없음) · allow(모두 허용) · partial(항목별) · block(사용 안 함)
const MODES = ['basic', 'allow', 'partial', 'block'];
const SWITCHES = ['upload', 'preview', 'download', 'remove', 'shareIn', 'shareOut', 'link'];
const SHARING = ['shareIn', 'shareOut', 'link'];
const TYPES = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic'], video: ['mp4', 'mkv', 'webm', 'mov', 'avi'], audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'flac'],
  doc: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'hwp', 'hwpx', 'md', 'csv'], archive: ['zip', '7z', 'rar', 'gz', 'tar', 'alz', 'egg'],
  program: ['exe', 'msi', 'apk', 'appx', 'bat', 'cmd', 'sh', 'js', 'jar', 'dll', 'dmg'],
};
const ID_RE = /^[a-z0-9_]{3,30}$/;
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0; };

function normalize(raw) {
  const o = raw || {};
  const out = { mode: MODES.includes(o.mode) ? o.mode : 'basic', totalGB: num(o.totalGB, 10), fileMB: num(o.fileMB, 500) };
  for (const k of SWITCHES) out[k] = o[k] === undefined ? !SHARING.includes(k) : o[k] === true;
  out.types = Object.fromEntries(Object.keys(TYPES).map((k) => [k, !(o.types && o.types[k] === false)]));
  out.friends = [...new Set((Array.isArray(o.friends) ? o.friends : String(o.friends || '').split(/[\s,]+/)).map((x) => String(x).trim().toLowerCase().replace(/@ramalok\.kr$/, '')).filter((x) => ID_RE.test(x)))].slice(0, 30);
  return out;
}

/** 저장된 설정 → 실제 적용값. friends:null = 누구나 */
function effective(raw) {
  const s = normalize(raw);
  const all = (v) => Object.fromEntries(SWITCHES.map((k) => [k, typeof v === 'function' ? v(k) : v]));
  const open = { totalGB: 0, fileMB: 0, blockExt: [], friends: null };
  if (s.mode === 'block') return { mode: s.mode, access: false, ...all(false), ...open };
  if (s.mode === 'allow') return { mode: s.mode, access: true, ...all(true), ...open };
  if (s.mode === 'basic') return { mode: s.mode, access: true, ...all((k) => !SHARING.includes(k)), ...open };
  return { mode: s.mode, access: true, ...all((k) => s[k]), totalGB: s.totalGB, fileMB: s.fileMB, friends: s.friends, blockExt: Object.keys(TYPES).filter((k) => !s.types[k]).flatMap((k) => TYPES[k]) };
}

/** 설정을 저장할 때 보호자 동의가 필요한가 (남과 주고받게 되는 경우) */
const needsAgree = (s) => s.mode === 'allow' || (s.mode === 'partial' && SHARING.some((k) => s[k]));
const read = async (db, uid) => (await db.ref(`paldrive/guardian/${uid}`).get()).val();

module.exports = { normalize, effective, needsAgree, read, MODES, SWITCHES, TYPES };
