// PAL Drive 파일 검사와 정책 (관리자가 /paldrive/admin 에서 바꿔요. 저장: RTDB paldrive/config)
//  · 차단: 올릴 수도 받을 수도 없어요.   · 경고: 한 번 알린 뒤 "무시하고" 올리거나 받을 수 있어요.
//  · exe · apk · zip · 7z 같은 흔한 설치·압축 파일은 기본으로 차단하지 않아요.
const MB = 1048576;
const DEFAULTS = {
  // Windows 에서 더블클릭만으로 실행돼 악성코드에 많이 쓰이고, 일반인이 주고받을 일이 거의 없는 형식
  block: ['scr', 'pif', 'com', 'cpl', 'hta', 'vbs', 'vbe', 'jse', 'wsf', 'wsh', 'ps1', 'psm1', 'reg', 'lnk', 'scf', 'msc', 'inf', 'chm', 'iqy', 'slk'],
  // 정상적으로도 많이 쓰지만 실행되는 형식
  warn: ['exe', 'msi', 'apk', 'appx', 'bat', 'cmd', 'sh', 'js', 'jar', 'dll', 'dmg', 'pkg', 'deb', 'rpm', 'iso', 'img', 'docm', 'xlsm', 'pptm'],
  warnMB: 50, fileMB: 500, totalGB: 5, dayGB: 10,
  // 기능 켜기·끄기
  service: true, upload: true, preview: true, shareLink: true, shareUser: true, linkNeedsEmail: true,
  notice: '',
  trashDays: 30, items: 5000, linkMaxDays: 30, linkOpens: 50, shareTo: 20, shareDay: 30,
  // 검사
  blockDisguised: true, warnEncrypted: true,
  vtMode: 'all', vtList: ['exe', 'msi', 'apk', 'zip', '7z', 'rar'], vtBlockAt: 3, vtWarnAt: 1, vtDaily: 500, vtFail: 'allow',
};
const FLAGS = ['service', 'upload', 'preview', 'shareLink', 'shareUser', 'linkNeedsEmail', 'blockDisguised', 'warnEncrypted'];
const CHOICES = { vtMode: ['all', 'risky', 'list', 'off'], vtFail: ['allow', 'warn'] };
const LISTS = ['block', 'warn', 'vtList'];
const ARCHIVES = ['zip', '7z', 'rar', 'gz', 'tar', 'alz', 'egg'];
const BOUNDS = { warnMB: [1, 500], fileMB: [1, 500], totalGB: [0.1, 10], dayGB: [0.1, 50], trashDays: [1, 90], items: [10, 5000], linkMaxDays: [1, 30], linkOpens: [1, 1000], shareTo: [1, 100], shareDay: [1, 200], vtBlockAt: [1, 20], vtWarnAt: [1, 20], vtDaily: [1, 100000] };
const WHOLE = ['trashDays', 'items', 'linkMaxDays', 'linkOpens', 'shareTo', 'shareDay', 'vtBlockAt', 'vtWarnAt', 'vtDaily'];
const EXT_RE = /^[a-z0-9_-]{1,12}$/;
/** 마지막 점 뒤(소문자). 점이 없으면 '' */
const extOf = (name) => { const s = String(name), i = s.lastIndexOf('.'); return i < 0 ? '' : s.slice(i + 1).toLowerCase(); };

/** 저장된 값(없거나 일부만 있어도 돼요) → 온전한 정책. 빈 목록은 RTDB 에 안 남아서 '-' 한 칸으로 적어 둬요 */
function normalize(v) {
  const o = v || {}, out = {};
  for (const k of LISTS) {
    const raw = o[k] === undefined || o[k] === null ? DEFAULTS[k] : String(Array.isArray(o[k]) ? o[k].join(' ') : o[k]).split(/[\s,;]+/);
    out[k] = [...new Set(raw.map((x) => String(x).trim().toLowerCase().replace(/^\./, '')).filter((x) => x !== '-' && EXT_RE.test(x)))].slice(0, 200);
  }
  for (const [k, [lo, hi]] of Object.entries(BOUNDS)) { const n = Number(o[k]); out[k] = Number.isFinite(n) && n > 0 ? Math.min(hi, Math.max(lo, n)) : DEFAULTS[k]; if (WHOLE.includes(k)) out[k] = Math.round(out[k]); }
  for (const k of FLAGS) out[k] = o[k] === undefined || o[k] === null ? DEFAULTS[k] : !(o[k] === false || o[k] === 'false');
  for (const [k, list] of Object.entries(CHOICES)) out[k] = list.includes(o[k]) ? o[k] : DEFAULTS[k];
  out.notice = String(o.notice || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 200);
  return out;
}

