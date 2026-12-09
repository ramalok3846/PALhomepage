// 편집기 공용 도구: 서식 있는 글(간단 HTML) · 수식 · 자동 저장 · 되돌리기
import { useCallback, useEffect, useRef, useState } from 'react';

export const AC = () => window.AC;
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const unesc = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
export const uid = (n = 8) => Math.random().toString(36).slice(2, 2 + n) + Date.now().toString(36).slice(-3);
export const clone = (x) => JSON.parse(JSON.stringify(x));
export const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

/* ---------- 서식 있는 글 ----------
 * 저장 형식: b · i · u · sup · sub · br 만 쓰는 HTML, 수식은 $...$ (글자는 HTML 이스케이프) */
export const plain2html = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\r?\n/g, '<br>');
export const html2plain = (h) => unesc(String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
const TAGS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', SUP: 'sup', SUB: 'sub' };
/** DOM → 저장 형식 */
export function fromDom(root, opt) {
  opt = opt || {};
  let out = '';
  const walk = (n, first) => {
    for (let k = 0; k < n.childNodes.length; k++) {
      const c = n.childNodes[k];
      if (c.nodeType === 3) { out += esc(c.nodeValue.replace(/ /g, ' ').replace(/​/g, '')); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (c.classList && c.classList.contains('eq')) { out += '$' + esc(c.getAttribute('data-tex') || '') + '$'; continue; }
      if (t === 'BR') { out += '<br>'; continue; }
      if (t === 'DIV' || t === 'P' || t === 'LI') { if (out && !/<br>$/.test(out)) out += '<br>'; walk(c); continue; }
      const tag = TAGS[t];
      let color = opt.color ? (c.getAttribute('color') || (c.style && c.style.color) || '') : '';
      if (tag) out += '<' + tag + '>';
      if (color) out += `<span style="color:${esc(toHex(color))}">`;
      if (!tag && !color && c.style && c.style.fontWeight && /bold|[6-9]00/.test(c.style.fontWeight)) { out += '<b>'; walk(c); out += '</b>'; continue; }
      walk(c);
      if (color) out += '</span>';
      if (tag) out += '</' + tag + '>';
    }
  };
  walk(root, true);
  return out.replace(/(<br>)+$/, '').replace(/<(b|i|u|sup|sub)><\/\1>/g, '');
}
export function toHex(c) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toUpperCase();
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c); if (m) return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase();
  return c;
}
/** 저장 형식 → 화면(DOM). 수식은 KaTeX 로 그린 상자(eq)로 */
export function toDom(el, html, opt) {
  opt = opt || {};
  const tpl = document.createElement('template');
  tpl.innerHTML = sanitize(html, opt);
  const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
  const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
  texts.forEach((t) => {
    const s = t.nodeValue; if (s.indexOf('$') < 0) return;
    const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g; let m, last = 0; const frag = document.createDocumentFragment();
    while ((m = re.exec(s))) { if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index))); frag.appendChild(eqNode(m[1] || m[2], !!m[1])); last = re.lastIndex; }
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(frag, t);
  });
  el.replaceChildren(tpl.content);
}
export function eqNode(tex, display) {
  const sp = document.createElement('span');
  sp.className = 'eq' + (display ? ' eq-d' : ''); sp.setAttribute('contenteditable', 'false'); sp.setAttribute('data-tex', tex);
  renderEq(sp, tex, display); return sp;
}
export function renderEq(sp, tex, display) {
  try { if (window.katex) window.katex.render(tex, sp, { throwOnError: false, displayMode: !!display }); else sp.textContent = tex; } catch (e) { sp.textContent = tex; }
}
export function sanitize(html, opt) {
  opt = opt || {};
  const tpl = document.createElement('template'); tpl.innerHTML = String(html || '');
  const clean = (n) => {
    Array.from(n.childNodes).forEach((c) => {
      if (c.nodeType === 3) return;
      if (c.nodeType !== 1) { c.remove(); return; }
      const t = c.tagName.toLowerCase();
      if (['b', 'i', 'u', 'sup', 'sub', 'br'].includes(t)) { Array.from(c.attributes).forEach((a) => c.removeAttribute(a.name)); clean(c); return; }
      if (t === 'span' && opt.color && c.style && c.style.color) { const col = toHex(c.style.color); Array.from(c.attributes).forEach((a) => c.removeAttribute(a.name)); c.style.color = col; clean(c); return; }
      clean(c); c.replaceWith(...c.childNodes);
    });
  };
  clean(tpl.content);
  return tpl.innerHTML;
}

