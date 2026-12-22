// PAL Edu Book 연결: 내 책장(paledubook/users/{uid})에 정리해 둔 문제 · 지문 문제를 골라 문제지에 넣어요. (읽기만 해요 — 본인 계정만 읽을 수 있어요)
// 항목 모양: docs/paledubook.md 의 "데이터" 표 (problem · grammar · reading · listening 의 Q = {no, stem, choices[], answer, explain})
import { useEffect, useMemo, useState } from 'react';
import { AC } from './lib.js';
import { AREA_NAME, WORD_MODES, flattenItems, joinChunks, toEbProblem } from './edubook-core.mjs';
import { Btn, Dialog, Rich } from './ui.jsx';
import { BankTabs, Fig } from './bank.jsx';

const PAGE = 10;
/** 책장의 문제 그림(blobs/f_…) → 문제지에 넣을 작은 그림(data URL, 긴 변 900px). 한 번 읽은 그림은 기억해 둬요. */
const figCache = new Map();
function shrinkData(url) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)); const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', 0.85)); };
    img.onerror = () => no(new Error('그림을 읽지 못했어요')); img.src = url;
  });
}
function loadFig(uid, key) {
  const k = uid + '/' + key; if (!figCache.has(k)) figCache.set(k, AC().db().get(`paledubook/users/${uid}/blobs/${key}`).then((v) => { const b = joinChunks(v); if (!b) throw new Error('그림이 없어요'); return shrinkData('data:image/jpeg;base64,' + b); }).catch((e) => { figCache.delete(k); throw e; }));
  return figCache.get(k);
}
function EbFig({ uid, k }) {
  const [src, setSrc] = useState(''), [bad, setBad] = useState(false);
  useEffect(() => { let on = true; setSrc(''); setBad(false); loadFig(uid, k).then((x) => on && setSrc(x)).catch(() => on && setBad(true)); return () => { on = false; }; }, [uid, k]);
  return bad ? <div className="bk-had">그림을 불러오지 못했어요</div> : src ? <Fig src={src} /> : <div className="bk-had">그림 불러오는 중…</div>;
}
export function EduBookDialog({ have, kind, onKind, onClose, onInsert }) {
  const [books, setBooks] = useState(null), [bid, setBid] = useState(''), [pool, setPool] = useState(null), [err, setErr] = useState('');
  const [f, setF] = useState({ area: '', q: '' }), [wm, setWm] = useState('choice'), [withFig, setWithFig] = useState(true), [busy, setBusy] = useState(false), [rand, setRand] = useState(10), [page, setPage] = useState(0), [showAns, setShowAns] = useState(false), [picked, setPicked] = useState({});
  const u = AC().S && AC().S.user;
  useEffect(() => {
    let on = true;
    if (!u) { setErr('로그인이 필요해요.'); return; }
    AC().db().get(`paledubook/users/${u.uid}/books`).then((b) => {
      if (!on) return; const l = Object.entries(b || {}).filter(([, v]) => v && !v.deleted).map(([id, v]) => Object.assign({ id }, v)).sort((a, c) => (c.updatedAt || 0) - (a.updatedAt || 0));
      setBooks(l); if (l[0]) setBid(l[0].id);
    }).catch((e) => on && setErr('책장을 읽지 못했어요: ' + (e.message || e)));
    return () => { on = false; };
  }, []);
  useEffect(() => {
    if (!bid || !u) return; let on = true; setPool(null); setPage(0); setErr('');
    AC().db().get(`paledubook/users/${u.uid}/items/${bid}`).then((it) => on && setPool(flattenItems(bid, it))).catch((e) => on && setErr('책을 읽지 못했어요: ' + (e.message || e)));
    return () => { on = false; };
  }, [bid]);
  useEffect(() => { setPage(0); }, [f]);
  const rows = useMemo(() => { const k = f.q.trim().toLowerCase(); return (pool || []).filter((x) => (!f.area || x.area === f.area) && (!k || (x.stem + ' ' + x.passage + ' ' + x.title + ' ' + x.unit).toLowerCase().includes(k))); }, [pool, f]);
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE), pages = Math.ceil(rows.length / PAGE), nPicked = Object.keys(picked).length;
  const toggle = (q) => setPicked((o) => { const n = Object.assign({}, o); if (n[q.id]) delete n[q.id]; else n[q.id] = q; return n; });
  const pickAll = () => setPicked((o) => { const n = Object.assign({}, o); rows.filter((x) => !(have || []).includes('eb:' + x.id)).forEach((x) => { n[x.id] = x; }); return n; });
  const figCount = Object.values(picked).filter((x) => x.figKey).length;
  const insert = async () => {
    if (busy) return; setBusy(true); let lost = 0;
    const list = [];
    for (const x of Object.values(picked)) { const p = toEbProblem(x, { wordMode: wm, pool }); if (withFig && x.figKey && u) { try { p.fig = await loadFig(u.uid, x.figKey); } catch (e) { lost++; } } list.push(p); }
    setBusy(false);
    if (lost && !window.confirm(`그림 ${lost}개를 가져오지 못했어요. 그림 없이 문항만 넣을까요?`)) return;
    onInsert(list, {});
  };
  const pickRandom = () => { const n = Math.min(100, Math.max(1, Number(rand) || 10)); const add = {}; rows.filter((x) => !picked[x.id] && !(have || []).includes('eb:' + x.id)).map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).forEach(([, x]) => { add[x.id] = x; }); setPicked((o) => Object.assign({}, o, add)); };
  return <Dialog title="문제은행" onClose={onClose} width={1000}
    buttons={<><span className="bk-cnt">{nPicked ? `${nPicked}문항 선택` : '선택한 문항 없음'}</span>{nPicked > 0 && <Btn onClick={() => setPicked({})}>선택 해제</Btn>}<span className="grow" /><Btn onClick={onClose}>취소</Btn><Btn primary disabled={!nPicked || busy} onClick={insert}>{busy ? '그림 가져오는 중…' : nPicked ? `${nPicked}문항 넣기` : '문항 넣기'}</Btn></>}>
    <div className="bk">
      <BankTabs kind={kind} onKind={onKind} />
      <div className="bk-filters">
        <label className="bk-f"><span>책</span><select value={bid} onChange={(e) => { setBid(e.target.value); setPicked({}); }}>{(books || []).length ? books.map((b) => <option key={b.id} value={b.id}>{b.title || '(제목 없음)'}</option>) : <option value="">책이 없어요</option>}</select></label>
        <label className="bk-f"><span>영역</span><select value={f.area} onChange={(e) => setF(Object.assign({}, f, { area: e.target.value }))}><option value="">전체</option>{Object.entries(AREA_NAME).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        {(pool || []).some((x) => x.area === 'word') && <label className="bk-f"><span>단어 시험 방식</span><select value={wm} onChange={(e) => setWm(e.target.value)}>{Object.entries(WORD_MODES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
        <label className="bk-f"><span>찾기</span><input type="search" value={f.q} placeholder="문장 · 단원" onChange={(e) => setF(Object.assign({}, f, { q: e.target.value }))} /></label>
      </div>
      <div className="bk-bar">
        <span>{err ? <span className="bk-err">{err}</span> : books && !books.length ? '내 Edu Book 책장이 비어 있어요.' : pool ? <>내 책의 문항 <b>{rows.length.toLocaleString()}</b>개</> : '불러오는 중…'}</span>
        <span className="grow" />
        <label className="bk-chk"><input type="checkbox" checked={withFig} onChange={(e) => setWithFig(e.target.checked)} /> 그림도 가져오기{figCount ? ` (${figCount})` : ''}</label>
        <label className="bk-chk"><input type="checkbox" checked={showAns} onChange={(e) => setShowAns(e.target.checked)} /> 정답·풀이 보기</label>
        <button type="button" className="dbtn" disabled={!rows.length} onClick={pickAll}>보이는 문항 모두 고르기</button>
        <span className="bk-rand">무작위 <input type="number" min="1" max="100" value={rand} onChange={(e) => setRand(e.target.value)} />개 <button type="button" className="dbtn" disabled={!rows.length} onClick={pickRandom}>고르기</button></span>
      </div>
      <div className="bk-list">
        {pool && !rows.length && !err && <div className="bk-empty">가져올 문제가 없어요. Edu Book 에서 문제 · 문법 · 리딩 · 리스닝으로 정리한 책만 들어와요.</div>}
        {shown.map((q, i) => { const on = !!picked[q.id], had = (have || []).includes('eb:' + q.id), p = toEbProblem(q, { wordMode: wm, pool });
          return <div key={q.id} className={'bk-q' + (on ? ' on' : '')} onClick={() => toggle(q)}>
            <div className="bk-qh"><input type="checkbox" checked={on} readOnly /><b>{page * PAGE + i + 1}</b><span>{AREA_NAME[q.area]}</span>{(q.unit || q.title) && <span>{q.unit || q.title}</span>}{q.tier > 0 && <span>{'★'.repeat(q.tier)}</span>}{had && <span className="bk-had">이미 넣음</span>}</div>
            <div className="bk-qb"><Rich tag="div" html={p.stem} />{q.figKey && u && <EbFig uid={u.uid} k={q.figKey} />}
              {p.choices.length > 0 && <div className="bk-ch">{p.choices.map((c, k) => <span key={k}><b>{'①②③④⑤⑥⑦⑧'[k]}</b> <Rich html={c} /></span>)}</div>}
              {showAns && <div className="bk-ans"><b>정답</b> <Rich html={p.type === '객관식' && /^\d+$/.test(p.answer) ? '①②③④⑤⑥⑦⑧'[Number(p.answer) - 1] || p.answer : p.answer} />{p.sols[0] && <div className="bk-sol"><Rich tag="div" html={p.sols[0].body} /></div>}</div>}
            </div>
          </div>; })}
      </div>
      {pages > 1 && <div className="bk-pg"><button type="button" className="dbtn" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span>{page + 1} / {pages.toLocaleString()}</span><button type="button" className="dbtn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>다음</button></div>}
    </div>
  </Dialog>;
}
