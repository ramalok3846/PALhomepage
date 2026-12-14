/* PAL 아카데미 — 문서 공통 동작: 삭제 · 복제 · 이름 바꾸기 · 반에서 빼기 (문제지 sets · 발표 자료 decks · 디자인 designs)
 * 지울 때는 폴더에 걸린 바로가기(files/{id}.link)도 같이 지워요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, toast, modal, confirmBox, db, P, S } = AC;
  const KIND = { sets: ['문제지', '#/set/', '#/library/sets'], decks: ['발표 자료', '#/ppt/', '#/ppt'], designs: ['디자인', '#/design/', '#/design'], books: ['표 문서', '#/timetable/', '#/timetable'] };
  AC.DOC_KIND = KIND;
  const by = () => S.user.displayName || S.user.email || '';

  /** 문서 지우기 (확인 창 포함). 지웠으면 true */
  AC.deleteDoc = async (kind, id, title, ask = true) => {
    if (!AC.need('materials')) return false;
    if (ask && !(await confirmBox(`${KIND[kind][0]} 삭제`, `"${title || '제목 없음'}"을(를) 삭제할까요? 되돌릴 수 없어요.`, '삭제', true))) return false;
    try {
      await db().remove(P(`${kind}/${id}`));
      // 폴더 바로가기 정리
      const files = await db().get(P('files')).catch(() => null);
      const up = {}; Object.keys(files || {}).forEach((fid) => { const l = files[fid] && files[fid].link; if (l && l.t === kind && l.id === id) up[fid] = null; });
      if (Object.keys(up).length) await db().update(P('files'), up);
      toast('삭제했어요', 'ok');
      return true;
    } catch (e) { toast('삭제하지 못했어요: ' + (e.message || e), 'err'); return false; }
  };

  /** 복제 → 새 아이디 */
  AC.copyDoc = async (kind, id) => {
    if (!AC.need('materials')) return null;
    const raw = await db().get(P(`${kind}/${id}`)); if (!raw) { toast('이미 지워진 자료예요', 'err'); return null; }
    const nid = AC.rid(10);
    await db().set(P(`${kind}/${nid}`), Object.assign({}, raw, { title: (raw.title || '제목 없음') + ' (복사본)', updatedAt: Date.now(), by: by() }, kind === 'sets' ? { code: '', showAns: false } : {}));
    toast('복사본을 만들었어요', 'ok'); return nid;
  };

  AC.renameDoc = async (kind, id, title) => {
    if (!AC.need('materials')) return false;
    const v = await AC.prompt1('이름 바꾸기', '새 이름', title || ''); if (v === null || !v.trim()) return false;
    await db().update(P(`${kind}/${id}`), { title: v.trim().slice(0, 120), updatedAt: Date.now(), by: by() }); return true;
  };

  /** 저장 전에 아직 있는지 확인 (다른 창 · 기기에서 지웠으면 되살리지 않게) */
  AC.docAlive = async (kind, id) => {
    try { if ((await db().get(P(`${kind}/${id}/updatedAt`))) != null) return true; return (await db().get(P(`${kind}/${id}`))) != null; } catch (e) { return true; }
  };

  let warned = 0;
  AC.saveIfAlive = async (kind, id, markGone, patch) => {
    if (!(await AC.docAlive(kind, id))) { markGone(); if (Date.now() - warned > 5000) { warned = Date.now(); toast('이 자료는 다른 곳에서 삭제돼서 더 저장하지 않아요', 'err'); } return; }
    return db().update(P(`${kind}/${id}`), patch);
  };
  /** 편집기 안 [삭제] — 먼저 저장을 멈추고 지워요 */
  AC.editorDelete = async (kind, id, title, markGone) => {
    if (!AC.need('materials')) return;
    if (!(await confirmBox(`${KIND[kind][0]} 삭제`, `"${title || '제목 없음'}"을(를) 삭제할까요? 되돌릴 수 없어요.`, '삭제', true))) return;
    markGone();
    if (await AC.deleteDoc(kind, id, title, false)) AC.go(KIND[kind][2]);
  };

  /** 카드 · 줄 옆 ⋯ 메뉴 */
  AC.docMenu = (kind, d, onDone, opt) => {
    opt = opt || {};
    const btn = el('button', { type: 'button', class: 'doc-more', title: '더 보기 (이름 바꾸기 · 복제 · 삭제)', 'aria-label': `${d.title || '제목 없음'} 메뉴`, onclick: (e) => {
      e.preventDefault(); e.stopPropagation();
      let mp = null;
      const act = (label, fn, cls) => el('button', { type: 'button', class: 'doc-act' + (cls ? ' ' + cls : ''), onclick: async () => { mp.close(); const r = await fn(); if (r !== false && onDone) onDone(r); } }, label);
      mp = modal(d.title || '제목 없음', el('div', { class: 'doc-acts' },
        act('열기', () => { AC.go(KIND[kind][1] + d.id); return false; }),
        act('이름 바꾸기', () => AC.renameDoc(kind, d.id, d.title)),
        act('복제', () => AC.copyDoc(kind, d.id)),
        opt.cid && d.cid === opt.cid ? act('반에서 빼기 (자료는 남아요)', async () => { await db().update(P(`${kind}/${d.id}`), { cid: '' }); return true; }) : null,
        act('삭제', () => AC.deleteDoc(kind, d.id, d.title), 'danger')), [{ label: '닫기' }]);
    } }, '⋯');
    return btn;
  };
})(window);
