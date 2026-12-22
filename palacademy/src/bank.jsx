// PAL 수학 문제은행(PALMathBank) 연결: 검증된 문제를 골라 문제지에 넣어요.
// 문제는 /palmath 엔진이 시드로 다시 만들어요(은행 파일에는 생성 조건만 있어요).
import { useEffect, useMemo, useRef, useState } from 'react';
import { AC, fromDom, uid } from './lib.js';
import { Btn, Dialog, Rich } from './ui.jsx';

const BASE = '/palmath/';
const SCRIPTS = ['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'];
export const LEVELS = [['elementary', '초등', 6], ['middle', '중등', 3], ['high', '고등', 3]];
export const TIERS = ['', '기본', '표준', '심화', '최상', '킬러'];
export const KINDS = { choice: '객관식', short: '단답형', multi: '정답 여러 개', essay: '서술형' };
const kindOf = (it) => (it.style === 'multi' ? 'multi' : it.kind);
const PAGE = 10;

let ready = null, quarantine = null;
export function loadBankEngine() {
  if (window.PAL && window.PAL.bank && window.PAL.engine) return Promise.resolve();
  if (ready) return ready;
  ready = (async () => {
    for (const n of SCRIPTS) {
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = BASE + 'js/' + n + '.js'; s.onload = res; s.onerror = () => rej(new Error('문제은행을 불러오지 못했습니다. 인터넷 연결을 확인하세요.')); document.head.appendChild(s); });
    }
    if (!window.PAL || !window.PAL.bank) throw new Error('문제은행을 불러오지 못했습니다.');
  })();
  ready.catch(() => { ready = null; });
  return ready;
}
const pools = {};
// 서버가 몇 분마다 올리는 새 검증 문제(palmath/bankx) — 은행 파일에 합쳐지기 전에도 바로 보여 줘요. 열 때마다 · 1분마다 새로 받아요.
async function loadLive(level, grade) {
  try {
    if (!window.palDb) window.palDb = { get: (p) => AC().db().get(p) };
    const B = window.PAL.bank, q = quarantine ? await quarantine : new Set();
    return (await B.loadLive()).filter((x) => x.info && x.info.level === level && Number(x.info.grade) === Number(grade) && !q.has(x.id));
  } catch (e) { return []; }
}
export async function loadPool(level, grade) {
  await loadBankEngine();
  const B = window.PAL.bank, key = level + '-' + grade;
  if (!quarantine) quarantine = B.loadQuarantine(BASE + 'data/');
  if (!pools[key]) pools[key] = Promise.all([B.loadSet(BASE + 'data/', level, String(grade)), quarantine]).then(([l, q]) => l.filter((x) => !q.has(x.id)));
  pools[key].catch(() => { delete pools[key]; });
  const [base, live] = await Promise.all([pools[key], loadLive(level, grade)]);
  if (!live.length) return base;
  const have = new Set(base.map((x) => x.id));
  return base.concat(live.filter((x) => !have.has(x.id)));
}
const cleanCh = (s) => (window.PAL && window.PAL.engine ? window.PAL.engine.clean(s) : String(s).replace(/^\d+\.\s*/, ''));

/* ---------- 엔진 문제 → 문제지 문항 ---------- */
function lite(html, figs) {
  const box = document.createElement('div'); box.innerHTML = String(html == null ? '' : html);
  box.querySelectorAll('svg').forEach((s) => { if (figs) figs.push(s.outerHTML); s.remove(); });
  return fromDom(box).replace(/^(<br>)+/, '').replace(/(<br>){2,}/g, '<br>');
}
export function toProblem(q, it) {
  const figs = []; if (q.figure) figs.push(q.figure);
  const k = q.correctSet ? 'multi' : q.kind;
  const sol = q.sol || {};
  const steps = (sol.steps && sol.steps.length ? sol.steps : q.solution || []).map((x) => lite(x)).filter(Boolean);
  const cpt = sol.concept && sol.concept.h ? '<b>' + lite(sol.concept.h) + '</b>' + ((sol.concept.points || []).length ? '<br>' + sol.concept.points.map((x) => lite(x)).join('<br>') : '') : '';
  return {
    id: uid(), bank: q.bankId || (it && it.id) || '', section: '',
    type: k === 'choice' || k === 'multi' ? '객관식' : k === 'essay' ? '서술형' : '단답형',
    stem: lite(q.stem, figs), fig: figs.join(''),
    choices: k === 'choice' || k === 'multi' ? (q.choices || []).map((c) => lite(c)) : [],
    answer: k === 'multi' ? q.correctSet.map((i) => i + 1).join(',') : k === 'choice' ? String((q.correct || 0) + 1) : lite(q.answerText),
    sols: steps.length ? [{ title: '풀이', body: steps.join('<br>') }] : [],
    note: cpt, difficulty: Math.min(5, Math.max(1, Number(it ? it.tier : q.tier) || 3)), unit: it ? cleanCh(it.info.chapter) : '', source: '', points: 0,
  };
}
export function regen(it) { const q = window.PAL.bank.regen(it); return q ? toProblem(q, it) : null; }

