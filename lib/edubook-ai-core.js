// PAL Edu Book AI 정리 API (Vercel Node 함수 · Cloudflare Worker 공용) — 스캔한 책 페이지를 Gemini 로 읽어 단어장·리스닝·리딩·문제로 정리해요.
//
// 호출: POST /api/edubook-ai  Authorization: Bearer <Firebase ID 토큰>  본문 { action, ... }
//   로그인한 누구나 (하루 한도: aiConfig.dailyLimit, 사용자별):
//     status                                         → { enabled, configured, used, limit }
//     cover   { file }                               → 표지 사진에서 { title, author, publisher, subject, level }
//     extract { area, subject, level, title, file, hint? } → 페이지 사진에서 내용 정리 { words | listenings | readings | problems }
//     revise  { area, items:[{id, d}], instruction }  → 정리한 내용을 지시대로 고치기 { items:[{id, d}], remove:[id] } (id 가 빈 것은 새로 추가)
//     extract { area:'answer', … }                    → 답지(정답과 해설) 페이지 → { answers:[{label, list:[{no, answer, explain}]}] }
//     clean   { file }                               → 손글씨(연필 풀이 · 답 · 낙서)를 지운 페이지 그림 { image:{mime, data} } (그림 모델: 관리자 콘솔 aiConfig.imageModel)
//
// 키·모델 설정은 PAL 아카데미와 같이 씀 (관리자 콘솔 > PAL 아카데미 · aiConfig · secrets/gemini).
// 사용량: paledubook/aiUsage/{uid}/{YYYYMMDD} = 횟수 (서버만 쓰기)
const base = require('./admin-accounts-core.js');
const { callGemini, loadConfig, HttpError, dayKey } = require('./academy-ai-core.js');

