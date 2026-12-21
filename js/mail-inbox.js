// 받은 메일 (/mail): PAL이 나에게 보낸 공지·업데이트·이벤트 메일을 다시 봐요.
// 목록: userMail/{uid} (본인만 읽기) · 내용: mailBodies/{id} (받은 사람만 읽기). 모두 서버가 써요.
// 메일 내용은 스크립트가 막힌 상자(iframe sandbox) 안에서만 보여줘요.
import { app } from '/js/firebase-init.js?v=20261214b';
import { getDatabase, ref, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const Mb = window.Mb, { h, ic } = Mb, M = window.PalMail;
const db = getDatabase(app);
const root = document.getElementById('mb-root');
document.getElementById('mb-yr').textContent = new Date().getFullYear();
Mb.shell('account');
document.getElementById('mb-hero').replaceWith(Mb.hero('MAIL', '받은 메일', 'PAL이 보낸 공지와 소식을 여기서 다시 볼 수 있어요. 받을 메일은 내 계정 > 알림 설정에서 정해요.'));

const CAT = { notice: '서비스 공지 · 업데이트', event: '이벤트 · 혜택', tips: '새 기능 · 사용 팁' };
let seq = 0;

async function open(u, id, meta, box) {
  box.textContent = '';
  box.appendChild(h('div', { class: 'mb-spin', role: 'status' }));
  try {
    const b = (await get(ref(db, `mailBodies/${id}`))).val();
    if (!b) throw new Error('none');
    const r = M.render(b.layout, b.msg, { name: u.displayName || '회원' });
    const fr = h('iframe', { title: r.subject, sandbox: '', style: 'width:100%;height:640px;border:1px solid var(--line);border-radius:14px;background:#f3f4f8' });
    fr.srcdoc = r.html;
    box.textContent = '';
    box.appendChild(h('p', { class: 'sub', text: r.subject }));
    box.appendChild(fr);
  } catch (e) { box.textContent = ''; box.appendChild(h('div', { class: 'mb-msg', text: '메일 내용을 불러오지 못했어요.' })); }
}

async function render(u) {
  const my = ++seq;
  if (!u) { root.replaceChildren(Mb.gate('로그인이 필요해요', '받은 메일을 보려면 먼저 로그인해 주세요.')); return; }
  root.replaceChildren(h('div', { class: 'mb-spin', role: 'status' }));
  let list = {};
  try { list = (await get(ref(db, `userMail/${u.uid}`))).val() || {}; }
  catch (e) { if (my === seq) root.replaceChildren(h('div', { class: 'mb-msg', text: '받은 메일을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.' })); return; }
  if (my !== seq) return;
  const rows = Object.entries(list).map(([id, m]) => ({ id, ...m })).sort((a, b) => b.ts - a.ts);
  const view = h('div', { style: 'margin-top:16px' });
  const items = rows.map((m) => {
    const b = h('button', { type: 'button', class: 'mb-row', style: 'width:100%;text-align:left;grid-template-columns:1fr auto;cursor:pointer;background:none;border:0;border-bottom:1px solid var(--line);padding:14px 4px;font:inherit;color:inherit' },
      h('div', null, h('b', { text: m.subject || '(제목 없음)' }), h('div', { class: 'sub', style: 'margin:2px 0 0', text: CAT[m.cat] || m.cat })), h('small', { text: Mb.fmtDate(m.ts) }));
    b.addEventListener('click', () => { open(u, m.id, m, view); view.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    return b;
  });
  root.replaceChildren(h('div', { class: 'mb-main' }, h('section', { class: 'mb-card' }, h('h2', null, ic('mail'), '받은 메일함'),
    rows.length ? h('div', null, ...items) : h('p', { class: 'sub', text: '아직 받은 메일이 없어요. 공지나 소식이 오면 이곳에 모여요.' }),
    view,
    h('div', { class: 'mb-acts', style: 'margin-top:14px' }, h('a', { class: 'mb-btn sm', href: '/account#notify', text: '알림 설정 바꾸기' })))));
}
Mb.onUser(render);
