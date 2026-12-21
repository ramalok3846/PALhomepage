// 문제 기부 검증소 — 기부된 문제(RTDB palmath/problemdon)를 읽어 독립 검증(donation-verify.py)하고,
//   · 결과를 기부자에게 보여 주도록 palmath/problemdon/{uid}/{id}/result 에 적고
//   · 독립 검증을 통과한 문제만 data/bank-donated.ndjson 에 덧붙여요 (문제은행 화면이 이 파일도 함께 읽어요).
//   자동으로 풀 수 없는 문제는 'review'(사람 확인 대기)로 남기고 은행에는 넣지 않아요 — 검증 안 된 문제는 절대 은행에 들어가지 않아요.
// 사용: node palmath/tools/donation-verify.mjs      (환경: FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)
//   시험용: PALMATH_DONATION_FILE=기부목록.json PALMATH_DONATION_OUT=결과.json PALMATH_DATA_DIR=임시폴더
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname);
const io = require('./bank-io.js'), SIG = require('./bank-sig.js'), parser = require('../js/donate-parse.js');
const dataDir = io.dataDir, donFile = path.join(dataDir, 'bank-donated.ndjson');
const LEVELS = { elementary: 6, middle: 3, high: 3 };

async function readAll() {
  if (process.env.PALMATH_DONATION_FILE) return JSON.parse(fs.readFileSync(process.env.PALMATH_DONATION_FILE, 'utf8'));
  const { FIREBASE_PROJECT_ID: p, FIREBASE_CLIENT_EMAIL: c, FIREBASE_PRIVATE_KEY: k } = process.env;
  if (!p || !c || !k) { console.log('::notice::FIREBASE_* 비밀값이 없어 기부 목록을 읽지 못했어요'); return null; }
  const a = require('../../lib/firebase-admin-node.js').realAdmin(process.env);
  const v = await Promise.race([a.database().ref('palmath/problemdon').get(), new Promise((_, rej) => setTimeout(() => rej(new Error('시간 초과')), 60000))]);
  globalThis.__admin = a; return v.val() || {};
}
async function writeResult(uid, id, result) {
  if (process.env.PALMATH_DONATION_OUT) { const o = fs.existsSync(process.env.PALMATH_DONATION_OUT) ? JSON.parse(fs.readFileSync(process.env.PALMATH_DONATION_OUT, 'utf8')) : {}; o[`${uid}/${id}`] = result; fs.writeFileSync(process.env.PALMATH_DONATION_OUT, JSON.stringify(o)); return; }
  await globalThis.__admin.database().ref(`palmath/problemdon/${uid}/${id}`).update({ status: 'done', result });
}

const h = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
function typedAnswer(valueStr, raw) {
  // sympy 가 돌려준 값(정수·분수) → 은행의 정답 모양. 근호·π 가 들어 있으면 단답형 입력으로는 채점할 수 없어 null
  const m = /^(-?\d+)(?:\/(\d+))?$/.exec(String(valueStr).trim());
  if (!m) return null;
  if (m[2]) return { k: 'frac', n: Number(m[1]), d: Number(m[2]) };
  if (/^-?\d+\.\d+$/.test(String(raw).trim().replace(/[^\d.\-]/g, ''))) { const v = Number(String(raw).replace(/[^\d.\-]/g, '')); const d = (String(raw).split('.')[1] || '').replace(/\D/g, '').length; return { k: 'dec', v, d: d || 1 }; }
  return { k: 'int', v: Number(m[1]) };
}
const texAns = (a) => (a.k === 'frac' ? `$\\frac{${a.n}}{${a.d}}$` : a.k === 'dec' ? `$${a.v}$` : `$${a.v}$`);

