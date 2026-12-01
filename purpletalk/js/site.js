// PAL PurpleTalk 소개 페이지 — 테마 · 메뉴 · 로그인 상태 · 설치 · 요금제(PAL 실시간 요금제)
import { LIMITS, VERSION } from './env.js';
import { purpleTalkPlans } from './plan.js';
const $ = (s) => document.querySelector(s);
const h = (t, a, ...k) => { const e = document.createElement(t); for (const x in a || {}) { if (x === 'text') e.textContent = a[x]; else if (x === 'class') e.className = a[x]; else e.setAttribute(x, a[x]); } k.flat().forEach((c) => c != null && e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c)); return e; };
$('#yr').textContent = new Date().getFullYear(); $('#ver').textContent = 'v' + VERSION;

// 테마 (PAL 공통 pal_theme)
const modes = ['auto', 'light', 'dark'];
const cur = () => { try { const m = localStorage.getItem('pal_theme'); return m === 'light' || m === 'dark' ? m : 'auto'; } catch (_) { return 'auto'; } };
$('#themeBtn').addEventListener('click', () => {
  const n = modes[(modes.indexOf(cur()) + 1) % 3]; try { n === 'auto' ? localStorage.removeItem('pal_theme') : localStorage.setItem('pal_theme', n); } catch (_) {}
  n === 'auto' ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', n); $('#themeBtn').title = '테마: ' + { auto: '자동', light: '밝게', dark: '어둡게' }[n];
});
// 모바일 메뉴
const mb = $('#menuBtn'); mb.addEventListener('click', () => { const o = $('#links').classList.toggle('open'); mb.setAttribute('aria-expanded', String(o)); });
document.querySelectorAll('#links a').forEach((a) => a.addEventListener('click', () => { $('#links').classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); }));
// 클릭 기록
document.querySelectorAll('[data-ev]').forEach((a) => a.addEventListener('click', () => { if (window.PalAnalytics) try { window.PalAnalytics.event('pt-' + a.dataset.ev); } catch (_) {} }));
// 로그인 상태에 따라 버튼 글자
(function () { const set = (u) => { $('#openApp').textContent = u ? '앱 열기' : '시작하기'; }; if (window.PalSSO) window.PalSSO.onChange(set); })();
// 설치
let evt = null; window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evt = e; });
async function install() {
  if (evt) { evt.prompt(); try { await evt.userChoice; } catch (_) {} evt = null; return; }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  alert(ios ? 'Safari 아래쪽 공유 버튼(□↑) → 「홈 화면에 추가」를 눌러 주세요.' : '브라우저 주소창 오른쪽의 설치 아이콘(⊕) 또는 메뉴의 「앱 설치」를 눌러 주세요.\n이미 설치했다면 앱 목록에서 PurpleTalk 을 열어 보세요.');
}
['#installBtn', '#installBtn2'].forEach((s) => $(s).addEventListener('click', install));
if (matchMedia('(display-mode: standalone)').matches) location.replace('/purpletalk/app/');
// 한도 표
const F = LIMITS.free, P = LIMITS.plus;
[['내가 만드는 팀 공간', F.spaces + '개', P.spaces + '개'], ['그룹채팅', F.groups + '개', P.groups + '개'], ['내가 여는 오픈채팅', F.open + '개', P.open + '개'], ['보내는 파일 크기', F.fileKB + 'KB', P.fileKB + 'KB'], ['사진 해상도', F.imgPx + 'px', P.imgPx + 'px'], ['음성 통화 인원', F.callVoice + '명', P.callVoice + '명'], ['영상 통화 인원', F.callVideo + '명', P.callVideo + '명'], ['노랑 테마 · 별 배지', '—', '제공']]
  .forEach(([a, b, c]) => $('#perks tbody').appendChild(h('tr', {}, h('th', { text: a }), h('td', { text: b }), h('td', { class: 'plus', text: c }))));
// PAL 요금제 (공개 읽기)
(async () => {
  const box = $('#plans');
  try {
    const { DB_URL } = await import('./env.js'); const r = await fetch(DB_URL + '/plans.json', { cache: 'no-store' }); const pl = (await r.json()) || {};
    const list = purpleTalkPlans(pl); // 혜택 문구에 「PurpleTalk」과 「혜택」이 함께 있는 요금제만
    if (!list.length) { box.appendChild(h('p', { class: 'note c', text: '지금 판매 중인 PurpleTalk 포함 요금제가 없어요. 무료로 모든 기능을 쓸 수 있어요.' })); return; }
    list.forEach((k) => { const p = pl[k]; box.appendChild(h('div', { class: 'plan' }, h('h3', { text: p.name || k }), h('div', { class: 'price' }, p.price ? Number(p.price).toLocaleString('ko-KR') + '원' : '무료', p.periodDays ? h('small', { text: ' / ' + p.periodDays + '일' }) : null), (p.perks || []).length ? h('ul', {}, p.perks.filter((t) => /purpletalk/i.test(t)).slice(0, 5).map((t) => h('li', { text: t }))) : null)); });
  } catch (_) { box.appendChild(h('p', { class: 'note c', text: '요금제 정보는 요금제 화면에서 확인해 주세요.' })); }
})();
