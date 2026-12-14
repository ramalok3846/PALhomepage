// PAL Edu Book AI 정리 API (Vercel Node 함수 · Cloudflare Worker 공용) — 스캔한 책 페이지를 Gemini 로 읽어 단어장·리스닝·리딩·문제로 정리해요.
//
// 호출: POST /api/edubook-ai  Authorization: Bearer <Firebase ID 토큰>  본문 { action, ... }
//   로그인한 누구나 (하루 한도: aiConfig.dailyLimit, 사용자별):
//     status                                         → { enabled, configured, used, limit }
//     cover   { file }                               → 표지 사진에서 { title, author, publisher, subject, level }
//     extract { area, subject, level, title, file, hint? } → 페이지 사진에서 내용 정리 { words | listenings | readings | problems }
//
// 키·모델 설정은 PAL 아카데미와 같이 씀 (관리자 콘솔 > PAL 아카데미 · aiConfig · secrets/gemini).
// 사용량: paledubook/aiUsage/{uid}/{YYYYMMDD} = 횟수 (서버만 쓰기)
const base = require('./admin-accounts-core.js');
const { callGemini, loadConfig, HttpError, dayKey } = require('./academy-ai-core.js');

const str = (v, n) => String(v === undefined || v === null ? '' : v).slice(0, n);
const int = (v, min, max, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const MAX_FILE_B64 = 4_000_000;
const AREAS = ['word', 'listening', 'reading', 'problem'];

// ---------- 프롬프트 ----------
const BOOK = (b) => [b.title ? '책: ' + str(b.title, 120) : '', b.subject ? '과목: ' + str(b.subject, 30) : '', b.level ? '과정·학년: ' + str(b.level, 40) : ''].filter(Boolean).join(' · ');
const Q = '{"no": "문항 번호(책에 적힌 대로)", "stem": "문제", "choices": ["보기1", "…"] (보기가 없으면 []), "answer": "정답 (객관식은 보기 번호 1부터, 예: \\"2\\")", "explain": "해설 (책에 있으면 그대로, 없으면 한국어로 짧게)"}';
const PROMPTS = {
  word: ['이 사진은 영어 단어장 페이지야. 페이지에 있는 표제 단어를 순서대로 빠짐없이 정리해 줘.',
    '책에 적힌 뜻·예문·유의어를 그대로 옮기고, 책에 없는 칸은 정확히 아는 것만 채워. 뜻(meaning)은 한국어로.',
    'etym(어원)은 책에 있으면 그대로, 없으면 접두사·어근·접미사로 짧게 풀어 써 (예: "pre(앞에) + dict(말하다) → 미리 말하다"). 어원이 확실하지 않으면 빈칸.',
    '결과는 아래 JSON 형식으로만 답해: {"words": [{"word": "단어", "pron": "발음기호 (/…/)", "pos": "품사 (n. v. adj. adv. …)", "meaning": "한국어 뜻 (여러 개면 ; 로)", "example": "영어 예문", "exampleKo": "예문 해석", "etym": "어원", "syn": ["유의어"], "ant": ["반의어"], "unit": "Day·Unit 표시 (예: Day 03, 없으면 빈칸)"}]}'],
  listening: ['이 사진은 영어 리스닝 교재 페이지야. 대본(스크립트) 원문과 문제를 정리해 줘.',
    '대본(script)은 화자 표시(예: M:, W:, Professor:, Student:)를 살려 줄바꿈으로 구분해서 원문 그대로 옮겨. 페이지에 대본이 없으면 빈칸으로 두고 지어내지 마.',
    'keywords 는 대본·문제에 나온 어려운 단어와 한국어 뜻·어원(아는 것만).',
    '결과는 아래 JSON 형식으로만 답해: {"listenings": [{"title": "지문 제목·번호 (예: Lecture 2 – Biology)", "kind": "lecture|conversation|other", "script": "대본 원문", "scriptKo": "대본 해석 (책에 있으면 그대로, 없으면 빈칸)", "keywords": [{"word": "단어", "meaning": "뜻", "etym": "어원"}], "questions": [' + Q + ']}]}'],
  reading: ['이 사진은 영어 리딩 교재 페이지야. 지문과 문제를 정리해 줘.',
    '지문(passage)은 문단을 빈 줄로 구분해서 원문 그대로 옮겨. 문단 번호·밑줄 표시가 있으면 [1] 이나 __단어__ 처럼 남겨. 문제는 지문 뒤에 있는 것을 빠짐없이.',
    '정답이 페이지에 없으면 지문을 근거로 직접 풀어서 채우되, 확실하지 않으면 빈칸으로 둬.',
    '결과는 아래 JSON 형식으로만 답해: {"readings": [{"title": "지문 제목", "passage": "지문 원문", "passageKo": "해석 (책에 있으면 그대로, 없으면 빈칸)", "keywords": [{"word": "단어", "meaning": "뜻", "etym": "어원"}], "questions": [' + Q + ']}]}'],
  problem: ['이 사진은 문제집 페이지야. 문제를 빠짐없이 순서대로 원문 그대로 옮겨 줘. 수식은 LaTeX 를 $...$ 로 감싸. 그림은 [그림: 설명] 으로 적어.',
    '정답·해설이 페이지에 있으면 그대로, 없으면 직접 풀어서 채우되 확실하지 않으면 빈칸.',
    '결과는 아래 JSON 형식으로만 답해: {"problems": [' + Q.replace('}', ', "unit": "단원 (페이지에 보이면)", "difficulty": 1~5 정수}') + ']}'],
};
function extractPrompt(b) {
  const area = AREAS.includes(b.area) ? b.area : 'word';
  return [BOOK(b), ...PROMPTS[area], b.hint ? '추가 요청: ' + str(b.hint, 800) : '', '사진이 흐리거나 잘려서 읽을 수 없는 부분은 지어내지 말고 빼.'].filter(Boolean).join('\n');
}
const COVER = '이 사진은 책 표지야. 표지에 보이는 정보로 아래 JSON 형식으로만 답해 (보이지 않으면 빈칸): {"title": "책 제목", "author": "저자 (여러 명이면 , 로)", "publisher": "출판사", "subject": "영어|수학|국어|과학|사회|기타", "level": "과정·학년 (예: TOEFL, 수능, 고1, 중2)", "area": "word|listening|reading|problem (단어장이면 word, 리스닝이면 listening, 독해면 reading, 문제집이면 problem)"}';

// ---------- 결과 정리 ----------
const sarr = (v, k, n) => (Array.isArray(v) ? v : []).slice(0, k).map((x) => str(x, n)).filter(Boolean);
const cleanQ = (q) => ({ no: str(q && q.no, 12), stem: str(q && q.stem, 4000), choices: sarr(q && q.choices, 8, 1000), answer: str(q && q.answer, 1000), explain: str(q && q.explain, 4000) });
const cleanKw = (v) => (Array.isArray(v) ? v : []).slice(0, 40).map((k) => ({ word: str(k && k.word, 80), meaning: str(k && k.meaning, 300), etym: str(k && k.etym, 300) })).filter((k) => k.word);
const cleanQs = (v) => (Array.isArray(v) ? v : []).slice(0, 30).map(cleanQ).filter((q) => q.stem);
function cleanExtract(area, out) {
  const o = out && typeof out === 'object' ? out : {};
  if (area === 'word') return { words: (Array.isArray(o.words) ? o.words : []).slice(0, 200).map((w) => ({ word: str(w && w.word, 80), pron: str(w && w.pron, 80), pos: str(w && w.pos, 30), meaning: str(w && w.meaning, 600), example: str(w && w.example, 800), exampleKo: str(w && w.exampleKo, 800), etym: str(w && w.etym, 400), syn: sarr(w && w.syn, 10, 60), ant: sarr(w && w.ant, 10, 60), unit: str(w && w.unit, 40) })).filter((w) => w.word) };
  if (area === 'listening') return { listenings: (Array.isArray(o.listenings) ? o.listenings : []).slice(0, 10).map((x) => ({ title: str(x && x.title, 160), kind: ['lecture', 'conversation'].includes(x && x.kind) ? x.kind : 'other', script: str(x && x.script, 30000), scriptKo: str(x && x.scriptKo, 30000), keywords: cleanKw(x && x.keywords), questions: cleanQs(x && x.questions) })).filter((x) => x.script || x.questions.length) };
  if (area === 'reading') return { readings: (Array.isArray(o.readings) ? o.readings : []).slice(0, 10).map((x) => ({ title: str(x && x.title, 160), passage: str(x && x.passage, 30000), passageKo: str(x && x.passageKo, 30000), keywords: cleanKw(x && x.keywords), questions: cleanQs(x && x.questions) })).filter((x) => x.passage || x.questions.length) };
  return { problems: (Array.isArray(o.problems) ? o.problems : []).slice(0, 60).map((p) => Object.assign(cleanQ(p), { unit: str(p && p.unit, 120), difficulty: int(p && p.difficulty, 1, 5, 3) })).filter((p) => p.stem) };
}
function cleanCover(o) {
  o = o && typeof o === 'object' ? o : {};
  return { title: str(o.title, 120), author: str(o.author, 120), publisher: str(o.publisher, 80), subject: str(o.subject, 20), level: str(o.level, 40), area: AREAS.includes(o.area) ? o.area : '' };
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
      const admin = getAdmin(env), db = admin.database();
      let caller;
      try { caller = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      send(200, { ok: true, ...(await run(String(b.action || ''), b, { db, caller, env, now: clock, fetchImpl })) });
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('edubook-ai error:', err && err.code, err && err.message);
      send(500, { error: 'server_error' });
    }
  };
}

