// Node validation of every chapter: generation, schema, distinct choices, KaTeX-renderable math, well-formed SVG.
const fs = require('fs'), path = require('path');
const katex = require('../vendor/katex/katex.min.js');
const dir = path.join(__dirname, '../js');
['core', 'figures', 'engine', 'curriculum'].concat(fs.readdirSync(dir).filter((f) => /^topics-.*\.js$/.test(f)).map((f) => f.replace('.js', ''))).forEach((f) => require(path.join(dir, f + '.js')));
const { engine, curriculum } = PAL;
const only = process.argv[2];
let bad = 0, total = 0, uncovered = [];
const seenTopics = new Set();

function mathSegs(s) { const out = []; String(s).replace(/\$([^$]+)\$/g, (m, x) => { out.push(x); return ''; }); return out; }
function checkMath(s, where) { mathSegs(s).forEach((m) => { try { katex.renderToString(m, { throwOnError: true, strict: 'ignore' }); } catch (e) { bad++; console.log('  KATEX', where, JSON.stringify(m), e.message.slice(0, 80)); } }); if ((String(s).match(/\$/g) || []).length % 2) { bad++; console.log('  ODD $', where, s); } }
function checkSvg(svg, where) { if (!svg) return; if (/NaN|undefined|Infinity/.test(svg)) { bad++; console.log('  SVG NaN', where); } const open = (svg.match(/<(?!\/|\?|!)[a-zA-Z]+/g) || []).length, selfc = (svg.match(/\/>/g) || []).length, close = (svg.match(/<\/[a-zA-Z]+>/g) || []).length; if (open !== selfc + close) { bad++; console.log('  SVG unbalanced', where, open, selfc, close); } }

const list = curriculum.all('2022').concat(curriculum.all('2015').filter((c) => !curriculum.all('2022').some((d) => d.level === c.level && d.chapter === c.chapter)));
for (const info of list) {
  if (only && !info.chapter.includes(only)) continue;
  const t = engine.resolve(info.level, info.chapter);
  if (!t) { uncovered.push(`${info.level} ${info.grade}-${info.semester} ${info.chapter}`); continue; }
  seenTopics.add(t.key);
  const label = `${t.key} <- ${info.level} ${info.grade}-${info.semester} ${info.chapter}`;
  let qs;
  try { qs = ['choice', 'short', 'mixed'].flatMap((fmt) => engine.generate(info, { seed: 'test' + fmt, count: 12, fmt, strict: true })); } catch (e) { bad++; console.log('GENERATE FAIL', label, e.stack.split('\n').slice(0, 3).join(' | ')); continue; }
  if (qs.length < 20) { bad++; console.log('FEW', label, qs.length); }
  qs.forEach((q) => {
    total++;
    const w = label + ' :: ' + q.stem.slice(0, 40);
    if (!q.stem || !q.solution.length || !q.solution.every((x) => x && !/undefined|NaN/.test(x))) { bad++; console.log('  EMPTY', w); }
    if (/undefined|NaN|\[object/.test(q.stem + (q.choices || []).join(''))) { bad++; console.log('  UNDEF', w, q.stem, q.choices); }
    checkMath(q.stem, w); q.solution.forEach((x) => checkMath(x, w + ' (sol)')); checkSvg(q.figure, w);
    if (q.kind === 'choice') { if (new Set(q.choices).size !== q.choices.length) { bad++; console.log('  DUP CHOICE', w, q.choices); } if (!(q.correct >= 0 && q.correct < q.choices.length)) { bad++; console.log('  NO CORRECT', w); } q.choices.forEach((x) => checkMath(x, w + ' (choice)')); if (!PAL.check(q, q.correct)) { bad++; console.log('  CHECK FAIL', w); } }
    else if (q.kind === 'short') { checkMath(q.answerText, w + ' (ans)'); if (!PAL.check(q, q.answerPlain)) { bad++; console.log('  SHORT CHECK FAIL', w, q.answerPlain); } }
    else if (q.kind === 'multi') { if (!q.correctSet.length) { bad++; console.log('  MULTI EMPTY', w); } if (!PAL.check(q, q.correctSet)) { bad++; console.log('  MULTI CHECK FAIL', w); } }
  });
}
console.log(`\nchapters: ${list.length}, uncovered: ${uncovered.length}, topics used: ${seenTopics.size}/${engine.topics.length}, questions checked: ${total}, problems: ${bad}`);
if (uncovered.length) console.log('UNCOVERED:\n' + uncovered.join('\n'));
process.exit(bad || uncovered.length ? 1 : 0);
