// PAL 영어 문제은행(PAL English) 연결: 사이트에 내장된 JSON 파일에서 문제를 골라 문제지에 넣어요. (외부 서버 · API 없음)
// 파일: /palacademy/data/palenglish-bank.json  (형식 · 넣는 법: docs/PALENGLISH-BANK.md)
import { useEffect, useMemo, useRef, useState } from 'react';
import { uid } from './lib.js';
import { Btn, Dialog, Rich } from './ui.jsx';
import { BankTabs, LEVELS, TIERS } from './bank.jsx';

const BASE = '/palacademy/data/';
const AREAS = ['어휘', '문법', '독해', '듣기', '쓰기', '기타'];
const KINDS = { choice: '객관식', short: '단답형', essay: '서술형' };
const PAGE = 10;
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const br = (s) => esc(s).replace(/\r?\n/g, '<br>');
const normQ = (q, i, tag) => {
  if (!q || typeof q !== 'object' || !q.stem) return null;
  const kind = KINDS[q.kind] ? q.kind : (Array.isArray(q.choices) && q.choices.length ? 'choice' : 'short');
  return {
    id: String(q.id || tag + i), level: LEVELS.some((l) => l[0] === q.level) ? q.level : 'middle', grade: Math.max(1, Math.min(6, Number(q.grade) || 1)),
    area: AREAS.includes(q.area) ? q.area : '기타', unit: String(q.unit || '').slice(0, 60), tier: Math.max(1, Math.min(5, Number(q.tier) || 3)), kind,
    passage: String(q.passage || ''), stem: String(q.stem), choices: Array.isArray(q.choices) ? q.choices.map(String) : [], answer: q.answer == null ? '' : String(q.answer), solution: String(q.solution || ''), sample: !!q.sample,
  };
};
/* ----- 진짜 PAL English 문제은행 (edu-palbank/english/data) — 매일 자동으로 늘어나요. 열 때마다 갱신 시각(bank-meta.json)을 확인해서 늘었으면 바로 다시 받아요. ----- */
const REAL = '/edu-palbank/english/data/';
const TOPIC = { 'v-cloze': '빈칸 어휘', 'g-basic': '기본 문법', 'g-be': 'be동사', 'g-have': 'have/has', 'g-pron': '대명사', 'g-art': 'a/an', 'g-prep': '전치사', 'g-modal': '조동사', 'g-do': 'do/does/did', 'g-conj': '접속사', 'g-wh': '의문사', 'g-tense': '동사 변화', 'g-plural': '단수·복수', 'g-compare': '비교급·최상급', 'g-pos': '품사', 'r-story': '이야기', 'r-info': '설명문', 'r-dialog': '대화문', 'r-essay': '논설문' };
const AREA_OF = { vocab: '어휘', grammar: '문법', reading: '독해' };
const fromReal = (r) => ({
  id: String(r.id), level: r.lv, grade: 0, area: AREA_OF[r.ty] || '기타', unit: TOPIC[r.tp] || r.tp || '', tier: Math.max(1, Math.min(5, Number(r.d) || 3)), kind: 'choice',
  passage: String(r.p || ''), stem: String(r.s || ''), choices: (r.c || []).map(String), answer: [r.a].concat(r.x || []).map((i) => Number(i) + 1).join(','), solution: String(r.why || ''), sample: false, auto: Number(r.v) < 2,
});
let loaded = null, loadedAt = '';
const getJ = async (f, base) => { const r = await fetch((base || BASE) + f, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status === 404 ? '영어 문제은행 파일이 아직 없어요.' : '영어 문제은행을 불러오지 못했어요 (' + r.status + ')'); return r.json(); };
async function loadReal() {
  const meta = await getJ('bank-meta.json', REAL);
  const stamp = String(meta.updatedAt || '');
  if (loaded && stamp && stamp === loadedAt) return loaded; // 그 사이 늘지 않았어요
  const q = await getJ('bank-quarantine.json', REAL).then((x) => x.ids || {}).catch(() => ({}));
  const parts = await Promise.all(['elementary', 'middle', 'high'].flatMap((lv) => ['vocab', 'grammar', 'reading'].map((ty) => fetch(REAL + `bank-${lv}-${ty}.ndjson?v=${encodeURIComponent(stamp)}`).then((r) => (r.ok ? r.text() : '')).catch(() => ''))));
  const all = [];
  parts.forEach((t) => t.split('\n').forEach((l) => { if (!l) return; try { const r = JSON.parse(l); if (r && r.id && !q[r.id] && r.s && Array.isArray(r.c)) all.push(fromReal(r)); } catch (e) { /* 깨진 줄은 건너뛰어요 */ } }));
  loaded = Promise.resolve(all); loadedAt = stamp; return loaded;
}
/** 문제 목록. 진짜 문제은행을 읽고, 못 읽으면 예전 내장 파일(palacademy/data/palenglish-bank.json)로 보여 줘요. */
export async function loadEnglish() {
  try { const l = await loadReal(); if (l.length) return l; } catch (e) { /* 아래 예비 파일 */ }
  const first = await getJ('palenglish-bank.json'); const all = [].concat(first.questions || []);
  for (const f of (first.parts || []).filter((x) => /^[\w.-]+\.json$/.test(x)).slice(0, 40)) all.push(...((await getJ(f)).questions || []));
  return all.map((q, i) => normQ(q, i, 'en')).filter(Boolean);
}
/** 갱신 시각이 달라졌으면 true (화면이 열려 있는 동안 주기적으로 확인) */
export async function englishChanged() { try { const m = await getJ('bank-meta.json', REAL); return !!loadedAt && String(m.updatedAt || '') !== loadedAt; } catch (e) { return false; } }
export function toEnProblem(q) {
  const k = q.kind, multi = k === 'choice' && /[,\s]/.test(q.answer.trim());
  return {
    id: uid(), bank: 'en:' + q.id, section: '', type: k === 'choice' ? '객관식' : k === 'essay' ? '서술형' : '단답형',
    stem: (q.passage ? br(q.passage) + '<br><br>' : '') + br(q.stem), fig: '', choices: k === 'choice' ? q.choices.map(br) : [],
    answer: k === 'choice' ? (multi ? q.answer.split(/[,\s]+/).filter(Boolean).join(',') : String(Number(q.answer) || q.answer)) : br(q.answer),
    sols: q.solution ? [{ title: '풀이', body: br(q.solution) }] : [], note: '', difficulty: q.tier, unit: q.unit || q.area, source: '', points: 0,
  };
}

