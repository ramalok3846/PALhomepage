// 표 개체 도구: 저장한 표 문서(엑셀)에서 범위 골라 넣기 · 붙여 넣은 TSV → 표 · 표 칸 고치기
import { useEffect, useMemo, useState } from 'react';
import { AC } from './lib.js';
import { Btn, Dialog, Field, toast } from './ui.jsx';
import { cellName, parseRange, sheetTable, usedRange } from './sheet.jsx';

const rangeText = (g) => (g ? `${cellName(g.r0, g.c0)}:${cellName(g.r1, g.c1)}` : '');

/** 엑셀처럼 복사한 글(탭 · 줄바꿈) → 표 데이터. 표 모양이 아니면 null */
export function tsvTable(t) {
  const lines = String(t || '').replace(/\r/g, '').replace(/\n+$/, '').split('\n');
  if (lines.length < 2 && !/\t/.test(lines[0] || '')) return null;
  if (!lines.some((l) => l.includes('\t'))) return null;
  const rows = lines.slice(0, 60).map((l) => l.split('\t').slice(0, 20));
  const n = Math.max(...rows.map((r) => r.length)); if (n < 2 && rows.length < 2) return null;
  return { rows: rows.map((r) => Array.from({ length: n }, (_, i) => ({ v: (r[i] || '').trim(), align: 'center' }))), merges: [], cw: Array(n).fill(1), rh: rows.map(() => 1) };
}
export const blankTable = (r, c) => ({ rows: Array.from({ length: r }, () => Array.from({ length: c }, () => ({ v: '', align: 'center' }))), merges: [], cw: Array(c).fill(1), rh: Array(r).fill(1) });

/** 표 개체 크기: 원래 열너비 비율을 살려 maxW×maxH 안에 */
export function tableBox(tb, maxW, maxH) {
  const w0 = tb.cw.reduce((a, b) => a + b, 0) || 1, h0 = tb.rh.reduce((a, b) => a + b, 0) || 1;
  if (w0 < 50) { const w = Math.min(maxW, 120 * tb.cw.length), h = Math.min(maxH, 40 * tb.rh.length); return { w, h }; }
  const k = Math.min(maxW / w0, maxH / h0, 1.6); return { w: Math.round(w0 * k), h: Math.round(h0 * k), k };
}

/** 표 문서에서 고르기 */
export function SheetPick({ onClose, onPick }) {
  const [books, setBooks] = useState(null); const [bid, setBid] = useState(''); const [book, setBook] = useState(null);
  const [si, setSi] = useState(0); const [rg, setRg] = useState(''); const [head, setHead] = useState(true);
  useEffect(() => { AC().db().get(AC().P('books')).then((v) => { const l = AC().list(v).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); setBooks(l); if (l[0]) setBid(l[0].id); }).catch((e) => { setBooks([]); toast(e.message, 'err'); }); }, []);
  useEffect(() => { if (!bid) return; setBook(null); AC().db().get(AC().P('books/' + bid)).then((raw) => { let b = null; try { b = JSON.parse(raw.json); } catch (e) { /* 무시 */ } setBook(b); setSi(b ? Math.min(b.active || 0, b.sheets.length - 1) : 0); }).catch(() => setBook(null)); }, [bid]);
  const sh = book && book.sheets[si];
  useEffect(() => { if (sh) setRg(rangeText(usedRange(sh))); }, [sh]);
  const tb = useMemo(() => { if (!sh) return null; const g = parseRange(rg); return g ? sheetTable(sh, g) : null; }, [sh, rg]);
  const ok = () => { if (!tb || !tb.rows.length) return toast('넣을 범위를 확인하세요. 예: A1:F10', 'err'); onPick(tb, { head, name: (books.find((x) => x.id === bid) || {}).title || '' }); onClose(); };
  return <Dialog title="엑셀 표 가져오기" onClose={onClose} width={720} buttons={<><Btn onClick={onClose}>취소</Btn><Btn primary onClick={ok} disabled={!tb}>넣기</Btn></>}>
    {books && !books.length ? <p className="dlg-note">저장한 표 문서가 없습니다. [시간표 · 표]에서 먼저 만들어 주세요.</p> : <>
      <div className="fd-row">
        <Field label="표 문서"><select value={bid} onChange={(e) => setBid(e.target.value)}>{(books || []).map((b) => <option key={b.id} value={b.id}>{b.title || '제목 없음'}</option>)}</select></Field>
        <Field label="시트"><select value={si} onChange={(e) => setSi(Number(e.target.value))} disabled={!book}>{(book ? book.sheets : []).map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select></Field>
        <Field label="범위"><input value={rg} onChange={(e) => setRg(e.target.value.toUpperCase())} placeholder="A1:F10" /></Field>
      </div>
      <label className="rb-chk"><input type="checkbox" checked={head} onChange={(e) => setHead(e.target.checked)} /> 첫 줄을 제목 줄로 (색 · 굵게)</label>
      <div className="tp-prev">{!book ? <p className="faint">불러오는 중…</p> : !tb ? <p className="faint">범위를 A1:F10 처럼 적어 주세요.</p> : <MiniTable tb={tb} head={head} />}</div>
      {tb && <p className="dlg-note">{tb.rows.length}행 × {tb.rows[0].length}열 · 넣은 뒤 모서리를 끌어 크기를 바꿀 수 있습니다. (최대 60행 × 20열)</p>}
    </>}
  </Dialog>;
}
function MiniTable({ tb, head }) {
  const covered = new Set(); tb.merges.forEach((m) => { for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(r + ',' + c); });
  return <table className="tp-tbl"><tbody>{tb.rows.slice(0, 30).map((row, r) => <tr key={r}>{row.map((x, c) => {
    if (covered.has(r + ',' + c)) return null; const m = tb.merges.find((q) => q.r === r && q.c === c);
    return <td key={c} rowSpan={m ? m.rs : 1} colSpan={m ? m.cs : 1} style={{ background: x.fill ? '#' + x.fill : head && r === 0 ? '#E8EEF8' : undefined, fontWeight: x.b || (head && r === 0) ? 700 : 400, textAlign: x.align, color: x.color ? '#' + x.color : undefined }}>{x.v}</td>;
  })}</tr>)}</tbody></table>;
}

