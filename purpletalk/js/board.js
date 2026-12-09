// PAL PurpleTalk — 톡게시판 (대화방마다 글 · 댓글 · 상단 고정)
//  저장: bd/{ch/sid/cid | gr/gid | op/oid | dm/pair}/{pid} = { u, n, t(제목), b(내용), ts, pin?, ed? }  ·  댓글: …/{pid}/co/{cid} = { u, n, t, ts }
import { h, icon, iconBtn, avatar, sheet, toast, confirmBox, richText, fmtAgo, fmtDay, fmtTime } from './ui.js';
import { S, userOf, trackUser } from './session.js';
import { R, TS, set, update, remove, newKey, onValue, query, limitToLast } from './db.js';

export function openBoard(room) {
  if (!room.boardPath) return; const base = room.boardPath;
  const body = h('div', { class: 'board' }); let view = 'list', pid = '', offs = [], posts = {};
  let L; const stop = () => { offs.forEach((f) => { try { f(); } catch (_) {} }); offs = []; };
  const mod = !!room.boardMod, canPost = room.canPost !== false && room.canBoard !== false;
  L = sheet('톡게시판', body, { wide: true, onClose: stop });

  // ----- 목록 -----
  function list() {
    stop(); view = 'list'; body.replaceChildren(h('div', { class: 'empty-s', text: '불러오는 중…' }));
    offs.push(onValue(query(R(base), limitToLast(100)), (s) => {
      posts = {}; s.forEach((c) => { posts[c.key] = Object.assign({ id: c.key }, c.val()); });
      const arr = Object.values(posts).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.ts || 0) - (a.ts || 0)); arr.forEach((p) => trackUser(p.u));
      body.replaceChildren(h('div', { class: 'row-end' }, canPost ? h('button', { type: 'button', class: 'btn pri', onclick: () => editor() }, icon('edit', 16), ' 글쓰기') : null),
        arr.length ? h('div', { class: 'bd-list' }, arr.map((p) => h('button', { type: 'button', class: 'bd-i' + (p.pin ? ' pin' : ''), onclick: () => detail(p.id) },
          h('div', { class: 'bd-h' }, p.pin ? h('span', { class: 'pill star' }, icon('pin', 11), ' 고정') : null, h('b', { text: p.t })),
          h('div', { class: 'bd-b', text: String(p.b || '').slice(0, 90) }), h('small', { class: 'muted', text: (p.n || '') + ' · ' + fmtAgo(p.ts) + (p.co ? ' · 댓글 ' + Object.keys(p.co).length : '') })))) : h('div', { class: 'empty-s', text: '아직 글이 없어요. 첫 글을 남겨 보세요' }));
    }, () => body.replaceChildren(h('div', { class: 'empty-s', text: '게시판을 불러오지 못했어요' }))));
  }
  // ----- 글쓰기/수정 -----
  function editor(p) {
    stop(); view = 'edit'; const t = h('input', { class: 'inp', maxlength: 80, placeholder: '제목', 'aria-label': '제목', value: p ? p.t : '' }), b = h('textarea', { class: 'inp', rows: 8, maxlength: 3000, placeholder: '내용을 입력하세요', 'aria-label': '내용' }); b.value = p ? (p.b || '') : '';
    const ok = h('button', { type: 'button', class: 'btn pri', onclick: async () => {
      const tt = t.value.trim(); if (!tt) { toast('제목을 입력해 주세요.', 'err'); return; } ok.disabled = true;
      try {
        if (p) { await update(R(base + '/' + p.id), { t: tt.slice(0, 80), b: b.value.trim().slice(0, 3000), ed: TS() }); detail(p.id); }
        else { const id = newKey(base); await set(R(base + '/' + id), Object.assign({ u: S.me, n: String(room.myName ? room.myName() : S.prof.name).slice(0, 30), t: tt.slice(0, 80), ts: TS() }, b.value.trim() ? { b: b.value.trim().slice(0, 3000) } : {})); detail(id); }
      } catch (e) { console.warn(e); toast('저장하지 못했어요.', 'err'); ok.disabled = false; }
    } }, p ? '수정 완료' : '올리기');
    body.replaceChildren(h('div', { class: 'stack' }, h('button', { type: 'button', class: 'btn sm', onclick: () => (p ? detail(p.id) : list()) }, icon('back', 14), ' 목록'), t, b, ok)); setTimeout(() => t.focus(), 60);
  }
  // ----- 글 상세 + 댓글 -----
  function detail(id) {
    stop(); view = 'detail'; pid = id; body.replaceChildren(h('div', { class: 'empty-s', text: '불러오는 중…' }));
    offs.push(onValue(R(base + '/' + id), (s) => {
      const p = s.val(); if (!p) { toast('삭제된 글이에요.'); list(); return; } p.id = id; trackUser(p.u);
      const cs = Object.entries(p.co || {}).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.ts || 0) - (b.ts || 0)), mine = p.u === S.me;
      const ci = h('input', { class: 'inp', maxlength: 400, placeholder: '댓글을 입력하세요', 'aria-label': '댓글', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) send(); } });
      const send = async () => { const v = ci.value.trim(); if (!v) return; ci.value = ''; try { await set(R(base + '/' + id + '/co/' + newKey(base + '/' + id + '/co')), { u: S.me, n: String(room.myName ? room.myName() : S.prof.name).slice(0, 30), t: v.slice(0, 400), ts: TS() }); } catch (_) { toast('댓글을 남기지 못했어요.', 'err'); ci.value = v; } };
      body.replaceChildren(h('div', { class: 'stack' },
        h('div', { class: 'row-end', style: { justifyContent: 'space-between' } }, h('button', { type: 'button', class: 'btn sm', onclick: list }, icon('back', 14), ' 목록'),
          h('div', { class: 'row-end' }, mod ? h('button', { type: 'button', class: 'btn sm', onclick: () => update(R(base + '/' + id), { pin: !p.pin }).catch(() => toast('처리하지 못했어요.', 'err')) }, icon('pin', 14), p.pin ? ' 고정 해제' : ' 상단 고정') : null,
            mine ? h('button', { type: 'button', class: 'btn sm', onclick: () => editor(p) }, icon('edit', 14), ' 수정') : null,
            (mine || mod) ? h('button', { type: 'button', class: 'btn sm danger', onclick: async () => { if (await confirmBox('이 글을 삭제할까요?', '댓글도 함께 사라져요.', '삭제', true)) remove(R(base + '/' + id)).then(list).catch(() => toast('삭제하지 못했어요.', 'err')); } }, '삭제') : null)),
        h('div', { class: 'bd-post' }, h('h3', { text: p.t }), h('div', { class: 'bd-meta' }, avatar(userOf(p.u) || { name: p.n }, 28), h('b', { text: p.n }), h('small', { class: 'muted', text: fmtDay(p.ts || Date.now()) + ' ' + fmtTime(p.ts || Date.now()) + (p.ed ? ' · 수정됨' : '') })), h('div', { class: 'bd-body' }, richText(p.b || ''))),
        h('div', { class: 'lbl', text: '댓글 ' + cs.length }),
        h('div', { class: 'bd-cs' }, cs.length ? cs.map((c) => h('div', { class: 'bd-c' }, avatar(userOf(c.u) || { name: c.n }, 28), h('div', { class: 'grow' }, h('b', { text: c.n }), ' ', h('small', { class: 'muted', text: fmtAgo(c.ts) }), h('div', { class: 'bd-ct' }, richText(c.t))),
          (c.u === S.me || mod) ? iconBtn('trash', '댓글 삭제', () => remove(R(base + '/' + id + '/co/' + c.id)).catch(() => toast('삭제하지 못했어요.', 'err')), 'sm') : null)) : [h('div', { class: 'muted small', text: '첫 댓글을 남겨 보세요' })]),
        canPost ? h('div', { class: 'row-c', style: { flexWrap: 'nowrap' } }, ci, h('button', { type: 'button', class: 'btn pri', onclick: send }, '등록')) : null));
    }, () => { toast('글을 불러오지 못했어요.', 'err'); list(); }));
  }
  list();
}
