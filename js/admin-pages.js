// 관리자 > 홈페이지 관리: 여러 홈페이지(시안)를 만들고, 편집하고, 복제하고, 공개 화면으로 지정해요.
//  - 시안은 homePages/{id} 에 저장돼요 (방문자에게 보이지 않아요).
//  - "공개로 지정"하면 그 시안이 공개 화면(settings/home)이 되고, 이전 공개 화면은 "이전 버전"에 남아요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb, fmtTime, audit } = ctx;
  const { db, ref, get, set, update } = rtdb;
  const modal = $('#modal-pages');
  const box = $('#pg-list');
  let pages = {}, live = null, liveStamp = 0, templates = [];

  const close = () => { modal.hidden = true; };
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden && $('#modal-confirm').hidden) close(); });
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(denied(e) ? '이 작업을 할 권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요.' : (e.message || String(e)), 'err'); } finally { btn.disabled = false; } };
  const denied = (e) => /permission/i.test(String(e && (e.code || e.message)));
  const myEmail = () => (P.currentUser() && P.currentUser().email) || '';

  async function loadTemplates() {
    if (templates.length) return;
    try { templates = (await (await fetch('/js/home-templates.json?v=' + Date.now(), { cache: 'no-store' })).json()).templates || []; } catch (e) { templates = []; }
  }

  async function load() {
    box.textContent = '';
    box.appendChild(h('div', { class: 'empty', text: '불러오는 중…' }));
    await loadTemplates();
    try { pages = (await get(ref(db, 'homePages'))).val() || {}; } catch (e) { pages = {}; if (denied(e)) toast('홈페이지 목록을 읽을 권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요.', 'err'); }
    try { live = (await get(ref(db, 'settings/homeLive'))).val() || null; } catch (e) { live = null; }
    try { liveStamp = Number((await get(ref(db, 'settings/home/updatedAt'))).val()) || 0; } catch (e) { liveStamp = 0; }
    render();
  }

  function createForm() {
    const name = h('input', { type: 'text', maxlength: 40, placeholder: '새 홈페이지 이름 (예: 겨울 이벤트 화면)', 'aria-label': '새 홈페이지 이름' });
    let pick = templates.length ? templates[Math.min(1, templates.length - 1)].id : '';
    const list = h('div', { class: 'tpl-list' });
    templates.forEach((t) => {
      const needCode = t.kind === 'code' && !ctx.getMe().perms.code;
      const r = h('input', { type: 'radio', name: 'tpl', value: t.id, disabled: needCode }); if (t.id === pick && !needCode) r.checked = true;
      r.addEventListener('change', () => { pick = t.id; });
      list.appendChild(h('label', { class: 'tpl' + (needCode ? ' off' : '') }, r, h('span', null, h('b', { text: t.name }), h('small', { text: t.desc + (needCode ? ' (코드 작성 권한 필요)' : '') }))));
    });
    const mk = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '만들고 편집하기' });
    mk.addEventListener('click', () => guard(mk, async () => {
      const t = templates.find((x) => x.id === pick);
      if (!t) { toast('템플릿을 골라 주세요.', 'err'); return; }
      const nm = name.value.trim() || t.name;
      const id = 'p' + Date.now().toString(36);
      const now = Date.now();
      const rec = { name: nm, kind: t.kind, createdAt: now, updatedAt: now, by: myEmail() };
      if (t.kind === 'code') rec.code = t.code; else rec.data = t.data;
      await set(ref(db, 'homePages/' + id), rec);
      if (audit) audit('page.create', id, nm);
      close(); toast('만들었어요. 편집해 보세요.'); await ctx.editPage(id);
    }));
    return h('div', { class: 'pg-new' }, h('h3', { text: '새 홈페이지 만들기' }), h('label', { class: 'fld' }, h('span', { text: '이름' }), name), list, h('div', { class: 'bl-btns' }, mk));
  }

  function liveRow() {
    const sub = live && live.pageId && pages[live.pageId] ? `시안 "${pages[live.pageId].name}"에서 공개${liveStamp > (live.ts || 0) + 1000 ? ' · 이후 직접 수정됨' : ''}` : '공개 화면을 직접 편집해 온 내용';
    const openBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '공개 화면 편집' });
    openBtn.addEventListener('click', () => guard(openBtn, async () => { close(); await ctx.editLive(); }));
    return h('div', { class: 'pg-row is-live' }, h('div', { class: 'pg-main' }, h('b', { text: '지금 공개 중인 화면' }), h('span', { class: 'tag', text: '공개 중' }), h('small', { text: `${sub}${liveStamp ? ' · ' + fmtTime(liveStamp) : ''}` })), h('div', { class: 'pg-btns' }, openBtn));
  }

  function pageRow(id, pg) {
    const isLive = live && live.pageId === id && liveStamp <= (live.ts || 0) + 1000;
    const edit = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '편집' });
    edit.addEventListener('click', () => guard(edit, async () => { close(); await ctx.editPage(id); }));
    const go = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '공개로 지정', disabled: !ctx.getMe().perms.publish || (pg.kind === 'code' && !ctx.getMe().perms.code), title: !ctx.getMe().perms.publish ? '게시 권한이 필요해요' : (pg.kind === 'code' && !ctx.getMe().perms.code ? '코드 페이지를 공개하려면 코드 작성 권한이 필요해요' : '') });
    go.addEventListener('click', () => guard(go, async () => { if (await ctx.goLive(id)) { close(); } }));
    const dup = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '복제', disabled: pg.kind === 'code' && !ctx.getMe().perms.code });
    dup.addEventListener('click', () => guard(dup, async () => {
      const nid = 'p' + Date.now().toString(36), now = Date.now();
      await set(ref(db, 'homePages/' + nid), { ...pg, name: (pg.name || '시안') + ' 복사본', createdAt: now, updatedAt: now, by: myEmail() });
      toast('복제했어요.'); await load();
    }));
    const ren = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '이름 변경' });
    ren.addEventListener('click', () => guard(ren, async () => {
      const nm = (prompt('새 이름', pg.name || '') || '').trim().slice(0, 40);
      if (!nm) return;
      await update(ref(db, 'homePages/' + id), { name: nm, updatedAt: Date.now() }); toast('이름을 바꿨어요.'); await load();
    }));
    const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
    del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: '이 홈페이지를 삭제할까요?', message: `"${pg.name || id}" 시안이 지워져요. ${isLive ? '지금 공개 중인 화면은 그대로 남아요(공개 화면은 별도 저장). ' : ''}되돌릴 수 없어요.`, okText: '삭제', danger: true }))) return;
      await set(ref(db, 'homePages/' + id), null); if (audit) audit('page.delete', id, pg.name || ''); toast('삭제했어요.'); await load(); if (ctx.getActive() === id) await ctx.editLive();
    }));
    return h('div', { class: 'pg-row' }, h('div', { class: 'pg-main' }, h('b', { text: pg.name || id }),
      h('span', { class: 'tag' + (pg.kind === 'code' ? ' code' : ''), text: pg.kind === 'code' ? '코드' : '구성형' }), isLive ? h('span', { class: 'tag live', text: '공개 중과 같음' }) : null,
      h('small', { text: `수정 ${pg.updatedAt ? fmtTime(pg.updatedAt) : '-'}${pg.by ? ' · ' + pg.by : ''}` })),
      h('div', { class: 'pg-btns' }, edit, go, dup, ren, del));
  }

  function render() {
    box.textContent = '';
    box.appendChild(liveRow());
    const ids = Object.keys(pages).sort((a, b) => (pages[b].updatedAt || 0) - (pages[a].updatedAt || 0));
    if (!ids.length) box.appendChild(h('p', { class: 'empty', text: '아직 만든 홈페이지(시안)가 없어요. 아래에서 템플릿으로 시작해 보세요. 시안은 방문자에게 보이지 않아요.' }));
    ids.forEach((id) => box.appendChild(pageRow(id, pages[id])));
    box.appendChild(createForm());
  }

  return { show: () => { modal.hidden = false; return load(); } };
}
