// 편집기 화면 틀: 제목 표시줄 · 리본 메뉴 · 상태 표시줄 · 대화상자 · 아이콘 · 서식 있는 글 칸
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fromDom, toDom, renderEq } from './lib.js';

/* ---------- 아이콘 (24×24 선 그림) ---------- */
const P = {
  bank: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5',
  back: 'M15 5l-7 7 7 7',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2',
  redo: 'M15 7l5 5-5 5M20 12H10a5 5 0 000 10h2',
  alignL: 'M4 6h16M4 10h10M4 14h16M4 18h10', alignC: 'M4 6h16M7 10h10M4 14h16M7 18h10', alignR: 'M4 6h16M10 10h10M4 14h16M10 18h10',
  vTop: 'M4 4h16M12 8v12M8 12l4-4 4 4', vMid: 'M4 12h16M12 4v5M12 15v5M9 7l3 2 3-2M9 17l3-2 3 2', vBot: 'M4 20h16M12 4v12M8 12l4 4 4-4',
  wrap: 'M4 6h16M4 12h13a3 3 0 010 6h-4M15 16l-2 2 2 2M4 18h6',
  merge: 'M3 5h18v14H3zM8 12h8M6 10l-2 2 2 2M18 10l2 2-2 2',
  border: 'M4 4h16v16H4zM4 12h16M12 4v16',
  fill: 'M6 13l6-8 6 8-6 5zM19 16c0 1.5 1 2.5 1 3.5a1 1 0 01-2 0c0-1 1-2 1-3.5',
  rowIns: 'M3 8h18M3 16h18M12 10v4M10 12h4', colIns: 'M8 3v18M16 3v18M10 12h4M12 10v4', rowDel: 'M3 8h18M3 16h18M10 12h4', colDel: 'M8 3v18M16 3v18M10 12h4',
  sortA: 'M6 4v16M3 17l3 3 3-3M13 6h7M13 11h5M13 16h3', sortD: 'M6 4v16M3 17l3 3 3-3M13 6h3M13 11h5M13 16h7',
  sum: 'M18 5H6l6 7-6 7h12',
  table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9a1.5 1.5 0 100-.1',
  text: 'M4 4h16v16H4zM8 8h8M12 8v9',
  rect: 'M4 6h16v12H4z', ellipse: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z', line: 'M4 20L20 4',
  slide: 'M3 5h18v12H3zM8 21h8M12 17v4', slideNew: 'M3 5h14v10H3zM19 9v8H7M20 19h-4M18 17v4',
  copy: 'M8 8h12v12H8zM4 16V4h12', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  play: 'M7 5v14l11-7z', video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', presenter: 'M3 4h18v11H3zM8 20h8M12 15v5M6 8h7M6 11h4', download: 'M12 4v11M7 10l5 5 5-5M5 20h14', print: 'M7 9V4h10v5M7 17H4v-8h16v8h-3M7 14h10v6H7z',
  word: 'M4 4h12l4 4v12H4zM7 11l1.5 6 2-5 2 5 1.5-6', excel: 'M4 4h12l4 4v12H4zM8 11l5 6M13 11l-5 6', ppt: 'M4 4h12l4 4v12H4zM9 18v-7h3a2 2 0 010 4H9',
  eq: 'M6 5h12M6 5l6 7-6 7h12M15 15l4 4M19 15l-4 4', omega: 'M5 19h4v-3a6 6 0 116 0v3h4',
  plus: 'M12 5v14M5 12h14', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  cols1: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h8', cols2: 'M3 4h18v16H3zM12 4v16M6 8h3M6 12h3M15 8h3M15 12h3',
  page: 'M6 3h9l4 4v14H6zM15 3v4h4', open: 'M3 7h6l2 2h10v10H3z', auto: 'M4 18l10-10M14 8l2-2 2 2-2 2M6 4v4M4 6h4M17 14v4M15 16h4',
  clear: 'M5 19h14M8 15l9-9-3-3-9 9 3 3h5', box: 'M4 6h16v12H4zM8 10h8M8 14h5', heading: 'M5 5v14M13 5v14M5 12h8M17 9l2-2v12',
  pct: 'M6 18L18 6M7.5 9a1.5 1.5 0 100-.1M16.5 18a1.5 1.5 0 100-.1', comma: 'M6 14h2v3l-2 2M12 6v12M16 6v12',
  notes: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5', fullscreen: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', theme: 'M12 3a9 9 0 100 18c1 0 2-1 1-2.5S13 16 15 16h3a3 3 0 003-3 9 9 0 00-9-10zM7.5 12a1 1 0 100-.1M10 8a1 1 0 100-.1M14.5 8a1 1 0 100-.1',
  bullet: 'M9 6h11M9 12h11M9 18h11M4.5 6a1 1 0 100-.1M4.5 12a1 1 0 100-.1M4.5 18a1 1 0 100-.1',
  front: 'M8 8h12v12H8zM4 4h12v4', backward: 'M4 4h12v12H4zM20 8v12H8',
  find: 'M10 4a6 6 0 110 12 6 6 0 010-12zM15 15l5 5', sheet: 'M3 4h18v16H3zM3 9h18M3 14h18M8 4v16',
};
export function Icon({ n, size = 18, color }) {
  const d = P[n] || P.page;
  return <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || 'currentColor'} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

