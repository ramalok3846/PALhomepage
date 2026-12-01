// 생성기 용량 보고서: 토픽(단원 틀)마다 "서로 다른 문제를 몇 개까지 만들 수 있는지"를 시드를 많이 뿌려 세어요.
// 용량이 작은 틀은 은행의 단원×난이도×유형 칸을 50개씩 채울 수 없어서, 새 문제 틀(변형)을 더 만들어야 하는 곳이에요.
// 사용: node palmath/tools/bank-capacity.mjs [--seeds 1500] [--md docs/PALMATH-CAPACITY.md]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url);
['core','figures','engine','curriculum','topics-elem1','topics-elem2','topics-mid','topics-high1','topics-high2','bank'].forEach((f)=>require('../js/'+f+'.js'));
const PAL = globalThis.PAL; const a = process.argv.slice(2), opt = {}; for (let i = 0; i < a.length; i += 2) opt[a[i].slice(2)] = a[i + 1];
const N = Number(opt.seeds || 1500), seen = {}; const rows = [];
for (const rev of ['2022', '2015']) for (const c of PAL.curriculum.all(rev)) { const t = PAL.engine.resolve(c.level, c.chapter); if (t && !seen[t.key]) seen[t.key] = { c, t }; }
for (const [key, { c, t }] of Object.entries(seen)) {
  const per = {}, sets = {}; let all = new Set();
  for (let tier = 1; tier <= 5; tier++) { const s = new Set(); sets[tier] = s; for (let i = 0; i < N / 5; i++) { let q = null; try { q = PAL.engine.make1(c, { seed: 'cp' + i, tier, kind: 'short', style: 'single' }); } catch (e) { q = null; } if (q) { const f = PAL.bank.fp(q); s.add(f); all.add(f); } } per[tier] = s.size; }
  const ov = (a, b) => { const A = sets[a], B = sets[b]; return A.size ? Math.round(100 * [...A].filter((x) => B.has(x)).length / A.size) : 0; };
  rows.push({ key, name: t.name, chapter: c.chapter, gens: t.gens ? t.gens.length : '?', all: all.size, per, same13: ov(1, 3), same12: ov(1, 2) });
}
rows.sort((x, y) => x.all - y.all);
const low = rows.filter((r) => r.all < 250);
const same = rows.filter((r) => r.same13 >= 80);
console.log(`난이도 1~3 이 사실상 같은 문제(겹침 80% 이상)인 틀: ${same.length}개 — 난이도가 실제로 구분되지 않아요`);
console.log(`토픽 ${rows.length}개 중 서로 다른 문제가 ${N}번 시도에 250개 미만인 틀: ${low.length}개`);
low.slice(0, 40).forEach((r) => console.log(`${r.key.padEnd(16)} ${String(r.all).padStart(5)}개  (틀 ${r.gens}개) ${r.name}`));
if (opt.md) {
  const md = ['# PALMath 생성기 용량 보고서', '', `자동 생성 문서 (\`node palmath/tools/bank-capacity.mjs --md docs/PALMATH-CAPACITY.md\`). 토픽(문제 틀)마다 시드 ${N}개로 만들 수 있는 **서로 다른 문제 수**예요.`,
    '용량이 작은 틀은 단원 × 난이도 × 유형 칸을 50개씩 채울 수 없어요 → **새 변형(템플릿)을 추가해야 하는 곳**이에요. 위쪽일수록 급해요.', '',
    '**난이도 1·3 겹침**: 난이도 1과 3으로 만든 문제 중 같은 문제의 비율이에요. 100%에 가까우면 그 틀은 난이도를 바꿔도 같은 문제가 나와서 "난이도 구분"이 실제로는 없는 거예요(새 변형을 추가해 난이도를 나눠야 해요).', '',
    '| 토픽 키 | 이름 | 틀 수 | 서로 다른 문제(전체) | 난이도1 | 2 | 3 | 4 | 5 | 1·3 겹침 |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
    .concat(rows.sort((x, y) => y.same13 - x.same13).map((r) => `| ${r.key} | ${r.name} | ${r.gens} | ${r.all} | ${[1, 2, 3, 4, 5].map((t) => r.per[t]).join(' | ')} | ${r.same13}% |`));
  fs.writeFileSync(opt.md, md.join('\n') + '\n'); console.log('→', opt.md);
}