async function run(action, b, ctx) {
  const { db, caller, env, now, fetchImpl } = ctx;
  const uid = caller.uid;
  const cfg = await loadConfig(db, env);
  const today = dayKey(now());
  const uref = db.ref(`paledubook/aiUsage/${uid}/${today}`);
  if (action === 'status') return { enabled: cfg.enabled, configured: !!cfg.key, used: Number((await uref.get()).val()) || 0, limit: cfg.dailyLimit };
  if (action !== 'extract' && action !== 'cover') throw new HttpError(400, 'unknown_action');
  if (!cfg.enabled) throw new HttpError(503, 'ai_disabled', '관리자가 AI 기능을 잠시 꺼 두었어요.');
  if (!cfg.key) throw new HttpError(503, 'ai_not_configured', 'AI(Gemini) API 키가 아직 등록되지 않았어요. 관리자 콘솔 > PAL 아카데미에서 넣어 주세요.');
  const mime = String((b.file && b.file.mime) || ''), data = String((b.file && b.file.data) || '');
  if (!FILE_TYPES.includes(mime)) throw new HttpError(400, 'bad_file', '사진(JPG·PNG·WEBP)이나 PDF 만 보낼 수 있어요.');
  if (!data || data.length > MAX_FILE_B64 || !/^[A-Za-z0-9+/=]+$/.test(data)) throw new HttpError(413, 'file_too_large', '사진이 너무 커요 (3MB 이하).');

  let allowed = false;
  await uref.transaction((cur) => { const n = Number(cur) || 0; if (cfg.dailyLimit && n >= cfg.dailyLimit) { allowed = false; return undefined; } allowed = true; return n + 1; });
  if (!allowed) throw new HttpError(429, 'ai_daily_limit', `오늘 AI 사용 횟수(${cfg.dailyLimit}회)를 모두 썼어요. 내일 다시 이용해 주세요.`);
  try {
    if (action === 'cover') return { cover: cleanCover(await callGemini(fetchImpl, cfg.key, cfg.model, COVER, { mime, data }, 0.1)) };
    const area = AREAS.includes(b.area) ? b.area : 'word';
    return Object.assign({ area }, cleanExtract(area, await callGemini(fetchImpl, cfg.key, cfg.model, extractPrompt(b), { mime, data }, 0.2)));
  } catch (e) {
    try { await uref.transaction((cur) => Math.max(0, (Number(cur) || 1) - 1)); } catch (e2) {}
    throw e;
  }
}

module.exports = { createHandler, cleanExtract, cleanCover, extractPrompt };
