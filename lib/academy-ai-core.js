// PAL 아카데미 AI 도우미 API (Vercel Node 함수 · Cloudflare Worker 공용) — Google Gemini 를 서버에서 대신 불러요.
//
// 호출: POST /api/academy-ai  Authorization: Bearer <Firebase ID 토큰>  본문 { action, aid, ... }
//   학원 구성원(palacademy/members/{aid}/{uid}):
//     status                         → { enabled, configured, model, used, limit }
//     problems  { opts, file?, text? } → 문제 만들기 (새로 만들기 · 비슷한 문제 · 파일/글에서 문제 뽑기)
//     edit      { problems, instruction } → 고른 문제를 지시대로 고치기
//     plan      { opts }               → 진도표 초안
//     comment   { student }            → 학부모 리포트 코멘트
//     timetable { instruction, current?, file? } → 시간표 블록 (말·사진으로 시간표 만들기)
//     slides    { opts, text?, file? }  → PPT 슬라이드 내용
//     assist    { app, instruction, history?, context, academy?, file? } → 편집기 옆 AI 채팅: { reply, ops } (문서를 바꾸는 명령 목록)
//   최고관리자(관리자 콘솔 > PAL 아카데미):
//     getConfig · setConfig { key?, clearKey?, model, enabled, dailyLimit } · test { key? }
//
// 키 보관: secrets/gemini = { key }  — 규칙으로 아무도 읽고 쓸 수 없고 서버(관리자 권한)만 다뤄요. 없으면 환경변수 GEMINI_API_KEY 를 써요.
// 설정: aiConfig = { enabled, model, dailyLimit, keySet, keyHint, updatedAt, by }  (관리자만 읽기, 서버만 쓰기)
// 사용량: palacademy/aiUsage/{aid}/{YYYYMMDD} = 횟수 (학원별 하루 한도, 서버만 쓰기)
const base = require('./admin-accounts-core.js');
const Roles = require('../js/pal-roles.js');

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const DEFAULT_MODEL = 'gemini-4-hydrogen';
const MODEL_RE = /^[a-z0-9][a-z0-9.\-]{2,60}$/;
const DEFAULT_IMAGE_MODEL = 'gemini-2.5-flash-image'; // 그림을 만들고 고치는 모델 (PAL Edu Book 손글씨 지우기)
const AID_RE = /^[A-Za-z0-9]{6,24}$/;
const KST = 9 * 3600e3;
const dayKey = (ms) => new Date(ms + KST).toISOString().slice(0, 10).replace(/-/g, '');
const str = (v, n) => String(v === undefined || v === null ? '' : v).slice(0, n);
const int = (v, min, max, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'text/plain'];
const MAX_FILE_B64 = 4_000_000; // Vercel 요청 한도(4.5MB) 안쪽

// ---------- 프롬프트 ----------
const SYS = '너는 한국 학원 선생님을 돕는 교육 콘텐츠 도우미야. 항상 한국어로, 한국 교육과정(2022 개정 우선)에 맞게 정확하게 써. 수식은 LaTeX 를 $...$ 로 감싸서 써. 정답이 확실하지 않은 문제는 만들지 마.';
const PROBLEM_SCHEMA = '{"title": "문제지 제목", "subtitle": "부제 (예: 정수론 20문제 · 조합론 20문제)", "concept": {"title": "개념 이름 (학습지용, 없으면 빈칸)", "body": "핵심 개념·공식 정리 (수식 $...$)"}, "problems": [{"section": "대단원 묶음 이름 (예: Ⅰ. 정수론, 없으면 빈칸)", "type": "객관식|단답형|서술형|증명|OX", "stem": "문제 지문 (수식은 $...$, 소문항은 줄바꿈 후 (1) (2))", "choices": ["보기1", "보기2", "보기3", "보기4", "보기5"] (객관식만, 아니면 []), "answer": "정답 (객관식은 번호 예: \\"3\\", 증명은 \\"증명\\")", "sols": [{"title": "풀이 이름 (예: 교과 풀이 (이항정리))", "body": "풀이 과정 (줄바꿈으로 단계 구분)"}] (풀이 방법이 여러 개면 2개까지), "note": "비교·포인트 한두 문장 (없으면 빈칸)", "difficulty": 1~5 정수, "unit": "단원 태그 (예: 나머지 · 이항정리 단원)", "source": "출처 (예: 교재 p.4 · 6번, IMO 2005 4번, 없으면 빈칸)", "points": 배점 정수}]}';

