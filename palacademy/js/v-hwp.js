/* PAL 아카데미 — 한글(HWP · HWPX) 문서 보기 · 고치기
 * 편집기: rhwp-studio(오픈소스 한글 호환 편집기, MIT) 를 palacademy/vendor/rhwp-studio 에 그대로 내장했어요.
 *   한글 프로그램처럼 메뉴 · 도구 막대 · 서식 · 표 · 그림 · 도형 · 쪽 설정 · 찾아 바꾸기 · 단축키가 다 있어요.
 *   외부 서버 · API 를 쓰지 않고 이 사이트 안(같은 주소)에서만 돌아요 — 문서도 밖으로 나가지 않아요.
 * 이 화면: 위쪽 줄(저장 · 받기 · 삭제)만 PAL 쪽에서 만들고, 아래는 편집기(iframe)예요. 저장은 폴더 안 파일에 덮어써요.
 * 라우트: #/hwp/{파일id} · #/hwp/new (빈 문서) */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, db, P } = AC;
  const STUDIO = '/palacademy/vendor/rhwp-studio/index.html';
  const SDK = '/palacademy/vendor/rhwp-editor/index.js';
  const MIME = { hwp: 'application/x-hwp', hwpx: 'application/hwp+zip' };

  const FROM_SETS = () => /[?&]from=sets/.test(location.hash);
  async function editor(main, f, bytes, isNew) {
    let ext = isNew ? 'hwpx' : AC.fileStore.ext(f.name) === 'hwp' ? 'hwp' : 'hwpx';
    let alive = true, ed = null, dirty = false, baseSeq = null, busy = false;
    const prevUnload = g.onbeforeunload; g.onbeforeunload = () => (dirty ? '저장하지 않은 변경이 있어요.' : undefined);
    AC.onLeave(() => { alive = false; g.onbeforeunload = prevUnload; clearInterval(timer); try { ed && ed.destroy(); } catch (e) { /* 이미 닫힘 */ } });
    const stat = el('span', { class: 'hwp-stat' }, '불러오는 중…');
    const setDirty = (v) => { dirty = v; stat.textContent = dirty ? '저장 안 됨' : '저장됨'; stat.className = 'hwp-stat' + (dirty ? ' dirty' : ''); };
    const host = el('div', { class: 'hwps-host' }, el('p', { class: 'muted hwps-wait' }, '한글 편집기를 불러오는 중… (처음 한 번은 조금 걸려요)'));
    const base = () => f.name.replace(/\.(hwpx?|HWPX?)$/, '');
    const back = FROM_SETS() ? '#/library/sets' : f.folder ? '#/folders/' + f.folder : '#/library/docs';

    const bytesOf = async (as) => { const b = as === 'hwp' ? await ed.exportHwp() : await ed.exportHwpx(); if (!b || !b.length) throw new Error('내보낸 파일이 비어 있어요.'); return b; };
    async function save() {
      if (!ed || busy) return; busy = true;
      try {
        const b = await bytesOf(ext);
        if (isNew && !f.id) {
          const ids = await AC.fileStore.upload([new File([b], f.name, { type: MIME[ext] })], f.folder || await AC.fileStore.ensureFolder(FROM_SETS() ? '문제지' : '한글 · 워드 문서'));
          if (!ids[0]) return; f.id = ids[0]; isNew = false; history.replaceState(null, '', location.pathname + location.search + '#/hwp/' + f.id + (FROM_SETS() ? '?from=sets' : ''));
        } else await AC.fileStore.replace(f, b, MIME[ext]);
        try { await ed.notifySaved(f.name); } catch (e) { /* 구버전 편집기 */ }
        await syncBase(); setDirty(false); toast('저장했어요', 'ok');
      } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 'err'); } finally { busy = false; }
    }
    async function download(as) { try { const b = await bytesOf(as); AC.download(base() + '.' + as, new Blob([b], { type: MIME[as] })); } catch (e) { toast('내보내지 못했어요: ' + (e.message || e), 'err'); } }
    async function remove() {
      if (!f.id) { if (await confirmBox('버리기', '저장하지 않은 새 문서를 버릴까요?', '버리기', true)) { dirty = false; AC.go(back); } return; }
      if (await AC.fileStore.remove(f)) { dirty = false; AC.go(back); }
    }
    // 고친 적이 있는지 3초마다 확인 (편집기 쪽 문서 번호가 바뀌었는지)
    const seqOf = async () => { const s = await ed.getDocumentState(); return s ? `${s.documentEpoch}:${s.changeSeq}` : null; };
    const syncBase = async () => { try { baseSeq = await seqOf(); } catch (e) { baseSeq = null; } };
    const timer = setInterval(async () => { if (!ed || busy || baseSeq == null) return; try { const s = await seqOf(); if (s !== baseSeq && !dirty) setDirty(true); } catch (e) { /* 다음에 */ } }, 3000);

    // 문제은행 · AI 도우미: 편집기(같은 주소 iframe) 안의 입력칸에 복사 · 붙여넣기 이벤트를 보내서 고른 글을 읽고 글을 넣어요
    const idoc = () => { try { return ed.element.contentDocument; } catch (e) { return null; } };
    const caret = () => { const d = idoc(); return d && d.activeElement && d.activeElement !== d.body ? d.activeElement : d && d.querySelector('textarea'); };
    const hwpAdapter = {
      title: () => base(), subject: () => '',
      selection: async () => { const t = caret(); if (!t) return ''; const dt = new DataTransfer(); t.dispatchEvent(new (idoc().defaultView.ClipboardEvent)('copy', { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData('text/plain') || ''; },
      text: async () => { try { const n = Number((await ed.getDocumentState()).pageCount) || 1; let out = ''; for (let i = 0; i < Math.min(n, 20); i++) { const svg = await ed.getPageSvg(i); out += [...String(svg).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join('') + '\n'; } return out; } catch (e) { return ''; } },
      put: async (text, mode) => {
        const t = caret(); if (!t) return false; const w = idoc().defaultView;
        if (mode === 'after') { const k = (key) => { for (const type of ['keydown', 'keyup']) t.dispatchEvent(new w.KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true })); }; k('ArrowRight'); }
        const dt = new DataTransfer(); dt.setData('text/plain', text); t.dispatchEvent(new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return true;
      },
    };
    const tools = AC.edTools.make(hwpAdapter);
    mount(main, AC.head('한글 문서', f.name, el('a', { class: 'btn btn-ghost btn-sm', href: back, onclick: async (e) => { if (dirty && !(await confirmBox('나가기', '저장하지 않은 변경이 있어요. 그래도 나갈까요?', '나가기', true))) e.preventDefault(); } }, '목록')),
      el('div', { class: 'hwps-bar' },
        el('span', { class: 'faint' }, '다 고치면 [저장] (Ctrl+S)'), el('span', { class: 'grow' }), stat,
        tools.buttons,
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: '내 컴퓨터로 받기', onclick: () => download('hwp') }, 'HWP 받기'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => download('hwpx') }, 'HWPX 받기'),
        el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: save }, '저장'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm del', title: '이 문서 파일을 지워요', onclick: remove }, '삭제')),
      el('div', { class: 'edt-row' }, host, tools.panel));

    try {
      const sdk = await import(SDK); if (!alive) return;
      ed = await sdk.createEditor(host, { studioUrl: STUDIO, width: '100%', height: '100%', requestTimeoutMs: 90000, handshakeTimeoutMs: 8000 });
      if (!alive) { ed.destroy(); return; }
      AC.hwpEditor = ed; // 시험 · 다른 화면에서 쓸 수 있게
      host.querySelectorAll('.hwps-wait').forEach((n) => n.remove());
      if (isNew) { try { await ed.commands.execute('file:new-doc'); } catch (e) { /* 이미 빈 문서 */ } }
      else await ed.loadFile(bytes, f.name, { skipUnsavedGuard: true });
      await syncBase(); setDirty(!!isNew);
      // 편집기 안에서 Ctrl+S 를 눌러도 파일에 저장 (같은 주소라 키 입력을 받을 수 있어요)
      const hook = () => { try { const d = ed.element.contentDocument; d.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); save(); } }, true); } catch (e) { /* 막혀 있으면 위쪽 [저장]만 */ } };
      hook(); ed.element.addEventListener('load', hook);
    } catch (e) {
      mount(host, el('div', { class: 'card empty' }, el('b', {}, '한글 편집기를 열지 못했어요'), el('p', { class: 'muted' }, String((e && e.message) || e)), el('p', { class: 'faint' }, '최신 크롬 · 엣지에서 다시 열어 보세요. 암호가 걸렸거나 손상된 파일일 수도 있어요.')));
    }
  }

  AC.route('hwp', async (main, [fid]) => {
    const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    try {
      if (fid === 'new') return editor(main, { name: '새 한글 문서.hwpx', folder: qs.get('f') || '' }, null, true);
      // 문제은행 · AI 도우미: 편집기(같은 주소 iframe) 안의 입력칸에 복사 · 붙여넣기 이벤트를 보내서 고른 글을 읽고 글을 넣어요
    const idoc = () => { try { return ed.element.contentDocument; } catch (e) { return null; } };
    const caret = () => { const d = idoc(); return d && d.activeElement && d.activeElement !== d.body ? d.activeElement : d && d.querySelector('textarea'); };
    const hwpAdapter = {
      title: () => base(), subject: () => '',
      selection: async () => { const t = caret(); if (!t) return ''; const dt = new DataTransfer(); t.dispatchEvent(new (idoc().defaultView.ClipboardEvent)('copy', { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData('text/plain') || ''; },
      text: async () => { try { const n = Number((await ed.getDocumentState()).pageCount) || 1; let out = ''; for (let i = 0; i < Math.min(n, 20); i++) { const svg = await ed.getPageSvg(i); out += [...String(svg).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join('') + '\n'; } return out; } catch (e) { return ''; } },
      put: async (text, mode) => {
        const t = caret(); if (!t) return false; const w = idoc().defaultView;
        if (mode === 'after') { const k = (key) => { for (const type of ['keydown', 'keyup']) t.dispatchEvent(new w.KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true })); }; k('ArrowRight'); }
        const dt = new DataTransfer(); dt.setData('text/plain', text); t.dispatchEvent(new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return true;
      },
    };
    const tools = AC.edTools.make(hwpAdapter);
    mount(main, AC.head('한글 문서', '불러오는 중'), el('div', { class: 'card empty' }, el('p', { class: 'muted' }, '불러오는 중…')));
      const raw = await db().get(P('files/' + fid));
      if (!raw || raw.link || !AC.fileStore.isHwp(raw)) return mount(main, el('div', { class: 'card empty' }, '없는 한글 파일이에요. ', el('a', { href: '#/folders' }, '폴더로 가기')));
      const f = Object.assign({ id: fid }, raw);
      const blob = await AC.fileStore.blobOf(f);
      return editor(main, f, new Uint8Array(await blob.arrayBuffer()), false);
    } catch (e) {
      // 문제은행 · AI 도우미: 편집기(같은 주소 iframe) 안의 입력칸에 복사 · 붙여넣기 이벤트를 보내서 고른 글을 읽고 글을 넣어요
    const idoc = () => { try { return ed.element.contentDocument; } catch (e) { return null; } };
    const caret = () => { const d = idoc(); return d && d.activeElement && d.activeElement !== d.body ? d.activeElement : d && d.querySelector('textarea'); };
    const hwpAdapter = {
      title: () => base(), subject: () => '',
      selection: async () => { const t = caret(); if (!t) return ''; const dt = new DataTransfer(); t.dispatchEvent(new (idoc().defaultView.ClipboardEvent)('copy', { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData('text/plain') || ''; },
      text: async () => { try { const n = Number((await ed.getDocumentState()).pageCount) || 1; let out = ''; for (let i = 0; i < Math.min(n, 20); i++) { const svg = await ed.getPageSvg(i); out += [...String(svg).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join('') + '\n'; } return out; } catch (e) { return ''; } },
      put: async (text, mode) => {
        const t = caret(); if (!t) return false; const w = idoc().defaultView;
        if (mode === 'after') { const k = (key) => { for (const type of ['keydown', 'keyup']) t.dispatchEvent(new w.KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true })); }; k('ArrowRight'); }
        const dt = new DataTransfer(); dt.setData('text/plain', text); t.dispatchEvent(new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return true;
      },
    };
    const tools = AC.edTools.make(hwpAdapter);
    mount(main, AC.head('한글 문서', '열지 못했어요'), el('div', { class: 'card empty' }, el('b', {}, '한글 파일을 열지 못했어요'), el('p', { class: 'muted' }, String((e && e.message) || e))));
    }
  });
})(window);
