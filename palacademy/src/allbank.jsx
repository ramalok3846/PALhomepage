// 전체 보기: PAL English 문제은행 + 내 Edu Book 책장의 문제를 한 목록에서 검색 · 선택해요. (수학 PALMath 은행은 시드로 만드는 문제라 학년을 골라야 해서 따로 "수학" 탭에서 봐요)
import { useEffect, useMemo, useState } from 'react';
import { AC } from './lib.js';
import { Btn, Dialog, Rich } from './ui.jsx';
import { BankTabs } from './bank.jsx';
import { loadEnglish, toEnProblem } from './enbank.jsx';
import { AREA_NAME, flattenItems, toEbProblem } from './edubook-core.mjs';

const PAGE = 10, SRC = { en: 'PAL English', eb: '내 Edu Book' };
const KO = '①②③④⑤⑥⑦⑧';
export function AllBankDialog({ have, kind, onKind, onClose, onInsert }) {
  const [pool, setPool] = useState(null), [msgs, setMsgs] = useState([]), [f, setF] = useState({ src: '', area: '', q: '' }), [page, setPage] = useState(0), [picked, setPicked] = useState({}), [showAns, setShowAns] = useState(false);
  useEffect(() => {
    let on = true; const out = [], notes = [];
    const u = AC().S && AC().S.user;
    Promise.all([
      loadEnglish().then((l) => l.forEach((q) => out.push({ key: 'en:' + q.id, src: 'en', area: q.area, unit: q.unit, tier: q.tier, text: q.stem + ' ' + q.passage, q, p: () => toEnProblem(q) }))).catch(() => notes.push('영어 문제은행을 불러오지 못했어요')),
      u ? AC().db().get(`paledubook/users/${u.uid}/books`).then(async (b) => {
        const books = Object.entries(b || {}).filter(([, v]) => v && !v.deleted);
        await Promise.all(books.map(([bid, bk]) => AC().db().get(`paledubook/users/${u.uid}/items/${bid}`).then((it) => flattenItems(bid, it).forEach((q) => out.push({ key: 'eb:' + q.id, src: 'eb', area: AREA_NAME[q.area] || q.area, unit: q.unit || q.title || bk.title || '', tier: q.tier, text: q.stem + ' ' + q.passage, q, book: bk.title || '', p: () => toEbProblem(q, { wordMode: 'choice', pool: [] }) })))));
      }).catch(() => notes.push('내 Edu Book 을 불러오지 못했어요')) : (notes.push('로그인하면 내 Edu Book 문제도 함께 보여요'), null),
    ]).then(() => { if (on) { setPool(out); setMsgs(notes); } });
    return () => { on = false; };
  }, []);
  useEffect(() => { setPage(0); }, [f]);
  const areas = useMemo(() => Array.from(new Set((pool || []).map((x) => x.area).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ko')), [pool]);
  const rows = useMemo(() => { const k = f.q.trim().toLowerCase(); return (pool || []).filter((x) => (!f.src || x.src === f.src) && (!f.area || x.area === f.area) && (!k || (x.text + ' ' + x.unit).toLowerCase().includes(k))); }, [pool, f]);
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE), pages = Math.ceil(rows.length / PAGE), n = Object.keys(picked).length;
  const toggle = (x) => setPicked((o) => { const c = Object.assign({}, o); if (c[x.key]) delete c[x.key]; else c[x.key] = x; return c; });
  const set = (k, v) => setF(Object.assign({}, f, { [k]: v }));
  return <Dialog title="문제은행" onClose={onClose} width={1000}
    buttons={<><span className="bk-cnt">{n ? `${n}문항 선택` : '선택한 문항 없음'}</span>{n > 0 && <Btn onClick={() => setPicked({})}>선택 해제</Btn>}<span className="grow" /><Btn onClick={onClose}>취소</Btn><Btn primary disabled={!n} onClick={() => onInsert(Object.values(picked).map((x) => x.p()), {})}>{n ? `${n}문항 넣기` : '문항 넣기'}</Btn></>}>
    <div className="bk">
      <BankTabs kind={kind} onKind={onKind} />
      <div className="bk-filters">
        <label className="bk-f"><span>출처</span><select value={f.src} onChange={(e) => set('src', e.target.value)}><option value="">전체</option>{Object.entries(SRC).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="bk-f"><span>영역</span><select value={f.area} onChange={(e) => set('area', e.target.value)}><option value="">전체</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
        <label className="bk-f"><span>찾기</span><input type="search" value={f.q} placeholder="단어 · 문장 · 단원" onChange={(e) => set('q', e.target.value)} /></label>
      </div>
      <div className="bk-bar"><span>{pool ? <>전체 문제 <b>{rows.length.toLocaleString()}</b>개{msgs.length > 0 && <span className="bk-err"> · {msgs.join(' · ')}</span>}</> : '불러오는 중…'}</span><span className="grow" /><label className="bk-chk"><input type="checkbox" checked={showAns} onChange={(e) => setShowAns(e.target.checked)} /> 정답·풀이 보기</label></div>
      <div className="bk-list">
        {pool && !rows.length && <div className="bk-empty">조건에 맞는 문제가 없습니다.</div>}
        {shown.map((x, i) => { const on = !!picked[x.key], had = (have || []).includes(x.key), p = x.p();
          return <div key={x.key} className={'bk-q' + (on ? ' on' : '')} onClick={() => toggle(x)}>
            <div className="bk-qh"><input type="checkbox" checked={on} readOnly /><b>{page * PAGE + i + 1}</b><span>{SRC[x.src]}{x.book ? ' · ' + x.book : ''}</span><span>{x.area}{x.unit ? ' · ' + x.unit : ''}</span>{had && <span className="bk-had">이미 넣음</span>}</div>
            <div className="bk-qb"><Rich tag="div" html={p.stem} />{p.choices.length > 0 && <div className="bk-ch">{p.choices.map((c, k) => <span key={k}><b>{KO[k]}</b> <Rich html={c} /></span>)}</div>}
              {showAns && <div className="bk-ans"><b>정답</b> <Rich html={p.type === '객관식' && /^[\d,]+$/.test(p.answer) ? p.answer.split(',').map((a) => KO[Number(a) - 1] || a).join(', ') : p.answer} />{p.sols[0] && <div className="bk-sol"><Rich tag="div" html={p.sols[0].body} /></div>}</div>}
            </div>
          </div>; })}
      </div>
      {pages > 1 && <div className="bk-pg"><button type="button" className="dbtn" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span>{page + 1} / {pages.toLocaleString()}</span><button type="button" className="dbtn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>다음</button></div>}
    </div>
  </Dialog>;
}