/** 내용 앞부분으로 본 판정. scan = { v: 'ok'|'warn'|'block', why } */
const LOOKS_SAFE = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'pdf', 'txt', 'md', 'csv', 'doc', 'docx', 'xlsx', 'pptx', 'hwp', 'hwpx', 'odt', 'ods', 'odp', 'mp3', 'm4a', 'aac', 'mp4', 'mkv', 'webm']);
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!';
function inspectHead(name, head, policy) {
  const on = policy || DEFAULTS;
  const ext = extOf(name), text = String.fromCharCode(...head.subarray(0, 128));
  if (text.includes(EICAR)) return { v: 'block', why: '바이러스 검사용 시험 서명(EICAR)이 들어 있어요.' };
  const at = (...b) => b.every((x, i) => head[i] === x);
  // MZ 두 글자만으로는 글 파일과 헷갈려서, 실행 파일 머리의 빈 바이트까지 봐요
  const program = (at(0x4d, 0x5a) && head.subarray(2, 64).includes(0)) || at(0x7f, 0x45, 0x4c, 0x46) || at(0xcf, 0xfa, 0xed, 0xfe) || at(0xce, 0xfa, 0xed, 0xfe);
  if (program && LOOKS_SAFE.has(ext) && on.blockDisguised) return { v: 'block', why: `.${ext} 처럼 보이지만 실제로는 실행 프로그램이에요.` };
  if (at(0x50, 0x4b, 0x03, 0x04) && (head[6] & 1) && on.warnEncrypted) return { v: 'warn', why: '암호가 걸린 압축 파일이라 안을 검사할 수 없어요.' };
  return { v: 'ok', why: '' };
}

/** 이 파일을 VirusTotal 에 물어볼 대상인가 */
function vtWanted(policy, name) {
  const ext = extOf(name);
  if (policy.vtMode === 'off') return false;
  if (policy.vtMode === 'list') return policy.vtList.includes(ext);
  if (policy.vtMode === 'risky') return policy.warn.includes(ext) || ARCHIVES.includes(ext);
  return true;
}

/** VirusTotal 에 저장소가 알려 주는 MD5 만 물어봐요(파일은 보내지 않아요).
 *  → { v, why } 판정 · { v:'ok' } 문제 없음(처음 보는 파일 포함) · null 확인하지 못함 */
async function virusTotal(env, doFetch, md5, policy) {
  if (!env.VIRUSTOTAL_API_KEY || !/^[a-f0-9]{32}$/.test(md5 || '')) return null;
  try {
    const r = await doFetch('https://www.virustotal.com/api/v3/files/' + md5, { method: 'GET', headers: { 'x-apikey': env.VIRUSTOTAL_API_KEY } });
    if (r.status === 404) return { v: 'ok', why: '' };
    if (!r.ok) return null; // 429 = 한도 초과 등
    const s = (await r.json()).data.attributes.last_analysis_stats, bad = Number(s.malicious) || 0;
    if (bad >= policy.vtBlockAt) return { v: 'block', why: `바이러스 검사 ${bad}곳에서 악성으로 판정했어요.` };
    if (bad >= policy.vtWarnAt || Number(s.suspicious) > 1) return { v: 'warn', why: '바이러스 검사 일부에서 의심 파일로 판정했어요.' };
    return { v: 'ok', why: '' };
  } catch (e) { console.error('virustotal lookup failed', e && e.message); }
  return null;
}

/** 지금 정책으로 본 최종 판정 → { block: '이유'|'', warn: ['이유'] } */
function verdict(policy, name, size, scan) {
  const ext = extOf(name), warn = [];
  if (policy.block.includes(ext)) return { block: `.${ext} 파일은 보안상 올리거나 받을 수 없어요.`, warn };
  if (scan && scan.v === 'block') return { block: scan.why, warn };
  if (policy.warn.includes(ext)) warn.push(`.${ext} 파일은 실행되면 기기를 바꿀 수 있어요. 믿을 수 있는 파일만 여세요.`);
  if (scan && scan.v === 'warn') warn.push(scan.why);
  if (size > policy.warnMB * MB) warn.push(`${policy.warnMB}MB가 넘는 큰 파일이에요.`);
  return { block: '', warn };
}

module.exports = { DEFAULTS, BOUNDS, FLAGS, CHOICES, LISTS, normalize, extOf, inspectHead, vtWanted, virusTotal, verdict };
