// 문제의 "틀 서명"(sig)과 "성격"(cat) — 숫자만 다른 비슷한 문제를 알아보고, 문제 성격을 고르게 섞기 위해 쓰는 공용 함수예요.
//  · sig  : 지문에서 숫자·수식·이름을 가리고 남은 말 뼈대의 해시(5자리 16진수). 같은 sig = 같은 틀(숫자만 다른) 문제.
//  · cat  : 1 기본 계산 · 2 문장형(국어 독해) · 3 서술형 · 4 창의·사고(결합형·정답 多·함정형)
//  은행 한 줄의 9번째 값으로 "c" + sig 형태(예: "2a1b3c")로 저장해요 → 첫 글자 = cat, 나머지 5글자 = sig.
const NAMES = ['철수', '영희', '민수', '지혜', '준호', '서아', '하나', '다미'];
const CATS = { 1: '기본 계산', 2: '문장형(독해)', 3: '서술형', 4: '창의·사고' };

function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }

/** 지문에서 숫자·수식·이름·그림 내용을 가려 틀만 남긴 글 */
function skeleton(q) {
  let t = String(q.stem || '');
  t = t.replace(/<div class="subfig">[\s\S]*?<\/div>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ');
  t = t.replace(/\$[^$]*\$/g, '#');
  NAMES.forEach((n) => { t = t.split(n).join('N'); });
  t = t.replace(/\d+(\.\d+)?/g, '#').replace(/#(\s*#)+/g, '#').replace(/\s+/g, ' ').trim();
  return (q.figure ? 'F|' : '') + t;
}
function sigOf(q) { return fnv(skeleton(q)).toString(16).padStart(8, '0').slice(0, 5); }

/** 수식·태그를 뺀 한글 글자 수 (문장형 판정용) */
function koreanOutsideMath(q) {
  const t = String(q.stem || '').replace(/<br>[\s\S]*$/, (m) => m).replace(/<[^>]+>/g, ' ').replace(/\$[^$]*\$/g, ' ');
  return (t.match(/[가-힣]/g) || []).length;
}
function catOf(q) {
  if (q.kind === 'essay') return 3;
  if (q.cat) return q.cat; // 문제 틀이 직접 밝힌 성격(창의·사고 등)
  if ((q.tier || q.diff || 0) >= 4 || q.sub || q.kind === 'multi') return 4;
  if (koreanOutsideMath(q) >= 45) return 2;
  return 1;
}
/** 은행 한 줄에 넣는 값 */
function pack(q) { return String(catOf(q)) + sigOf(q); }
const catOfPacked = (c) => (c ? Number(String(c)[0]) : 0);
const sigOfPacked = (c) => (c ? String(c).slice(1) : '');

module.exports = { NAMES, CATS, skeleton, sigOf, catOf, pack, catOfPacked, sigOfPacked, koreanOutsideMath };
