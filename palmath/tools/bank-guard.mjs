// 잘못된 문제 자동 감시: 이용 기록에서 "정답이 틀렸을 가능성이 큰 문제"를 찾아 격리 목록(data/bank-quarantine.json)에 올려요.
//   · 서로 다른 이용자 3명 이상이 신고한 문제 (palmath/reports — 서버 관리자 권한으로 읽음)
//   · 30명 이상이 풀었는데 정답률이 5% 이하인 문제 (정답 번호가 틀렸을 때 나타나는 전형적인 신호)
// 사용: node palmath/tools/bank-guard.mjs   (시험용: PALMATH_STATS_FILE, PALMATH_REPORTS_FILE 로 가짜 자료 지정)
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url); const Q = require('./bank-quarantine.js');
const DB = process.env.FIREBASE_DATABASE_URL || 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
async function stats() {
  if (process.env.PALMATH_STATS_FILE) return JSON.parse(fs.readFileSync(process.env.PALMATH_STATS_FILE, 'utf8'));
  try { const r = await fetch(`${DB}/palmath/qstats.json`); return r.ok ? (await r.json()) || {} : {}; } catch (e) { return {}; }
}
async function reports() {
  if (process.env.PALMATH_REPORTS_FILE) return JSON.parse(fs.readFileSync(process.env.PALMATH_REPORTS_FILE, 'utf8'));
  const { FIREBASE_PROJECT_ID: p, FIREBASE_CLIENT_EMAIL: c, FIREBASE_PRIVATE_KEY: k } = process.env;
  if (!p || !c || !k) { console.log('::notice::FIREBASE_* 비밀값이 없어 신고 목록은 읽지 못했어요(정답률 기준 감시만 해요)'); return {}; }
  const a = require('../../lib/firebase-admin-node.js').realAdmin(process.env);
  const s = await Promise.race([a.database().ref('palmath/reports').get(), new Promise((_, rej) => setTimeout(() => rej(new Error('시간 초과')), 20000))]).catch((e) => { console.log(`::warning::신고 목록을 읽지 못했어요(${e.message}) — 정답률 기준 감시만 해요`); return null; });
  return (s && s.val()) || {};
}
const q = Q.read(); const have = new Set(q.ids); let added = 0;
const S = await stats();
for (const [id, v] of Object.entries(S)) if (v && v.n >= 30 && v.c / v.n <= 0.05 && !have.has(id)) { q.ids.push(id); q.why[id] = `정답률 ${v.c}/${v.n}`; have.add(id); added++; }
const R = await reports(), by = {};
Object.values(R).forEach((r) => { if (r && r.id && r.uid) (by[r.id] = by[r.id] || new Set()).add(r.uid); });
for (const [id, set] of Object.entries(by)) if (set.size >= 3 && !have.has(id)) { q.ids.push(id); q.why[id] = `신고 ${set.size}명`; have.add(id); added++; }
q.at = new Date().toISOString().slice(0, 10); Q.write(q);
console.log(`격리 목록: 총 ${q.ids.length}개 (이번에 ${added}개 추가)`);
process.exit(0); // firebase-admin 연결이 열려 있으면 프로세스가 끝나지 않아 워크플로가 멈춰요
