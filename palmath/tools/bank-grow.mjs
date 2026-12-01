// 문제은행 자동 확장의 "무엇을 더 만들까" 계산: 실제 이용 통계(palmath/qstats)를 읽어 단원·난이도별 배분(alloc.json)을 만들어요.
// 사용: node palmath/tools/bank-grow.mjs <기존 bank.json> <alloc.json 출력>
//   · 많이 푸는 단원 → 새 문제를 더 만들어요 (소진되지 않게)
//   · 정답률이 낮은 단원 → 쉬운 단계 문제를 더 만들어요 (연습량 확보)
//   · 정답률이 높은 단원 → 높은 난이도(심화·최상·킬러)를 더 만들어요
//   · 통계를 못 읽으면(규칙 미게시·오프라인) 모든 단원을 같은 비율로 만들어요
import fs from 'node:fs';
const [bankPath, outPath] = process.argv.slice(2);
const DB = process.env.PALMATH_DB || 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
import { createRequire } from 'node:module';
const bank = createRequire(import.meta.url)('./bank-io.js').readBank();
const key = (x) => [x[0], x[1], x[2], x[4]].join('|'); // level|grade|semester|chapter (개정 무관)

async function readStats() {
  if (process.env.PALMATH_STATS_FILE) return JSON.parse(fs.readFileSync(process.env.PALMATH_STATS_FILE, 'utf8')); // 시험·점검용
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(`${DB}/palmath/qstats.json`, { signal: ctl.signal }); clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return (await r.json()) || {};
  } catch (e) { console.log('통계를 읽지 못해 균등 배분으로 진행해요:', e.message); return null; }
}
const stats = await readStats();
const byFp = new Map(bank.entries.map((e) => [e[5], e]));
const ch = {}; // 단원별 { pool, n, c, tier: {t: {n,c}} }
bank.entries.forEach((e) => { const k = key(bank.infos[e[0]]); (ch[k] = ch[k] || { pool: 0, n: 0, c: 0, t: {} }).pool++; });
let used = 0;
if (stats) for (const [id, s] of Object.entries(stats)) {
  const e = byFp.get(id); if (!e || !s || !s.n) continue; used += s.n;
  const o = ch[key(bank.infos[e[0]])], tt = (o.t[e[2]] = o.t[e[2]] || { n: 0, c: 0 });
  o.n += s.n; o.c += s.c || 0; tt.n += s.n; tt.c += s.c || 0;
}
const alloc = {};
const ns = Object.values(ch).map((o) => o.n).filter((n) => n > 0).sort((a, b) => a - b), med = ns.length ? ns[Math.floor(ns.length / 2)] : 1;
for (const [k, o] of Object.entries(ch)) {
  let m = 1; const t = [1, 1, 1, 1, 1];
  if (stats && used >= 50) {
    m = o.n ? 1 + Math.min(2, 0.7 * Math.log(1 + o.n / med)) : 0.6;
    const acc = o.n >= 30 ? o.c / o.n : null;
    if (acc !== null && acc < 0.55) { m *= 1.3; t[0] = 1.5; t[1] = 1.5; }
    if (acc !== null && acc >= 0.85) { t[2] = 1.6; t[3] = 1.6; t[4] = 1.6; }
    for (let i = 1; i <= 5; i++) { const x = o.t[i]; if (x && x.n >= 30 && x.c / x.n >= 0.9 && i < 5) t[i] = Math.max(t[i], 1.6); } // 이 단계가 너무 쉬우면 다음 단계를 더
  }
  alloc[k] = { m: Math.round(m * 100) / 100, t };
}
// bank-dump 는 level|grade|semester|chapter 키를 쓰므로 그대로 저장
fs.writeFileSync(outPath, JSON.stringify(alloc));
const top = Object.entries(alloc).sort((a, b) => b[1].m - a[1].m).slice(0, 5).map(([k, v]) => `${k.split('|')[3]}×${v.m}`).join(', ');
console.log(`배분 ${Object.keys(alloc).length}개 단원 (통계 ${stats ? used + '회 풀이' : '없음'}) 가장 많이: ${top}`);
