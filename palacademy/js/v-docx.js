/* PAL 아카데미 — 워드(DOCX) 문서 보기 · 고치기
 * 편집기: @eigenpal/docx-editor (오픈소스, Apache-2.0) 를 palacademy/vendor/docx-editor 에 내장했어요.
 *   워드처럼 쪽 나누기 화면 · 글꼴 · 표 · 그림 · 머리글/바닥글 · 각주 · 변경 추적 · 찾아 바꾸기를 지원하고 .docx 로 그대로 저장해요.
 *   외부 서버 없이 이 사이트 안에서만 돌아요. 편집기를 불러오지 못하면 예전 간단 편집기(v-word.js)로 열어요.
 * 라우트: #/word/{파일id} · #/word/new (v-word.js 의 같은 라우트를 덮어써요) */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, db, P } = AC;
  const BASE = '/palacademy/vendor/docx-editor/';
  const MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const V = (document.querySelector('script[src*="v-docx.js"]') || {}).src; const ver = V && V.split('?v=')[1] ? '?v=' + V.split('?v=')[1] : '';
  let loading = null;
  function load() {
    if (g.PALDocx) return Promise.resolve();
    return loading || (loading = new Promise((ok, no) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'docx-editor.css' + ver; document.head.appendChild(l);
      const s = document.createElement('script'); s.src = BASE + 'docx-editor.js' + ver; s.onload = () => (g.PALDocx ? ok() : no(new Error('편집기 코드가 비어 있어요.'))); s.onerror = () => { loading = null; no(new Error('워드 편집기를 불러오지 못했어요.')); }; document.head.appendChild(s);
    }));
  }

  const FROM_SETS = () => /[?&]from=sets/.test(location.hash);
  async function editor(main, f, buf, isNew) {
    let alive = true, ed = null, dirty = false, busy = false;
    const prevUnload = g.onbeforeunload; g.onbeforeunload = () => (dirty ? '저장하지 않은 변경이 있어요.' : undefined);
    AC.onLeave(() => { alive = false; g.onbeforeunload = prevUnload; try { ed && ed.destroy(); } catch (e) { /* 이미 닫힘 */ } });
    const stat = el('span', { class: 'hwp-stat' }, isNew ? '저장 안 됨' : '저장됨');
    const setDirty = (v) => { dirty = v; stat.textContent = dirty ? '저장 안 됨' : '저장됨'; stat.className = 'hwp-stat' + (dirty ? ' dirty' : ''); };
    const host = el('div', { class: 'dxe-host' });
    const base = () => f.name.replace(/\.docx$/i, '');
    const back = FROM_SETS() ? '#/library/sets' : f.folder ? '#/folders/' + f.folder : '#/library/docs';
    const bytesOf = async () => { const b = ed && await ed.save(); if (!b || !b.byteLength) throw new Error('내보낸 파일이 비어 있어요.'); return new Uint8Array(b); };
    async function save() {
      if (!ed || busy) return; busy = true;
      try {
        const b = await bytesOf();
        if (isNew && !f.id) {
          const ids = await AC.fileStore.upload([new File([b], f.name, { type: MIME })], f.folder || await AC.fileStore.ensureFolder(FROM_SETS() ? '문제지' : '한글 · 워드 문서'));
          if (!ids[0]) return; f.id = ids[0]; isNew = false; history.replaceState(null, '', location.pathname + location.search + '#/word/' + f.id + (FROM_SETS() ? '?from=sets' : ''));
        } else await AC.fileStore.replace(f, b, MIME);
        setDirty(false); toast('저장했어요', 'ok');
      } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 'err'); } finally { busy = false; }
    }
    async function remove() {
      if (!f.id) { if (await confirmBox('버리기', '저장하지 않은 새 문서를 버릴까요?', '버리기', true)) { dirty = false; AC.go(back); } return; }
      if (await AC.fileStore.remove(f)) { dirty = false; AC.go(back); }
    }
    const adapter = {
      title: () => base(), subject: () => '',
      selection: async () => (ed ? ed.selection() : ''), text: async () => (ed ? ed.text() : ''),
      put: async (text, mode) => !!ed && ed.insert(text, mode === 'replace'),
    };
    const tools = AC.edTools.make(adapter);
    mount(main, AC.head('워드 문서', f.name, el('a', { class: 'btn btn-ghost btn-sm', href: back, onclick: async (e) => { if (dirty && !(await confirmBox('나가기', '저장하지 않은 변경이 있어요. 그래도 나갈까요?', '나가기', true))) e.preventDefault(); } }, '목록')),
      el('div', { class: 'hwps-bar' },
        el('span', { class: 'faint' }, '다 고치면 [저장] (Ctrl+S)'), el('span', { class: 'grow' }), stat, tools.buttons,
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: '내 컴퓨터로 받기', onclick: async () => { try { AC.download(base() + '.docx', new Blob([await bytesOf()], { type: MIME })); } catch (e) { toast('내보내지 못했어요: ' + (e.message || e), 'err'); } } }, 'DOCX 받기'),
        el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: save }, '저장'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm del', title: '이 문서 파일을 지워요', onclick: remove }, '삭제')),
      el('div', { class: 'edt-row' }, host, tools.panel));
    ed = g.PALDocx.mount(host, { buffer: buf, author: (AC.S && AC.S.me && AC.S.me.name) || 'PAL', onChange: () => { if (ed && ed.arm) setDirty(true); } });
    // 처음 불러올 때 생기는 변경 알림은 무시하고, 그 뒤 고친 것만 '저장 안 됨'으로 (편집기가 열린 뒤 1.5초 동안은 기준만 잡아요)
    setTimeout(() => { if (alive && ed) ed.arm = true; }, 1500);
    const cap = (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); save(); } };
    host.addEventListener('keydown', cap, true);
  }

  AC.route('word', async (main, args) => {
    const [fid] = args; const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    mount(main, AC.head('워드 문서', fid === 'new' ? '새 워드 문서' : '불러오는 중'), el('div', { class: 'card empty' }, el('p', { class: 'muted' }, '워드 편집기를 불러오는 중…')));
    try {
      let buf = null, f;
      if (fid === 'new' && qs.get('tpl') === 'exam') {
        // 새 문제지: 제목 · 이름/반/점수 칸 · 안내문이 있는 시험지 틀로 시작
        f = { name: '새 문제지.docx', folder: qs.get('f') || '' };
        const blob = AC.office.docx({ title: '새 문제지', subtitle: '', notice: '', concept: { title: '', body: '' }, secNotes: {}, total: 100, view: 'exam', cols: 1, fs: 10.5, withAnswers: false, problems: [], subject: (AC.subjects && AC.subjects()[0]) || '수학', grade: '' }, 'exam', { academy: (AC.S.academy && AC.S.academy.name) || '', withAnswers: false, figs: {}, noSep: true });
        buf = await blob.arrayBuffer();
      } else if (fid === 'new') f = { name: '새 워드 문서.docx', folder: qs.get('f') || '' };
      else {
        const raw = await db().get(P('files/' + fid));
        if (!raw || raw.link || !AC.fileStore.isWord(raw)) return mount(main, el('div', { class: 'card empty' }, '없는 워드 파일이에요. 옛 .doc 파일은 워드에서 .docx 로 저장해 올려 주세요. ', el('a', { href: '#/folders' }, '폴더로 가기')));
        f = Object.assign({ id: fid }, raw);
        buf = await (await AC.fileStore.blobOf(f)).arrayBuffer();
      }
      await load();
      return editor(main, f, buf, fid === 'new');
    } catch (e) {
      console.warn('[word] 새 편집기를 못 열어 예전 편집기로 열어요:', e);
      if (AC.wordLegacy) return AC.wordLegacy(main, args);
      mount(main, AC.head('워드 문서', '열지 못했어요'), el('div', { class: 'card empty' }, el('b', {}, '워드 파일을 열지 못했어요'), el('p', { class: 'muted' }, String((e && e.message) || e))));
    }
  });
})(window);