function problemPrompt(b) {
  const o = b.opts || {};
  const lines = [];
  const mode = ['new', 'similar', 'extract'].includes(o.mode) ? o.mode : 'new';
  if (mode === 'extract') lines.push('첨부한 파일(또는 아래 글)에 있는 문제를 빠짐없이 그대로 옮겨 적어 줘. 지문·보기·그림 설명을 바꾸지 말고, 정답과 해설이 파일에 있으면 그대로, 없으면 직접 풀어서 채워 줘. 그림은 [그림: 설명] 으로 적어.');
  else if (mode === 'similar') lines.push(`아래 문제(또는 첨부 파일의 문제)와 같은 개념·유형이지만 숫자·상황을 바꾼 "쌍둥이 문제"를 문제마다 ${int(o.count, 1, 5, 1)}개씩 만들어 줘.`);
  else lines.push(`새 문제 ${int(o.count, 1, 30, 10)}개를 만들어 줘.`);
  if (o.subject) lines.push('과목: ' + str(o.subject, 40));
  if (o.grade) lines.push('학년: ' + str(o.grade, 40));
  if (o.unit) lines.push('단원·범위: ' + str(o.unit, 200));
  if (o.difficulty && mode !== 'extract') lines.push('난이도(1 쉬움 ~ 5 매우 어려움): ' + str(o.difficulty, 20));
  if (o.types && mode !== 'extract') lines.push('문제 유형: ' + str(o.types, 80));
  if (o.style) lines.push('문제지 형태: ' + str(o.style, 40) + ' (학습지·풀이면 개념 정리와 풀이를 충실히, 경시·심화면 교과 풀이와 경시 풀이를 sols 에 나란히 쓰고 note 에 두 풀이를 비교)');
  if (o.instruction) lines.push('추가 요청: ' + str(o.instruction, 1500));
  if (b.text) lines.push('\n[참고 글·문제]\n' + str(b.text, 60000));
  lines.push('\n결과는 아래 JSON 형식으로만 답해: ' + PROBLEM_SCHEMA);
  return lines.join('\n');
}
function editPrompt(b) {
  const list = Array.isArray(b.problems) ? b.problems.slice(0, 30) : [];
  return ['아래 JSON 문제들을 선생님의 지시대로 고쳐 줘. 지시와 관계없는 부분은 그대로 두고, 정답·해설이 바뀐 내용과 맞는지 꼭 다시 확인해. 문제 개수는 지시가 없으면 그대로 유지해.',
    '지시: ' + str(b.instruction, 1500),
    '문제: ' + JSON.stringify(list).slice(0, 60000),
    '결과는 아래 JSON 형식으로만 답해: ' + PROBLEM_SCHEMA].join('\n');
}
function planPrompt(b) {
  const o = b.opts || {};
  return ['학원 수업 진도표를 만들어 줘. 수업 1회마다 한 줄씩이야.',
    '반: ' + str(o.className, 60), '과목: ' + str(o.subject, 40), '학년·수준: ' + str(o.level, 60),
    '교재·범위: ' + str(o.range, 300), `수업 횟수: ${int(o.sessions, 1, 120, 12)}회`,
    o.dates ? '수업 날짜(순서대로 배정): ' + str(o.dates, 3000) : '',
    o.instruction ? '추가 요청: ' + str(o.instruction, 1000) : '',
    '결과는 아래 JSON 형식으로만 답해: {"rows": [{"date": "YYYY-MM-DD 또는 빈칸", "unit": "단원", "content": "수업 내용", "hw": "과제"}]}'].filter(Boolean).join('\n');
}
function commentPrompt(b) {
  const s = b.student || {};
  return ['학부모님께 보낼 학생 학습 리포트 코멘트를 써 줘. 따뜻하지만 구체적으로, 잘한 점 → 보완할 점 → 다음 달 계획 순서로 5~7문장. 학생 이름은 그대로 쓰고 없는 사실은 지어내지 마.',
    '학생 정보(JSON): ' + JSON.stringify(s).slice(0, 8000),
    b.tone ? '말투: ' + str(b.tone, 40) : '',
    '결과는 아래 JSON 형식으로만 답해: {"comment": "코멘트"}'].filter(Boolean).join('\n');
}

