/* PALMath 문제 기부: 붙여 넣은 글/파일에서 문제를 읽어 내는 도구 (화면과 검증 서버가 같은 코드를 써요).
 *
 * 읽을 수 있는 모양 (문제 사이는 빈 줄 + --- 또는 [문제] 로 구분):
 *   [문제] 다음을 계산하시오. $3 + 4 \times 2$
 *   ① 10  ② 11  ③ 14  ④ 12  ⑤ 9          (객관식이면 보기, 단답형이면 생략)
 *   [정답] ②                              (보기 번호 또는 값. 예: 11, 3/4, 0.25)
 *   [풀이] $4 \times 2 = 8$, $3 + 8 = 11$   (선택)
 *   [단원] 정수와 유리수                    (선택)
 * JSON 도 돼요: [{"stem":"...","choices":["..",".."],"answer":"2","solution":"..","chapter":".."}]
 * 번호 매기기("1.", "문제 1)")와 보기 기호(① ② / (1) (2) / 1) 2) )는 알아서 걷어 내요.
 */
(function (g) {
  'use strict';
  var CIRC = '①②③④⑤⑥⑦';
  var MAX_ITEMS = 50, MAX_STEM = 1500;

  function clean(s) { return String(s == null ? '' : s).replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim(); }

  function fromJson(text) {
    var arr; try { arr = JSON.parse(text); } catch (e) { return null; }
    if (!Array.isArray(arr)) arr = arr && Array.isArray(arr.items) ? arr.items : null;
    if (!arr) return null;
    return arr.map(function (x) {
      x = x || {};
      return { stem: clean(x.stem || x.question || x.q), choices: Array.isArray(x.choices) ? x.choices.map(clean).filter(Boolean) : [], answer: clean(x.answer == null ? x.a : x.answer), solution: clean(x.solution || x.explanation), chapter: clean(x.chapter || x.unit) };
    });
  }

  function splitBlocks(text) {
    var t = '\n' + text.replace(/\r/g, '') + '\n';
    // [문제] 로 시작하는 줄이 하나라도 있으면 그걸로 나누고, 없으면 --- 줄 · "N." 번호 줄로 나눠요
    if (/\n\s*\[문제\]/.test(t)) return t.split(/\n(?=\s*\[문제\])/).filter(function (b) { return /\[문제\]/.test(b); });
    if (/\n\s*-{3,}\s*\n/.test(t)) return t.split(/\n\s*-{3,}\s*\n/);
    return t.split(/\n(?=\s*(?:문제\s*)?\d{1,3}\s*[.)]\s+\S)/);
  }

  function parseBlock(b) {
    var it = { stem: '', choices: [], answer: '', solution: '', chapter: '' };
    var lines = b.split('\n'), cur = 'stem', buf = { stem: [], solution: [] };
    lines.forEach(function (ln) {
      var m;
      if ((m = /^\s*\[문제\]\s*(.*)$/.exec(ln))) { cur = 'stem'; buf.stem.push(m[1]); return; }
      if ((m = /^\s*\[(?:정답|답)\]\s*(.*)$/.exec(ln))) { it.answer = clean(m[1]); cur = 'answer'; return; }
      if ((m = /^\s*\[(?:풀이|해설)\]\s*(.*)$/.exec(ln))) { cur = 'solution'; buf.solution.push(m[1]); return; }
      if ((m = /^\s*\[(?:단원|개념)\]\s*(.*)$/.exec(ln))) { it.chapter = clean(m[1]); cur = 'chapter'; return; }
      if (cur === 'stem') buf.stem.push(ln); else if (cur === 'solution') buf.solution.push(ln); else if (cur === 'answer' && ln.trim()) it.answer += ' ' + ln.trim();
    });
    var stem = clean(buf.stem.join('\n')).replace(/^\s*(?:문제\s*)?\d{1,3}\s*[.)]\s+/, '');
    // 보기: 줄 어디서든 ① … ② … 또는 (1) … (2) … 모양
    var ch = [], re = /(?:^|\s)(?:([①②③④⑤⑥⑦])|\(([1-7])\)|([1-7])\))\s*/g, idx = [], mm;
    while ((mm = re.exec(stem))) idx.push({ at: mm.index, end: re.lastIndex, n: mm[1] ? CIRC.indexOf(mm[1]) + 1 : Number(mm[2] || mm[3]) });
    // 1, 2, 3 … 순서로 이어지는 표시만 보기로 인정
    var seq = [], want = 1;
    for (var i = 0; i < idx.length; i++) if (idx[i].n === want) { seq.push(idx[i]); want++; }
    if (seq.length >= 2) {
      it.stem = clean(stem.slice(0, seq[0].at));
      for (var k = 0; k < seq.length; k++) ch.push(clean(stem.slice(seq[k].end, k + 1 < seq.length ? seq[k + 1].at : stem.length)));
      it.choices = ch.filter(Boolean);
    } else it.stem = stem;
    it.solution = clean(buf.solution.join('\n'));
    return it;
  }

  /** 글 → { items:[{stem,choices,answer,solution,chapter}], errors:[...] } */
  function parse(text) {
    text = String(text || '').trim();
    var errors = [], items = null;
    if (text[0] === '[' || text[0] === '{') items = fromJson(text);
    if (!items) items = splitBlocks(text).map(parseBlock);
    items = items.filter(function (x) { return x.stem; });
    if (items.length > MAX_ITEMS) { errors.push('한 번에 ' + MAX_ITEMS + '문제까지만 보낼 수 있어요(앞 ' + MAX_ITEMS + '개만 읽었어요).'); items = items.slice(0, MAX_ITEMS); }
    items.forEach(function (x, i) {
      var n = i + 1;
      if (x.stem.length < 5) errors.push(n + '번: 문제 글이 너무 짧아요.');
      if (x.stem.length > MAX_STEM) errors.push(n + '번: 문제 글이 너무 길어요(' + MAX_STEM + '자 이하).');
      if (!x.answer) errors.push(n + '번: [정답] 이 없어요.');
    });
    return { items: items, errors: errors };
  }

  var api = { parse: parse, MAX_ITEMS: MAX_ITEMS, MAX_STEM: MAX_STEM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { g.PAL = g.PAL || {}; g.PAL.donateParse = api; }
})(typeof window !== 'undefined' ? window : globalThis);
