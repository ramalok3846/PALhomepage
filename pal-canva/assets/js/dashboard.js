// PAL Design - 대시보드 (내 디자인 목록 / 새 디자인 / 템플릿으로 시작)

import { requireUser, authApi, isPermissionError, RULES_HELP } from './firebase.js';
import * as store from './store.js';
import { PRESETS, ensureFontsCss } from './shapes.js';
import { TEMPLATES, templateDoc } from './templates.js';
import { buildPreview } from './render.js';
import { makeThumb } from './export.js';
import { loadBilling, statusOf, tplCouponLeft, memberCouponUnused, isProTemplate } from './billing.js';
import { gateTemplate, proBadge, ACCOUNT_URL, PRICING_URL } from './billingui.js';
import { ACCEPT, SUPPORT_TEXT, fileKind, importFiles, prepareMedia } from './importers.js';
import { newEl, uid } from './shapes.js';
import { $, h, icon, toast, modal, confirmBox, promptBox, fmtDate, copyText, userInitial } from './ui.js';

ensureFontsCss();
const user = await requireUser();
let designs = [];
let busy = false;

// ---------------------------------------------------------------- 상단
const avatar = document.getElementById('avatarBtn');
if (user.photoURL) {
  avatar.innerHTML = '';
  const im = h('img', { src: user.photoURL, alt: '', referrerpolicy: 'no-referrer' });
  avatar.appendChild(im);
} else avatar.textContent = userInitial(user);
document.getElementById('hello').textContent = `${user.displayName || user.email.split('@')[0]}님의 디자인`;
document.getElementById('newBtn').innerHTML = icon('plus', 16) + '새 디자인';
document.getElementById('sIcon').innerHTML = icon('search', 16);

let openPop = null;
function closePop() {
  if (openPop) {
    openPop.remove();
    openPop = null;
  }
}
document.addEventListener('pointerdown', (e) => {
  if (openPop && !openPop.contains(e.target) && !e.target.closest('[data-popbtn]')) closePop();
});
function popAt(anchor, items, extraTop) {
  closePop();
  const r = anchor.getBoundingClientRect();
  const pop = h('div', { class: 'pop' }, ...items);
  document.body.appendChild(pop);
  const w = pop.offsetWidth;
  pop.style.top = r.bottom + window.scrollY + 6 + 'px';
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + window.scrollX + 'px';
  openPop = pop;
  return pop;
}
avatar.dataset.popbtn = '1';
avatar.onclick = () =>
  popAt(avatar, [
    h('div', { class: 'who' }, user.email || user.displayName || ''),
    h('a', { href: ACCOUNT_URL, html: icon('file', 16) + '내 요금제 · 쿠폰' }),
    h('a', { href: '/pal-canva/' , html: icon('file', 16) + '소개 페이지' }),
    h('button', {
      html: icon('logout', 16) + '로그아웃',
      onclick: async () => {
        await authApi.signOut();
        location.href = '/pal-canva/';
      },
    }),
  ]);

// ---------------------------------------------------------------- 새 디자인
async function createAndOpen(doc, withThumb) {
  if (busy) return;
  busy = true;
  toast('디자인을 만드는 중…');
  try {
    let thumb;
    if (withThumb) {
      try {
        thumb = await makeThumb(doc);
      } catch (e) {
        console.warn('thumb failed', e);
      }
    }
    const id = await store.createDesign(user.uid, doc, thumb);
    location.href = `/pal-canva/editor/?id=${encodeURIComponent(id)}`;
  } catch (e) {
    console.error(e);
    busy = false;
    if (isPermissionError(e)) toast(RULES_HELP, 'error', 9000);
    else toast('만들지 못했어요: ' + ((e && e.message) || '네트워크와 로그인 상태를 확인해 주세요.'), 'error', 5000);
  }
}