/** 한글 · 워드 문서 안에서 쓰는 글쓰기 도우미: 고르거나 문서 글을 바탕으로 요청대로 새로 써 줘요 */
function writePrompt(b) {
  const doc = b.doc && typeof b.doc === 'object' ? b.doc : {};
  return ['너는 학원 선생님이 문서(한글·워드)를 쓰는 걸 돕는 글쓰기 도우미야. 요청대로 문서에 바로 넣을 글만 써. 설명 · 인사 · 따옴표 · 마크다운 기호(**, #)는 쓰지 마. 수식은 읽기 쉬운 글(예: x², √2, 1/2)로 써. 없는 사실은 지어내지 마. 줄바꿈은 \\n 으로.',
    '요청: ' + str(b.instruction, 1500),
    b.selection ? '[고른 글]\n' + str(b.selection, 12000) : '',
    !b.selection && doc.text ? '[문서 글(참고)]\n' + str(doc.text, 12000) : '',
    doc.title ? '문서 이름: ' + str(doc.title, 120) : '', doc.subject ? '과목: ' + str(doc.subject, 40) : '',
    '결과는 아래 JSON 형식으로만 답해: {"text": "문서에 넣을 글", "note": "한 줄 안내(선택)"}'].filter(Boolean).join('\n');
}
function cleanWrite(out) { return { text: str(out && out.text, 20000), note: str(out && out.note, 200) }; }
function timetablePrompt(b) {
  return ['학원 주간 시간표를 만들어 줘. 선생님 설명을 그대로 블록으로 옮기고, 없는 수업을 지어내지 마.',
    b.current ? '지금 시간표(JSON, 고칠 때 참고): ' + JSON.stringify(b.current).slice(0, 12000) : '',
    '요청: ' + str(b.instruction, 3000),
    'd 는 요일 번호(0 일, 1 월, 2 화, 3 수, 4 목, 5 금, 6 토), s·e 는 24시간 "HH:MM". cat 은 과목 분류(예: 수학, 과학). sub 는 장소·날짜·횟수 같은 보조 글(줄바꿈 가능).',
    '결과는 아래 JSON 형식으로만 답해: {"title": "시간표 제목", "banner": "기간 띠 글 (없으면 빈칸)", "note": "아래쪽 안내 한 줄 (없으면 빈칸)", "blocks": [{"d": 1, "s": "19:00", "e": "21:00", "title": "수업 이름", "sub": "보조 글", "cat": "분류"}]}'].filter(Boolean).join('\n');
}
function slidesPrompt(b) {
  const o = b.opts || {};
  return ['수업용 발표 슬라이드(PPT) 내용을 만들어 줘. 한 장에 핵심만, 글머리표는 3~6개, 한 줄은 짧게. 수식은 $...$.',
    '주제: ' + str(o.topic, 300), o.audience ? '대상: ' + str(o.audience, 60) : '', `장수: ${int(o.count, 3, 30, 10)}장 (표지 포함)`,
    o.instruction ? '추가 요청: ' + str(o.instruction, 1500) : '', b.text ? '[참고 내용]\n' + str(b.text, 40000) : '',
    '결과는 아래 JSON 형식으로만 답해: {"title": "발표 제목", "subtitle": "부제", "slides": [{"title": "슬라이드 제목", "bullets": ["글머리표"], "notes": "선생님 설명 메모"}]}'].filter(Boolean).join('\n');
}
// ---------- 편집기 AI 채팅 (워드 · 엑셀 · 파워포인트 옆 창) ----------
const ASSIST_OPS = {
  doc: ['문제지(워드) 편집기야. 번호는 모두 "지금 문서" 기준 문항 번호(1부터)야. 쓸 수 있는 명령:',
    '{"op":"add","after":번호,"problems":[문제…]}  after 번 문항 뒤에 넣어 (0 이면 맨 앞, 빼면 맨 뒤)',
    '{"op":"update","no":번호,"set":{바꿀 필드만}}  필드: section, type, stem, choices, answer, sols, note, difficulty, unit, source, points',
    '{"op":"delete","nos":[번호…]}', '{"op":"move","no":번호,"to":새 번호}',
    '{"op":"doc","set":{"title","subtitle","notice","subject","grade","concept":{"title","body"}} 중 바꿀 것만}',
    '{"op":"view","view":"exam|work|answers|sols"}  (시험지·학습지·답지·풀이 보기)',
    '{"op":"bank","level":"elementary|middle|high","grade":학년 숫자,"semester":1|2(선택),"chapter":"단원 이름의 핵심 낱말 (예: 일차함수, 소인수분해)","tier":1~5(선택, 1 기본 ~ 5 킬러),"kind":"choice|short|multi|essay"(선택),"count":개수,"after":번호(선택)}  PAL 수학 문제은행(정답을 독립 검증한 수학 문제)에서 골라 넣어. 선생님이 문제은행·검증된 문제를 말하거나, 학교 수학 단원의 문제를 넣어 달라면 직접 만들기보다 이걸 우선 써. 수학이 아니면 쓰지 마.',
    '문제 하나의 형식: ' + PROBLEM_SCHEMA.replace(/^.*"problems": \[/, '').replace(/\]\}$/, '')].join('\n'),
  sheet: ['표(엑셀) 편집기야. 칸 주소는 A1 방식. 쓸 수 있는 명령:',
    '{"op":"write","sheet":"시트 이름(빼면 지금 시트)","at":"A1","rows":[["글",1,"=SUM(B2:B5)"],…]}  at 칸부터 오른쪽·아래로 채워. null 은 그대로 두고 "" 는 지워.',
    '{"op":"clear","sheet":…,"range":"A1:D10"}',
    '{"op":"style","sheet":…,"range":"A1:D1","b":true,"i":true,"u":true,"fill":"RRGGBB","color":"RRGGBB","align":"left|center|right","sz":11,"wrap":true,"fmt":"comma|won|pct|일반은 빈칸","border":"all|outer|thick|bottom|none"}  필요한 것만',
    '{"op":"merge","sheet":…,"range":"A1:D1"}', '{"op":"width","sheet":…,"col":"A","px":120}',
    '{"op":"addSheet","name":"새 시트 이름"}  (뒤 명령에서 이 이름을 sheet 로 써)',
    '{"op":"timetable","name":"시트 이름","title":"제목","sub":"아래 안내","blocks":[{"d":1,"s":"16:00","e":"17:30","title":"수업 이름","sub":"강의실·선생님"}]}  주간 시간표 시트를 새로 만들어 (d: 0 일 ~ 6 토). 반 수업 시간은 학원 정보 classes 를 그대로 써.',
    '계산식: =SUM =AVERAGE =MIN =MAX =COUNT =MEDIAN =ROUND =IF =IFERROR =SUMIF =COUNTIF =AVERAGEIF =RANK =ABS =SQRT =LEN =MID =CONCAT =AND =TODAY 를 쓸 수 있어. 합계·평균은 숫자를 직접 쓰지 말고 계산식으로.'].join('\n'),
  slides: ['발표 자료(파워포인트) 편집기야. 번호는 "지금" 슬라이드 번호(1부터)야. 쓸 수 있는 명령:',
    '{"op":"add","after":번호,"slides":[{"layout":"content|title|section","title":"제목","bullets":["글머리표 (짧게, 3~6개)"],"notes":"발표자 메모"}]}  (0 이면 맨 앞, 빼면 맨 뒤)',
    '{"op":"update","no":번호,"title":"…","bullets":["…"],"notes":"…"}  바꿀 것만',
    '{"op":"delete","nos":[번호…]}', '{"op":"move","no":번호,"to":새 번호}',
    '{"op":"theme","theme":"white|paper|gray|navy|board|black"}', '{"op":"go","no":번호}  그 슬라이드로 이동',
    '{"op":"shape","no":번호,"kind":"rect|ellipse|line","x":0~100,"y":0~100,"w":0~100,"h":0~100(line 이면 없어도 됨),"color":"RRGGBB(선택, 안 주면 테마 강조색)","text":"도형 안에 넣을 짧은 글(선택)"}  도형(사각형·원·선)을 그 슬라이드에 넣어. x,y 는 도형 왼쪽위 모서리 위치(%), w,h 는 크기(%). 사진은 넣을 수 없으니 사진이 필요하면 선생님이 직접 올려야 한다고 reply 에서 안내해.'].join('\n'),
};
function assistPrompt(b) {
  const app = ASSIST_OPS[b.app] ? b.app : 'doc';
  const ac = b.academy && typeof b.academy === 'object' ? b.academy : {};
  const hist = (Array.isArray(b.history) ? b.history.slice(-8) : []).map((h) => (h && h.role === 'ai' ? '도우미: ' : '선생님: ') + str(h && h.text, 1200)).join('\n');
  return ['선생님이 편집기 옆 채팅창에서 부탁한 일을 해 줘. 직접 문서를 고치는 명령(ops)을 만들어 보내면 편집기가 그대로 실행해.',
    ASSIST_OPS[app],
    '학원 정보: ' + JSON.stringify(ac).slice(0, 6000),
    '지금 문서(JSON): ' + JSON.stringify(b.context || {}).slice(0, 80000),
    hist ? '[앞선 대화]\n' + hist : '',
    '선생님 요청: ' + str(b.instruction, 3000),
    '규칙: 요청과 관계없는 부분은 건드리지 마. 질문에만 답하면 될 때는 ops 를 [] 로. 첨부 파일이 있으면 그 내용을 참고해. reply 는 한 일이나 답을 존댓말로 짧게(1~3문장, 이모지 없이).',
    '결과는 아래 JSON 형식으로만 답해: {"reply": "답", "ops": [명령…]}'].filter(Boolean).join('\n');
}
function cleanAssist(out, app) {
  let ops = Array.isArray(out && out.ops) ? out.ops.filter((o) => o && typeof o === 'object' && typeof o.op === 'string').slice(0, 300) : [];
  if (app === 'doc') ops = ops.map((o) => (o.op === 'add' ? Object.assign({}, o, { problems: cleanProblems({ problems: o.problems }).problems }) : o));
  if (JSON.stringify(ops).length > 400000) ops = [];
  return { reply: str(out && out.reply, 2000), ops };
}

