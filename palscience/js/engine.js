/* PALScience 문제 엔진: 단원(content.js) → 문제 목록. 모든 문제는 일반 텍스트(HTML 아님)라 화면에는 textContent 로만 넣어요.
 * 문제 모양: { kind:'choice'|'short', stem, passage?, choices?, correct?, also?(복수 정답일 때 같이 맞는 보기 번호들), answerText, alts?, solution, diff, word?, speak?, placeholder? } */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const C = () => PAL.content;

  const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const norm = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, '').replace(/[.!?]+$/, '');
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function choiceQ(base, options, answerIdx) {
    // options 를 섞고 정답 위치를 다시 계산해요
    const order = shuffle(options.map((t, i) => i));
    return Object.assign(base, { kind: 'choice', choices: order.map((i) => options[i]), correct: order.indexOf(answerIdx), answerText: options[answerIdx] });
  }

  /* ---------- 어휘 ---------- */
  function vocabPool(level) { return C().units.filter((u) => u.type === 'vocab' && u.level === level).flatMap((u) => u.items); }
  function pickDistractors(pool, row, idx, n) {
    const out = [], seen = new Set([row[idx]]);
    for (const r of shuffle(pool)) { if (out.length >= n) break; if (r[0] === row[0] || seen.has(r[idx])) continue; seen.add(r[idx]); out.push(r[idx]); }
    return out;
  }
  function vocabQ(unit, row, kind) {
    const [w, ko, ex] = row, pool = vocabPool(unit.level);
    const sol = `${w} = ${ko}` + (ex ? `\n참고: ${ex}` : '');
    if (kind === 'en2ko') return choiceQ({ stem: `다음 용어의 뜻으로 알맞은 것은?  ${w}`, solution: sol, diff: 1, word: w }, [ko].concat(pickDistractors(pool, row, 1, 3)), 0);
    if (kind === 'ko2en') return choiceQ({ stem: `'${ko}' 에 해당하는 용어는?`, solution: sol, diff: 2, word: w }, [w].concat(pickDistractors(pool, row, 0, 3)), 0);
    if (kind === 'cloze') {
      // 용어가 설명에 그대로 들어 있으면 가려서 내요
      const hint = ex ? ex.split(w).join('□□') : '';
      return choiceQ({ stem: `다음 설명에 해당하는 용어는?\n${ko}` + (hint ? `\n(${hint})` : ''), solution: sol, diff: 2, word: w }, [w].concat(pickDistractors(pool, row, 0, 3)), 0);
    }
    // spell: 직접 쓰기
    return { kind: 'short', stem: `'${ko}' 에 해당하는 용어를 쓰세요.`, placeholder: `${w.length}글자`, answerText: w, alts: [w.replace(/\s+/g, '')], solution: sol, diff: 3, word: w };
  }
  function vocabSet(unit, n) {
    const lv = PAL.store ? PAL.store.wordLevel : () => 0;
    // 약한 단어(숙련도 낮은 것)를 먼저, 같은 숙련도면 무작위
    const rows = shuffle(unit.items).sort((a, b) => lv(a[0]) - lv(b[0]));
    const out = [];
    for (let i = 0; i < n; i++) {
      const row = rows[i % rows.length], s = lv(row[0]);
      const kinds = s <= 1 ? ['en2ko', 'ko2en'] : s <= 3 ? ['ko2en', 'cloze', 'en2ko'] : ['spell', 'cloze', 'ko2en'];
      out.push(vocabQ(unit, row, kinds[Math.floor(Math.random() * kinds.length)]));
    }
    return shuffle(out);
  }

  /* ---------- 문법·독해 ---------- */
  function itemQ(unit, it, extra) {
    const ans = it.c[it.a];
    return choiceQ(Object.assign({ stem: it.s || it.q, solution: `정답: ${ans}\n${it.why || ''}`, diff: unit.type === 'reading' ? 3 : 2 }, extra || {}), it.c, it.a);
  }
  function grammarSet(unit, n) { return shuffle(unit.items).slice(0, n || unit.items.length).map((it) => itemQ(unit, it)); }
  function readingSet(unit) { return unit.items.map((it) => itemQ(unit, it, { passage: unit.passage })); }

  /** 단원의 연습 문제 만들기. n: 문항 수(어휘는 기본 10, 문법·독해는 단원 전체) */
  function questions(unit, n) {
    if (typeof unit === 'string') unit = C().unit(unit);
    if (!unit) return [];
    if (unit.type === 'vocab') return vocabSet(unit, n || 10);
    if (unit.type === 'grammar') return grammarSet(unit, n);
    return readingSet(unit);
  }

  /** 채점: choice 는 보기 번호, short 는 글자(대소문자·마침표 무시) */
  function check(q, resp) {
    if (q.kind === 'choice') return resp === q.correct || (q.also || []).includes(resp);
    const r = norm(resp); if (!r) return false;
    return [q.answerText].concat(q.alts || []).some((a) => norm(a) === r);
  }

  PAL.engine = { questions, check, shuffle, norm };
})(typeof window !== 'undefined' ? window : globalThis);
