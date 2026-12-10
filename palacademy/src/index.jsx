// PAL 아카데미 편집기 묶음 → window.ACEditors
//   ACEditors.sheet(el, props) · doc(el, props) · slides(el, props) · poster(el, props) : 편집기를 el 안에 띄우고, 닫는 함수를 돌려줘요.
import { createRoot } from 'react-dom/client';
import { SheetEditor, blankBook, timetableSheet, fromOldTimetable } from './sheet.jsx';
import { DocEditor, loadSet } from './doc.jsx';
import { SlidesEditor, loadDeck, deckFromOutline, SlideView, sizeOf } from './slides.jsx';
import { posterDeck, PSIZES, TEMPLATES, sizeName } from './poster.jsx';
import { pptx, xlsx, readXlsx } from './ooxml.js';

const roots = new Map();
function unmount(el) { const r = roots.get(el); if (r) { roots.delete(el); r.unmount(); } if (!roots.size) document.body.classList.remove('ofc-open'); }
function show(el, node) {
  let r = roots.get(el); if (!r) { r = createRoot(el); roots.set(el, r); }
  document.body.classList.add('ofc-open'); r.render(node);
  return () => unmount(el);
}
/** 작은 슬라이드 그림 (목록 미리보기) */
function thumb(el, slide, scale, size) { let r = roots.get(el); if (!r) { r = createRoot(el); roots.set(el, r); } r.render(<SlideView slide={slide} scale={scale || 0.25} size={size} />); }

window.ACEditors = {
  sheet: (el, p) => show(el, <SheetEditor {...p} />),
  doc: (el, p) => show(el, <DocEditor {...p} />),
  slides: (el, p) => show(el, <SlidesEditor {...p} />),
  poster: (el, p) => show(el, <SlidesEditor {...p} variant="poster" />),
  thumb, unmount, blankBook, timetableSheet, fromOldTimetable, loadSet, loadDeck, deckFromOutline, sizeOf, posterDeck, sizeName, PSIZES, templates: TEMPLATES.map((t) => ({ k: t.k, name: t.name, bg: t.bg })), pptx, xlsx, readXlsx,
};
window.dispatchEvent(new Event('ac-editors-ready'));