// 빠르게: 생각(thinking)을 짧게 하라고 부탁해요. 그 설정을 모르는 모델이면 한 번 실패한 뒤로는 빼고 불러요.
const NO_FAST = new Set();
async function gemini(fetchImpl, key, model, prompt, file, temp) {
  if (!NO_FAST.has(model)) {
    try { return await callGemini(fetchImpl, key, model, prompt, file, temp, { thinkingConfig: { thinkingLevel: 'low' } }); }
    catch (e) { if (!(e && /thinking/i.test(String(e.message)))) throw e; NO_FAST.add(model); }
  }
  return callGemini(fetchImpl, key, model, prompt, file, temp);
}
const str = (v, n) => String(v === undefined || v === null ? '' : v).slice(0, n);
const int = (v, min, max, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const MAX_FILE_B64 = 4_000_000;
const AREAS = ['word', 'grammar', 'listening', 'reading', 'problem', 'answer', 'concept', 'math'];
const KEY = { word: 'words', grammar: 'grammars', listening: 'listenings', reading: 'readings', problem: 'problems', answer: 'answers', concept: 'concepts' };

// ---------- 프롬프트 ----------
const BOOK = (b) => [b.title ? '책: ' + str(b.title, 120) : '', b.subject ? '과목: ' + str(b.subject, 30) : '', b.level ? '과정·학년: ' + str(b.level, 40) : ''].filter(Boolean).join(' · ');
const Q = '{"no": "문항 번호(책에 적힌 대로)", "stem": "문제", "choices": ["보기1", "…"] (보기가 없으면 []), "answer": "정답 (객관식은 보기 번호 1부터, 예: \\"2\\")", "explain": "해설 (책에 있으면 그대로, 없으면 한국어로 짧게)"}';
// 수학: 수식은 꼭 LaTeX — KaTeX 로 그려요
const TEX = '수식 · 기호 · 숫자식은 모두 LaTeX 로 쓰고 글 속 수식은 $...$, 따로 줄에 크게 쓰인 식은 $$...$$ 로 감싸. 분수는 \\frac{}{}, 루트는 \\sqrt{}, 거듭제곱은 x^{2}, 아래첨자 a_{n}, 곱하기 \\times, 나누기 \\div, 부등호 \\le \\ge, 각 \\angle, 도 ^{\\circ}, 집합 \\{ \\}, 극한 \\lim_{x \\to a}, 적분 \\int_{a}^{b}, 벡터 \\vec{a}, 행렬 \\begin{pmatrix} … \\end{pmatrix}, 연립 \\begin{cases} … \\end{cases}. ²·½·√·≤ 같은 유니코드 수학 기호는 쓰지 말고 LaTeX 로. 보기(choices)도 각각 같은 규칙. JSON 안이니 역슬래시는 두 번(\\\\) 써.';
const FIG = '문제나 개념에 그림(도형 · 그래프 · 표 · 수직선)이 있으면 fig 에 그 그림 영역을 [ymin, xmin, ymax, xmax] (사진 전체를 0~1000 으로 본 좌표)로 넣고, 본문에는 [그림] 이라고 적어. 그림이 없으면 fig 는 빼.';
const MQ = '{"no": "문항 번호(책에 적힌 대로, 예: 보기 1, 유제 3, 12)", "stem": "문제 (LaTeX)", "choices": ["보기 (LaTeX)"] (없으면 []), "answer": "정답 (객관식은 보기 번호 1부터, 주관식은 답 LaTeX)", "explain": "해설 (LaTeX)", "steps": ["풀이 단계"], "unit": "단원", "type": "유형", "difficulty": 1~5 정수, "fig": [ymin, xmin, ymax, xmax]}';
const MC = '{"title": "개념 이름", "unit": "단원", "body": "설명 (LaTeX)", "formulas": ["a^{2}-b^{2}=(a+b)(a-b)"], "examples": [{"q": "예제", "sol": "풀이", "answer": "답"}], "tips": ["주의할 점"], "fig": [ymin, xmin, ymax, xmax]}';
const PROMPTS = {
  word: ['이 사진은 영어 단어장 페이지야. 페이지에 있는 표제 단어를 순서대로 빠짐없이 정리해 줘. 페이지 디자인(색 상자 · 그림 · 머리글)은 무시하고 내용만.',
    '책에 적힌 뜻·예문·유의어를 그대로 옮기고, 책에 없는 칸은 정확히 아는 것만 채워. 뜻(meaning)은 한국어로.',
    'etym(어원)은 책에 있으면 그대로, 없으면 접두사·어근·접미사로 짧게 풀어 써 (예: "pre(앞에) + dict(말하다) → 미리 말하다"). 어원이 확실하지 않으면 빈칸.',
    '결과는 아래 JSON 형식으로만 답해: {"words": [{"word": "단어", "pron": "발음기호 (/…/)", "pos": "품사 (n. v. adj. adv. …)", "meaning": "한국어 뜻 (여러 개면 ; 로)", "example": "영어 예문", "exampleKo": "예문 해석", "etym": "어원", "syn": ["유의어"], "ant": ["반의어"], "unit": "Day·Unit 표시 (예: Day 03, 없으면 빈칸)"}]}'],
  grammar: ['이 사진은 문법 교재 페이지야. 문법 설명과 예문, 문제를 정리해 줘. 페이지 디자인(색 상자 · 말풍선 · 표 · 그림 · 쪽 번호 · 머리글)은 무시하고 내용만 옮겨.',
    '문법 단원(문법 항목)마다 하나씩: 제목, 핵심 한 줄(point), 설명(explanation, 책의 설명을 빠짐없이 줄바꿈으로 정리 — 글머리는 "• "), 표가 있으면 table(첫 줄이 머리글인 2차원 배열), 예문(영어 원문과 해석, 틀린 예문은 wrong:true), 주의할 점(tips).',
    '연습문제는 questions 로 — 빈칸은 ____ 로, 보기 · 정답 · 해설까지. 문제의 정답이 페이지에 없으면 직접 풀되 확실하지 않으면 빈칸.',
    '결과는 아래 JSON 형식으로만 답해: {"grammars": [{"title": "문법 항목 (예: Unit 3 현재완료)", "point": "핵심 한 줄", "explanation": "설명", "table": [["머리글1", "머리글2"], ["칸", "칸"]], "examples": [{"en": "예문", "ko": "해석", "wrong": false}], "tips": ["주의할 점"], "questions": [' + Q + ']}]}'],
  listening: ['이 사진은 영어 리스닝 교재 페이지야. 대본(스크립트) 원문과 문제를 정리해 줘.',
    '대본(script)은 화자 표시(예: M:, W:, Professor:, Student:)를 살려 줄바꿈으로 구분해서 원문 그대로 옮겨. 페이지에 대본이 없으면 빈칸으로 두고 지어내지 마.',
    'keywords 는 대본·문제에 나온 어려운 단어와 한국어 뜻·어원(아는 것만).',
    '결과는 아래 JSON 형식으로만 답해: {"listenings": [{"title": "지문 제목·번호 (예: Lecture 2 – Biology)", "kind": "lecture|conversation|other", "script": "대본 원문", "scriptKo": "대본 해석 (책에 있으면 그대로, 없으면 빈칸)", "keywords": [{"word": "단어", "meaning": "뜻", "etym": "어원"}], "questions": [' + Q + ']}]}'],
  reading: ['이 사진은 영어 리딩 교재 페이지야. 지문과 문제를 정리해 줘.',
    '지문(passage)은 문단을 빈 줄로 구분해서 원문 그대로 옮겨. 문단 번호·밑줄 표시가 있으면 [1] 이나 __단어__ 처럼 남겨. 문제는 지문 뒤에 있는 것을 빠짐없이.',
    '정답이 페이지에 없으면 지문을 근거로 직접 풀어서 채우되, 확실하지 않으면 빈칸으로 둬.',
    '결과는 아래 JSON 형식으로만 답해: {"readings": [{"title": "지문 제목", "passage": "지문 원문", "passageKo": "해석 (책에 있으면 그대로, 없으면 빈칸)", "keywords": [{"word": "단어", "meaning": "뜻", "etym": "어원"}], "questions": [' + Q + ']}]}'],
  problem: ['이 사진은 문제집 페이지야. 문제를 빠짐없이 순서대로 원문 그대로 옮겨 줘.', TEX, FIG,
    '정답·해설이 페이지에 있으면 그대로, 없으면 직접 풀어서 채우되 확실하지 않으면 빈칸. steps 는 풀이를 한 단계씩(식 한 줄 + 짧은 설명).',
    '결과는 아래 JSON 형식으로만 답해: {"problems": [' + MQ + ']}'],
  concept: ['이 사진은 수학 교재의 개념 설명 페이지야. 개념(정의 · 공식 · 성질 · 정리)을 빠짐없이 정리해 줘.', TEX, FIG,
    '개념마다 하나씩: 제목, 단원, 설명(body, 책의 설명을 줄바꿈으로 — 글머리는 "• "), 꼭 외울 공식(formulas, 각각 LaTeX 한 식 — $ 없이), 예제(examples: 문제 · 풀이 · 답), 주의할 점(tips).',
    '결과는 아래 JSON 형식으로만 답해: {"concepts": [' + MC + ']}'],
  math: ['이 사진은 수학 교재 페이지야. 개념 설명과 문제를 함께 정리해 줘. 개념(정의 · 공식 · 정리 · 기본 설명)은 concepts 로, 번호가 붙은 문제(예제 · 유제 · 연습문제 · 기본문제 · 실력문제)는 problems 로.', TEX, FIG,
    '개념의 formulas 는 꼭 외울 공식만 LaTeX 한 식씩($ 없이). 문제는 원문 그대로, 정답·해설이 페이지에 있으면 그대로, 없으면 직접 풀되 확실하지 않으면 빈칸. steps 는 풀이를 한 단계씩.',
    'unit 은 페이지에 보이는 단원 이름 그대로 (예: "Ⅰ. 다항식 > 1. 다항식의 연산"). type 은 문제 유형 (예: "곱셈공식", "나머지정리 활용").',
    '결과는 아래 JSON 형식으로만 답해: {"concepts": [' + MC + '], "problems": [' + MQ + ']}'],
  answer: ['이 사진은 교재의 답지(정답과 해설) 페이지야. 정답과 해설을 빠짐없이 순서대로 옮겨 줘.',
    '단원 · 쪽 · 연습문제 구분(예: "UNIT 03 p.24 Exercise A", "Day 05", "Chapter 2 실전 문제")마다 하나씩 묶어 label 에 적어. 구분이 없으면 label 은 빈칸.',
    'no 는 문항 번호(책에 적힌 대로, 예: "1", "12", "3-2"). answer 는 객관식이면 보기 번호만 숫자로(①→"1"), 주관식이면 답 그대로. 수식은 LaTeX 를 $...$ 로.',
    'explain 은 해설이 있으면 그대로, 없으면 빈칸. 손글씨는 무시해.',
    '결과는 아래 JSON 형식으로만 답해: {"answers": [{"label": "구분", "list": [{"no": "1", "answer": "3", "explain": "해설"}]}]}'],
};
const CLEAN = ['이 그림은 교재(책) 한 쪽을 찍어 반듯하게 편 것이야. 학생이 연필 · 펜 · 형광펜으로 쓴 손글씨, 풀이, 적어 넣은 답, 체크 · 동그라미 · 밑줄 · 낙서, 지우개 자국을 모두 지워서 아무도 풀지 않은 새 책 페이지처럼 만들어 줘.',
  '인쇄된 글자 · 숫자 · 수식 · 그림 · 표 · 색 · 배치는 한 글자도 바꾸거나 새로 만들거나 옮기지 말고 그대로 둬. 손글씨에 가려진 인쇄 부분은 둘레와 똑같이 자연스럽게 이어 줘.',
  '그림 크기와 비율은 그대로, 종이는 깨끗한 흰색으로. 그림 하나만 돌려줘.'].join('\n');
async function geminiImage(fetchImpl, key, model, file) {
  const body = { contents: [{ role: 'user', parts: [{ text: CLEAN }, { inline_data: { mime_type: file.mime, data: file.data } }] }], generationConfig: { responseModalities: ['IMAGE'], temperature: 0.1 } };
  let r;
  try { r = await (fetchImpl || fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(58000) }); }
  catch (e) { throw new HttpError(504, 'ai_timeout', 'AI 응답이 너무 오래 걸렸어요. 다시 시도해 주세요.'); }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) {
    const msg = (j && j.error && j.error.message) || ('HTTP ' + r.status);
    if (r.status === 404) throw new HttpError(502, 'ai_bad_model', `그림 모델(${model})을 쓸 수 없어요. 관리자 콘솔 > PAL 아카데미 · AI 에서 그림 모델 이름을 확인해 주세요.`);
    if (r.status === 429) throw new HttpError(429, 'ai_quota', 'Gemini 사용 한도를 넘었어요. 잠시 후 다시 시도해 주세요.');
    throw new HttpError(502, 'ai_error', 'AI 그림 정리에 실패했어요: ' + msg.slice(0, 200));
  }
  const parts = (j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  const img = parts.map((p) => p.inlineData || p.inline_data).find((x) => x && x.data);
  if (!img) throw new HttpError(502, 'ai_empty', 'AI가 그림을 돌려주지 않았어요. 다시 시도해 주세요.');
  return { mime: img.mimeType || img.mime_type || 'image/png', data: img.data };
}
// 좀 푼 책도 올릴 수 있게: 학생 손글씨는 언제나 무시해요
const HAND = '학생이 연필 · 펜 · 형광펜으로 쓴 손글씨(풀이, 적어 넣은 답, 체크 · 동그라미 · 밑줄 · 낙서, 채점 표시)는 모두 무시하고 인쇄된 내용만 옮겨. 학생이 표시한 답을 정답으로 쓰지 말고, 빈칸에 적힌 손글씨도 빈칸(____)으로 둬.';
function extractPrompt(b) {
  const area = AREAS.includes(b.area) ? b.area : 'word';
  return [BOOK(b), ...PROMPTS[area], area === 'answer' ? '' : HAND, b.hint ? '추가 요청: ' + str(b.hint, 800) : '', '사진이 흐리거나 잘려서 읽을 수 없는 부분은 지어내지 말고 빼.'].filter(Boolean).join('\n');
}
function revisePrompt(b, items) {
  const area = AREAS.includes(b.area) ? b.area : 'word';
  const shape = { answer: '{label, list[{no, answer, explain}]}', word: '{word, pron, pos, meaning, example, exampleKo, etym, syn[], ant[], unit}', grammar: '{title, point, explanation, table[[]], examples[{en,ko,wrong}], tips[], questions[Q]}', listening: '{title, kind, script, scriptKo, keywords[{word,meaning,etym}], questions[Q]}', reading: '{title, passage, passageKo, keywords[{word,meaning,etym}], questions[Q]}', problem: 'Q + {unit, difficulty(1~5), type, steps[], fig}', concept: '{title, unit, body, formulas[], examples[{q, sol, answer}], tips[], fig}' }[area];
  return [BOOK(b), `아래는 교재에서 정리한 ${{ word: '단어', grammar: '문법', listening: '리스닝', reading: '리딩', problem: '문제', answer: '답지', concept: '개념' }[area]} 항목들(JSON)이야. 선생님 지시대로 고쳐 줘.`, area === 'problem' || area === 'concept' ? TEX : '',
    '지시와 관계없는 칸은 글자 하나도 바꾸지 마. 원문(단어 철자 · 대본 · 지문 · 문제)은 지시가 없으면 그대로 둬. 정확히 모르는 내용은 지어내지 마.',
    '고친 항목만 id 를 그대로 붙여 돌려줘. 새로 만들 항목은 id 를 "" 로, 지울 항목은 remove 에 id 를 넣어.',
    '항목 모양 d = ' + shape + ', Q = {no, stem, choices[], answer(객관식은 1부터 번호), explain}',
    '지시: ' + str(b.instruction, 1500),
    '항목: ' + JSON.stringify(items).slice(0, 90000),
    '결과는 아래 JSON 형식으로만 답해: {"items": [{"id": "항목 id", "d": {고친 내용 전체}}], "remove": ["지울 id"]}'].filter(Boolean).join('\n');
}
function cleanRevise(area, out, ids) {
  const key = KEY[area];
  const src = Array.isArray(out && out.items) ? out.items.slice(0, 200) : [];
  const res = [];
  src.forEach((x) => { const id = str(x && x.id, 40); if (id && !ids.has(id)) return; const raw = x && x.d && typeof x.d === 'object' ? x.d : null; if (!raw) return;
    const full = id ? Object.assign({ word: 'x', stem: 'x', script: 'x', passage: 'x', title: 'x', list: [{ no: 'x' }] }, raw) : raw; // 고친 항목은 일부 칸만 와도 돼요
    const c = (cleanExtract(area, { [key]: [full] })[key] || [])[0]; if (!c) return;
    if (id) { const part = {}; Object.keys(raw).forEach((k) => { if (k in c) part[k] = c[k]; }); res.push({ id, d: part }); } else res.push({ id: '', d: c }); });
  const remove = (Array.isArray(out && out.remove) ? out.remove : []).map((x) => str(x, 40)).filter((id) => ids.has(id));
  return { items: res, remove };
}