const all = await readAll();
if (!all) process.exit(0);
const have = new Set(); if (fs.existsSync(donFile)) fs.readFileSync(donFile, 'utf8').split('\n').forEach((l) => { if (l.trim()) { try { have.add(JSON.parse(l).id); } catch (e) { /* 깨진 줄은 무시 */ } } });
let nDon = 0, nAdd = 0; const lines = [];
for (const [uid, byId] of Object.entries(all)) {
  for (const [id, d] of Object.entries(byId || {})) {
    if (!d || d.result || d.status !== 'pending') continue; nDon++;
    let items = []; try { items = JSON.parse(d.items); } catch (e) { items = []; }
    const parsed = parser.parse(JSON.stringify(items)); items = parsed.items.slice(0, parser.MAX_ITEMS);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'don-')), fin = path.join(tmp, 'in.json'), fout = path.join(tmp, 'out.json');
    fs.writeFileSync(fin, JSON.stringify(items));
    const r = spawnSync('python3', ['-I', path.join(here, 'donation-verify.py'), fin, fout], { encoding: 'utf8', timeout: 300000 });
    let out = []; try { out = JSON.parse(fs.readFileSync(fout, 'utf8')); } catch (e) { out = items.map(() => ({ status: 'review', reason: '검증기를 실행하지 못했어요. 사람이 확인해야 해요.' })); }
    const level = LEVELS[d.level] ? d.level : 'middle', grade = Math.min(Math.max(Number(d.grade) || 1, 1), LEVELS[level]);
    const res = items.map((it, i) => {
      const o = out[i] || { status: 'review', reason: '검증 결과가 없어요.' };
      if (o.status !== 'verified') return { n: i + 1, status: o.status, reason: o.reason };
      const kind = o.kind === 'choice' ? 'choice' : 'short';
      let ans = typedAnswer(o.value, it.answer);
      if (kind === 'short' && !ans) return { n: i + 1, status: 'review', reason: '근호·π 가 들어 있는 단답형 정답은 아직 채점 방식이 없어 사람이 확인해야 해요(객관식으로 바꾸면 바로 넣을 수 있어요).' };
      if (kind === 'choice' && !ans) ans = { k: 'text', v: it.choices[o.correct] };
      const rec = {
        id: 'd' + h(JSON.stringify([it.stem, it.choices, it.answer])), info: [level, grade, 1, '2022', (it.chapter || d.chapter || '기부 문제').slice(0, 40)],
        stem: it.stem, choices: kind === 'choice' ? it.choices : null, correct: kind === 'choice' ? o.correct : null, answer: ans, answerText: kind === 'choice' ? it.choices[o.correct] : texAns(ans),
        solution: it.solution ? [it.solution] : ['독립 계산(sympy)으로 정답을 확인했어요.'], kind, tier: 2, lvl: 2, credit: (d.credit || '').slice(0, 30), at: Date.now()
      };
      const q = { stem: rec.stem, kind, tier: 2 }; rec.cat = SIG.pack(q); // 성격·틀 서명
      if (have.has(rec.id)) return { n: i + 1, status: 'rejected', reason: '이미 문제은행에 있는 문제와 같아요(중복).' };
      have.add(rec.id); lines.push(JSON.stringify(rec)); nAdd++;
      return { n: i + 1, status: 'verified', reason: '독립 계산으로 정답이 확인되어 문제은행에 추가돼요.' };
    });
    const sum = { pass: res.filter((x) => x.status === 'verified').length, review: res.filter((x) => x.status === 'review').length, rejected: res.filter((x) => x.status === 'rejected').length };
    await writeResult(uid, id, { at: Date.now(), summary: sum, items: res.slice(0, MAXR()) });
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* 임시 폴더 정리 실패는 무시 */ }
  }
}
function MAXR() { return parser.MAX_ITEMS; }
if (lines.length) { fs.mkdirSync(dataDir, { recursive: true }); fs.appendFileSync(donFile, lines.join('\n') + '\n'); }
console.log(`기부 ${nDon}건 검증 · 문제은행에 추가 ${nAdd}문제`);
process.exit(0); // firebase-admin 연결이 열려 있어도 끝나도록