/* ---------- 리본 ---------- */
export function Big({ icon, label, onClick, active, disabled, title, children }) {
  return <button type="button" className={'rb-big' + (active ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={onClick} disabled={disabled} title={title || label}>{children || <Icon n={icon} size={26} />}<span>{label}</span></button>;
}
export function Small({ icon, label, onClick, active, disabled, title, text, wide }) {
  return <button type="button" className={'rb-sm' + (active ? ' on' : '') + (wide ? ' wide' : '')} onMouseDown={(e) => e.preventDefault()} onClick={onClick} disabled={disabled} title={title || label}>{text ? <b className="tglyph">{text}</b> : icon ? <Icon n={icon} size={16} /> : null}{label && <span>{label}</span>}</button>;
}
export const Stack = ({ children }) => <div className="rb-stack">{children}</div>;
export const Row = ({ children }) => <div className="rb-row">{children}</div>;
export const Group = ({ label, children }) => <div className="rb-group"><div className="rb-items">{children}</div><div className="rb-label">{label}</div></div>;

/** 펼침 메뉴: 버튼을 누르면 아래에 panel */
export function Drop({ button, children, align, keep }) {
  const [open, setOpen] = useState(false); const ref = useRef(null); const [pos, setPos] = useState(null);
  useEffect(() => { if (!open) return; const h = (e) => { if (ref.current && !ref.current.contains(e.target) && !(e.target.closest && e.target.closest('.drop-panel'))) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [open]);
  useLayoutEffect(() => { if (open && ref.current) { const r = ref.current.getBoundingClientRect(); setPos({ left: align === 'right' ? undefined : r.left, right: align === 'right' ? window.innerWidth - r.right : undefined, top: r.bottom + 2 }); } }, [open]);
  return <span className="drop" ref={ref}>
    <span onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}>{button}</span>
    {open && pos && createPortal(<div className="drop-panel" style={pos} onMouseDown={(e) => e.preventDefault()} onClick={keep ? undefined : () => setOpen(false)}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>, document.body)}
  </span>;
}
export const MenuItem = ({ icon, label, onClick, hint, active }) => <button type="button" className={'mi' + (active ? ' on' : '')} onClick={onClick}>{icon ? <Icon n={icon} size={16} /> : <i className="ic-gap" />}<span>{label}</span>{hint && <small>{hint}</small>}</button>;

export const PALETTE = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47',
  'F2F2F2', '7F7F7F', 'D0CECE', 'D6DCE4', 'D9E1F2', 'FCE4D6', 'EDEDED', 'FFF2CC', 'DDEBF7', 'E2EFDA',
  'D9D9D9', '595959', 'AEAAAA', 'ACB9CA', 'B4C6E7', 'F8CBAD', 'DBDBDB', 'FFE699', 'BDD7EE', 'C6E0B4',
  'BFBFBF', '404040', '757171', '8497B0', '8EA9DB', 'F4B084', 'C9C9C9', 'FFD966', '9BC2E6', 'A9D08E',
  'C00000', 'FF0000', 'FFC000', 'FFFF00', '92D050', '00B050', '00B0F0', '0070C0', '002060', '7030A0'];
export function ColorBtn({ icon, label, value, onPick, none }) {
  return <Drop button={<button type="button" className="rb-sm color" title={label}><Icon n={icon} size={16} /><i className="swatch-bar" style={{ background: value ? '#' + value : 'transparent' }} /><span className="caret">▾</span></button>}>
    <div className="palette">
      <div className="pal-grid">{PALETTE.map((c) => <button key={c} type="button" style={{ background: '#' + c }} title={'#' + c} onClick={() => onPick(c)} />)}</div>
      {none && <button type="button" className="mi" onClick={() => onPick(null)}><i className="ic-gap" /><span>{none}</span></button>}
    </div>
  </Drop>;
}

/* ---------- 창 틀 ---------- */
export function Frame({ app, appName, title, onTitle, saveState, onBack, tabs, tab, onTab, ribbon, quick, status, children, sideRight, titleRight }) {
  return <div className={'ofc ofc-' + app}>
    <div className="ofc-title">
      <button type="button" className="tb-back" onClick={onBack} title="목록으로"><Icon n="back" size={16} /><span>목록</span></button>
      <div className="tb-quick">{quick}</div>
      <div className="tb-center"><input className="tb-name" value={title} onChange={(e) => onTitle(e.target.value)} aria-label="파일 이름" spellCheck={false} /><span className="tb-app">- {appName}</span></div>
      <div className="tb-state">{saveState}</div>{titleRight}
    </div>
    <div className="ofc-tabs" role="tablist">{tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={(tab === t.id ? 'on' : '') + (t.ctx ? ' ctx' : '')} onClick={() => onTab(t.id)}>{t.label}</button>)}</div>
    <div className="ofc-ribbon">{ribbon}</div>
    <div className="ofc-body">{children}{sideRight}</div>
    <div className="ofc-status">{status}</div>
  </div>;
}
export function Zoom({ value, onChange, min = 30, max = 200 }) {
  return <div className="zoom"><button type="button" onClick={() => onChange(Math.max(min, value - 10))} aria-label="축소">−</button><input type="range" min={min} max={max} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="확대/축소" /><button type="button" onClick={() => onChange(Math.min(max, value + 10))} aria-label="확대">+</button><span>{value}%</span></div>;
}

/* ---------- 대화상자 ---------- */
export function Dialog({ title, onClose, children, buttons, width }) {
  useEffect(() => { const h = (e) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, [onClose]);
  return createPortal(<div className="dlg-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dlg" style={{ width: width || 460 }} role="dialog" aria-label={title}>
      <div className="dlg-head"><b>{title}</b><button type="button" onClick={onClose} aria-label="닫기">✕</button></div>
      <div className="dlg-body">{children}</div>
      {buttons && <div className="dlg-foot">{buttons}</div>}
    </div>
  </div>, document.body);
}
export const Field = ({ label, children, hint }) => <label className="fd"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export function Btn({ children, primary, onClick, disabled, busy }) {
  return <button type="button" className={'dbtn' + (primary ? ' pri' : '')} onClick={onClick} disabled={disabled || busy}>{busy ? '처리 중…' : children}</button>;
}

/** 수식 편집 대화상자 */
const EQ_KEYS = [['분수', '\\frac{a}{b}'], ['제곱근', '\\sqrt{x}'], ['거듭제곱', 'x^{2}'], ['아래첨자', 'a_{n}'], ['곱하기', '\\times'], ['나누기', '\\div'], ['±', '\\pm'], ['≤', '\\le'], ['≥', '\\ge'], ['≠', '\\ne'], ['π', '\\pi'], ['°', '^{\\circ}'], ['∠', '\\angle'], ['△', '\\triangle'], ['합동', '\\equiv'], ['∞', '\\infty'], ['시그마', '\\sum_{k=1}^{n}'], ['극한', '\\lim_{x\\to a}'], ['적분', '\\int_{a}^{b}'], ['벡터', '\\vec{a}'], ['선분', '\\overline{AB}'], ['∴', '\\therefore']];
export function EqDialog({ initial, onOk, onClose }) {
  const [t, setT] = useState(initial || ''); const pv = useRef(null); const ta = useRef(null);
  useEffect(() => { if (pv.current) renderEq(pv.current, t || '\\;', true); }, [t]);
  const ins = (s) => { const el = ta.current; const a = el.selectionStart, b = el.selectionEnd; const v = t.slice(0, a) + s + t.slice(b); setT(v); setTimeout(() => { el.focus(); el.selectionStart = el.selectionEnd = a + s.length; }, 0); };
  return <Dialog title="수식" onClose={onClose} width={560} buttons={<><Btn onClick={onClose}>취소</Btn><Btn primary onClick={() => { if (t.trim()) onOk(t.trim()); onClose(); }}>확인</Btn></>}>
    <div className="eq-keys">{EQ_KEYS.map(([l, s]) => <button key={l} type="button" onClick={() => ins(s)}>{l}</button>)}</div>
    <textarea ref={ta} className="eq-src" rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder="예: \frac{1}{2}x^{2}+3" autoFocus spellCheck={false} />
    <div className="eq-pv" ref={pv} />
    <small className="muted">LaTeX 문법으로 입력합니다.</small>
  </Dialog>;
}
export const SYMBOLS = ['①', '②', '③', '④', '⑤', '㉠', '㉡', '㉢', '㉣', '(가)', '(나)', '(다)', '√', 'π', '×', '÷', '±', '≤', '≥', '≠', '≒', '∞', '∠', '△', '□', '○', '°', '∴', '∵', '⊥', '∥', '≡', '∈', '⊂', '∪', '∩', '∅', '→', '⇒', '⇔', 'α', 'β', 'θ', '·', '…', '※', '★', '☆', '■', '□'];

/* ---------- 서식 있는 글 칸 (contentEditable) ---------- */
export function Editable({ value, onChange, className, placeholder, single, color, onFocus, onBlur, onKeyDown, readOnly, tag }) {
  const ref = useRef(null), last = useRef(null);
  useLayoutEffect(() => { if (ref.current && value !== last.current) { toDom(ref.current, value || '', { color }); last.current = value; } }, [value]);
  const T = tag || 'div';
  return <T ref={ref} className={'ed ' + (className || '')} contentEditable={!readOnly} suppressContentEditableWarning data-ph={placeholder || ''} spellCheck={false}
    onInput={() => { const v = fromDom(ref.current, { color }); last.current = v; onChange && onChange(v); }}
    onFocus={onFocus} onBlur={onBlur}
    onKeyDown={(e) => { if (single && e.key === 'Enter') { e.preventDefault(); return; } if ((e.ctrlKey || e.metaKey) && ['b', 'i', 'u'].includes(e.key.toLowerCase())) { e.preventDefault(); document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[e.key.toLowerCase()]); ref.current.dispatchEvent(new Event('input', { bubbles: true })); return; } onKeyDown && onKeyDown(e); }}
    onPaste={(e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, single ? t.replace(/\s*\n\s*/g, ' ') : t); }}
    onDoubleClick={(e) => { const eq = e.target.closest && e.target.closest('.eq'); if (eq) window.dispatchEvent(new CustomEvent('ac-eq-edit', { detail: eq })); }} />;
}
/** 읽기 전용 서식 있는 글 (수식 그림) */
export function Rich({ html, className, tag }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) toDom(ref.current, html || ''); }, [html]);
  const T = tag || 'span';
  return <T ref={ref} className={className} />;
}

export function toast(m, k) { window.AC && window.AC.toast(m, k); }
