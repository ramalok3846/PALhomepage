/* PaLMath examgen: 시험 설정(cfg) → 문항 목록. 시험지 화면과 휴대폰 OMR 화면이 같은 코드로 같은 시험지를 만들어요. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const L = () => PAL.curriculum.LEVELS;

  /** URL 파라미터(또는 객체) → 정규화된 cfg */
  function cfgFrom(p) {
    const get = (k, d) => (typeof p.get === 'function' ? (p.get(k) === null ? d : p.get(k)) : (p[k] === undefined ? d : p[k]));
    const chapter = get('chapter', '');
    return {
      src: 'gen', level: get('level', 'middle'), grade: Number(get('grade', 1)), semester: Number(get('semester', 1)), revision: String(get('revision', '2022')),
      q: Math.min(40, Number(get('q', 15))), type: get('type', 'mixed'), diff: get('diff', 'mix'), limit: Number(get('limit', 0)), seed: String(get('seed', 'PALMATH')),
      chapters: Array.isArray(chapter) ? chapter : String(chapter).split('||').filter(Boolean)
    };
  }

  /** 단원에서 출제: {items:[{q,info}], title, subtitle} */
  function build(cfg) {
    const info = { level: cfg.level, grade: cfg.grade, semester: cfg.semester, revision: cfg.revision };
    let chs = cfg.chapters && cfg.chapters.length ? cfg.chapters : PAL.curriculum.chapters(info.level, info.grade, info.semester, info.revision);
    const per = Math.floor(cfg.q / chs.length), rest = cfg.q - per * chs.length;
    let items = [];
    chs.forEach((c, i) => {
      const n = per + (i < rest ? 1 : 0); if (!n) return;
      const ci = Object.assign({}, info, { chapter: c });
      PAL.engine.generate(ci, { seed: `${cfg.seed}-${c}`, count: n, fmt: cfg.type === 'mixed' ? 'mixed' : cfg.type, diff: cfg.diff }).forEach((q) => items.push({ q, info: ci }));
    });
    const rng = PAL.Rng(cfg.seed + '-shuffle');
    if (chs.length > 1) items = rng.shuffle(items); else items.sort((a, b) => a.q.diff - b.q.diff);
    items.forEach((it, i) => (it.q.id = i + 1));
    const title = chs.length === 1 ? PAL.engine.clean(chs[0]) + ' 단원 평가' : `${L()[info.level].full} ${info.grade}학년 ${info.semester}학기 종합 평가`;
    const subtitle = `${L()[info.level].full} ${info.grade}학년 ${info.semester}학기 · ${info.level === 'elementary' ? '' : info.revision + ' 개정 · '}${chs.length}개 단원`;
    return { items, title, subtitle };
  }

  /** OMR 답안지를 그리는 데 필요한 최소 정보 (정답은 들어 있지 않아요) */
  function meta(items, title) {
    return { title: String(title).slice(0, 120), n: items.length, kinds: items.map((it) => ({ choice: 'c', multi: 'm', short: 's' }[it.q.kind] || 'c')).join(''), nch: items.map((it) => (it.q.choices ? it.q.choices.length : 0)).join(',').slice(0, 200), units: items.map((it) => (it.q.unit || '').replace(/[|]/g, '')).join('|').slice(0, 400) };
  }

  PAL.examgen = { cfgFrom, build, meta };
})(typeof window !== 'undefined' ? window : globalThis);
