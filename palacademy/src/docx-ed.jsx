// 워드(DOCX) 편집기 — 오픈소스 @eigenpal/docx-editor (Apache-2.0). 필요할 때만 불러오는 별도 번들.
import React, { createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { DocxEditor, createEmptyDocument } from '@eigenpal/docx-editor-react';
import '@eigenpal/docx-editor-react/styles.css';
import ko from './docx-ko.js';

window.PALDocx = {
  // 엘리먼트 안에 편집기를 올려요. 반환: { save()→ArrayBuffer, getText(), getSelection(), insertText(t), getView(), onChange(fn), destroy() }
  mount(host, { buffer, author, onChange }) {
    const ref = createRef(); let view = null, changes = 0, root = createRoot(host);
    const props = buffer ? { documentBuffer: buffer } : { document: createEmptyDocument() };
    root.render(<DocxEditor ref={ref} {...props} mode="editing" i18n={ko} author={author || 'PAL'}
      onEditorViewReady={(v) => { view = v; }} onChange={() => { changes++; onChange && onChange(changes); }} />);
    const api = {
      async save() { return ref.current ? await ref.current.save() : null; },
      view: () => view,
      text() { return view ? view.state.doc.textBetween(0, view.state.doc.content.size, '\n', ' ') : ''; },
      selection() { if (!view) return ''; const s = view.state.selection; return s.empty ? '' : view.state.doc.textBetween(s.from, s.to, '\n', ' '); },
      // 선택 영역(없으면 커서 위치)을 text 로 바꾸거나 뒤에 넣어요. 줄바꿈은 문단으로 나눠요.
      insert(text, replace) {
        if (!view) return false;
        const { state } = view; let tr = state.tr; const sel = state.selection;
        const from = replace ? sel.from : sel.to, to = replace ? sel.to : sel.to;
        const lines = String(text).split(/\n/);
        if (lines.length === 1) tr = tr.insertText(lines[0], from, to);
        else {
          const sch = state.schema, para = sch.nodes.paragraph;
          const nodes = lines.map((l) => para.create(null, l ? sch.text(l) : null));
          const $end = state.doc.resolve(to), after = $end.after($end.depth > 0 ? 1 : 0);
          tr = replace && from !== to ? tr.deleteRange(from, to) : tr;
          const at = replace && from !== to ? Math.min(from, tr.doc.content.size) : tr.mapping.map(after);
          tr = tr.insert(at, nodes);
        }
        view.dispatch(tr.scrollIntoView()); view.focus(); return true;
      },
      focus() { view && view.focus(); },
      destroy() { try { root.unmount(); } catch (e) {} },
    };
    return api;
  },
};