function presetCard(p) {
  const max = 64;
  const k = Math.min(max / p.w, max / p.h);
  return h('button', { class: 'preset', type: 'button', onclick: () => createAndOpen(store.blankDoc(p.w, p.h)) },
    h('div', { class: 'shape', style: { width: p.w * k + 'px', height: p.h * k + 'px' } }),
    h('b', {}, p.name),
    h('small', {}, `${p.w} × ${p.h}`)
  );
}

function customSizeModal() {
  const w = h('input', { class: 'field', type: 'number', value: '1080', min: '50', max: '4000' });
  const hh = h('input', { class: 'field', type: 'number', value: '1080', min: '50', max: '4000' });
  modal({
    title: '사용자 지정 크기',
    body: h('div', {},
      h('div', { class: 'row2' }, h('div', {}, h('label', { class: 'label' }, '너비 (px)'), w), h('div', {}, h('label', { class: 'label' }, '높이 (px)'), hh)),
      h('p', { class: 'hint' }, '50 ~ 4000px 사이로 입력해 주세요.')
    ),
    actions: [
      { label: '취소', kind: 'ghost' },
      {
        label: '만들기', kind: 'primary',
        onClick: () => {
          const W = Math.round(+w.value), H = Math.round(+hh.value);
          if (!(W >= 50 && W <= 4000 && H >= 50 && H <= 4000)) {
            toast('50 ~ 4000px 사이로 입력해 주세요.', 'error');
            return false;
          }
          createAndOpen(store.blankDoc(W, H));
        },
      },
    ],
  });
}

function renderPresets() {
  const box = document.getElementById('presets');
  box.innerHTML = '';
  PRESETS.forEach((p) => box.appendChild(presetCard(p)));
  box.appendChild(
    h('button', { class: 'preset', type: 'button', onclick: customSizeModal },
      h('div', { class: 'shape', style: { width: '48px', height: '48px', display: 'grid', placeItems: 'center', color: '#7b5cf0' }, html: icon('plus', 22) }),
      h('b', {}, '사용자 지정'),
      h('small', {}, '직접 입력')
    )
  );
}

function renderTemplates() {
  const box = document.getElementById('tpls');
  box.innerHTML = '';
  TEMPLATES.forEach((t) => {
    const doc = templateDoc(t);
    const wTarget = t.w > t.h ? 230 : t.w === t.h ? 190 : 150;
    box.appendChild(
      h('div', { class: 'tpl', role: 'button', tabindex: '0', onclick: async () => { if (await gateTemplate(user.uid, t)) createAndOpen(templateDoc(t), true); } },
        isProTemplate(t) ? proBadge() : null,
        buildPreview(doc, doc.pages[0], wTarget),
        h('b', {}, t.name)
      )
    );
  });
}

document.getElementById('newBtn').onclick = () => {
  const grid = h('div', { class: 'opt-grid' });
  const m = modal({ title: '새 디자인', body: grid, width: 520 });
  PRESETS.forEach((p) =>
    grid.appendChild(h('button', { class: 'opt', type: 'button', onclick: () => (m.close(), createAndOpen(store.blankDoc(p.w, p.h))) }, p.name, h('small', {}, `${p.w} × ${p.h}`)))
  );
  grid.appendChild(h('button', { class: 'opt', type: 'button', onclick: () => (m.close(), customSizeModal()) }, '사용자 지정', h('small', {}, '직접 입력')));
};

