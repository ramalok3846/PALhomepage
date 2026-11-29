// 고객지원(상담) 페이지: 자주 묻는 질문 검색 · 상담 남기기(consults) · 내 상담 내역과 답변 · 연락처
// 상담은 홈페이지의 상담 창과 같은 곳(consults)에 쌓이고, 이 브라우저에 저장한 목록(pal_consults_v1)도 서로 같이 써요.
(function () {
  'use strict';
  var Mb = window.Mb, h = Mb.h, ic = Mb.ic, DB = Mb.DBU;
  var root = document.getElementById('mb-root');
  document.getElementById('mb-yr').textContent = new Date().getFullYear();
  Mb.shell('support');

  // ---------- 자주 묻는 질문 ----------
  var CATS = [['all', '전체'], ['account', '계정 · 로그인'], ['billing', '요금제 · 크레딧'], ['minor', '만 14세 미만'], ['monitor', 'PAL 모니터']];
  var FAQ = [
    { c: 'account', q: '비밀번호를 잊어버렸어요.', a: '로그인 화면에서 "비밀번호를 잊었어요"를 누르면 가입한 이메일로 재설정 링크를 보내 드려요. 로그인한 상태라면 <a href="/account#security">내 계정 > 보안</a>에서 바꿀 수도 있어요. 메일이 안 보이면 스팸함도 확인해 주세요.' },
    { c: 'account', q: '이름이나 프로필 사진은 어디서 바꾸나요?', a: '<a href="/account#profile">내 계정 > 프로필</a>에서 사진을 올리고 이름을 바꿀 수 있어요. 사진은 정사각형으로 잘려서 저장돼요.' },
    { c: 'account', q: '이메일을 바꾸고 싶어요.', a: '<a href="/account#profile">내 계정 > 프로필</a>의 이메일 옆 "변경"을 누르세요. 새 이메일로 확인 메일이 가고, 메일의 링크를 열면 바뀌어요. Google로 가입한 계정은 Google 계정에서 이메일을 바꿔야 해요.' },
    { c: 'account', q: '로그인했는데 얼마 뒤 자동으로 로그아웃돼요.', a: '안전을 위해 일정 시간(운영자가 정한 시간, 기본 1시간) 동안 활동이 없으면 자동으로 로그아웃돼요. 다시 로그인하면 돼요.' },
    { c: 'account', q: '구글과 이메일 로그인을 둘 다 쓰면 어떻게 되나요?', a: '로그인 방식마다 별도 계정으로 인식될 수 있어요. 쓰던 방식 한 가지로 계속 로그인해 주세요.' },
    { c: 'account', q: '회원 탈퇴는 어떻게 하나요?', a: '<a href="/account#danger">내 계정 > 회원 탈퇴</a>에서 할 수 있어요. 탈퇴하면 계정과 프로필·동의 기록이 지워지고 되돌릴 수 없어요. 법령에 따라 보관해야 하는 결제·환불 기록은 정해진 기간 동안만 따로 보관해요.' },
    { c: 'account', q: '생일을 등록하면 뭐가 좋나요?', a: '생일은 선택 항목이에요. 동의하고 월·일을 등록하면 생일 기간에 크레딧 혜택을 받을 수 있어요(혜택은 진행 중일 때만). 언제든 <a href="/account#privacy">개인정보 · 혜택</a>에서 동의를 철회하고 삭제할 수 있어요.' },
    { c: 'billing', q: '크레딧은 어디서 확인하나요?', a: '<a href="/billing">요금제 · 크레딧</a> 화면 맨 위에서 보유 크레딧을 볼 수 있고, 아래에서 최근 15건의 지급·사용 내역을 확인할 수 있어요.' },
    { c: 'billing', q: '쿠폰은 어떻게 등록하나요?', a: '<a href="/billing#coupon">요금제 · 크레딧 > 쿠폰 등록</a>에 쿠폰 번호를 입력하세요. 쿠폰은 한 계정에서 한 번만 쓸 수 있고, 사용 기간이 지났거나 횟수가 다 찬 쿠폰은 쓸 수 없어요.' },
    { c: 'billing', q: '결제와 환불은 어떻게 되나요?', a: '결제는 Google Pay로 진행하고 카드 정보는 PAL에 저장되지 않아요. 환불 기준은 <a href="/refund">환불 정책</a>에서 확인할 수 있어요.' },
    { c: 'billing', q: '요금제 기간이 끝나면 크레딧은 어떻게 되나요?', a: '기간이 끝나면 무료 요금제로 돌아가고, 남은 크레딧은 그대로 유지돼요.' },
    { c: 'minor', q: '만 14세 미만도 가입할 수 있나요?', a: '네, 법정대리인(부모 등)의 동의가 있으면 가입할 수 있어요. 가입할 때 보호자 이름과 이메일을 적으면 그 이메일로 동의 요청이 가고, 보호자가 메일의 링크로 본인 확인 후 동의하면 서비스를 쓸 수 있어요.' },
    { c: 'minor', q: '만 14세 미만은 어떤 제한이 있나요?', a: '유료 결제는 이용할 수 없고, 소식·공지 메일과 생일·기념일 혜택은 받지 않아요. 만 14세가 되면 이용할 수 있어요.' },
    { c: 'minor', q: '보호자에게 동의 메일이 안 가요.', a: '로그인하면 나오는 대기 화면에서 "동의 요청 다시 보내기"를 누르거나(1분에 한 번), 보호자 이메일을 잘못 적었다면 같은 화면에서 바꿔서 다시 보낼 수 있어요. 메일이 안 오면 스팸함을 확인해 주세요.' },
    { c: 'monitor', q: '보조/메인은 어떻게 다른가요?', a: '"보조"는 조종당하는(제어를 받는) 쪽 기기에, "메인"은 조종하는 쪽 기기에 설치해요. 두 프로그램이 서로 연결되어야 동작해요.' },
    { c: 'monitor', q: '같은 와이파이가 아니어도 쓸 수 있나요?', a: '현재 버전은 같은 네트워크(같은 와이파이 등)에 연결되어 있을 때 가장 안정적으로 동작해요. 인터넷 경유 연결은 계속 개선 중이고, <a href="/pal_monitor/changelog">버전 기록</a>에서 소식을 확인할 수 있어요.' },
    { c: 'monitor', q: '안드로이드에서 설치가 안 돼요.', a: '"출처를 알 수 없는 앱" 설치를 허용해야 해요. 설정에서 권한을 허용한 뒤 다시 설치해 주세요. 일부 기기는 관리자(MDM) 정책으로 설치 자체가 차단될 수 있어요.' },
    { c: 'monitor', q: 'PIN을 잊어버렸어요 (안드로이드 보조).', a: 'PIN 입력 화면 하단의 "PIN 긴급복구" 링크를 누르면 메인 PC와의 연결만 유지된 상태로 바뀌어요. 이 상태에서 메인 앱의 "PIN 초기화" 버튼을 누르면 기본값(384612)으로 되돌릴 수 있어요.' }
  ];

  // ---------- 상담 내역 (홈페이지 상담 창과 같은 저장소) ----------
  var LS = 'pal_consults_v1', lastSend = 0;
  function threads() { try { return JSON.parse(localStorage.getItem(LS) || '[]').filter(function (t) { return t && t.id; }).slice(0, 5); } catch (e) { return []; } }
  function saveThreads(l) { try { localStorage.setItem(LS, JSON.stringify(l.slice(0, 5))); } catch (e) {} }

  var state = { cat: 'all', q: '' };
  var faqBox = h('div', { class: 'mb-faq' }), chips = h('div', { class: 'mb-chips', role: 'group', 'aria-label': '질문 분류' });
  function paintFaq() {
    chips.textContent = '';
    CATS.forEach(function (c) { var b = h('button', { type: 'button', class: 'mb-chip', 'aria-pressed': String(state.cat === c[0]), text: c[1] }); b.addEventListener('click', function () { state.cat = c[0]; paintFaq(); }); chips.appendChild(b); });
    var q = state.q.trim().toLowerCase(), n = 0;
    faqBox.textContent = '';
    FAQ.forEach(function (f) {
      if (state.cat !== 'all' && f.c !== state.cat) return;
      if (q && (f.q + ' ' + f.a.replace(/<[^>]+>/g, '')).toLowerCase().indexOf(q) < 0) return;
      n++;
      var d = h('details'), s = h('summary', null, h('span', { text: f.q }), ic('chev')), a = h('div', { class: 'a' });
      a.innerHTML = f.a; // 위의 고정 문구만 들어가요(사용자 입력 아님)
      d.appendChild(s); d.appendChild(a); if (q) d.open = true; faqBox.appendChild(d);
    });
    if (!n) faqBox.appendChild(h('div', { class: 'mb-empty' }, '찾는 질문이 없어요. 아래에서 상담을 남겨 주세요.'));
  }

  // ---------- 상담 남기기 ----------
  var TYPES = ['계정·로그인', '요금제·크레딧', '오류·버그 신고', '제안·기타'];
  var form = (function () {
    var sel = h('select', { 'aria-label': '문의 종류' }, TYPES.map(function (t) { return h('option', { value: t, text: t }); }));
    var ta = h('textarea', { maxlength: 900, placeholder: '어떤 서비스에서 무슨 일이 있었는지 적어 주세요. (사용 중인 기기·버전·증상을 함께 적으면 빨리 확인할 수 있어요)', 'aria-label': '문의 내용' });
    var name = h('input', { type: 'text', maxlength: 40, placeholder: '이름 (선택)', autocomplete: 'name', 'aria-label': '이름' });
    var mail = h('input', { type: 'email', maxlength: 100, placeholder: '답변 받을 이메일 (선택)', autocomplete: 'email', 'aria-label': '이메일' });
    var hp = h('input', { type: 'text', class: 'mb-hp', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', name: 'website' });
    var agree = h('input', { type: 'checkbox' });
    var cnt = h('small', { text: '0 / 900' });
    var msg = h('div', { class: 'mb-msg', role: 'alert' });
    var send = h('button', { type: 'submit', class: 'mb-btn pri' }, ic('send'), '상담 보내기');
    ta.addEventListener('input', function () { cnt.textContent = ta.value.length + ' / 900'; });
    var f = h('form', { novalidate: true },
      h('label', { class: 'mb-f' }, h('span', { text: '문의 종류' }), sel),
      h('label', { class: 'mb-f' }, h('span', { text: '문의 내용' }), ta, cnt),
      h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:10px' }, h('label', { class: 'mb-f' }, h('span', { text: '이름' }), name), h('label', { class: 'mb-f' }, h('span', { text: '이메일' }), mail)),
      hp,
      h('label', { class: 'mb-sw', style: 'margin:4px 0 12px' }, agree, h('i'), h('span', null, h('b', { text: '[필수] 개인정보 수집·이용에 동의합니다' }), h('small', null, '이름·이메일·문의 내용은 상담 응대에만 쓰고 처리방침에 따라 보관해요. ', h('a', { href: '/privacy', target: '_blank', rel: 'noopener', style: 'text-decoration:underline;text-underline-offset:3px', text: '자세히' })))),
      msg, h('div', { class: 'mb-acts' }, send));
    f.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = ''; msg.className = 'mb-msg';
      if (hp.value) return;
      var text = ta.value.trim();
      if (text.length < 2) { msg.textContent = '문의 내용을 2자 이상 적어 주세요.'; return; }
      if (!agree.checked) { msg.textContent = '개인정보 수집·이용에 동의해 주세요.'; return; }
      if (mail.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim())) { msg.textContent = '이메일 형식이 올바르지 않아요.'; return; }
      if (Date.now() - lastSend < 30000) { msg.textContent = '잠시 후 다시 보내 주세요. (30초에 한 번)'; return; }
      send.disabled = true;
      var body = '[' + sel.value + '] ' + text;
      fetch(DB + '/consults.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: body.slice(0, 1000), name: name.value.trim().slice(0, 40), email: mail.value.trim().slice(0, 100), status: 'new', ts: { '.sv': 'timestamp' } }) })
        .then(function (r) { if (!r.ok) { var er = new Error('http_' + r.status); er.denied = r.status === 401 || r.status === 403; throw er; } return r.json(); })
        .then(function (j) {
          lastSend = Date.now();
          var l = threads(); l.unshift({ id: j.name, text: body.slice(0, 1000), ts: Date.now() }); saveThreads(l);
          ta.value = ''; cnt.textContent = '0 / 900'; msg.textContent = '접수했어요. 답변이 오면 아래 "내 상담 내역"에 표시돼요. (이 브라우저에서 확인할 수 있어요)'; msg.className = 'mb-msg ok';
          paintThreads(); poll();
        })
        .catch(function (er) { msg.textContent = er && er.denied ? '지금은 상담을 받을 수 없어요. 잠시 후 다시 시도하거나 이메일로 문의해 주세요.' : '전송하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.'; })
        .then(function () { send.disabled = false; });
    });
    Mb.onUser(function (u) { if (u) { if (!name.value) name.value = (u.displayName || '').slice(0, 40); if (!mail.value) mail.value = (u.email || '').slice(0, 100); } });
    return f;
  })();

  // ---------- 내 상담 내역 + 답변 확인 ----------
  var threadBox = h('div', { class: 'mb-thread' }), replies = {}, pollT = 0;
  function paintThreads() {
    var l = threads(); threadBox.textContent = '';
    if (!l.length) { threadBox.appendChild(h('div', { class: 'mb-empty' }, '이 브라우저에서 남긴 상담이 없어요.')); return; }
    l.forEach(function (t) {
      var r = replies[t.id];
      threadBox.appendChild(h('div', { class: 'mb-q' }, h('div', { class: 't' }, h('span', { text: Mb.fmtTime(t.ts) }), h('span', { class: 'mb-pill ' + (r ? 'ok' : ''), text: r ? '답변 도착' : '확인 중' })), h('p', { text: t.text }),
        r ? h('div', { class: 'r' }, h('small', { text: 'PAL 담당자 · ' + Mb.fmtTime(r.ts) }), h('div', { style: 'white-space:pre-wrap;overflow-wrap:anywhere', text: r.text })) : null));
    });
  }
  function poll() {
    threads().forEach(function (t) {
      if (replies[t.id]) return;
      fetch(DB + '/consults/' + encodeURIComponent(t.id) + '/reply.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (rep) { if (rep && rep.text && !replies[t.id]) { replies[t.id] = rep; paintThreads(); } }).catch(function () {});
    });
  }

  // ---------- 화면 ----------
  var search = h('input', { type: 'search', placeholder: '궁금한 내용을 검색해 보세요 (예: 비밀번호, 쿠폰, 탈퇴)', 'aria-label': '질문 검색', autocomplete: 'off' });
  search.addEventListener('input', function () { state.q = search.value; if (state.q) state.cat = 'all'; paintFaq(); });
  var hero = Mb.hero('HELP CENTER', '무엇을 도와드릴까요?', '자주 묻는 질문에서 바로 찾거나, 상담을 남겨 주세요. 확인 후 답변드려요.', h('div', { class: 'mb-search' }, ic('search'), search));
  document.getElementById('mb-hero').replaceWith(hero);

  var main = h('div', { class: 'mb-main' },
    h('section', { class: 'mb-card', id: 'faq' }, h('h2', null, ic('help'), '자주 묻는 질문'), h('p', { class: 'sub', text: '대부분의 궁금증은 여기서 바로 해결돼요.' }), chips, faqBox),
    h('div', { class: 'mb-two' },
      h('section', { class: 'mb-card', id: 'consult' }, h('h2', null, ic('chat'), '상담 남기기'), h('p', { class: 'sub', text: '로그인하지 않아도 남길 수 있어요. 이메일을 적으면 답변을 메일로도 받을 수 있어요.' }), form),
      h('div', { class: 'mb-main' },
        h('section', { class: 'mb-card' }, h('h2', null, ic('mail'), '연락처'), h('p', { class: 'sub', text: '개인 프로젝트로 운영되어 24시간 상시 대응이 어려울 수 있어요. 최대 7일 안에 확인하고 회신드려요.' }),
          h('div', { class: 'mb-contact' },
            h('div', null, ic('mail'), h('span', null, h('b', { text: 'support1@ramalok.kr' }), h('small', { text: 'PAL 모니터 · 서비스 이용 문의' }))),
            h('div', null, ic('mail'), h('span', null, h('b', { text: 'support2@ramalok.kr' }), h('small', { text: '불편 사항 · 개선 제안' }))))),
        h('section', { class: 'mb-card', id: 'mine' }, h('h2', null, ic('log'), '내 상담 내역'), h('p', { class: 'sub', text: '이 브라우저에서 남긴 상담과 답변이에요.' }), threadBox))));
  root.replaceChildren(main);
  paintFaq(); paintThreads(); poll(); pollT = setInterval(function () { if (!document.hidden) poll(); }, 20000);
  if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(function () { t.scrollIntoView(); }, 50); }
})();
