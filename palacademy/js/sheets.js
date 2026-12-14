/* PAL 아카데미 — 문제지 4종 화면(인쇄·PDF·미리보기): 시험지 · 학습지 · 답지 · 풀이
 *   AC.sheets.page(set, kind, opts) → 완성된 HTML 문서 문자열 (KaTeX 로 수식 렌더링)
 *   set = { title, subtitle, notice, concept:{title, body}, secNotes:{섹션: 설명}, total, problems:[문제] }
 *   문제 = { section, type, stem, choices, answer, sols:[{title, body}], note, unit, source, points }
 *   kind: exam(시험지: 2단·출처·답 쓸 칸, 끝에 정답 쪽 선택) · work(학습지: 개념 상자·문제 상자·풀이 칸) · answers(답지) · sols(풀이: 답·풀이 나란히·비교) */
(function (g) {
  'use strict';
  const AC = g.AC;
  const KINDS = { exam: '시험지', work: '학습지', answers: '답지', sols: '풀이' };
  const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let HTML = false; // 편집기 형식(fmt:'html')은 허용한 태그만 남겨 그대로 써요
  const clean = (s) => String(s || '').replace(/<(?!\/?(?:b|i|u|sup|sub|br)\s*\/?>|span style="color:#[0-9A-Fa-f]{6}">|\/span>)[^>]*>/g, '');
  const tx = (s) => (HTML ? clean(s) : esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'));
  const ansOf = (p) => (p.type === '객관식' && /^\d$/.test(String(p.answer || '').trim()) ? CIRC[Number(p.answer) - 1] || p.answer : (p.answer || (p.type === '증명' ? '증명' : '')));
  function norm(p) {
    p = Object.assign({ section: '', type: '단답형', stem: '', choices: [], answer: '', sols: [], note: '', difficulty: 3, unit: '', source: '', points: 0 }, p);
    if ((!p.sols || !p.sols.length) && p.solution) p.sols = [{ title: '풀이', body: p.solution }];
    delete p.solution; p.sols = (p.sols || []).filter((x) => x && (x.body || x.title)); return p;
  }
  function groups(ps) { const out = []; ps.forEach((p, i) => { const sec = p.section || ''; if (!out.length || out[out.length - 1].sec !== sec) out.push({ sec, items: [] }); out[out.length - 1].items.push({ p, n: i + 1 }); }); return out; }
  const total = (set) => set.total || set.problems.reduce((a, p) => a + (Number(p.points) || 0), 0) || '';

  const CSS = `
  @page{size:A4;margin:16mm 14mm 16mm}
  *{box-sizing:border-box}body{font-family:Pretendard,'Noto Sans KR','Malgun Gothic',system-ui,sans-serif;color:#111;font-size:13.2px;line-height:1.62;margin:0;padding:0 2mm}
  .bar{position:fixed;top:-10mm;left:0;right:0;display:flex;justify-content:space-between;font-size:11px;color:#333;border-bottom:1px solid #333;padding-bottom:2px}
  @media screen{.bar{position:static;margin:0 0 14px}body{padding:18px 26px;max-width:860px;margin:0 auto}}
  h1{font-size:24px;margin:0;font-weight:800;letter-spacing:-.02em}.sub{font-size:16px;margin:2px 0 10px}
  .c{text-align:center}.muted{color:#555}.small{font-size:11px}
  .info{display:flex;margin:6px auto 12px;width:66%;border:1px solid #333;font-size:12.5px}.info span{flex:1;padding:2px 8px;border-right:1px solid #333}.info span:last-child{border:0}
  .notice{font-size:12px;margin:6px 0 10px}hr{border:0;border-top:1.4px solid #333;margin:8px 0 14px}
  .sec{text-align:center;margin:16px 0 8px;break-after:avoid}.sec b{font-size:17px}.sec div{font-size:11.5px;color:#444}
  .cols{column-count:2;column-gap:30px;column-rule:1px solid #444}
  .q{break-inside:avoid;display:flex;gap:6px;margin:0 0 6px}.q .no{font-weight:800;min-width:26px;text-align:right}.q .bd{flex:1}
  .ch{display:flex;flex-wrap:wrap;gap:2px 18px;margin-top:3px}.src{text-align:right;font-size:10.5px;color:#333}.pt{font-size:11px;color:#666}
  .space-단답형,.space-객관식,.space-OX{height:46px}.space-서술형,.space-증명{height:120px}
  .ans-list{column-count:2;column-gap:30px;column-rule:1px solid #444;font-size:13px}.ans-list .h{font-weight:800;margin:4px 0;break-after:avoid}.ans-list div.a{display:flex;gap:10px;break-inside:avoid}.ans-list .a b{min-width:28px;text-align:right;font-weight:500}
  .top{font-size:12.5px;color:#333}.ttl{display:flex;align-items:flex-end;justify-content:space-between;border-bottom:3px solid #111;padding-bottom:6px;margin:2px 0 12px}.ttl .nm{font-size:13px;white-space:nowrap}
  .concept{margin:0 0 14px;font-size:13px}.concept b{margin-right:8px}
  .box{border:1.2px solid #333;padding:8px 12px;margin:14px 0 8px;break-inside:avoid}.box .no{font-weight:800;margin-right:6px}
  .tag{display:inline-block;border:1px solid #333;font-size:11px;padding:0 5px;margin-left:6px;line-height:1.5}
  .answer{font-weight:800;margin:6px 0}
  .sols{display:grid;grid-template-columns:1fr 1fr;gap:16px;break-inside:avoid}.sols.one{grid-template-columns:1fr}
  .sol{border:1.2px solid #333;padding:8px 10px}.sol h4{margin:0 0 6px;padding-bottom:3px;border-bottom:1.2px solid #333;font-size:13px}.sol .b{line-height:1.9}
  .note{background:#f1f1f1;border-left:5px solid #111;padding:6px 10px;margin:10px 0 18px;font-size:12.6px;break-inside:avoid}.note b{margin-right:6px}
  .write{height:150px;border:1px dashed #bbb;margin:4px 0 10px}
  .pb{break-before:page}`;

  function head(set, kind, opts) {
    const ac = opts.academy || '';
    if (kind === 'exam') return `<div class="bar"><span>${esc(ac)} ${esc(set.title)}</span><span>${esc(set.subtitle || '')}</span></div><div class="c"><h1>${esc(ac && !set.title.includes(ac) ? ac + ' ' : '')}${esc(set.title)}</h1>${set.subtitle ? `<div class="sub">${esc(set.subtitle)}</div>` : ''}<div class="info"><span>이름:</span><span>반:</span><span>점수: &nbsp; &nbsp; / ${esc(total(set))}</span>${set.code ? `<span>코드: ${esc(set.code)}</span>` : ''}</div></div>${set.notice ? `<div class="notice">${tx(set.notice)}</div>` : ''}<hr>`;
    return `<div class="top">${esc([ac, set.subject, set.code ? '코드 ' + set.code : ''].filter(Boolean).join(' · '))}</div><div class="ttl"><h1>${esc(set.title)}${kind === 'answers' ? ' — 정답' : kind === 'sols' && !/풀이|해설/.test(set.title) ? ' — 풀이' : ''}</h1>${kind === 'answers' ? '' : '<span class="nm">이름: ____________</span>'}</div>${set.subtitle && kind !== 'exam' ? `<div class="muted" style="margin:-6px 0 10px">${esc(set.subtitle)}</div>` : ''}`;
  }
  const concept = (set) => (set.concept && (set.concept.body || set.concept.title) ? `<div class="concept">${set.concept.title ? `<b>${esc(set.concept.title)}</b>` : ''}${tx(set.concept.body)}</div>` : '');
  const choices = (p) => (p.type === '객관식' && p.choices && p.choices.length ? `<div class="ch">${p.choices.filter((c) => c !== '').map((c, k) => `<span>${CIRC[k]} ${tx(c)}</span>`).join('')}</div>` : p.type === 'OX' ? '<div class="ch"><span>( O / X )</span></div>' : '');
  const secHead = (set, sec) => (sec ? `<div class="sec"><b>${esc(sec)}</b>${set.secNotes && set.secNotes[sec] ? `<div>${esc(set.secNotes[sec])}</div>` : ''}</div>` : '');

  function answersBody(set, title) {
    const gs = groups(set.problems);
    return `<div class="c"><h1 style="font-size:20px">${title || '정답'}</h1>${set.problems.some((p) => p.type === '증명') ? '<div class="small muted">증명 문제는 ‘증명’으로 표시했습니다.</div>' : ''}</div><br><div class="ans-list">${gs.map((gr) => `${gr.sec ? `<div class="h">${esc(gr.sec)}</div>` : ''}${gr.items.map(({ p, n }) => `<div class="a"><b>${n}.</b><span>${tx(ansOf(p))}</span></div>`).join('')}`).join('')}</div>`;
  }
  function body(set, kind, opts) {
    const ps = set.problems;
    if (kind === 'answers') return answersBody(set);
    if (kind === 'exam') {
      return groups(ps).map((gr) => `${secHead(set, gr.sec)}<div class="cols">${gr.items.map(({ p, n }) => `<div class="q"><span class="no">${n}.</span><div class="bd">${tx(p.stem)}${p.points ? ` <span class="pt">[${p.points}점]</span>` : ''}${choices(p)}${p.source ? `<div class="src">${esc(p.source)}</div>` : ''}<div class="space-${esc(p.type)}"></div></div></div>`).join('')}</div>`).join('') + (opts.withAnswers ? `<div class="pb">${answersBody(set)}</div>` : '');
    }
    const showSol = kind === 'sols';
    return concept(set) + groups(ps).map((gr) => `${gr.sec ? `<h3 style="margin:18px 0 0">${esc(gr.sec)}</h3>` : ''}${gr.items.map(({ p, n }) => {
      const tags = [p.unit, p.source].filter(Boolean).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
      let h = `<div class="box"><span class="no">${n}.</span>${tx(p.stem)}${p.points ? ` <span class="pt">[${p.points}점]</span>` : ''} ${tags}${choices(p)}</div>`;
      if (!showSol) return h + `<div class="write"></div>`;
      if (p.answer && p.type !== '증명') h += `<div class="answer">답: ${tx(ansOf(p))}</div>`;
      if (p.sols && p.sols.length) h += `<div class="sols${p.sols.length === 1 ? ' one' : ''}">${p.sols.slice(0, 2).map((s) => `<div class="sol">${s.title ? `<h4>${esc(s.title)}</h4>` : ''}<div class="b">${tx(s.body)}</div></div>`).join('')}</div>`;
      if (p.note) h += `<div class="note"><b>${/^비교|^포인트/.test(p.note) ? '' : (p.sols && p.sols.length > 1 ? '비교' : '포인트')}</b>${tx(p.note)}</div>`;
      return h;
    }).join('')}`).join('');
  }
  function page(set, kind, opts) {
    opts = opts || {}; HTML = set.fmt === 'html';
    set = Object.assign({ title: '', problems: [] }, set, { problems: (set.problems || []).map(norm) });
    const K = location.origin + '/palmath/vendor/katex/';
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(set.title)} ${KINDS[kind] || ''}</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css"><link rel="stylesheet" href="${K}katex.min.css"><style>${CSS}</style></head><body>${head(set, kind, opts)}${body(set, kind, opts)}<script src="${K}katex.min.js"><\/script><script src="${K}auto-render.min.js"><\/script><script>window.onload=function(){try{renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\\\(',right:'\\\\)',display:false}],throwOnError:false})}catch(e){}${opts.print ? 'setTimeout(function(){print()},400)' : ''}}<\/script></body></html>`;
  }
  function print(set, kind, opts) { const w = g.open('', '_blank'); if (!w) return AC.toast('팝업을 허용해 주세요', 'err'); w.document.write(page(set, kind, Object.assign({}, opts, { print: true }))); w.document.close(); }
  AC.sheets = { KINDS, page, print, norm, groups, ansOf, CIRC };
})(window);