/* ---------- 조건으로 고르기 (AI 도우미도 씀) ---------- */
const norm = (s) => String(s || '').replace(/\[[^\]]*\]|\s|^\d+\.|[·.,()]/g, '').toLowerCase();
export function guessLevel(text) {
  const m = /(초|중|고)\s*(\d)/.exec(String(text || ''));
  if (m) return { level: m[1] === '초' ? 'elementary' : m[1] === '중' ? 'middle' : 'high', grade: Number(m[2]) };
  const g = (AC().grades && AC().grades()) || [];
  return { level: g.includes('중등') ? 'middle' : g.includes('고등') ? 'high' : g.includes('초등') ? 'elementary' : 'middle', grade: 1 };
}
export async function pickFromBank(o, fallbackGrade) {
  const d = guessLevel(fallbackGrade);
  const level = LEVELS.some((l) => l[0] === o.level) ? o.level : d.level;
  const max = LEVELS.find((l) => l[0] === level)[2];
  const grade = Math.min(max, Math.max(1, Number(o.grade) || d.grade));
  const pool = await loadPool(level, grade);
  const key = norm(o.chapter || o.unit || '');
  let r = pool.filter((x) => (!o.semester || Number(o.semester) === x.info.semester) && (!o.tier || Number(o.tier) === x.tier) && (!o.kind || kindOf(x) === o.kind));
  if (key) { const byCh = r.filter((x) => { const c = norm(cleanCh(x.info.chapter)); return c.includes(key) || key.includes(c); }); r = byCh; }
  const n = Math.min(30, Math.max(1, Number(o.count) || 5)), out = [], seen = new Set();
  const order = r.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
  for (const it of order) { if (out.length >= n) break; const p = regen(it); if (p && !seen.has(p.stem)) { seen.add(p.stem); out.push(p); } }
  return { problems: out, level, grade, found: r.length };
}

/* ---------- 그림 ---------- */
export function cleanSvg(svg) {
  const doc = new DOMParser().parseFromString(String(svg), 'image/svg+xml');
  const root = doc.documentElement; if (!root || root.nodeName.toLowerCase() !== 'svg') return '';
  root.querySelectorAll('script,foreignObject,iframe,image,use[href^="http"],a').forEach((n) => n.remove());
  root.querySelectorAll('*').forEach((n) => Array.from(n.attributes).forEach((a) => { if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !/^#/.test(a.value))) n.removeAttribute(a.name); }));
  Array.from(root.attributes).forEach((a) => { if (/^on/i.test(a.name)) root.removeAttribute(a.name); });
  return new XMLSerializer().serializeToString(root);
}
export const figParts = (fig) => { const s = String(fig || ''); if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s)) return [s]; return s.match(/<svg[\s\S]*?<\/svg>/g) || []; };
export function Fig({ src }) {
  const parts = useMemo(() => figParts(src).map((x) => (x.startsWith('data:') ? { img: x } : { svg: cleanSvg(x) })), [src]);
  if (!parts.length) return null;
  return <div className="qfig">{parts.map((x, i) => (x.img ? <img key={i} src={x.img} alt="" /> : <span key={i} className="qsvg" dangerouslySetInnerHTML={{ __html: x.svg }} />))}</div>;
}
/** 그림 → PNG (워드 내보내기용). 크기는 화면 px 기준 */
export async function figToPngs(fig) {
  const out = [];
  for (const part of figParts(fig)) {
    let src = part, w0 = 0, h0 = 0;
    if (!part.startsWith('data:')) {
      const svg = cleanSvg(part); const vb = /viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)"/.exec(svg);
      const wa = /<svg[^>]*\swidth="([\d.]+)"/.exec(svg), ha = /<svg[^>]*\sheight="([\d.]+)"/.exec(svg);
      w0 = wa ? Number(wa[1]) : vb ? Number(vb[1]) : 300; h0 = ha ? Number(ha[1]) : vb ? (w0 * Number(vb[2])) / Number(vb[1]) : 150;
      const fixed = svg.replace(/<svg([^>]*?)\s(width|height)="[^"]*"/g, '<svg$1').replace(/<svg([^>]*?)\s(width|height)="[^"]*"/g, '<svg$1').replace(/<svg/, `<svg width="${w0}" height="${h0}"`);
      src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fixed);
    }
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const w = w0 || im.naturalWidth, h = h0 || im.naturalHeight, k = 2;
    const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    out.push({ data: new Uint8Array(await blob.arrayBuffer()), w, h });
  }
  return out;
}