/** 표 칸 고치기 (두 번 눌렀을 때) */
export function TableEdit({ el, onClose, onOk }) {
  const [rows, setRows] = useState(() => el.tb.rows.map((r) => r.map((x) => Object.assign({}, x))));
  const [st, setSt] = useState(() => Object.assign({}, el.st));
  const n = rows[0] ? rows[0].length : 0;
  const set = (r, c, v) => setRows((a) => a.map((row, i) => (i !== r ? row : row.map((x, j) => (j === c ? Object.assign({}, x, { v }) : x)))));
  const addRow = () => setRows((a) => a.concat([Array.from({ length: n }, () => ({ v: '', align: 'center' }))]));
  const addCol = () => setRows((a) => a.map((r) => r.concat({ v: '', align: 'center' })));
  const delRow = () => rows.length > 1 && setRows((a) => a.slice(0, -1));
  const delCol = () => n > 1 && setRows((a) => a.map((r) => r.slice(0, -1)));
  const ok = () => {
    const tb = Object.assign({}, el.tb, { rows });
    const cw = (tb.cw || []).slice(0, n); while (cw.length < n) cw.push(cw.length ? cw.reduce((a, b) => a + b, 0) / cw.length : 1);
    const rh = (tb.rh || []).slice(0, rows.length); while (rh.length < rows.length) rh.push(rh.length ? rh[rh.length - 1] : 1);
    tb.cw = cw; tb.rh = rh; tb.merges = (tb.merges || []).filter((m) => m.r + m.rs <= rows.length && m.c + m.cs <= n);
    onOk(tb, st); onClose();
  };
  return <Dialog title="표 고치기" onClose={onClose} width={760} buttons={<><span className="grow" /><Btn onClick={onClose}>취소</Btn><Btn primary onClick={ok}>확인</Btn></>}>
    <div className="te-bar">
      <button type="button" className="dbtn" onClick={addRow}>+ 행</button><button type="button" className="dbtn" onClick={delRow}>− 행</button>
      <button type="button" className="dbtn" onClick={addCol}>+ 열</button><button type="button" className="dbtn" onClick={delCol}>− 열</button>
      <label className="rb-chk"><input type="checkbox" checked={!!st.head} onChange={(e) => setSt(Object.assign({}, st, { head: e.target.checked ? st.head0 || '2F5597' : '', headB: e.target.checked }))} /> 제목 줄 색</label>
      {st.head ? <input type="color" value={'#' + st.head} onChange={(e) => setSt(Object.assign({}, st, { head: e.target.value.slice(1).toUpperCase(), head0: e.target.value.slice(1).toUpperCase() }))} title="제목 줄 색" /> : null}
      <label className="rb-chk">선 <input type="color" value={'#' + (st.line || '333333')} onChange={(e) => setSt(Object.assign({}, st, { line: e.target.value.slice(1).toUpperCase() }))} /></label>
      <label className="rb-chk">글자 <select value={st.sz || 14} onChange={(e) => setSt(Object.assign({}, st, { sz: Number(e.target.value) }))}>{[10, 12, 14, 16, 18, 20, 24, 28, 32].map((x) => <option key={x}>{x}</option>)}</select></label>
    </div>
    <div className="te-wrap"><table className="te-grid"><tbody>{rows.map((row, r) => <tr key={r}>{row.map((x, c) => <td key={c}><input value={x.v} onChange={(e) => set(r, c, e.target.value)} style={{ fontWeight: x.b || (st.headB && r === 0) ? 700 : 400 }} /></td>)}</tr>)}</tbody></table></div>
    <p className="dlg-note">합친 칸은 왼쪽 위 칸에만 글을 넣으면 됩니다.</p>
  </Dialog>;
}