const DAY_RE = /^\d{1,2}:\d{2}$/;
function cleanTimetable(out) {
  const bl = Array.isArray(out && out.blocks) ? out.blocks : [];
  return { title: str(out && out.title, 80), banner: str(out && out.banner, 120), note: str(out && out.note, 200), blocks: bl.slice(0, 120).map((x) => ({ d: int(x && x.d, 0, 6, 1), s: DAY_RE.test(String(x && x.s)) ? String(x.s).padStart(5, '0') : '', e: DAY_RE.test(String(x && x.e)) ? String(x.e).padStart(5, '0') : '', title: str(x && x.title, 60), sub: str(x && x.sub, 160), cat: str(x && x.cat, 20) })).filter((x) => x.s && x.e && x.e > x.s && x.title) };
}
function cleanSlides(out) {
  const sl = Array.isArray(out && out.slides) ? out.slides : [];
  return { title: str(out && out.title, 120), subtitle: str(out && out.subtitle, 160), slides: sl.slice(0, 40).map((x) => ({ title: str(x && x.title, 120), bullets: (Array.isArray(x && x.bullets) ? x.bullets : []).slice(0, 10).map((y) => str(y, 300)), notes: str(x && x.notes, 2000) })).filter((x) => x.title || x.bullets.length) };
}

