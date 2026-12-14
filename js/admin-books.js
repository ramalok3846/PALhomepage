// 관리자 > PAL 아카데미 · 공용 교재: PDF · 한글(hwp · hwpx) · 워드(docx) 교재를 올리면 모든 학원이 [교재 · 기출 › PAL 교재]에서 받아 가요.
// 저장 위치(PAL 아카데미 안 관리자 화면과 같아요): palacademy/shared/books/{id}, palacademy/shared/blobs/{fid}/{i}(base64 700KB 조각)
// 쓰기는 admins/{uid} === true 인 계정만(database.rules.all.json 의 palacademy/shared) — 규칙을 바꿀 일은 없어요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, audit, rtdb } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#acb-root');
  const SH = 'palacademy/shared', CH = 700000;
  const MAXPDF = 40 * 1048576, MAXDOC = 10 * 1048576;
  const extOf = (n) => (/\.([a-z0-9]{1,5})$/i.exec(n || '') || [, ''])[1].toLowerCase();
  const KIND = { pdf: 'PDF', hwp: '한글', hwpx: '한글', docx: '워드' };
  const sizeText = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
  const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const who = () => { const u = P.currentUser && P.currentUser(); return (u && (u.displayName || u.email)) || ''; };
  const field = (label, input) => h('label', null, h('span', { text: label }), input);
  let books = [];

  async function load() {
    try {
      const v = (await get(ref(db, SH + '/books'))).val() || {};
      books = Object.keys(v).map((id) => Object.assign({ id }, v[id])).sort((a, b) => (b.at || 0) - (a.at || 0));
    } catch (e) { books = []; if (/permission/i.test(String(e && (e.code || e.message)))) toast('공용 교재를 읽을 수 없어요. 관리자(admins) 계정으로 로그인했는지 확인해 주세요.', 'err'); }
    render();
  }

  function render() {
    const title = h('input', { type: 'text', maxlength: '100', placeholder: '비우면 파일 이름을 써요', 'aria-label': '교재 이름' });
    const subject = h('select', { 'aria-label': '과목' }, ['', '국어', '수학', '과학', '영어', '기타'].map((s) => h('option', { value: s, text: s || '과목 없음' })));
    const grade = h('input', { type: 'text', maxlength: '30', placeholder: '예: 중2 · 고1 · 수능', 'aria-label': '학년·분류' });
    const out = h('p', { class: 'ac-note' });
    const file = h('input', { type: 'file', accept: '.pdf,.hwp,.hwpx,.docx', multiple: true, hidden: true });
    const pick = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '교재 파일 올리기' });
    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const fs = Array.from(file.files || []); file.value = ''; let ok = 0; pick.disabled = true;
      for (const f of fs) {
        const ext = extOf(f.name);
        if (!KIND[ext]) { toast('PDF · 한글(hwp · hwpx) · 워드(docx)만 올릴 수 있어요: ' + f.name, 'err'); continue; }
        if (f.size > (ext === 'pdf' ? MAXPDF : MAXDOC)) { toast(`${ext === 'pdf' ? 40 : 10}MB보다 큰 파일은 올릴 수 없어요: ${f.name}`, 'err'); continue; }
        try {
          const fid = rid(12), data = b64(new Uint8Array(await f.arrayBuffer())), n = Math.ceil(data.length / CH) || 1;
          for (let i = 0; i < n; i++) { out.textContent = `올리는 중… ${f.name} ${Math.round(((i + 1) / n) * 100)}%`; await set(ref(db, `${SH}/blobs/${fid}/${i}`), data.slice(i * CH, (i + 1) * CH)); }
          const nm = f.name.slice(0, 160);
          await set(ref(db, `${SH}/books/${rid(10)}`), { fid, title: (fs.length === 1 && title.value.trim()) || nm.replace(/\.[^.]+$/, ''), name: nm, ext, subject: subject.value, grade: grade.value.trim(), size: f.size, n, at: Date.now(), by: who() });
          ok++;
          if (audit) audit('공용 교재 올리기', nm);
        } catch (e) { console.error(e); toast('올리지 못했어요: ' + f.name + ' (' + ((e && e.message) || e) + ')', 'err'); }
      }
      pick.disabled = false; out.textContent = '';
      if (ok) { toast(`${ok}개를 올렸어요.`); load(); }
    });
    const list = books.length
      ? h('div', { class: 'ac-table-wrap' }, h('table', { class: 'ac-table' },
        h('thead', null, h('tr', null, ['종류', '이름', '과목 · 학년', '크기', '올린 날', ''].map((t) => h('th', { text: t })))),
        h('tbody', null, books.map((b) => {
          const del = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '지우기' });
          del.addEventListener('click', async () => {
            if (!(await askConfirm({ title: '공용 교재를 지울까요?', message: `"${b.title}"을(를) 모든 학원에서 지워요. 이미 학원이 내 폴더에 담은 파일은 그대로 남아요.`, okText: '지우기', danger: true }))) return;
            try { for (let i = 0; i < (b.n || 1); i++) await set(ref(db, `${SH}/blobs/${b.fid}/${i}`), null); await set(ref(db, `${SH}/books/${b.id}`), null); toast('지웠어요.'); if (audit) audit('공용 교재 지우기', b.name || b.title); load(); }
            catch (e) { toast('지우지 못했어요: ' + ((e && e.message) || e), 'err'); }
          });
          return h('tr', null, h('td', { text: KIND[b.ext] || b.ext }), h('td', { text: b.title }), h('td', { text: [b.subject, b.grade].filter(Boolean).join(' · ') || '-' }), h('td', { text: sizeText(b.size || 0) }), h('td', { text: b.at ? new Date(b.at).toLocaleDateString('ko-KR') : '' }), h('td', null, del));
        }))))
      : h('p', { class: 'ac-note', text: '아직 올린 공용 교재가 없어요.' });
    root.replaceChildren(
      h('section', { class: 'bl-card' }, h('h3', { text: '교재 올리기' }),
        h('p', { class: 'ac-note', text: 'PDF(40MB까지) · 한글 hwp · hwpx · 워드 docx(10MB까지)를 올릴 수 있어요. 학원 선생님은 PAL 아카데미의 [교재 · 기출 › PAL 교재]에서 내 학원에 담아 쓰고, 한글 · 워드 파일은 바로 고칠 수 있어요. 올리기 전에 이용 조건(저작권)을 꼭 확인해 주세요.' }),
        h('div', { class: 'bl-form' }, field('교재 이름 (파일 하나일 때)', title), field('과목', subject), field('학년 · 분류', grade), h('div', { class: 'bl-btns' }, pick, file)), out),
      h('section', { class: 'bl-card' }, h('h3', { text: `올린 교재 (${books.length})` }), list));
  }
  return { show: load };
}
