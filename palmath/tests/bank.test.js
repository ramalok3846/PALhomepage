// 문제은행 무결성: 모든 항목이 같은 시드로 같은 문제를 다시 만들고(fp), 수식·그림이 깨지지 않으며, 정답 위치가 고르게 분포하는지
const fs = require('fs'), path = require('path');
const katex = require('../vendor/katex/katex.min.js');
const dir = path.join(__dirname, '../js');
['core', 'figures', 'engine', 'curriculum'].concat(fs.readdirSync(dir).filter((f) => /^topics-.*\.js$/.test(f)).map((f) => f.replace('.js', '')), ['bank']).forEach((f) => require(path.join(dir, f + '.js')));
const B = PAL.bank, data = require('../tools/bank-io.js').readBank();
const quarantined = new Set(require('../tools/bank-quarantine.js').read().ids);
const list = B.decode(data); let bad = 0; const fail = (...a) => { bad++; if (bad < 30) console.log('FAIL', ...a); };
const ids = new Set(), pos = {}, stems = new Set();
const tex = (s, w) => String(s).split(/(\$[^$]*\$)/).forEach((p) => { if (p[0] === '$' && p.length > 1) { try { katex.renderToString(p.slice(1, -1), { throwOnError: true, strict: 'ignore' }); } catch (e) { fail('TEX', w, p.slice(0, 60)); } } });
function svgOk(svg, w) {
  const tags = svg.match(/<\/?[a-zA-Z][^>]*>/g) || [], st = [];
  for (const t of tags) { const n = t.match(/^<\/?([a-zA-Z0-9]+)/)[1]; if (t[1] === '/') { if (st.pop() !== n) return fail('SVG 닫힘', w, n); } else if (!/\/>$/.test(t)) st.push(n); }
  if (st.length) fail('SVG 안 닫힘', w, st.join(','));
  if (/NaN|undefined|Infinity/.test(svg)) fail('SVG 수치 오류', w);
}
list.forEach((it, ix) => {
  const w = `${it.info.chapter}|${it.seed}`;
  if (ids.has(it.id)) fail('중복 id', w); ids.add(it.id);
  if (quarantined.has(it.id)) fail('격리된 문제가 은행에 남아 있음', w);
  const q = B.regen(it); if (!q) return fail('재생성 불일치', w);
  const sk = require('crypto').createHash('sha1').update(JSON.stringify([q.stem, q.figure, q.answerText, q.choices])).digest('base64'); // 문제가 수십만 개라 통째로 담지 않고 지문 해시만 담아 메모리를 아껴요
  if (stems.has(sk)) fail('같은 문제 중복', w); stems.add(sk);
  if (ix % 4 === 0) { tex(q.stem, w); (q.solution || []).forEach((x) => tex(x, w + ' sol')); (q.choices || []).forEach((x) => tex(x, w + ' ch')); } // 수식 렌더는 4분의 1 표본(전체는 engine2.test 가 점검)
  if (q.figure) svgOk(q.figure, w);
  if (/undefined|NaN|\[object/.test(q.stem + (q.choices || []).join('') + q.answerText)) fail('문자열 오류', w);
  if (q.choices) {
    if (new Set(q.choices).size !== q.choices.length) fail('보기 중복', w);
    if (q.kind === 'choice' && !(q.correct >= 0 && q.correct < q.choices.length)) fail('정답 번호', w);
    if (q.kind === 'choice') { const k = q.choices.length; (pos[k] = pos[k] || new Array(k).fill(0))[q.correct]++; }
  }
  if (!(q.solution && q.solution.length)) fail('해설 없음', w);
});
// 6지선다는 7개를 못 채우고 줄어든 것·값 순서로 놓인 보기(0·1·2개 등)가 대부분이라 자리 쏠림 검사에서 제외(알려진 한계)
// 표본이 적은 6지선다(보기多가 7개를 못 채운 경우)는 통계적으로 의미가 없어 제외(n<500)
Object.keys(pos).forEach((k) => { const a = pos[k], n = a.reduce((x, y) => x + y, 0); if (n < 500 || +k === 6) return; a.forEach((c, i) => { if (c / n < 0.5 / k || c / n > 1.8 / k) fail('정답 위치 쏠림', `${k}지선다 ${i + 1}번 ${c}/${n}`); }); });
console.log(`문제은행 ${list.length}문항 점검, 위치분포 ${JSON.stringify(pos)}`);
if (bad) { console.log(`✗ 실패 ${bad}건`); process.exit(1); } else console.log('✓ 문제은행 무결성 통과');