// ---------- Gemini 호출 ----------
async function callGemini(fetchImpl, key, model, prompt, file, temp, extraGen) {
  const parts = [{ text: prompt }];
  if (file) parts.push({ inline_data: { mime_type: file.mime, data: file.data } });
  const body = { systemInstruction: { parts: [{ text: SYS }] }, contents: [{ role: 'user', parts }], generationConfig: Object.assign({ responseMimeType: 'application/json', temperature: temp === undefined ? 0.6 : temp }, extraGen || {}) };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  let r;
  try {
    r = await (fetchImpl || fetch)(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(55000) });
  } catch (e) { throw new HttpError(504, 'ai_timeout', 'AI 응답이 너무 오래 걸렸어요. 문제 수를 줄여서 다시 시도해 주세요.'); }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) {
    const msg = (j && j.error && j.error.message) || ('HTTP ' + r.status);
    if (r.status === 400 && /API key/i.test(msg)) throw new HttpError(502, 'ai_bad_key', 'Gemini API 키가 올바르지 않아요. 관리자 콘솔에서 키를 확인해 주세요.');
    if (r.status === 403) throw new HttpError(502, 'ai_bad_key', 'Gemini API 키에 권한이 없어요: ' + msg.slice(0, 160));
    if (r.status === 404) throw new HttpError(502, 'ai_bad_model', `모델(${model})을 찾을 수 없어요. 관리자 콘솔에서 모델 이름을 확인해 주세요.`);
    if (r.status === 429) throw new HttpError(429, 'ai_quota', 'Gemini 사용 한도를 넘었어요. 잠시 후 다시 시도해 주세요.');
    throw new HttpError(502, 'ai_error', 'AI 호출에 실패했어요: ' + msg.slice(0, 200));
  }
  const c = j && j.candidates && j.candidates[0];
  const text = c && c.content && Array.isArray(c.content.parts) ? c.content.parts.map((p) => p.text || '').join('') : '';
  if (!text) throw new HttpError(502, 'ai_empty', c && c.finishReason === 'SAFETY' ? 'AI가 안전 기준 때문에 답하지 않았어요.' : 'AI가 빈 답을 보냈어요. 다시 시도해 주세요.');
  return parseJson(text);
}
function parseJson(text) {
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf('{'), z = t.lastIndexOf('}');
  if (a >= 0 && z > a) { try { return JSON.parse(t.slice(a, z + 1)); } catch (e) {} }
  throw new HttpError(502, 'ai_bad_output', 'AI 답을 읽지 못했어요. 다시 시도해 주세요.');
}