// ---------------------------------------------------------------- 파일 가져오기
const importBtn = document.getElementById('importBtn');
const importInput = document.getElementById('importInput');
importInput.accept = ACCEPT;
importBtn.innerHTML = icon('upload', 16) + '파일 가져오기';
importBtn.onclick = () => {
  modal({
    title: '파일 가져오기',
    body: h('div', {},
      h('p', { class: 'modal-text' }, '파일을 고르면 새 디자인으로 열어요.'),
      h('p', { class: 'hint' }, SUPPORT_TEXT),
      h('p', { class: 'hint' }, 'HWP는 글과 그림을 가져와 편집한 뒤 PNG · PDF로 내보낼 수 있어요. (.hwp로 다시 저장은 지원하지 않아요)')
    ),
    actions: [{ label: '닫기', kind: 'ghost' }, { label: '파일 선택', kind: 'primary', onClick: () => importInput.click() }],
  });
};
importInput.addEventListener('change', async () => {
  const files = Array.from(importInput.files);
  importInput.value = '';
  if (!files.length || busy) return;
  busy = true;
  try {
    toast('파일을 읽는 중…', 'info', 4000);
    const media = files.find((f) => ['audio', 'video'].includes(fileKind(f)));
    let doc;
    const notes = [];
    if (media && files.length === 1) {
      const m = await prepareMedia(media);
      const mid = 'a' + uid(8);
      const assets = { [mid]: m.media };
      let pid = '';
      if (m.poster) {
        pid = 'a' + uid(8);
        assets[pid] = m.poster;
      }
      const W = m.kind === 'audio' ? 1080 : 1280, H = m.kind === 'audio' ? 1080 : 720;
      let w, hh;
      if (m.kind === 'audio') {
        w = 760;
        hh = 320;
      } else {
        const k = Math.min((W * 0.9) / m.vw, (H * 0.9) / m.vh);
        w = Math.round(m.vw * k);
        hh = Math.round(m.vh * k);
      }
      const el = newEl('media', { kind: m.kind, media: mid, img: pid, name: media.name.slice(0, 60), w, h: hh, x: Math.round((W - w) / 2), y: Math.round((H - hh) / 2) });
      doc = { title: media.name.replace(/\.[^.]+$/, '').slice(0, 60), w: W, h: H, pages: [{ id: 'p' + uid(6), bg: { fill: '#ffffff' }, els: [el] }], assets };
    } else {
      const { result, errors } = await importFiles(files, { progress: (m2) => toast(m2, 'info', 4000) });
      if (!result) {
        busy = false;
        toast(errors[0] || '가져올 수 있는 내용이 없어요.', 'error', 7000);
        return;
      }
      doc = { title: result.title, w: result.w, h: result.h, pages: result.pages, assets: result.assets };
      notes.push(...errors);
    }
    busy = false;
    await createAndOpen(doc, true);
  } catch (e) {
    console.error(e);
    busy = false;
    toast((e && e.message) || '파일을 가져오지 못했어요.', 'error', 7000);
  }
});

// ---------------------------------------------------------------- 내 디자인 목록
function menuFor(d, anchor) {
  const items = [
    h('a', { href: `/pal-canva/editor/?id=${encodeURIComponent(d.id)}`, html: icon('file', 16) + '열기' }),
    h('button', {
      html: icon('text', 16) + '이름 바꾸기',
      onclick: async () => {
        closePop();
        const t = await promptBox('이름 바꾸기', d.title || '', '디자인 이름');
        if (!t) return;
        try {
          await store.renameDesign(user.uid, d.id, t.slice(0, 60));
          d.title = t.slice(0, 60);
          renderGrid();
        } catch (e) {
          toast('이름을 바꾸지 못했어요.', 'error');
        }
      },
    }),
    h('button', {
      html: icon('copy', 16) + '복제',
      onclick: async () => {
        closePop();
        try {
          toast('복제하는 중…');
          await store.duplicateDesign(user.uid, d.id);
          await refresh();
          toast('복제했어요', 'ok');
        } catch (e) {
          toast('복제하지 못했어요.', 'error');
        }
      },
    }),
  ];
  if (d.shareId) {
    items.push(
      h('button', {
        html: icon('link', 16) + '공유 링크 복사',
        onclick: async () => {
          closePop();
          (await copyText(store.shareUrl(d.shareId))) ? toast('링크를 복사했어요', 'ok') : toast('복사하지 못했어요.', 'error');
        },
      })
    );
  }
  items.push(
    h('button', {
      class: 'danger',
      html: icon('trash', 16) + '삭제',
      onclick: async () => {
        closePop();
        const ok = await confirmBox('디자인 삭제', `“${d.title || '제목 없는 디자인'}”을(를) 삭제할까요? 공유 링크도 함께 닫히고, 되돌릴 수 없어요.`, '삭제', true);
        if (!ok) return;
        try {
          await store.deleteDesign(user.uid, d.id);
          designs = designs.filter((x) => x.id !== d.id);
          renderGrid();
          toast('삭제했어요');
        } catch (e) {
          toast('삭제하지 못했어요.', 'error');
        }
      },
    })
  );
  popAt(anchor, items);
}