/* ---------- 마지막 커서 위치 (수식·기호 넣기용) ---------- */
let lastRange = null, lastEditable = null;
document.addEventListener('selectionchange', () => {
  const s = document.getSelection(); if (!s || !s.rangeCount) return;
  const r = s.getRangeAt(0); const host = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
  const ed = host && host.closest && host.closest('[contenteditable="true"]');
  if (ed) { lastRange = r.cloneRange(); lastEditable = ed; }
});
export function restoreRange() {
  if (!lastEditable || !document.body.contains(lastEditable)) return null;
  lastEditable.focus(); const s = document.getSelection(); s.removeAllRanges(); if (lastRange) s.addRange(lastRange); return lastEditable;
}
export const currentEditable = () => (lastEditable && document.body.contains(lastEditable) ? lastEditable : null);
/** 커서 자리에 글 넣기 */
export function insertText(t) { if (!restoreRange()) return false; document.execCommand('insertText', false, t); return true; }
/** 커서 자리에 수식 넣기 */
export function insertEq(tex) {
  const ed = restoreRange(); if (!ed) return false;
  const id = 'eq' + uid(4);
  document.execCommand('insertHTML', false, `<span class="eq" contenteditable="false" data-tex="${esc(tex)}" id="${id}">${esc(tex)}</span>&#8203;`);
  const sp = document.getElementById(id); if (sp) { sp.removeAttribute('id'); renderEq(sp, tex); }
  ed.dispatchEvent(new Event('input', { bubbles: true })); return true;
}
export function fmt(cmd, val) { if (!restoreRange()) return false; document.execCommand(cmd, false, val); const ed = currentEditable(); if (ed) ed.dispatchEvent(new Event('input', { bubbles: true })); return true; }

/* ---------- 자동 저장 ---------- */
export function useAutosave(save, value, delay = 1200) {
  const [state, setState] = useState('저장됨');
  const t = useRef(null), first = useRef(true), latest = useRef(value), dirty = useRef(false), saveRef = useRef(save);
  saveRef.current = save; latest.current = value;
  const flush = useCallback(async () => {
    clearTimeout(t.current); if (!dirty.current) return;
    dirty.current = false; setState('저장 중…');
    try { await saveRef.current(latest.current); setState('저장됨'); } catch (e) { dirty.current = true; setState('저장 실패'); console.error(e); }
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    dirty.current = true; setState('저장 안 됨'); clearTimeout(t.current); t.current = setTimeout(flush, delay);
  }, [value]);
  useEffect(() => { const h = () => { if (dirty.current) flush(); }; window.addEventListener('beforeunload', h); window.addEventListener('hashchange', h); return () => { window.removeEventListener('beforeunload', h); window.removeEventListener('hashchange', h); h(); }; }, []);
  return [state, flush];
}

/* ---------- 되돌리기 ---------- */
export function useUndo(initial) {
  const [st, setSt] = useState({ past: [], present: initial, future: [] });
  const lastKey = useRef({ k: null, t: 0 });
  const set = useCallback((upd, key) => {
    setSt((s) => {
      const next = typeof upd === 'function' ? upd(s.present) : upd;
      if (next === s.present) return s;
      const now = Date.now(), merge = key && lastKey.current.k === key && now - lastKey.current.t < 1500;
      lastKey.current = { k: key || null, t: now };
      return { past: merge ? s.past : s.past.concat([s.present]).slice(-80), present: next, future: [] };
    });
  }, []);
  const undo = useCallback(() => setSt((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present].concat(s.future) } : s)), []);
  const redo = useCallback(() => setSt((s) => (s.future.length ? { past: s.past.concat([s.present]), present: s.future[0], future: s.future.slice(1) } : s)), []);
  const reset = useCallback((v) => setSt({ past: [], present: v, future: [] }), []);
  return { value: st.present, set, undo, redo, reset, canUndo: st.past.length > 0, canRedo: st.future.length > 0 };
}

export const fileToB64 = (f) => window.AC.fileToB64(f);
export function fileForAi(fl) {
  const n = fl.name.toLowerCase();
  if (/\.(pdf|png|jpe?g|webp)$/.test(n)) {
    if (fl.size > 3 * 1024 * 1024) throw new Error('파일이 3MB보다 큽니다. 필요한 쪽만 나눠 올려 주세요.');
    return fileToB64(fl).then((data) => ({ file: { mime: n.endsWith('.pdf') ? 'application/pdf' : n.endsWith('.png') ? 'image/png' : n.endsWith('.webp') ? 'image/webp' : 'image/jpeg', data } }));
  }
  if (/\.(xlsx)$/.test(n)) return window.AC.office.readXlsx(fl).then((rows) => ({ text: rows.map((r) => r.join('\t')).join('\n') }));
  return window.AC.office.readText(fl).then((text) => ({ text }));
}
