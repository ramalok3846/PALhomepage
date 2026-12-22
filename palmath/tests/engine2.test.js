// 난이도 5단계·보기多·정답多·서술형·해설·개념 학습 구성 검증
const fs = require('fs'), path = require('path');
const katex = require('../vendor/katex/katex.min.js');
const dir = path.join(__dirname, '../js');
['core', 'figures', 'engine', 'curriculum'].concat(fs.readdirSync(dir).filter((f) => /^topics-.*\.js$/.test(f)).map((f) => f.replace('.js', ''))).forEach((f) => require(path.join(dir, f + '.js')));
const { engine, curriculum } = PAL;
let bad = 0, made = 0, miss = 0;
const tex = (s, w) => String(s).split(/(\$[^$]*\$)/).forEach((p) => { if (p[0] === '$' && p.length > 1) { try { katex.renderToString(p.slice(1, -1), { throwOnError: true, strict: 'ignore' }); } catch (e) { bad++; console.log('  KATEX', w, p.slice(0, 80), e.message.slice(0, 60)); } } });
const seenKey = new Set();
curriculum.all('2022').concat(curriculum.all('2015')).forEach((info) => {
  const t = engine.resolve(info.level, info.chapter); if (!t || seenKey.has(t.key)) return; seenKey.add(t.key);
  for (const [tier, kind, style] of [[1, 'choice', 'single'], [2, 'short', 'single'], [3, 'choice', 'many'], [3, 'choice', 'multi'], [4, 'choice', 'single'], [5, 'short', 'single'], [2, 'essay', 'single']]) {
    let ok = 0;
    for (let i = 0; i < 6; i++) {
      let q; try { q = engine.make1(info, { seed: `${['t', 'X', 'Y', 'Z', 'W'][i % 5]}${i}`, tier, kind, style, strict: true }); } catch (e) { bad++; console.log('THROW', t.key, tier, kind, style, e.message.slice(0, 100)); continue; }
      if (!q) { continue; } ok++; made++;
      const w = `${t.key} t${tier}/${kind}/${style}`;
      tex(q.stem, w); (q.solution || []).forEach((x) => tex(x, w + ' sol')); (q.choices || []).forEach((x) => tex(x, w + ' ch')); tex(engine.solutionHtml(q).replace(/<[^>]+>/g, ' '), w + ' sh');
      if (kind === 'choice' && style !== 'multi' && new Set(q.choices).size !== q.choices.length) { bad++; console.log('DUP', w); }
      if (style === 'many' && q.kind === 'choice' && q.choices.length < 6) { bad++; console.log('MANY few', w, q.choices.length); }
      if (style === 'multi' && q.kind === 'multi') { if (!PAL.check(q, q.correctSet)) { bad++; console.log('MULTI CHECK', w); } if (q.correctSet.length < 2) { bad++; console.log('MULTI <2', w); } }
      if (kind === 'essay' && q.kind !== 'essay') { bad++; console.log('ESSAY', w); }
      if (tier >= 4 && !/\[가\]/.test(q.stem)) { bad++; console.log('COMPOSITE stem', w); }
      if (/undefined|NaN|\[object/.test(q.stem + JSON.stringify(q.sol))) { bad++; console.log('UNDEF', w); }
      if (q.kind === 'short' && !PAL.check(q, q.answerPlain)) { bad++; console.log('SHORT', w, q.answerPlain); }
    }
    if (!ok) { miss++; if (tier < 4 && style !== 'multi') console.log('  (no question)', t.key, tier, kind, style); }
  }
  const L = engine.lesson(info); if (!L || L.slides.length < 4) { bad++; console.log('LESSON few', t.key); } else L.slides.forEach((s) => { if (s.examples) s.examples.forEach((e) => { tex(e.stem, t.key + ' ex'); tex(engine.solutionHtml(e).replace(/<[^>]+>/g, ' '), t.key + ' exsol'); }); else tex(s.body || '', t.key + ' body'); });
});
console.log(`\nquestions: ${made}, topics: ${seenKey.size}, empty combos: ${miss}, problems: ${bad}`);
process.exit(bad ? 1 : 0);
