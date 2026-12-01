/* PaLMath examgen v2: 시험 설정(cfg) → 문항 목록. 시험지·OMR·과제가 같은 코드로 같은 시험을 다시 만들어요.
 * cfg: { v:2, seed, title, org, items:[{level,grade,semester,revision,chapter,concepts:[...]|null,n}],
 *        kinds:{choice,short,essay}, tiers:{1..5}, styles:{many,multi}, points:{total,mode}, order, limit,
 *        paper:{school,subtitle,space,cols,fs,qr,key,fields} } */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const L = () => PAL.curriculum.LEVELS;
  const TIERS = ['', '기본', '표준', '심화', '최상', '킬러'];
  const PRESETS = { basic: { name: '기본형', t: [50, 40, 10, 0, 0] }, standard: { name: '표준형', t: [25, 40, 30, 5, 0] }, discrim: { name: '변별형', t: [10, 30, 35, 20, 5] }, top: { name: '최상위형', t: [0, 15, 35, 30, 20] } };

  const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => JSON.parse(decodeURIComponent(escape(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')))));

  /** 비율 배열(합 100) → 총 N개 정수 배분 */
  function split(total, ratios) {
    const sum = ratios.reduce((a, b) => a + b, 0) || 1; const raw = ratios.map((r) => (r / sum) * total); const out = raw.map(Math.floor);
    let rest = total - out.reduce((a, b) => a + b, 0);
    raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
    return out;
  }
  function defaults(cfg) {
    cfg = Object.assign({ v: 2, seed: 'PALMATH', title: '', org: '', items: [], order: 'tier', limit: 0, points: { total: 100, mode: 'tier' }, styles: { many: 0, multi: 0 }, paper: {} }, cfg);
    cfg.items = (cfg.items || []).map((it) => Object.assign({ revision: '2022', concepts: null, n: 5 }, it));
    const total = cfg.picks && cfg.picks.length ? cfg.picks.length : cfg.items.reduce((a, it) => a + (Number(it.n) || 0), 0);
    cfg.total = total;
    if (!cfg.tiers) { const t = split(total, PRESETS.standard.t); cfg.tiers = { 1: t[0], 2: t[1], 3: t[2], 4: t[3], 5: t[4] }; }
    if (!cfg.kinds) { const c = Math.round(total * 0.65); cfg.kinds = { choice: c, short: total - c, essay: 0 }; }
    cfg.paper = Object.assign({ school: '', subtitle: '', space: 'none', cols: 1, fs: 'm', qr: true, key: 'full', fields: ['grade', 'class', 'no', 'name'] }, cfg.paper);
    return cfg;
  }
  /** (호환) 예전 주소 파라미터 → cfg */
  function cfgFrom(p) {
    const get = (k, d) => (typeof p.get === 'function' ? (p.get(k) === null ? d : p.get(k)) : (p[k] === undefined ? d : p[k]));
    const raw = get('cfg', null); if (raw) { try { return defaults(unb64(raw)); } catch (e) { /* 아래로 */ } }
    if (p && p.items) return defaults(p);
    const chapter = get('chapter', ''); const chs = Array.isArray(chapter) ? chapter : String(chapter).split('||').filter(Boolean);
    const info = { level: get('level', 'middle'), grade: Number(get('grade', 1)), semester: Number(get('semester', 1)), revision: String(get('revision', '2022')) };
    const list = chs.length ? chs : PAL.curriculum.chapters(info.level, info.grade, info.semester, info.revision);
    const q = Math.min(60, Number(get('q', 15))), per = split(q, list.map(() => 1));
    const diff = get('diff', 'mix'), type = get('type', 'mixed');
    const cfg = { seed: String(get('seed', 'PALMATH')), limit: Number(get('limit', 0)), items: list.map((c, i) => Object.assign({}, info, { chapter: c, n: per[i] })) };
    if (diff !== 'mix') { const t = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; t[Number(diff)] = q; cfg.tiers = t; }
    if (type === 'choice') cfg.kinds = { choice: q, short: 0, essay: 0 }; else if (type === 'short') cfg.kinds = { choice: 0, short: q, essay: 0 };
    return defaults(cfg);
  }

  function weights(cfg, qs) {
    const W = { 1: 1, 2: 1.5, 3: 2, 4: 3, 5: 4 }; const total = cfg.points.total || 100;
    const w = qs.map((q) => (cfg.points.mode === 'equal' ? 1 : W[q.tier] || 1.5) * (q.kind === 'essay' ? 1.5 : 1));
    const sum = w.reduce((a, b) => a + b, 0), pts = w.map((x) => Math.max(0.5, Math.round(((x / sum) * total) * 2) / 2));
    const diff = Math.round((total - pts.reduce((a, b) => a + b, 0)) * 2) / 2; if (pts.length) pts[pts.length - 1] = Math.max(0.5, pts[pts.length - 1] + diff);
    return pts;
  }

  /** → { cfg, items:[{q,info,pts}], title, subtitle } */
  function build(cfgIn) {
    const cfg = defaults(cfgIn), rng = PAL.Rng(cfg.seed + '|slots');
    const N = cfg.total; if (!N) return { cfg, items: [], title: cfg.title || '시험', subtitle: '' };
    if (cfg.picks && cfg.picks.length) return buildPicks(cfg); // PALMathBank 에서 고른 문제로 만든 시험
    const tiers = []; [1, 2, 3, 4, 5].forEach((t) => { for (let i = 0; i < (cfg.tiers[t] || 0); i++) tiers.push(t); });
    const kinds = []; ['choice', 'short', 'essay'].forEach((k) => { for (let i = 0; i < (cfg.kinds[k] || 0); i++) kinds.push(k); });
    while (tiers.length < N) tiers.push(2); while (kinds.length < N) kinds.push('choice');
    const T = rng.shuffle(tiers).slice(0, N), K = rng.shuffle(kinds).slice(0, N);
    const styles = K.map(() => 'single'); let many = cfg.styles.many || 0, multi = cfg.styles.multi || 0;
    rng.shuffle(K.map((k, i) => i).filter((i) => K[i] === 'choice')).forEach((i) => { if (multi > 0) { styles[i] = 'multi'; multi--; } else if (many > 0) { styles[i] = 'many'; many--; } });
    const src = []; cfg.items.forEach((it) => { for (let i = 0; i < it.n; i++) src.push(it); });
    const items = [], seen = new Set();
    for (let k = 0; k < N; k++) {
      const it = src[k], info = { level: it.level, grade: it.grade, semester: it.semester, revision: it.revision, chapter: it.chapter };
      let q = null;
      for (let a = 0; a < 10 && !q; a++) {
        const tier = a < 6 ? T[k] : Math.min(T[k], 3), kind = a < 8 ? K[k] : 'choice', style = a < 8 ? styles[k] : 'single';
        try { q = PAL.engine.make1(info, { seed: `${cfg.seed}|${k}|${a}`, tier, kind, style, concepts: it.concepts && it.concepts.length ? it.concepts : null }); } catch (e) { q = null; }
        if (q && seen.has(q.stem)) q = null;
      }
      if (!q) continue;
      seen.add(q.stem); items.push({ q, info });
    }
    if (cfg.order === 'tier') items.sort((a, b) => a.q.tier - b.q.tier);
    else if (cfg.order === 'shuffle') { const r2 = PAL.Rng(cfg.seed + '|order'); const sh = r2.shuffle(items); items.length = 0; sh.forEach((x) => items.push(x)); }
    const pts = weights(cfg, items.map((x) => x.q));
    items.forEach((it, i) => { it.q.id = i + 1; it.pts = pts[i]; });
    const chs = Array.from(new Set(cfg.items.map((it) => it.chapter)));
    const lv = Array.from(new Set(cfg.items.map((it) => `${L()[it.level].full} ${it.grade}학년 ${it.semester}학기`)));
    const title = cfg.title || (chs.length === 1 ? PAL.engine.clean(chs[0]) + ' 단원 평가' : `${lv.length === 1 ? lv[0] + ' ' : ''}종합 평가`);
    const subtitle = `${lv.slice(0, 2).join(' · ')}${lv.length > 2 ? ' 외' : ''} · ${chs.length}개 단원`;
    return { cfg, items, title, subtitle };
  }

  /** PALMathBank 에서 고른 문제(cfg.pi=[[학교급,학년,학기,개정,단원]], cfg.picks=[[단원번호,시드,난이도,유형,스타일]])로 시험을 만들어요.
   *  은행 문제는 "생성 조건"만 들고 있어 같은 시드로 다시 만들면 같은 문제가 나와요 → 시험지·OMR·해설이 모두 같은 문제를 써요. */
  function buildPicks(cfg) {
    const items = [];
    cfg.picks.forEach((p) => {
      const x = cfg.pi[p[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] };
      let q = null; try { q = PAL.engine.make1(info, { seed: p[1], tier: p[2], kind: p[3], style: p[4] }); } catch (e) { q = null; }
      if (q) items.push({ q, info });
    });
    if (cfg.order === 'tier') items.sort((a, b) => a.q.tier - b.q.tier);
    else if (cfg.order === 'shuffle') { const r2 = PAL.Rng(cfg.seed + '|order'); const sh = r2.shuffle(items); items.length = 0; sh.forEach((x) => items.push(x)); }
    const pts = weights(cfg, items.map((x) => x.q));
    items.forEach((it, i) => { it.q.id = i + 1; it.pts = pts[i]; });
    const chs = Array.from(new Set(items.map((it) => it.info.chapter)));
    return { cfg, items, title: cfg.title || 'PALMathBank 시험', subtitle: `PALMathBank · 검증된 문제 ${items.length}문항 · ${chs.length}개 단원` };
  }

  /** OMR 답안지를 그리는 정보 (정답은 들어 있지 않아요). 유형 코드: c 객관식, m 복수정답, e 서술형, i 정수, d 소수, f 분수, x 대분수, l 여러 값 */
  function meta(items, title) {
    const code = (q) => (q.kind === 'choice' ? 'c' : q.kind === 'multi' ? 'm' : q.kind === 'essay' ? 'e' : ({ int: 'i', dec: 'd', frac: 'f', mixed: 'x', list: 'l' }[(q.ans || q.answer || {}).k] || 'i'));
    return { title: String(title).slice(0, 120), n: items.length, kinds: items.map((it) => code(it.q)).join(''), nch: items.map((it) => (it.q.choices ? it.q.choices.length : 0)).join(',').slice(0, 300), units: items.map((it) => String(it.q.unit || '').replace(/[|]/g, '')).join('|').slice(0, 600), pts: items.map((it) => it.pts).join(',').slice(0, 300) };
  }

  PAL.examgen = { TIERS, PRESETS, split, defaults, cfgFrom, build, meta, encode: b64, decode: unb64, weights };
})(typeof window !== 'undefined' ? window : globalThis);
