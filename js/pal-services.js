/* PAL 서비스 목록 — 통합 로그인 화면(/login)이 "어느 서비스가 로그인을 요청했는지" 보여 줄 때 써요.
 * 서비스 이름은 요청한 주소(돌아갈 주소·팝업을 연 주소)와 맞을 때만 보여 줘요(남의 사이트가 PAL 서비스인 척하지 못하게).
 * 새 서비스를 추가하면 여기에 한 줄 넣으세요: id(폴더 이름) · name · path(주소 앞부분) · hosts(단독 주소가 있다면). */
(function () {
  'use strict';
  var LIST = {
    home: { name: 'PAL 홈페이지', path: '/' },
    palmath: { name: 'PALMath (맞춤 수학 학습)', path: '/palmath/', hosts: ['math.ramalok.kr'] },
    'edu-palbank': { name: 'PALEnglish · PALEnglishBank (맞춤 영어 학습)', path: '/edu-palbank/' },
    palscience: { name: 'PALScience (맞춤 과학 학습)', path: '/palscience/' },
    palacademy: { name: 'PAL 아카데미 (학원 관리)', path: '/palacademy/' },
    paledu: { name: 'PAL Edu (과목별 문제은행)', path: '/paledu/' },
    palscience: { name: 'PAL Science (과학 문제은행)', path: '/palscience/' },
    palenglish: { name: 'PALEnglish (맞춤 영어 학습)', path: '/palenglish/' },
    paledubook: { name: 'PAL Edu Book (교재 스캔 · 정리)', path: '/paledubook/' },
    pal_monitor: { name: 'PAL 모니터', path: '/pal_monitor/' },
    pal_browser: { name: 'PAL 브라우저', path: '/pal_browser/' },
    'poland-quiz': { name: '폴란드 퀴즈', path: '/poland-quiz/' },
    'pal-canva': { name: 'PAL 캔바', path: '/pal-canva/' },
    doraksil: { name: '도락실', path: '/doraksil/' },
    'birye-sikdang': { name: '비례식당', path: '/birye-sikdang/' },
    purpletalk: { name: 'PAL PurpleTalk (메신저)', path: '/purpletalk/' },
    palmail: { name: 'PAL Mail (메일)', path: '/palmail/', hosts: ['mail.ramalok.kr'] },
    'jjedu-ms-canva': { name: '쩨듀 MS 캔바', path: '/jjedu-ms-canva/' },
    bbald_ai: { name: '빨드 AI', path: '/bbald_ai/', hosts: ['bbald-origin.ramalok.kr'] },
    lagoai: { name: 'LAGO AI', path: '/lagoai/', hosts: ['lagoai.ramalok.kr'] },
    paldrive: { name: 'PAL Drive (파일 저장소)', path: '/paldrive/', hosts: ['drive.ramalok.kr'] },
    palplace: { name: 'PAL플레이스', path: '/palplace/' },
    palparents: { name: 'PAL Edu 패런츠', path: '/palparents/' },
    palattend: { name: 'PAL 출결', path: '/palattend/' },
    'korail-lcd': { name: '코레일 열차 안내', path: '/korail-lcd/' },
    dronegame: { name: '3D 드론 · 자동차 시뮬레이터', path: '/dronegame/' },
    '3dpill': { name: '스마트 약통 3D', path: '/3dpill/' },
    'pal-console': { name: 'PAL 콘솔', path: '/pal-console/' },
    putreceipt: { name: '푸트리시트', path: '/putreceipt/' },
    account: { name: '내 계정', path: '/account' },
    billing: { name: '요금제 · 크레딧', path: '/billing' },
    support: { name: '고객지원', path: '/support' },
    console: { name: 'PAL 콘솔', path: '/console' },
    admin: { name: 'PAL 관리자', path: '/admin', hosts: ['admin.ramalok.kr', 'adminpalhomepage.vercel.app'] }
  };
  // 연결된 서비스(js/connected-services.js — npm run sync 가 config/site.json 에서 만듦)는 위 목록에 없어도 자동으로 인식해요.
  // 서비스 카드 "자동 추가"와 같은 목록이라, 새 서비스 주소를 만들면 로그인 화면에도 이름이 떠요.
  (window.PalConnected || []).forEach(function (c) {
    if (!c || !c.id || LIST[c.id] || !c.url || !c.name) return;
    LIST[c.id] = { name: c.name, path: c.url.replace(/\/?$/, '/') };
  });
  // PAL 공식 주소(ramalok.kr · www · m · 기본 제공 vercel 주소)에서 연 팝업은 서비스 id 를 밝히면 인정해요
  var OFFICIAL = /^((www|m)\.)?ramalok\.kr$|^((m|admin)?palhomepage)\.vercel\.app$/;
  function underPath(p, base) { p = p.replace(/\/?$/, '/'); return base === '/' ? false : p.indexOf(base.replace(/\/?$/, '/')) === 0; }
  /** claimed: 요청 쪽이 밝힌 서비스 id(없어도 됨), target: 돌아갈 주소(URL), popupOrigin: 팝업을 연 곳의 origin(문자열|null)
   *  → { id, name, verified } | null  (확인되는 서비스만 돌려줘요) */
  function identify(claimed, target, popupOrigin, hubOrigin) {
    var ids = claimed && LIST[claimed] ? [claimed] : Object.keys(LIST);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], s = LIST[id], hosts = s.hosts || [];
      var host = popupOrigin ? new URL(popupOrigin).hostname : target.hostname;
      var byHost = hosts.indexOf(host) >= 0;
      var byPath = !popupOrigin && underPath(target.pathname, s.path);
      // 팝업은 주소 경로를 알 수 없어요: 같은 사이트(허브)에서 연 팝업이거나 그 서비스의 단독 주소에서 열었을 때만 인정
      var byPopup = !!popupOrigin && claimed === id && (byHost || popupOrigin === hubOrigin || OFFICIAL.test(host));
      if (byHost || byPath || byPopup) return { id: id, name: s.name, verified: true };
    }
    if (!popupOrigin && target.pathname === '/' && !claimed) return { id: 'home', name: LIST.home.name, verified: true };
    return null;
  }
  // 화면에 보여 줄 주소: 앞의 www. 와 ? 뒤의 요청 정보·# 는 빼고 "ramalok.kr/bbald_ai/" 처럼 보여 줘요
  function shown(u) { return u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname); }
  /** 로그인·가입 화면 위쪽 "어느 서비스가 요청했나" 안내를 채워요. q: 요청 정보(URLSearchParams), target: 돌아갈 주소(URL) */
  function describe(q, target, popup, popupOrigin, hubOrigin) {
    var svc = identify(q.get('service'), target, popup ? popupOrigin : null, hubOrigin);
    var from = popup && popupOrigin ? new URL(popupOrigin).host.replace(/^www\./, '') : null;
    var name = svc ? svc.name : (from || target.host.replace(/^www\./, ''));
    var addr = shown(target);
    var note = popup ? '로그인하면 이 창이 닫히고 원래 화면으로 돌아가요.' : '로그인하면 위 주소로 돌아가요.';
    if (!svc) note = popup ? '로그인하면 이 창이 닫혀요. 아는 사이트가 아니라면 닫아 주세요.' : 'PAL 서비스 목록에 없는 주소예요. 아는 곳이 아니라면 로그인하지 마세요.';
    return { svc: svc, label: svc ? svc.name : '알 수 없는 요청', name: name, addr: addr, note: note, known: !!svc };
  }
  /** 요청 정보 중 로그인↔가입 화면을 오갈 때 이어 가야 하는 것만 모아요 (주소창에서 지워도 이어지게) */
  function ctxQuery(q) {
    var o = new URLSearchParams();
    ['redirect', 'service', 'mode', 'origin', 'handoff'].forEach(function (k) { if (q.get(k)) o.set(k, q.get(k)); });
    var s = o.toString(); return s ? '?' + s : '';
  }
  /** 안내 상자 그리기 (box: .ax-to 요소) */
  function paint(box, d) {
    box.hidden = false; box.textContent = ''; box.className = 'ax-to' + (d.known ? '' : ' warn');
    var k = document.createElement('small'); k.className = 'ax-to-k'; k.textContent = d.known ? '로그인을 요청한 서비스' : '로그인을 요청한 곳';
    var n = document.createElement('strong'); n.className = 'ax-to-n'; n.textContent = d.name;
    var a = document.createElement('span'); a.className = 'ax-to-a'; a.textContent = d.addr;
    var m = document.createElement('small'); m.className = 'ax-to-m'; m.textContent = d.note;
    box.append(k, n, a, m);
  }
  window.PalServices = { list: LIST, identify: identify, describe: describe, ctxQuery: ctxQuery, paint: paint, shown: shown };
})();
