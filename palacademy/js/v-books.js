/* PAL 아카데미 — 교재 자료: 한글 · 워드 목록 · 공용 교재(PAL 교재) · 관리자 교재 올리기
 *   공용 교재 저장: palacademy/shared/books/{id} = { fid, title, name, ext, subject, grade, size, n, at, by }  palacademy/shared/blobs/{fid}/{i} = base64 조각
 *   읽기: 로그인한 모두 / 쓰기: admins/{uid} === true  (database.rules.all.json 의 palacademy/shared 규칙 그대로 — 규칙 바꿀 일 없어요)
 *   올릴 수 있는 파일: PDF(40MB) · 한글 hwp · hwpx · 워드 docx (10MB)
 *   AC.docsTab(body) · AC.palBooksTab(body) · AC.adminBooks(body) */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, fld, db, P, S } = AC;
  const SH = 'palacademy/shared', CH = 700000;
  const by = () => S.user.displayName || S.user.email || '';
  const extOf = (n) => (/\.([a-z0-9]{1,5})$/i.exec(n || '') || [, ''])[1].toLowerCase();
  const OK = /^(pdf|hwp|hwpx|docx)$/;
  const LABEL = { pdf: ['PDF', '#B23B3B'], hwp: ['한글', '#2F5F9E'], hwpx: ['한글', '#2F5F9E'], docx: ['워드', '#2B579A'] };
  const MIME = { pdf: 'application/pdf', hwp: 'application/x-hwp', hwpx: 'application/hwp+zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  const limit = (ext) => (ext === 'pdf' ? AC.fileStore.MAXPDF : AC.fileStore.MAX);
  const mb = (n) => Math.round(n / 1048576);
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const badge = (ext) => el('span', { class: 'fd-ic', style: { background: (LABEL[ext] || ['', '#5B6B7F'])[1] } }, (LABEL[ext] || [ext.toUpperCase()])[0]);
  const openRoute = (ext, id) => AC.go((ext === 'pdf' ? '#/pdf/' : ext === 'docx' ? '#/word/' : '#/hwp/') + id);
  const isSiteAdmin = async () => !!(S.user && S.user.uid && (await db().get('admins/' + S.user.uid).catch(() => null)) === true);

  /* ---------- 내 학원: 한글 · 워드 ---------- */
  AC.docsTab = async (body) => {
    const D = await AC.fileStore.loadAll();
    const docs = D.files.filter(AC.fileStore.isDoc).sort((a, b) => (b.at || 0) - (a.at || 0));
    const where = (id) => (!id ? '맨 위' : id.startsWith('c_') ? '반 · ' + (AC.className(id.slice(2)) || '반') : (D.folders.find((x) => x.id === id) || {}).name || '폴더');
    let q = ''; const listBox = el('div');
    const fileIn = el('input', { type: 'file', accept: '.hwp,.hwpx,.docx', multiple: true, hidden: true, onchange: async (e) => {
      const fs = Array.from(e.target.files || []).filter((x) => /\.(hwpx?|docx)$/i.test(x.name)); e.target.value = '';
      if (!fs.length) return toast('한글(hwp · hwpx)이나 워드(docx) 파일만 올릴 수 있어요. 옛 .doc 는 워드에서 .docx 로 저장해 주세요.', 'err');
      if (!AC.need('folders')) return; const ids = await AC.fileStore.upload(fs, await AC.fileStore.ensureFolder('한글 · 워드 문서')); if (ids.length) AC.render();
    } });
    const draw = () => {
      const k = q.toLowerCase(); const rows = docs.filter((f) => !k || f.name.toLowerCase().includes(k));
      mount(listBox, rows.length ? el('div', { class: 'fd-list list' }, rows.map((f) => el('div', { class: 'fd-item', title: f.name, onclick: () => openRoute(extOf(f.name), f.id) },
        badge(extOf(f.name)), el('div', { class: 'fd-nm' }, el('b', {}, f.name), el('span', { class: 'faint' }, where(f.folder), ' · ', AC.fileStore.size(f.size), ' · ', AC.fmtDate(f.at))),
        el('div', { class: 'fd-menu lib-menu' }, el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); openRoute(extOf(f.name), f.id); } }, '보기 · 고치기'),
          el('button', { type: 'button', onclick: async (e) => { e.stopPropagation(); try { AC.download(f.name, await AC.fileStore.blobOf(f)); } catch (err) { toast('받지 못했어요: ' + (err.message || err), 'err'); } } }, '받기'),
          el('button', { type: 'button', class: 'del', onclick: async (e) => { e.stopPropagation(); if (await AC.fileStore.remove(f)) AC.render(); } }, '삭제')))))
        : el('div', { class: 'card empty' }, docs.length ? '찾는 문서가 없어요.' : '아직 한글 · 워드 문서가 없어요. [올리기]로 hwp · hwpx · docx 파일을 올리거나 [새 한글 · 새 워드]로 만들어 보세요.'));
    };
    mount(body,
      el('div', { class: 'fd-tools' }, el('input', { type: 'search', class: 'fd-search', placeholder: '문서 이름으로 찾기', oninput: (e) => { q = e.target.value.trim(); draw(); } }), el('span', { class: 'grow' }),
        el('a', { class: 'btn btn-ghost', href: '#/hwp/new' }, '새 한글'), el('a', { class: 'btn btn-ghost', href: '#/word/new' }, '새 워드'),
        el('button', { class: 'btn btn-primary', onclick: () => fileIn.click() }, '한글 · 워드 올리기'), fileIn),
      el('div', { class: 'lib-help' }, [['한글 (hwp · hwpx)', '쪽에서 바로 쓰고 고치기 · 글꼴 · 크기 · 색 · 표 · 그림 · 찾아 바꾸기 · 인쇄 · HWP/HWPX 받기'], ['워드 (docx)', '글꼴 · 크기 · 줄 간격 · 들여쓰기 · 목록 · 표(칸 합치기) · 그림 · 쪽 나누기 · 쪽 번호 · DOCX 받기'], ['내장 엔진', '외부 서버로 보내지 않고 이 브라우저 안에서만 열고 고쳐요']].map(([t, d]) => el('div', {}, el('b', {}, t), el('span', { class: 'faint' }, d)))),
      listBox, el('p', { class: 'faint fd-foot' }, `파일 하나에 ${mb(AC.fileStore.MAX)}MB까지 올릴 수 있어요. 올린 문서는 [폴더 › 한글 · 워드 문서]에도 보여요.`));
    draw();
  };

  /* ---------- 내 학원: PAL 교재 (관리자가 올린 공용 교재) ---------- */
  async function takeBook(b, D) {
    const had = D.files.find((x) => x.src === b.id); if (had) return had.id;
    if (!AC.need('folders')) return null;
    const folder = await AC.fileStore.ensureFolder('PAL 교재'), id = AC.rid(12), parts = [];
    for (let i = 0; i < (b.n || 1); i++) parts.push((await db().get(`${SH}/blobs/${b.fid}/${i}`)) || '');
    if (!parts.length || parts.some((c) => !c)) throw new Error('파일을 불러오지 못했어요. 다시 시도해 주세요.');
    for (let i = 0; i < parts.length; i++) await db().set(P(`blobs/${id}/${i}`), parts[i]);
    await db().set(P('files/' + id), { name: b.name || (b.title + '.' + b.ext), folder, size: b.size || 0, type: MIME[b.ext] || '', n: parts.length, at: Date.now(), by: by(), src: b.id });
    return id;
  }
  AC.palBooksTab = async (body) => {
    const [raw, D] = await Promise.all([db().get(SH + '/books').catch(() => null), AC.fileStore.loadAll()]);
    const books = AC.list(raw).sort((a, b) => (b.at || 0) - (a.at || 0));
    let q = '', sub = ''; const listBox = el('div');
    const subs = Array.from(new Set(books.map((b) => b.subject).filter(Boolean)));
    const draw = () => {
      const k = q.toLowerCase(); const rows = books.filter((b) => (!sub || b.subject === sub) && (!k || (b.title + ' ' + (b.grade || '') + ' ' + (b.subject || '')).toLowerCase().includes(k)));
      mount(listBox, rows.length ? el('div', { class: 'fd-list list' }, rows.map((b) => { const mine = D.files.find((x) => x.src === b.id);
        const go = async () => { try { toast('내 학원에 담는 중…'); const id = await takeBook(b, D); if (id) openRoute(b.ext, id); } catch (e) { toast(e.message || String(e), 'err'); } };
        return el('div', { class: 'fd-item', title: b.title, onclick: go }, badge(b.ext),
          el('div', { class: 'fd-nm' }, el('b', {}, b.title), el('span', { class: 'faint' }, [b.subject, b.grade, AC.fileStore.size(b.size), AC.fmtDate(b.at)].filter(Boolean).join(' · '), mine ? ' · 내 학원에 담음' : '')),
          el('div', { class: 'fd-menu lib-menu' }, el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); go(); } }, b.ext === 'pdf' ? (mine ? '열기' : '담고 열기') : (mine ? '열어서 고치기' : '담고 고치기')),
            el('button', { type: 'button', onclick: async (e) => { e.stopPropagation(); try { const id = await takeBook(b, D); const f = (await db().get(P('files/' + id))) || {}; AC.download(b.name || b.title, await AC.fileStore.blobOf(Object.assign({ id }, f))); } catch (err) { toast(err.message || String(err), 'err'); } } }, '받기')));
      })) : el('div', { class: 'card empty' }, books.length ? '찾는 교재가 없어요.' : '아직 PAL이 올린 교재가 없어요. 관리자가 올리면 여기에 나타나요.'));
    };
    mount(body,
      el('div', { class: 'fd-tools' }, el('input', { type: 'search', class: 'fd-search', placeholder: '교재 이름 · 과목 · 학년으로 찾기', oninput: (e) => { q = e.target.value.trim(); draw(); } }),
        subs.length ? el('select', { class: 'fd-search', style: 'max-width:140px', onchange: (e) => { sub = e.target.value; draw(); } }, el('option', { value: '' }, '모든 과목'), ...subs.map((x) => el('option', { value: x }, x))) : null),
      el('div', { class: 'card ex-info' }, el('b', {}, 'PAL이 제공하는 교재'), el('p', { class: 'muted' }, '[담고 열기]를 누르면 내 학원 폴더(PAL 교재)에 복사돼요. PDF는 쪽 뽑기 · 고치기 · 문제 가져오기, 한글 · 워드 파일은 바로 고칠 수 있어요. 내 학원에 담은 파일은 고쳐도 원본(PAL 교재)은 그대로예요.')),
      listBox);
    draw();
  };

  /* ---------- 관리자: 공용 교재 올리기 · 지우기 ---------- */
  AC.adminBooks = async (body) => {
    if (!(await isSiteAdmin())) return mount(body, el('div', { class: 'card empty' }, '사이트 관리자만 쓸 수 있어요.'));
    let books = [];
    const listBox = el('div');
    const load = async () => { books = AC.list(await db().get(SH + '/books').catch(() => null)).sort((a, b) => (b.at || 0) - (a.at || 0)); draw(); };
    const draw = () => mount(listBox, books.length ? el('div', { class: 'fd-list list' }, books.map((b) => el('div', { class: 'fd-item', title: b.title },
      badge(b.ext), el('div', { class: 'fd-nm' }, el('b', {}, b.title), el('span', { class: 'faint' }, [b.subject, b.grade, AC.fileStore.size(b.size), AC.fmtDate(b.at), b.by].filter(Boolean).join(' · '))),
      el('div', { class: 'fd-menu lib-menu' }, el('button', { type: 'button', class: 'del', onclick: async () => {
        if (!(await confirmBox('공용 교재 지우기', `"${b.title}"을(를) 모든 학원에서 지울까요? (이미 내 학원에 담은 파일은 그대로 남아요)`, '지우기', true))) return;
        try { for (let i = 0; i < (b.n || 1); i++) await db().remove(`${SH}/blobs/${b.fid}/${i}`); await db().remove(`${SH}/books/${b.id}`); toast('지웠어요', 'ok'); load(); } catch (e) { toast('지우지 못했어요: ' + (e.message || e), 'err'); }
      } }, '지우기'))))) : el('div', { class: 'card empty' }, '아직 올린 공용 교재가 없어요.'));
    const title = el('input', { type: 'text', maxlength: 100, placeholder: '비우면 파일 이름을 써요' });
    const subject = el('select', {}, el('option', { value: '' }, '과목 없음'), ...AC.SUBJECTS.concat(['기타']).map((x) => el('option', { value: x }, x)));
    const grade = el('input', { type: 'text', maxlength: 30, placeholder: '예: 중2 · 고1 · 수능' });
    const fileIn = el('input', { type: 'file', accept: '.pdf,.hwp,.hwpx,.docx', multiple: true, hidden: true, onchange: async (e) => {
      const fs = Array.from(e.target.files || []); e.target.value = ''; let ok = 0;
      for (const fl of fs) {
        const ext = extOf(fl.name);
        if (!OK.test(ext)) { toast('PDF · 한글(hwp · hwpx) · 워드(docx)만 올릴 수 있어요: ' + fl.name, 'err'); continue; }
        if (fl.size > limit(ext)) { toast(`${mb(limit(ext))}MB보다 큰 파일은 올릴 수 없어요: ${fl.name}`, 'err'); continue; }
        try {
          toast(`올리는 중… ${fl.name}`);
          const fid = AC.rid(12), data = b64(new Uint8Array(await fl.arrayBuffer())), n = Math.ceil(data.length / CH) || 1;
          for (let i = 0; i < n; i++) { await db().set(`${SH}/blobs/${fid}/${i}`, data.slice(i * CH, (i + 1) * CH)); if (n > 3) toast(`올리는 중… ${fl.name} ${Math.round(((i + 1) / n) * 100)}%`); }
          const nm = fl.name.slice(0, 160);
          await db().set(`${SH}/books/${AC.rid(10)}`, { fid, title: (fs.length === 1 && title.value.trim()) || nm.replace(/\.[^.]+$/, ''), name: nm, ext, subject: subject.value, grade: grade.value.trim(), size: fl.size, n, at: Date.now(), by: by() });
          ok++;
        } catch (err) { toast('올리지 못했어요: ' + fl.name + ' (' + (err.message || err) + ')', 'err'); }
      }
      if (ok) { toast(`${ok}개를 올렸어요`, 'ok'); title.value = ''; load(); }
    } });
    mount(body,
      el('div', { class: 'card ex-info' }, el('b', {}, '여기에 올린 교재는 모든 학원이 받아 갈 수 있어요'),
        el('p', { class: 'muted' }, 'PDF(40MB까지) · 한글 hwp · hwpx · 워드 docx(10MB까지)를 올릴 수 있어요. 학원 선생님은 [교재 · 기출 › PAL 교재]에서 내 학원에 담아 쓰고, 한글 · 워드 파일은 바로 고칠 수 있어요. 올리기 전에 이용 조건(저작권)을 꼭 확인해 주세요.')),
      el('div', { class: 'card' }, el('div', { class: 'grid g3' }, fld('교재 이름 (파일 하나일 때)', title), fld('과목', subject), fld('학년 · 분류', grade)),
        el('div', { class: 'row', style: 'margin-top:10px' }, el('button', { class: 'btn btn-primary', onclick: () => fileIn.click() }, '교재 파일 올리기'), el('span', { class: 'faint' }, 'PDF · hwp · hwpx · docx · 여러 개 한꺼번에 가능'), fileIn)),
      listBox);
    await load();
  };
})(window);