export function EnBankDialog({ have, kind, onKind, onClose, onInsert }) {
  const [pool, setPool] = useState(null), [err, setErr] = useState('');
  const [f, setF] = useState({ level: '', grade: '', area: '', unit: '', tier: '', kind: '', q: '' });
  const [page, setPage] = useState(0), [seed, setSeed] = useState(0), [showAns, setShowAns] = useState(false), [picked, setPicked] = useState({}), [rand, setRand] = useState(10);
  const fileRef = useRef(null), listRef = useRef(null);
  useEffect(() => { let on = true; const run = () => loadEnglish().then((l) => on && setPool(l)).catch((e) => on && setErr(e.message || String(e))); run(); const t = setInterval(async () => { if (await englishChanged()) run(); }, 60000); return () => { on = false; clearInterval(t); }; }, []);
  useEffect(() => { setPage(0); if (listRef.current) listRef.current.scrollTop = 0; }, [f, seed]);
  const up = (k, v) => setF((o) => Object.assign({}, o, { [k]: v }, k === 'level' ? { grade: '', unit: '' } : k === 'grade' || k === 'area' ? { unit: '' } : {}));
  const base = useMemo(() => (pool || []).filter((x) => (!f.level || x.level === f.level) && (!f.grade || String(x.grade) === f.grade) && (!f.area || x.area === f.area)), [pool, f.level, f.grade, f.area]);
  const units = useMemo(() => Array.from(new Set(base.map((x) => x.unit).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ko')), [base]);
  const rows = useMemo(() => {
    const k = f.q.trim().toLowerCase();
    const r = base.filter((x) => (!f.unit || x.unit === f.unit) && (!f.tier || String(x.tier) === f.tier) && (!f.kind || x.kind === f.kind) && (!k || (x.stem + ' ' + x.passage + ' ' + x.unit).toLowerCase().includes(k)));
    if (!seed) return r; let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    return r.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
  }, [base, f, seed]);
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE), pages = Math.ceil(rows.length / PAGE), nPicked = Object.keys(picked).length;
  const toggle = (q) => setPicked((o) => { const n = Object.assign({}, o); if (n[q.id]) delete n[q.id]; else n[q.id] = q; return n; });
  const pickRandom = () => { const n = Math.min(50, Math.max(1, Number(rand) || 10)); const add = {}; rows.filter((x) => !picked[x.id] && !(have || []).includes('en:' + x.id)).map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).forEach(([, x]) => { add[x.id] = x; }); setPicked((o) => Object.assign({}, o, add)); };
  const readFile = async (e) => {
    const fl = e.target.files[0]; e.target.value = ''; if (!fl) return;
    try { const j = JSON.parse(await fl.text()); const add = (j.questions || (Array.isArray(j) ? j : [])).map((q, i) => normQ(q, i, 'f' + Date.now() + '_')).filter(Boolean); if (!add.length) throw new Error('문제가 없어요'); setPool((o) => (o || []).concat(add)); setErr(''); }
    catch (er) { setErr('파일을 읽지 못했어요: ' + (er.message || er)); }
  };
  const lv = LEVELS.find((l) => l[0] === f.level);
  const sel = (k, label, opts) => <label className="bk-f"><span>{label}</span><select value={f[k]} onChange={(e) => up(k, e.target.value)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  return <Dialog title="문제은행" onClose={onClose} width={1000}
    buttons={<><span className="bk-cnt">{nPicked ? `${nPicked}문항 선택` : '선택한 문항 없음'}</span>{nPicked > 0 && <Btn onClick={() => setPicked({})}>선택 해제</Btn>}<span className="grow" /><Btn onClick={onClose}>취소</Btn><Btn primary disabled={!nPicked} onClick={() => onInsert(Object.values(picked).map(toEnProblem), { subject: '영어', level: f.level || 'middle', grade: Number(f.grade) || 1 })}>문제지에 넣기</Btn></>}>
    <div className="bk">
      <BankTabs kind={kind} onKind={onKind} />
      <div className="bk-filters">
        {sel('level', '학교급', [['', '전체']].concat(LEVELS.map((l) => [l[0], l[1]])))}
        {(pool || []).some((x) => x.grade > 0) && sel('grade', '학년', [['', '전체']].concat(lv ? Array.from({ length: lv[2] }, (_, i) => [String(i + 1), i + 1 + '학년']) : [1, 2, 3, 4, 5, 6].map((i) => [String(i), i + '학년'])))}
        {sel('area', '영역', [['', '전체']].concat(AREAS.map((a) => [a, a])))}
        {sel('unit', '단원', [['', '전체']].concat(units.map((u) => [u, u])))}
        {sel('tier', '난이도', [['', '전체']].concat(TIERS.slice(1).map((t, i) => [String(i + 1), t])))}
        {sel('kind', '유형', [['', '전체']].concat(Object.entries(KINDS)))}
        <label className="bk-f"><span>찾기</span><input type="search" value={f.q} placeholder="단어 · 문장" onChange={(e) => up('q', e.target.value)} /></label>
      </div>
      <div className="bk-bar">
        <span>{err ? <span className="bk-err">{err}</span> : pool ? <>PAL English 문제 <b>{rows.length.toLocaleString()}</b>개{pool.some((x) => x.sample) ? ' (예시 문제 포함)' : ''}</> : '불러오는 중…'}</span>
        <span className="grow" />
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={readFile} />
        <button type="button" className="dbtn" title="PAL English JSON 파일을 이 창에서만 임시로 불러와요" onClick={() => fileRef.current.click()}>JSON 파일 불러오기</button>
        <label className="bk-chk"><input type="checkbox" checked={showAns} onChange={(e) => setShowAns(e.target.checked)} /> 정답·풀이 보기</label>
        <button type="button" className="dbtn" onClick={() => setSeed(Math.floor(Math.random() * 2e9) + 1)}>섞기</button>
        <span className="bk-rand">무작위 <input type="number" min="1" max="50" value={rand} onChange={(e) => setRand(e.target.value)} />개 <button type="button" className="dbtn" disabled={!rows.length} onClick={pickRandom}>고르기</button></span>
      </div>
      <div className="bk-list" ref={listRef}>
        {pool && !rows.length && !err && <div className="bk-empty">조건에 맞는 문제가 없습니다.</div>}
        {err && !pool && <div className="bk-empty">{err}<br />영어 문제은행은 <b>palacademy/data/palenglish-bank.json</b> 에 넣어 주세요. (형식: docs/PALENGLISH-BANK.md) 지금은 위의 [JSON 파일 불러오기]로 임시로 쓸 수도 있어요.</div>}
        {shown.map((q, i) => { const on = !!picked[q.id], had = (have || []).includes('en:' + q.id), p = toEnProblem(q);
          return <div key={q.id} className={'bk-q' + (on ? ' on' : '')} onClick={() => toggle(q)}>
            <div className="bk-qh"><input type="checkbox" checked={on} readOnly /><b>{page * PAGE + i + 1}</b><span>{(LEVELS.find((l) => l[0] === q.level) || [])[1]}{q.grade || ''}</span><span>{q.area}{q.unit ? ' · ' + q.unit : ''}</span><span>{TIERS[q.tier]}</span><span>{KINDS[q.kind]}</span>{q.sample && <span className="bk-had">예시</span>}{had && <span className="bk-had">문제지에 있음</span>}</div>
            <div className="bk-qb"><Rich tag="div" html={p.stem} />
              {p.choices.length > 0 && <div className="bk-ch">{p.choices.map((c, k) => <span key={k}><b>{'①②③④⑤⑥⑦⑧'[k]}</b> <Rich html={c} /></span>)}</div>}
              {showAns && <div className="bk-ans"><b>정답</b> <Rich html={p.type === '객관식' ? p.answer.split(',').map((x) => '①②③④⑤⑥⑦⑧'[Number(x) - 1] || x).join(', ') : p.answer} />{p.sols[0] && <div className="bk-sol"><Rich tag="div" html={p.sols[0].body} /></div>}</div>}
            </div>
          </div>; })}
      </div>
      {pages > 1 && <div className="bk-pg"><button type="button" className="dbtn" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span>{page + 1} / {pages.toLocaleString()}</span><button type="button" className="dbtn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>다음</button></div>}
    </div>
  </Dialog>;
}