// ---------- 결과 정리 (화면에 그대로 넣어도 안전한 모양으로) ----------
const TYPES = ['객관식', '단답형', '서술형', '증명', 'OX'];
function cleanProblems(out) {
  const arr = Array.isArray(out && out.problems) ? out.problems : Array.isArray(out) ? out : [];
  const c = out && out.concept && typeof out.concept === 'object' ? out.concept : {};
  return {
    title: str(out && out.title, 120), subtitle: str(out && out.subtitle, 120),
    concept: { title: str(c.title, 80), body: str(c.body, 3000) },
    problems: arr.slice(0, 60).map((p) => {
      const choices = Array.isArray(p && p.choices) ? p.choices.slice(0, 8).map((x) => str(x, 1000)) : [];
      let type = TYPES.includes(p && p.type) ? p.type : (choices.length ? '객관식' : '단답형');
      if (type === '객관식' && !choices.length) type = '단답형';
      let sols = Array.isArray(p && p.sols) ? p.sols.slice(0, 3).map((x) => ({ title: str(x && x.title, 80), body: str(x && x.body, 6000) })).filter((x) => x.body) : [];
      if (!sols.length && p && p.solution) sols = [{ title: '풀이', body: str(p.solution, 6000) }];
      return { section: str(p && p.section, 60), type, stem: str(p && p.stem, 6000), choices: type === '객관식' ? choices : [], answer: str(p && p.answer, 2000), sols, note: str(p && p.note, 2000), difficulty: int(p && p.difficulty, 1, 5, 3), unit: str(p && p.unit, 120), source: str(p && p.source, 80), points: int(p && p.points, 0, 100, 0) };
    }).filter((p) => p.stem),
  };
}
function cleanPlan(out) {
  const rows = Array.isArray(out && out.rows) ? out.rows : [];
  return { rows: rows.slice(0, 150).map((r) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(String(r && r.date)) ? r.date : '', unit: str(r && r.unit, 120), content: str(r && r.content, 500), hw: str(r && r.hw, 300) })) };
}

// ---------- 핸들러 ----------
function createHandler(getAdmin, getEnv, now, fetchImpl) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf();
      const missing = base.missingEnv(env);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), auth = admin.auth(), db = admin.database();
      let caller;
      try { caller = await auth.verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      const out = await run(String(b.action || ''), b, { db, caller, env, now: clock, fetchImpl });
      send(200, { ok: true, ...out });
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('academy-ai error:', err && err.code, err && err.message);
      send(500, { error: 'server_error' });
    }
  };
}

async function loadConfig(db, env) {
  const cfg = (await db.ref('aiConfig').get()).val() || {};
  const sec = (await db.ref('secrets/gemini').get()).val() || {};
  const key = String(sec.key || env.GEMINI_API_KEY || '');
  return { enabled: cfg.enabled !== false, model: MODEL_RE.test(String(cfg.model || '')) ? cfg.model : DEFAULT_MODEL, imageModel: MODEL_RE.test(String(cfg.imageModel || '')) ? cfg.imageModel : (MODEL_RE.test(String(env.EDUBOOK_IMAGE_MODEL || '')) ? env.EDUBOOK_IMAGE_MODEL : DEFAULT_IMAGE_MODEL), dailyLimit: int(cfg.dailyLimit, 0, 100000, 200), key, fromEnv: !sec.key && !!env.GEMINI_API_KEY };
}
async function isOwnerAdmin(db, uid) {
  const isAdmin = (await db.ref(`admins/${uid}`).get()).val() === true;
  if (!isAdmin) return false;
  const role = (await db.ref(`adminRoles/${uid}`).get()).val() || null;
  return Roles.resolve(role).grade === 'owner';
}