function renderGrid() {
  const grid = document.getElementById('grid');
  const q = document.getElementById('q').value.trim().toLowerCase();
  const list = designs.filter((d) => !q || (d.title || '').toLowerCase().includes(q));
  grid.innerHTML = '';
  if (!list.length) {
    grid.appendChild(
      h('div', { class: 'empty-box' },
        designs.length ? '검색 결과가 없어요.' : '아직 만든 디자인이 없어요. 위에서 크기나 템플릿을 골라 시작해 보세요!')
    );
    return;
  }
  list.forEach((d) => {
    const href = `/pal-canva/editor/?id=${encodeURIComponent(d.id)}`;
    const more = h('button', { class: 'icon-btn', type: 'button', 'aria-label': '더보기', html: icon('more', 18), 'data-popbtn': '1' });
    more.onclick = (e) => {
      e.stopPropagation();
      menuFor(d, more);
    };
    grid.appendChild(
      h('div', { class: 'dcard' },
        d.shareId ? h('span', { class: 'shared', html: icon('link', 12) + '공유 중' }) : null,
        h('a', { class: 'thumb', href }, d.thumb ? h('img', { src: d.thumb, alt: '' }) : h('span', { class: 'empty' }, '미리보기 없음')),
        h('div', { class: 'info' },
          h('div', { class: 't' }, h('b', {}, d.title || '제목 없는 디자인'), h('small', {}, `${d.w}×${d.h} · ${fmtDate(d.updatedAt)}`)),
          more
        )
      )
    );
  });
}

async function refresh() {
  try {
    designs = await store.listDesigns(user.uid);
    renderGrid();
  } catch (e) {
    console.error(e);
    document.getElementById('grid').innerHTML = '';
    document.getElementById('grid').appendChild(h('div', { class: 'empty-box' }, isPermissionError(e) ? RULES_HELP : '목록을 불러오지 못했어요. 새로고침해 주세요.'));
  }
}

document.getElementById('q').addEventListener('input', renderGrid);
renderPresets();
renderTemplates();
refresh();

// ---------------------------------------------------------------- PRO 상태 / 쿠폰 안내
(async () => {
  try {
    const b = await loadBilling(user.uid); // 처음이면 회원가입 기념 쿠폰 2장이 들어와요
    const st = statusOf(b);
    const link = document.getElementById('proLink');
    link.innerHTML = '';
    link.append(proBadge(), st.pro ? (st.trialActive ? `체험 ${st.daysLeft}일 남음` : 'PRO 이용 중') : 'PRO 시작');
    link.href = st.pro ? ACCOUNT_URL : PRICING_URL;
    const left = tplCouponLeft(b), mem = memberCouponUnused(b);
    const promo = document.getElementById('promo');
    if ((left > 0 || mem) && !st.pro) {
      promo.appendChild(
        h('div', { class: 'promo' },
          h('span', { html: '🎁' }),
          h('span', { class: 't' }, h('b', {}, '회원가입 기념 쿠폰이 있어요 '), `· PRO 템플릿 무료 사용권 ${left}회${mem ? ' · 멤버십 3개월 무료 쿠폰 1장' : ''}`),
          h('span', { class: 'spacer' }),
          h('a', { class: 'btn primary sm', href: ACCOUNT_URL }, '쿠폰 보기')
        )
      );
    }
  } catch (e) {
    console.warn('billing', e);
  }
})();