export const gradeLabel = (level, grade) => ({ elementary: '초', middle: '중', high: '고' }[level] || '') + grade;
/** 문항에 넣을 그림 파일 → 작은 data URL */
export function shrinkFig(file) {
  return new Promise((ok, no) => {
    if (!/^image\//.test(file.type)) return no(new Error('그림 파일만 넣을 수 있습니다.'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)); const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      const png = file.type === 'image/png' ? cv.toDataURL('image/png') : ''; ok(png && png.length < 300000 ? png : cv.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('그림을 읽지 못했습니다.')); };
    img.src = url;
  });
}

/* ---------- 문제은행 창 ---------- */
/** 수학 · 영어 전환 탭 (두 문제은행 창 맨 위) */
export function BankTabs({ kind, onKind }) {
  if (!onKind) return null;
  return <div className="bk-tabs">{[['math', '수학 (PAL Math)'], ['en', '영어 (PAL English)'], ['eb', '내 Edu Book'], ['all', '전체 보기']].map(([k, t]) => <button key={k} type="button" className={'bk-tab' + (kind === k ? ' on' : '')} onClick={() => onKind(k)}>{t}</button>)}</div>;
}
export function BankDialog({ grade, have, kind, onKind, onClose, onInsert }) {
  const d0 = guessLevel(grade);
  const [f, setF] = useState({ level: d0.level, grade: d0.grade, sem: '', ch: '', concept: '', tier: '', kind: '' });
  const [pool, setPool] = useState(null);
  const [err, setErr] = useState('');
  const [page, setPage] = useState(0);
  const [seed, setSeed] = useState(0);
  const [showAns, setShowAns] = useState(false);
  const [picked, setPicked] = useState({}); // bankId → 문항
  const [rand, setRand] = useState(10);
  const listRef = useRef(null);
  const up = (k, v) => setF((o) => { const n = Object.assign({}, o, { [k]: v }); const R = { level: ['grade', 'sem', 'ch', 'concept'], grade: ['sem', 'ch', 'concept'], sem: ['ch', 'concept'], ch: ['concept'] }; (R[k] || []).forEach((x) => { n[x] = x === 'grade' ? 1 : ''; }); return n; });
  useEffect(() => { let on = true; setPool(null); setErr(''); setPage(0); loadPool(f.level, f.grade).then((l) => on && setPool(l)).catch((e) => on && setErr(e.message || String(e)));
    const t = setInterval(() => loadPool(f.level, f.grade).then((l) => on && setPool((o) => (o && o.length === l.length ? o : l))).catch(() => {}), 60000); // 1분마다 새 문제 확인
    return () => { on = false; clearInterval(t); }; }, [f.level, f.grade]);
  useEffect(() => { setPage(0); if (listRef.current) listRef.current.scrollTop = 0; }, [f, seed]);
  const chapters = useMemo(() => { if (!pool) return []; const m = new Map(); pool.forEach((x) => { if ((!f.sem || String(x.info.semester) === f.sem) && !m.has(x.ck)) m.set(x.ck, x.info); }); return Array.from(m.entries()).sort((a, b) => a[1].semester - b[1].semester || (parseInt(a[1].chapter, 10) || 0) - (parseInt(b[1].chapter, 10) || 0)).map(([ck, i]) => [ck, `${f.sem ? '' : i.semester + '학기 '}${cleanCh(i.chapter)}${i.revision === '2015' ? ' (2015)' : ''}`]); }, [pool, f.sem]);
  const concepts = useMemo(() => { if (!pool || !f.ch) return []; const x = pool.find((y) => y.ck === f.ch); if (!x) return []; try { return window.PAL.engine.outline(x.info).sections.map((s) => [String(s.idx), `${s.idx + 1}. ${s.title}`]); } catch (e) { return []; } }, [pool, f.ch]);
  const rows = useMemo(() => {
    if (!pool) return [];
    const r = pool.filter((x) => (!f.sem || String(x.info.semester) === f.sem) && (!f.ch || x.ck === f.ch) && (f.concept === '' || String(x.ci) === f.concept) && (!f.tier || String(x.tier) === f.tier) && (!f.kind || kindOf(x) === f.kind));
    if (!seed) return r;
    let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return r.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
  }, [pool, f, seed]);
  const shown = useMemo(() => rows.slice(page * PAGE, page * PAGE + PAGE).map((it) => ({ it, p: regen(it) })).filter((x) => x.p), [rows, page]);
  const pages = Math.ceil(rows.length / PAGE);
  const nPicked = Object.keys(picked).length;
  const toggle = (it, p) => setPicked((o) => { const n = Object.assign({}, o); if (n[it.id]) delete n[it.id]; else n[it.id] = p; return n; });
  const pickRandom = () => { const n = Math.min(50, Math.max(1, Number(rand) || 10)); const add = {}; const order = rows.filter((x) => !picked[x.id] && !(have || []).includes(x.id)).map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]); for (const it of order) { if (Object.keys(add).length >= n) break; const p = regen(it); if (p) add[it.id] = p; } setPicked((o) => Object.assign({}, o, add)); };
  const sel = (k, label, opts) => <label className="bk-f"><span>{label}</span><select value={f[k]} onChange={(e) => up(k, k === 'grade' ? Number(e.target.value) : e.target.value)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const maxG = LEVELS.find((l) => l[0] === f.level)[2];

  return <Dialog title="문제은행" onClose={onClose} width={1000}
    buttons={<><span className="bk-cnt">{nPicked ? `${nPicked}문항 선택` : '선택한 문항 없음'}</span>{nPicked > 0 && <Btn onClick={() => setPicked({})}>선택 해제</Btn>}<span className="grow" /><Btn onClick={onClose}>취소</Btn><Btn primary disabled={!nPicked} onClick={() => onInsert(Object.values(picked), { level: f.level, grade: f.grade })}>문제지에 넣기</Btn></>}>
    <div className="bk">
      <BankTabs kind={kind} onKind={onKind} />
      <div className="bk-filters">
        {sel('level', '학교급', LEVELS.map((l) => [l[0], l[1]]))}
        {sel('grade', '학년', Array.from({ length: maxG }, (_, i) => [i + 1, i + 1 + '학년']))}
        {sel('sem', '학기', [['', '전체'], ['1', '1학기'], ['2', '2학기']])}
        {sel('ch', '단원', [['', '전체']].concat(chapters))}
        {sel('concept', '개념', [['', '전체']].concat(concepts))}
        {sel('tier', '난이도', [['', '전체']].concat(TIERS.slice(1).map((t, i) => [String(i + 1), t])))}
        {sel('kind', '유형', [['', '전체']].concat(Object.entries(KINDS)))}
      </div>
      <div className="bk-bar">
        <span>{err ? <span className="bk-err">{err}</span> : pool ? <>검증된 문제 <b>{rows.length.toLocaleString()}</b>개</> : '불러오는 중…'}</span>
        <span className="grow" />
        <label className="bk-chk"><input type="checkbox" checked={showAns} onChange={(e) => setShowAns(e.target.checked)} /> 정답·풀이 보기</label>
        <button type="button" className="dbtn" onClick={() => setSeed(Math.floor(Math.random() * 2e9) + 1)}>섞기</button>
        <span className="bk-rand">무작위 <input type="number" min="1" max="50" value={rand} onChange={(e) => setRand(e.target.value)} />개 <button type="button" className="dbtn" disabled={!rows.length} onClick={pickRandom}>고르기</button></span>
      </div>
      <div className="bk-list" ref={listRef}>
        {pool && !rows.length && !err && <div className="bk-empty">조건에 맞는 문제가 없습니다.</div>}
        {shown.map(({ it, p }, i) => { const on = !!picked[it.id], had = (have || []).includes(it.id);
          return <div key={it.id} className={'bk-q' + (on ? ' on' : '')} onClick={() => toggle(it, p)}>
            <div className="bk-qh"><input type="checkbox" checked={on} readOnly /><b>{page * PAGE + i + 1}</b><span>{p.unit}</span><span>{TIERS[it.tier]}</span><span>{KINDS[kindOf(it)]}</span>{had && <span className="bk-had">문제지에 있음</span>}</div>
            <div className="bk-qb"><Rich tag="div" html={p.stem} />{p.fig && <Fig src={p.fig} />}
              {p.choices.length > 0 && <div className="bk-ch">{p.choices.map((c, k) => <span key={k}><b>{'①②③④⑤⑥⑦⑧'[k]}</b> <Rich html={c} /></span>)}</div>}
              {showAns && <div className="bk-ans"><b>정답</b> <Rich html={p.type === '객관식' ? p.answer.split(',').map((x) => '①②③④⑤⑥⑦⑧'[Number(x) - 1] || x).join(', ') : p.answer} />{p.sols[0] && <div className="bk-sol"><Rich tag="div" html={p.sols[0].body} /></div>}</div>}
            </div>
          </div>; })}
      </div>
      {pages > 1 && <div className="bk-pg"><button type="button" className="dbtn" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span>{page + 1} / {pages.toLocaleString()}</span><button type="button" className="dbtn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>다음</button></div>}
    </div>
  </Dialog>;
}
