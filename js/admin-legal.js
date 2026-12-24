// 관리자 > 약관·정책: 이용약관 · 개인정보처리방침 · 요금/환불 정책을 화면에서 고쳐 게시해요.
// 저장 위치: legal/{terms|privacy|refund} (공개 읽기) · 이전 버전은 legalHistory/{id}/{시각} (관리자만 읽기)
// 게시하면 공개 페이지(/terms · /privacy · /refund)가 바로 이 내용으로 바뀌고, "기본 내용으로 되돌리기"를 누르면 페이지에 들어 있는 기본 내용으로 돌아가요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb, audit } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#lgd-root');
  const DOCS = [
    { id: 'terms', label: '이용약관', page: '/terms' },
    { id: 'privacy', label: '개인정보처리방침', page: '/privacy' },
    { id: 'refund', label: '요금·환불 정책', page: '/refund' },
  ];
  let cur = DOCS[0], live = null, draft = null, dirtyFlag = false;
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; } };
  const email = () => (P.currentUser() && P.currentUser().email) || '';
  // 일반 주소(공개 페이지를 읽어올 곳): 관리자 주소와 짝인 일반 주소의 www/기본 주소
  const publicBase = () => {
    const hn = location.hostname;
    if (/(^|\.)ramalok\.kr$/.test(hn)) return 'https://www.ramalok.kr';
    if (/^adminpalhomepage\.vercel\.app$/.test(hn)) return 'https://palhomepage.vercel.app';
    return location.origin;
  };

  async function loadLive() {
    live = null;
    try { live = (await get(ref(db, 'legal/' + cur.id))).val() || null; }
    catch (e) { if (/permission/i.test(String(e && (e.code || e.message)))) toast('약관을 읽을 수 없어요. Firebase 규칙이 아직 게시되지 않았을 수 있어요.', 'err'); }
  }
  async function fromStatic() {
    const r = await fetch(publicBase() + cur.page + '?_=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('기본 내용을 불러오지 못했어요 (' + r.status + ')');
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const card = doc.querySelector('.lg-card');
    if (!card) throw new Error('기본 페이지 형식을 찾지 못했어요.');
    return window.PalLegal.fromArticle(card);
  }
  async function select(d) {
    cur = d;
    await loadLive();
    if (live) draft = { tag: live.tag || '', title: live.title || '', lead: live.lead || '', effective: live.effective || '', updated: live.updated || '', body: live.body || '' };
    else { try { draft = await fromStatic(); } catch (e) { toast(e.message, 'err'); draft = { tag: '', title: cur.label, lead: '', effective: '', updated: '', body: '' }; } }
    dirtyFlag = false;
    render();
  }

  function preview() {
    const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css">'
      + `<link rel="stylesheet" href="${location.origin}/css/home.css"><link rel="stylesheet" href="${location.origin}/css/legal.css"></head>`
      + '<body class="su-body"><main class="lg-wrap"><article class="lg-card" id="c"></article></main>'
      + `<script src="${location.origin}/js/legal-render.js"><\/script><script>PalLegal.renderInto(document.getElementById('c'), ${JSON.stringify(draft).replace(/</g, '\\u003c')});<\/script></body></html>`;
    const fr = h('iframe', { class: 'lgd-frame', title: '미리보기', sandbox: 'allow-scripts' });
    fr.srcdoc = html;
    return fr;
  }

  function render() {
    root.textContent = '';
    const tabs = h('div', { class: 'sc-chips lgd-tabs' });
    DOCS.forEach((d) => {
      const b = h('button', { type: 'button', class: 'sc-chip' + (d.id === cur.id ? ' on' : ''), text: d.label });
      b.addEventListener('click', async () => {
        if (d.id === cur.id) return;
        if (dirtyFlag && !(await askConfirm({ title: '저장하지 않은 내용이 있어요', message: '다른 문서로 옮기면 지금 고친 내용이 사라져요. 계속할까요?' }))) return;
        select(d);
      });
      tabs.appendChild(b);
    });
    const status = h('p', { class: 'ac-note lgd-status', text: live
      ? `게시 중인 수정본이 있어요 (${live.updatedAt ? new Date(live.updatedAt).toLocaleString('ko-KR') : ''}${live.by ? ' · ' + live.by : ''}). 공개 페이지에 이 내용이 보여요.`
      : '아직 수정본이 없어요. 지금은 페이지에 들어 있는 기본 내용이 보여요. (아래 내용은 그 기본 내용을 불러온 거예요)' });

    const field = (label, key, ph, wide) => {
      const inp = h('input', { type: 'text', value: draft[key] || '', placeholder: ph || '', 'aria-label': label, maxlength: key === 'lead' ? 600 : 200 });
      inp.addEventListener('input', () => { draft[key] = inp.value; dirtyFlag = true; });
      return h('label', { class: 'lgd-f' + (wide ? ' wide' : '') }, h('span', { text: label }), inp);
    };
    const ta = h('textarea', { class: 'lgd-ta', spellcheck: 'false', 'aria-label': '본문', maxlength: 60000 });
    ta.value = draft.body || '';
    ta.addEventListener('input', () => { draft.body = ta.value; dirtyFlag = true; });
    const help = h('details', { class: 'lgd-help' }, h('summary', { text: '서식 안내 (HTML은 쓸 수 없고 아래 규칙만 써요)' }), h('pre', { text:
`## 제목            조항 제목 (목차가 자동으로 만들어져요)
### 소제목
- 항목              목록 (1. 항목 은 번호 목록)
| 구분 | 내용 |     표 (둘째 줄은 |---|---| )
|---|---|
| 가 | 나 |
> 안내 문구         안내 상자
**굵게**  [글자](https://주소 또는 /경로)
빈 줄로 문단을 나눠요.` }));

    const today = new Date().toISOString().slice(0, 10);
    const btnToday = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '최종 수정일을 오늘로' });
    btnToday.addEventListener('click', () => { draft.updated = today; dirtyFlag = true; render(); });

    const pv = h('div', { class: 'lgd-pv' });
    const btnPv = h('button', { type: 'button', class: 'btn btn-ghost', text: '미리보기' });
    btnPv.addEventListener('click', () => { pv.textContent = ''; pv.appendChild(preview()); pv.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });

    const btnBase = h('button', { type: 'button', class: 'btn btn-ghost', text: '페이지 기본 내용 다시 불러오기' });
    btnBase.addEventListener('click', () => guard(btnBase, async () => {
      if (dirtyFlag && !(await askConfirm({ title: '기본 내용으로 덮어쓸까요?', message: '편집 중인 내용이 사라져요. (게시된 내용은 그대로예요)' }))) return;
      draft = await fromStatic(); dirtyFlag = true; render(); toast('기본 내용을 불러왔어요. 게시하기 전까지 공개 페이지는 그대로예요.');
    }));

    const btnDraft = h('button', { type: 'button', class: 'btn btn-ghost', text: '2026-12 개정안 불러오기' });
    btnDraft.addEventListener('click', () => guard(btnDraft, async () => {
      if (!(await askConfirm({ title: '개정안을 불러올까요?', message: '편집 중인 내용이 개정안(만 14세 미만 법정대리인 동의, 쿠키·국외 이전 안내, 통합 운영 문구 정리 등)으로 바뀌어요. 게시하기 전까지 공개 페이지는 그대로예요. 불러온 뒤 【입력 필요】 표시를 모두 채워야 게시할 수 있어요.' }))) return;
      const r = await fetch('/js/legal-drafts.json?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('개정안을 불러오지 못했어요 (' + r.status + ')');
      const all = await r.json(), d = all[cur.id];
      if (!d) throw new Error('이 문서의 개정안이 없어요.');
      draft = { tag: d.tag || '', title: d.title || '', lead: d.lead || '', effective: d.effective || '', updated: d.updated || '', body: d.body || '' };
      dirtyFlag = true; render(); toast('개정안을 불러왔어요. 시행일과 【입력 필요】 표시를 확인한 뒤 게시해 주세요.');
    }));
    const btnSave = h('button', { type: 'button', class: 'btn btn-primary', text: '게시하기' });
    btnSave.addEventListener('click', () => guard(btnSave, async () => {
      if (!draft.title.trim()) throw new Error('제목을 입력해 주세요.');
      if (!draft.body.trim()) throw new Error('본문을 입력해 주세요.');
      if (/【입력 필요/.test(draft.body)) throw new Error('본문에 【입력 필요】 표시가 남아 있어요. 운영자 정보·개인정보 보호책임자 등을 채우거나 해당 문장을 지운 뒤 게시해 주세요.');
      if (!(await askConfirm({ title: `${cur.label}을 게시할까요?`, message: '공개 페이지에 바로 반영돼요. 이용약관·개인정보처리방침은 회원과의 약속이라 신중히 확인해 주세요.' }))) return;
      const now = Date.now();
      const rec = { title: draft.title.trim(), tag: (draft.tag || '').trim(), lead: (draft.lead || '').trim(), effective: (draft.effective || '').trim(), updated: (draft.updated || '').trim(), body: draft.body, enabled: true, updatedAt: now, by: email() };
      await set(ref(db, 'legal/' + cur.id), rec);
      try { await set(ref(db, `legalHistory/${cur.id}/${now}`), { ...rec, at: now }); } catch (e) { console.warn('이전 버전 기록 실패', e); }
      if (audit) audit('legal.save', 'legal/' + cur.id, cur.label);
      live = rec; dirtyFlag = false; render(); toast('게시했어요. 공개 페이지에 바로 반영돼요.');
    }));

    const btnReset = h('button', { type: 'button', class: 'btn danger btn-sm', text: '기본 내용으로 되돌리기', disabled: !live });
    btnReset.addEventListener('click', () => guard(btnReset, async () => {
      if (!(await askConfirm({ title: '기본 내용으로 되돌릴까요?', message: '게시된 수정본을 내리고 페이지에 들어 있는 기본 내용을 다시 보여줘요. (이전 버전 기록은 남아요)' }))) return;
      await set(ref(db, 'legal/' + cur.id), null);
      if (audit) audit('legal.reset', 'legal/' + cur.id, cur.label);
      toast('기본 내용으로 되돌렸어요.'); await select(cur);
    }));

    const histBox = h('div', { class: 'lgd-hist' });
    const btnHist = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '이전 게시 버전 보기' });
    btnHist.addEventListener('click', () => guard(btnHist, async () => {
      const all = (await get(ref(db, 'legalHistory/' + cur.id))).val() || {};
      const keys = Object.keys(all).sort((a, b) => Number(b) - Number(a)).slice(0, 15);
      histBox.textContent = '';
      if (!keys.length) { histBox.appendChild(h('p', { class: 'ac-note', text: '아직 이전 게시 기록이 없어요.' })); return; }
      keys.forEach((k) => {
        const v = all[k], row = h('div', { class: 'lgd-hrow' }, h('span', { text: `${new Date(Number(k)).toLocaleString('ko-KR')}${v.by ? ' · ' + v.by : ''}` }));
        const use = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '편집창으로 불러오기' });
        use.addEventListener('click', () => { draft = { tag: v.tag || '', title: v.title || '', lead: v.lead || '', effective: v.effective || '', updated: v.updated || '', body: v.body || '' }; dirtyFlag = true; render(); toast('불러왔어요. 게시하기를 눌러야 공개돼요.'); });
        row.appendChild(use); histBox.appendChild(row);
      });
    }));

    root.append(
      h('section', { class: 'bl-card' }, tabs, status),
      h('section', { class: 'bl-card' },
        h('div', { class: 'lgd-grid' }, field('제목', 'title', '이용약관'), field('영문 라벨 (제목 위 작은 글자)', 'tag', 'Terms of Service'), field('시행일', 'effective', '2026-11-04'), field('최종 수정일', 'updated', '2026-11-04'), field('설명 (제목 아래 한 줄)', 'lead', '', true)),
        h('div', { class: 'lgd-row' }, btnToday),
        h('label', { class: 'lgd-f wide' }, h('span', { text: '본문' }), ta), help,
        h('div', { class: 'sc-save' }, btnSave, btnPv, btnDraft, btnBase, btnReset)),
      pv,
      h('section', { class: 'bl-card' }, h('h3', { text: '이전 게시 버전' }), btnHist, histBox));
  }

  return { show: () => select(cur) };
}
