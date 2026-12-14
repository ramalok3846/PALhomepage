/* PALEnglishBank 불러오기: data/bank-{학교급}-{유형}.ndjson 을 필요한 것만 받아 문제로 바꿔요. (격리된 문제는 숨겨요)
 * 문제 파일은 매일 늘어나므로 bank-meta.json 의 갱신 시각을 주소에 붙여 캐시를 새로 받아요. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const base = new URL('../data/', g.document.currentScript.src).href;
  const cache = {};
  let metaP = null;
  const shuffle = (a) => PAL.engine.shuffle(a);

  async function getJson(name) { const r = await fetch(base + name, { cache: 'no-cache' }); if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }
  function meta() { return metaP || (metaP = getJson('bank-meta.json').catch(() => ({ total: 0, reviewed: 0, byLevel: {}, byTopic: {}, days: {}, updatedAt: '' }))); }
  let qrP = null;
  const quarantine = () => qrP || (qrP = getJson('bank-quarantine.json').then((x) => x.ids || {}).catch(() => ({})));

  async function load(lv, ty) {
    const k = lv + '-' + ty;
    if (!cache[k]) {
      const m = await meta();
      cache[k] = fetch(base + `bank-${k}.ndjson?v=${encodeURIComponent(m.updatedAt || '')}`).then((r) => (r.ok ? r.text() : '')).then((t) => t.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean));
    }
    return cache[k];
  }

  /** 조건에 맞는 문제 모두. f: { lv, ty, tp, d, reviewed(true면 검수 통과분만), today(true면 오늘 추가분만) } */
  async function find(f) {
    f = f || {};
    const lvs = f.lv && f.lv !== 'all' ? [f.lv] : ['elementary', 'middle', 'high'], tys = f.ty && f.ty !== 'all' ? [f.ty] : ['vocab', 'grammar', 'reading'];
    const qr = await quarantine(), out = [];
    const parts = await Promise.all(lvs.flatMap((lv) => tys.map((ty) => load(lv, ty))));
    parts.forEach((rows) => rows.forEach((q) => {
      if (qr[q.id]) return;
      if (f.tp && f.tp !== 'all' && q.tp !== f.tp) return;
      if (f.d && f.d !== 'all' && q.d !== Number(f.d)) return;
      if (f.reviewed && q.v < 2) return;
      if (f.at && q.at !== f.at) return;
      out.push(q);
    }));
    return out;
  }

  /** 은행 문제 → 화면(문제 카드)용 문제. 보기는 풀 때마다 다시 섞어요. */
  function toQuestion(r) {
    const order = shuffle(r.c.map((_, i) => i));
    return { bankId: r.id, kind: 'choice', stem: r.s, passage: r.p || null, choices: order.map((i) => r.c[i]), correct: order.indexOf(r.a), also: (r.x || []).map((i) => order.indexOf(i)), answerText: [r.a].concat(r.x || []).map((i) => r.c[i]).join(' / '), solution: r.why, diff: r.d, word: r.w || null, auto: r.v < 2 };
  }
  /** 같은 지문의 문제는 붙여서, 지문 단위로 섞어 n 개를 뽑아요 */
  function sample(rows, n) {
    const groups = new Map();
    shuffle(rows).forEach((r) => { const k = r.p ? 'p:' + r.p : 'q:' + r.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    const out = [];
    for (const list of groups.values()) { if (out.length >= n) break; out.push(...list); }
    return out.slice(0, n).map(toQuestion);
  }

  PAL.bank = { meta, find, sample, toQuestion };
})(typeof window !== 'undefined' ? window : globalThis);