const COVER = '이 사진은 책 표지야. 표지에 보이는 정보로 아래 JSON 형식으로만 답해 (보이지 않으면 빈칸): {"title": "책 제목", "author": "저자 (여러 명이면 , 로)", "publisher": "출판사", "subject": "영어|수학|국어|과학|사회|기타", "level": "과정·학년 (예: TOEFL, 수능, 고1, 중2)", "area": "word|grammar|listening|reading|problem|math (단어장이면 word, 문법책이면 grammar, 리스닝이면 listening, 독해면 reading, 문제집이면 problem, 수학 개념서·개념+문제 교재면 math)"}';

// ---------- 결과 정리 ----------
const sarr = (v, k, n) => (Array.isArray(v) ? v : []).slice(0, k).map((x) => str(x, n)).filter(Boolean);
const cleanQ = (q) => ({ no: str(q && q.no, 12), stem: str(q && q.stem, 4000), choices: sarr(q && q.choices, 8, 1000), answer: str(q && q.answer, 1000), explain: str(q && q.explain, 4000) });
const cleanKw = (v) => (Array.isArray(v) ? v : []).slice(0, 40).map((k) => ({ word: str(k && k.word, 80), meaning: str(k && k.meaning, 300), etym: str(k && k.etym, 300) })).filter((k) => k.word);
const cleanQs = (v) => (Array.isArray(v) ? v : []).slice(0, 30).map(cleanQ).filter((q) => q.stem);
function cleanExtract(area, out) {
  const o = out && typeof out === 'object' ? out : {};
  if (area === 'word') return { words: (Array.isArray(o.words) ? o.words : []).slice(0, 200).map((w) => ({ word: str(w && w.word, 80), pron: str(w && w.pron, 80), pos: str(w && w.pos, 30), meaning: str(w && w.meaning, 600), example: str(w && w.example, 800), exampleKo: str(w && w.exampleKo, 800), etym: str(w && w.etym, 400), syn: sarr(w && w.syn, 10, 60), ant: sarr(w && w.ant, 10, 60), unit: str(w && w.unit, 40) })).filter((w) => w.word) };
  if (area === 'grammar') return { grammars: (Array.isArray(o.grammars) ? o.grammars : []).slice(0, 12).map((x) => ({ title: str(x && x.title, 160), point: str(x && x.point, 400), explanation: str(x && x.explanation, 12000),
    table: (Array.isArray(x && x.table) ? x.table : []).slice(0, 30).map((r) => (Array.isArray(r) ? r : []).slice(0, 8).map((c) => str(c, 300))).filter((r) => r.length),
    examples: (Array.isArray(x && x.examples) ? x.examples : []).slice(0, 30).map((e) => ({ en: str(e && e.en, 600), ko: str(e && e.ko, 600), wrong: !!(e && e.wrong) })).filter((e) => e.en),
    tips: sarr(x && x.tips, 12, 400), questions: cleanQs(x && x.questions) })).filter((x) => x.title || x.explanation || x.questions.length) };
  if (area === 'listening') return { listenings: (Array.isArray(o.listenings) ? o.listenings : []).slice(0, 10).map((x) => ({ title: str(x && x.title, 160), kind: ['lecture', 'conversation'].includes(x && x.kind) ? x.kind : 'other', script: str(x && x.script, 30000), scriptKo: str(x && x.scriptKo, 30000), keywords: cleanKw(x && x.keywords), questions: cleanQs(x && x.questions) })).filter((x) => x.script || x.questions.length) };
  if (area === 'reading') return { readings: (Array.isArray(o.readings) ? o.readings : []).slice(0, 10).map((x) => ({ title: str(x && x.title, 160), passage: str(x && x.passage, 30000), passageKo: str(x && x.passageKo, 30000), keywords: cleanKw(x && x.keywords), questions: cleanQs(x && x.questions) })).filter((x) => x.passage || x.questions.length) };
  if (area === 'answer') return { answers: (Array.isArray(o.answers) ? o.answers : []).slice(0, 40).map((x) => ({ label: str(x && x.label, 160), list: (Array.isArray(x && x.list) ? x.list : []).slice(0, 200).map((a) => ({ no: str(a && a.no, 16), answer: circ(str(a && a.answer, 1000)), explain: str(a && a.explain, 4000) })).filter((a) => a.no || a.answer) })).filter((x) => x.list.length) };
  if (area === 'concept') return { concepts: cleanConcepts(o.concepts) };
  if (area === 'math') return { concepts: cleanConcepts(o.concepts), problems: cleanProblems(o.problems) };
  return { problems: cleanProblems(o.problems) };
}
// ①②… → 1 2 … (객관식 답을 숫자로)
const circ = (t) => t.replace(/[\u2460-\u2473]/g, (c) => String(c.charCodeAt(0) - 0x245f)).replace(/[\u2776-\u277f]/g, (c) => String(c.charCodeAt(0) - 0x2775));
// 그림 영역 [ymin, xmin, ymax, xmax] (0~1000)
function cleanFig(v) {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const n = v.map((x) => Math.round(Number(x))); if (n.some((x) => !Number.isFinite(x) || x < 0 || x > 1000)) return null;
  return n[2] - n[0] >= 15 && n[3] - n[1] >= 15 ? n : null;
}
function cleanProblems(v) {
  return (Array.isArray(v) ? v : []).slice(0, 60).map((p) => { const q = Object.assign(cleanQ(p), { unit: str(p && p.unit, 160), type: str(p && p.type, 80), difficulty: int(p && p.difficulty, 1, 5, 3), steps: sarr(p && p.steps, 20, 1500) }); const f = cleanFig(p && p.fig); if (f) q.fig = { box: f }; return q; }).filter((p) => p.stem);
}
function cleanConcepts(v) {
  return (Array.isArray(v) ? v : []).slice(0, 20).map((c) => { const o = { title: str(c && c.title, 160), unit: str(c && c.unit, 160), body: str(c && c.body, 12000), formulas: sarr(c && c.formulas, 20, 600),
    examples: (Array.isArray(c && c.examples) ? c.examples : []).slice(0, 10).map((e) => ({ q: str(e && e.q, 3000), sol: str(e && e.sol, 6000), answer: str(e && e.answer, 600) })).filter((e) => e.q), tips: sarr(c && c.tips, 12, 600) };
    const f = cleanFig(c && c.fig); if (f) o.fig = { box: f }; return o; }).filter((c) => c.title || c.body || c.formulas.length);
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
  if (!['extract', 'cover', 'revise', 'clean'].includes(action)) throw new HttpError(400, 'unknown_action');
  if (!cfg.enabled) throw new HttpError(503, 'ai_disabled', '관리자가 AI 기능을 잠시 꺼 두었어요.');
  if (!cfg.key) throw new HttpError(503, 'ai_not_configured', 'AI(Gemini) API 키가 아직 등록되지 않았어요. 관리자 콘솔 > PAL 아카데미에서 넣어 주세요.');
  let items = null;
  if (action === 'revise') {
    items = (Array.isArray(b.items) ? b.items : []).slice(0, 80).map((x) => ({ id: str(x && x.id, 40), d: x && typeof x.d === 'object' ? x.d : {} })).filter((x) => x.id);
    if (!items.length) throw new HttpError(400, 'no_items', '고칠 항목이 없어요.');
    if (!str(b.instruction, 10).trim()) throw new HttpError(400, 'no_instruction', '어떻게 고칠지 적어 주세요.');
  }
  const mime = String((b.file && b.file.mime) || ''), data = String((b.file && b.file.data) || '');
  if (action !== 'revise' && !FILE_TYPES.includes(mime)) throw new HttpError(400, 'bad_file', '사진(JPG·PNG·WEBP)이나 PDF 만 보낼 수 있어요.');
  if (action !== 'revise' && (!data || data.length > MAX_FILE_B64 || !/^[A-Za-z0-9+/=]+$/.test(data))) throw new HttpError(413, 'file_too_large', '사진이 너무 커요 (3MB 이하).');

  let allowed = false;
  await uref.transaction((cur) => { const n = Number(cur) || 0; if (cfg.dailyLimit && n >= cfg.dailyLimit) { allowed = false; return undefined; } allowed = true; return n + 1; });
  if (!allowed) throw new HttpError(429, 'ai_daily_limit', `오늘 AI 사용 횟수(${cfg.dailyLimit}회)를 모두 썼어요. 내일 다시 이용해 주세요.`);
  try {
    if (action === 'clean') return { image: await geminiImage(fetchImpl, cfg.key, cfg.imageModel, { mime, data }) }; // 관리자 콘솔 > PAL 아카데미 · AI 의 '그림 모델'
    if (action === 'revise') { const area = AREAS.includes(b.area) ? b.area : 'word'; return Object.assign({ area }, cleanRevise(area, await gemini(fetchImpl, cfg.key, cfg.model, revisePrompt(b, items), null, 0.3), new Set(items.map((x) => x.id)))); }
    if (action === 'cover') return { cover: cleanCover(await gemini(fetchImpl, cfg.key, cfg.model, COVER, { mime, data }, 0.1)) };
    const area = AREAS.includes(b.area) ? b.area : 'word';
    return Object.assign({ area }, cleanExtract(area, await gemini(fetchImpl, cfg.key, cfg.model, extractPrompt(b), { mime, data }, 0.2)));
  } catch (e) {
    try { await uref.transaction((cur) => Math.max(0, (Number(cur) || 1) - 1)); } catch (e2) {}
    throw e;
  }
}

module.exports = { createHandler, cleanExtract, cleanCover, cleanRevise, extractPrompt, revisePrompt };