async function run(action, b, ctx) {
  const { db, caller, env, now, fetchImpl } = ctx;
  const uid = caller.uid;

  // ---- 관리자(최고관리자) 설정 ----
  if (action === 'getConfig' || action === 'setConfig' || action === 'test') {
    if (!(await isOwnerAdmin(db, uid))) throw new HttpError(403, 'forbidden', 'AI 설정은 최고관리자만 바꿀 수 있어요.');
    if (action === 'getConfig') {
      const c = await loadConfig(db, env), raw = (await db.ref('aiConfig').get()).val() || {};
      const usage = (await db.ref('palacademy/aiUsage').get()).val() || {};
      const today = dayKey(now()); let todayTotal = 0; Object.keys(usage).forEach((a) => { todayTotal += Number(usage[a] && usage[a][today]) || 0; });
      return { config: { enabled: c.enabled, model: c.model, imageModel: c.imageModel, dailyLimit: c.dailyLimit, keySet: !!c.key, keyHint: raw.keyHint || (c.fromEnv ? '환경변수' : ''), fromEnv: c.fromEnv, updatedAt: raw.updatedAt || 0 }, todayTotal, academies: Object.keys(usage).length };
    }
    if (action === 'setConfig') {
      const model = String(b.model || DEFAULT_MODEL).trim();
      if (!MODEL_RE.test(model)) throw new HttpError(400, 'invalid_model', '모델 이름을 확인해 주세요. (예: gemini-4-hydrogen)');
      const imageModel = String(b.imageModel || '').trim();
      if (imageModel && !MODEL_RE.test(imageModel)) throw new HttpError(400, 'invalid_model', '그림 모델 이름을 확인해 주세요.');
      const patch = { enabled: b.enabled !== false, model, imageModel: imageModel || DEFAULT_IMAGE_MODEL, dailyLimit: int(b.dailyLimit, 0, 100000, 200), updatedAt: now(), by: caller.email || uid };
      if (b.clearKey === true) { await db.ref('secrets/gemini').set(null); patch.keySet = false; patch.keyHint = ''; }
      else if (typeof b.key === 'string' && b.key.trim()) {
        const k = b.key.trim();
        if (k.length < 20 || k.length > 200 || /\s/.test(k)) throw new HttpError(400, 'invalid_key', 'API 키 모양이 올바르지 않아요.');
        await db.ref('secrets/gemini').set({ key: k, updatedAt: now() });
        patch.keySet = true; patch.keyHint = '…' + k.slice(-4);
      }
      const prev = (await db.ref('aiConfig').get()).val() || {};
      await db.ref('aiConfig').set({ ...prev, ...patch });
      await base.logAudit(db, caller, 'academy.aiConfig', 'aiConfig', `모델 ${model} · 그림 ${patch.imageModel} · ${patch.enabled ? '켜짐' : '꺼짐'} · 하루 ${patch.dailyLimit}회${b.clearKey ? ' · 키 삭제' : b.key ? ' · 키 변경' : ''}`);
      return { saved: true };
    }
    // test
    const c = await loadConfig(db, env);
    const key = typeof b.key === 'string' && b.key.trim() ? b.key.trim() : c.key;
    if (!key) throw new HttpError(400, 'ai_not_configured', '저장된 API 키가 없어요.');
    const model = MODEL_RE.test(String(b.model || '')) ? b.model : c.model;
    const t0 = Date.now();
    if (b.image === true) { // 그림 모델 시험: 작은 그림 하나를 만들어 보라고 해요
      const im = MODEL_RE.test(String(b.imageModel || '')) ? b.imageModel : c.imageModel;
      const r = await (fetchImpl || fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(im)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: '흰 바탕에 파란 동그라미 하나를 그린 작은 그림을 만들어 줘.' }] }], generationConfig: { responseModalities: ['IMAGE'] } }), signal: AbortSignal.timeout(55000) }).catch(() => null);
      let j = null; try { j = r && await r.json(); } catch (e) {}
      if (!r || !r.ok) throw new HttpError(502, 'ai_error', `그림 모델(${im}) 시험 실패: ` + String((j && j.error && j.error.message) || (r ? 'HTTP ' + r.status : '응답 없음')).slice(0, 200));
      const parts = (j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      return { test: { ok: parts.some((x) => (x.inlineData || x.inline_data)), model: im, ms: Date.now() - t0, reply: '그림 받음' } };
    }
    const out = await callGemini(fetchImpl, key, model, '연결 시험이야. {"ok": true, "hello": "안녕하세요"} 를 그대로 JSON 으로 답해.', null, 0);
    return { test: { ok: !!(out && out.ok), model, ms: Date.now() - t0, reply: str(out && out.hello, 60) } };
  }

  // ---- 학원 구성원 ----
  const aid = String(b.aid || '');
  if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy', '학원을 먼저 골라 주세요.');
  const member = (await db.ref(`palacademy/members/${aid}/${uid}`).get()).val();
  if (!member) throw new HttpError(403, 'not_member', '이 학원의 구성원만 쓸 수 있어요.');
  const cfg = await loadConfig(db, env);
  const today = dayKey(now());
  const usedNow = Number((await db.ref(`palacademy/aiUsage/${aid}/${today}`).get()).val()) || 0;
  if (action === 'status') return { enabled: cfg.enabled, configured: !!cfg.key, model: cfg.model, used: usedNow, limit: cfg.dailyLimit };

  const RUN = { write: 1, problems: 1, edit: 1, plan: 1, comment: 1, timetable: 1, slides: 1, assist: 1 };
  if (!RUN[action]) throw new HttpError(400, 'unknown_action');
  if (!cfg.enabled) throw new HttpError(503, 'ai_disabled', '관리자가 AI 기능을 잠시 꺼 두었어요.');
  if (!cfg.key) throw new HttpError(503, 'ai_not_configured', 'AI(Gemini) API 키가 아직 등록되지 않았어요. 관리자 콘솔 > PAL 아카데미에서 넣어 주세요.');

  // 하루 한도 (학원별) — 먼저 1회를 잡아 두고, 실패하면 되돌려요
  let allowed = false;
  await db.ref(`palacademy/aiUsage/${aid}/${today}`).transaction((cur) => { const n = Number(cur) || 0; if (cfg.dailyLimit && n >= cfg.dailyLimit) { allowed = false; return undefined; } allowed = true; return n + 1; });
  if (!allowed) throw new HttpError(429, 'ai_daily_limit', `오늘 AI 사용 횟수(${cfg.dailyLimit}회)를 모두 썼어요. 내일 다시 이용해 주세요.`);

  let file = null;
  if (b.file && typeof b.file === 'object') {
    const mime = String(b.file.mime || ''), data = String(b.file.data || '');
    if (!FILE_TYPES.includes(mime)) throw new HttpError(400, 'bad_file', 'PDF·이미지(PNG·JPG·WEBP) 파일만 AI에게 보낼 수 있어요.');
    if (!data || data.length > MAX_FILE_B64 || !/^[A-Za-z0-9+/=]+$/.test(data)) throw new HttpError(413, 'file_too_large', '파일이 너무 커요 (3MB 이하).');
    file = { mime, data };
  }
  try {
    if (action === 'problems') return cleanProblems(await callGemini(fetchImpl, cfg.key, cfg.model, problemPrompt(b), file, 0.7));
    if (action === 'edit') return cleanProblems(await callGemini(fetchImpl, cfg.key, cfg.model, editPrompt(b), null, 0.4));
    if (action === 'plan') return cleanPlan(await callGemini(fetchImpl, cfg.key, cfg.model, planPrompt(b), null, 0.5));
    if (action === 'timetable') return cleanTimetable(await callGemini(fetchImpl, cfg.key, cfg.model, timetablePrompt(b), file, 0.2));
    if (action === 'assist') return cleanAssist(await callGemini(fetchImpl, cfg.key, cfg.model, assistPrompt(b), file, 0.4), String(b.app || ''));
    if (action === 'write') return cleanWrite(await callGemini(fetchImpl, cfg.key, cfg.model, writePrompt(b), null, 0.5));
    if (action === 'slides') return cleanSlides(await callGemini(fetchImpl, cfg.key, cfg.model, slidesPrompt(b), file, 0.6));
    const o = await callGemini(fetchImpl, cfg.key, cfg.model, commentPrompt(b), null, 0.7);
    return { comment: str(o && o.comment, 3000) };
  } catch (e) {
    try { await db.ref(`palacademy/aiUsage/${aid}/${today}`).transaction((cur) => Math.max(0, (Number(cur) || 1) - 1)); } catch (e2) {}
    throw e;
  }
}

module.exports = { DEFAULT_IMAGE_MODEL, createHandler, callGemini, loadConfig, HttpError, parseJson, cleanProblems, cleanPlan, cleanTimetable, cleanSlides, cleanAssist, assistPrompt, dayKey };
