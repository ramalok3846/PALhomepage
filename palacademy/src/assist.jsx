// 편집기 오른쪽 AI 도우미 창: 채팅으로 부탁하면 AI 가 보낸 명령(ops)을 편집기가 바로 실행해요.
import { useEffect, useRef, useState } from 'react';
import { AC, fileForAi } from './lib.js';
import { Icon } from './ui.jsx';

const LS = 'palacademy:aip';
export const aiPanelDefault = () => { try { const v = localStorage.getItem(LS); if (v !== null) return v === '1'; } catch (e) {} return window.innerWidth >= 1280; };
export const rememberAiPanel = (on) => { try { localStorage.setItem(LS, on ? '1' : '0'); } catch (e) {} };

export function academyInfo(withClasses) {
  const a = AC(), ac = (a.S && a.S.academy) || {};
  const o = { name: ac.name || '', intro: ac.intro || '', subjects: a.subjects ? a.subjects() : [], grades: a.grades ? a.grades() : [] };
  if (withClasses) o.classes = a.classList().map((c) => ({ name: c.name, subject: c.subject || '', level: c.level || '', teacher: c.teacher || '', room: c.room || '', sched: (c.sched || []).map((x) => ({ d: Number(x.d), s: x.s, e: x.e })) }));
  return o;
}

/**
 * app: 'doc' | 'sheet' | 'slides'
 * getContext(): 지금 문서 요약(JSON) · apply(ops): 바꾼 개수 · undo(): 실행 취소
 */
export function AiPanel({ app, open, onClose, getContext, apply, undo, hints, placeholder }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = useRef(null), inp = useRef(null), fileIn = useRef(null);
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [msgs, busy]);
  useEffect(() => { if (open && inp.current) inp.current.focus(); }, [open]);

  const send = async (q) => {
    q = String(q == null ? text : q).trim();
    if ((!q && !file) || busy) return;
    const f = file; setText(''); setFile(null);
    const history = msgs.filter((m) => m.role !== 'err').slice(-8).map((m) => ({ role: m.role === 'ai' ? 'ai' : 'user', text: m.text }));
    setMsgs((m) => m.concat([{ role: 'me', text: q, file: f ? f.name : '' }]));
    setBusy(true);
    try {
      const extra = f ? await fileForAi(f) : {};
      const body = { app, instruction: (q || '첨부한 파일을 참고해 주세요.') + (extra.text ? '\n[첨부한 글]\n' + extra.text.slice(0, 40000) : ''), history, context: getContext(), academy: academyInfo(app === 'sheet') };
      if (extra.file) body.file = extra.file;
      const r = await AC().ai('assist', body);
      let n = 0;
      let note = '';
      if (Array.isArray(r.ops) && r.ops.length) { const res = await apply(r.ops); if (res && typeof res === 'object') { n = res.n || 0; note = res.note || ''; } else n = res || 0; }
      setMsgs((m) => m.concat([{ role: 'ai', text: (r.reply || (n ? '반영했습니다.' : '바꿀 내용이 없습니다.')) + (note ? '\n' + note : ''), n }]));
    } catch (e) {
      setMsgs((m) => m.concat([{ role: 'err', text: e.message || String(e) }]));
    } finally { setBusy(false); }
  };
  const lastAi = msgs.map((m) => m.role).lastIndexOf('ai');
  const stop = (e) => e.stopPropagation();

  return <aside className="aip" hidden={!open} aria-label="AI 도우미" onKeyDown={stop} onCopy={stop} onCut={stop} onPaste={stop} onMouseDown={stop}>
    <div className="aip-head"><b>AI 도우미</b><span className="grow" />{msgs.length > 0 && <button type="button" className="aip-x" title="대화 지우기" onClick={() => setMsgs([])}>지우기</button>}<button type="button" className="aip-x" onClick={onClose} aria-label="닫기">✕</button></div>
    <div className="aip-list" ref={list}>
      {!msgs.length && <div className="aip-empty">
        <p>지금 문서를 보고 바로 고쳐 드립니다.</p>
        {(hints || []).map((h) => <button key={h} type="button" className="aip-hint" onClick={() => send(h)}>{h}</button>)}
      </div>}
      {msgs.map((m, i) => <div key={i} className={'aip-msg ' + m.role}>
        {m.file && <small className="aip-att">첨부 · {m.file}</small>}
        {m.text && <div className="aip-txt">{m.text}</div>}
        {m.role === 'ai' && m.n > 0 && <div className="aip-meta">{m.undone ? '취소함' : `변경 ${m.n}건`}{i === lastAi && !m.undone && <button type="button" onClick={() => { undo(); setMsgs((all) => all.map((x, k) => (k === i ? Object.assign({}, x, { undone: true }) : x))); }}>실행 취소</button>}</div>}
      </div>)}
      {busy && <div className="aip-msg ai"><span className="aip-dots"><i /><i /><i /></span></div>}
    </div>
    <div className="aip-input">
      {file && <div className="aip-file"><span>{file.name}</span><button type="button" onClick={() => setFile(null)} aria-label="첨부 빼기">✕</button></div>}
      <textarea ref={inp} rows={3} value={text} placeholder={placeholder || '무엇을 할까요?'} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); } }} />
      <div className="aip-row">
        <button type="button" className="aip-btn" title="사진 · PDF · 엑셀 · 글 파일" onClick={() => fileIn.current && fileIn.current.click()}>파일 첨부</button>
        <input ref={fileIn} type="file" hidden accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.csv,.txt" onChange={(e) => { setFile(e.target.files[0] || null); e.target.value = ''; }} />
        <span className="grow" />
        <button type="button" className="aip-send" disabled={busy || (!text.trim() && !file)} onClick={() => send()}>보내기</button>
      </div>
    </div>
  </aside>;
}

/** 제목줄 오른쪽 'AI 도우미' 단추 */
export function AiToggle({ on, onClick }) {
  return <button type="button" className={'tb-ai' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on} title="AI 도우미 (Ctrl+J)"><Icon n="spark" size={14} /><span>AI 도우미</span></button>;
}
