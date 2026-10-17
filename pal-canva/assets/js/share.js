import { onUser, requireUser } from './firebase.js';
import * as store from './store.js';
import { ensureFontsCss } from './shapes.js';
import { buildStaticPage } from './render.js';
import { icon, toast, fmtDate } from './ui.js';
import { showExportModal } from './exportui.js';

ensureFontsCss();
const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
let doc = null;
let user = null;
const pages = [];

function state(title, text) {
  $('main').innerHTML = '';
  const d = document.createElement('div');
  d.className = 'share-state';
  d.innerHTML = `<div><h2></h2><p></p><a class="btn primary" href="/pal-canva/">PAL Design 둘러보기</a></div>`;
  d.querySelector('h2').textContent = title;
  d.querySelector('p').textContent = text;
  $('main').appendChild(d);
}

function layout() {
  if (!doc) return;
  const avail = Math.min(window.innerWidth - 24, 1100);
  const s = Math.min(1, avail / doc.w);
  pages.forEach(({ wrap, page }) => {
    wrap.style.width = doc.w * s + 'px';
    wrap.style.height = doc.h * s + 'px';
    page.style.transform = `scale(${s})`;
  });
}

async function init() {
  if (!id) return state('링크가 올바르지 않아요', '공유 링크 주소를 다시 확인해 주세요.');
  let r;
  try {
    r = await store.loadShared(id);
  } catch (e) {
    console.error(e);
    return state('불러오지 못했어요', '네트워크 상태를 확인하고 다시 시도해 주세요.');
  }
  if (!r) return state('공유가 중단됐거나 없는 디자인이에요', '만든 사람이 공유를 끄면 링크가 더 이상 열리지 않아요.');
  doc = r.doc;
  document.title = `${doc.title} – PAL Design`;
  $('ttl').textContent = doc.title;
  $('meta').textContent = `${doc.w}×${doc.h} · ${doc.pages.length}페이지 · ${fmtDate(r.updatedAt)} 업데이트`;

  const main = $('main');
  main.innerHTML = '';
  const body = document.createElement('div');
  body.className = 'share-body';
  doc.pages.forEach((p) => {
    const wrap = document.createElement('div');
    wrap.className = 'share-page';
    wrap.style.position = 'relative';
    const page = buildStaticPage(doc, p);
    page.style.position = 'absolute';
    page.style.left = '0';
    page.style.top = '0';
    page.style.transformOrigin = '0 0';
    wrap.appendChild(page);
    body.appendChild(wrap);
    pages.push({ wrap, page });
  });
  main.appendChild(body);
  layout();
  pages.forEach(({ page }) => page._finish && page._finish());
  document.fonts && document.fonts.ready.then(() => pages.forEach(({ page }) => page._finish && page._finish()));
  window.addEventListener('resize', layout);

  const dl = $('dlBtn');
  dl.hidden = false;
  dl.innerHTML = icon('download', 16) + '<span class="hide-sm">다운로드</span>';
  dl.onclick = () => showExportModal(doc, 0);
  const cp = $('copyBtn');
  cp.hidden = false;
  cp.onclick = async () => {
    if (!user) {
      location.href = '/pal-canva/login/?next=' + encodeURIComponent(location.pathname + location.search);
      return;
    }
    cp.disabled = true;
    try {
      const newId = await store.copySharedToMe(user.uid, doc);
      location.href = `/pal-canva/editor/?id=${encodeURIComponent(newId)}`;
    } catch (e) {
      console.error(e);
      toast('복사하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      cp.disabled = false;
    }
  };
}

onUser((u) => (user = u));
init();
