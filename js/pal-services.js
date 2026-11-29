/* PAL 서비스 목록 — 통합 로그인 화면(/login)이 "어느 서비스가 로그인을 요청했는지" 보여 줄 때 써요.
 * 서비스 이름은 요청한 주소(돌아갈 주소·팝업을 연 주소)와 맞을 때만 보여 줘요(남의 사이트가 PAL 서비스인 척하지 못하게).
 * 새 서비스를 추가하면 여기에 한 줄 넣으세요: id(폴더 이름) · name · path(주소 앞부분) · hosts(단독 주소가 있다면). */
(function () {
  'use strict';
  var LIST = {
    home: { name: 'PAL 홈페이지', path: '/' },
    palmath: { name: 'PaLMath (맞춤 수학 학습)', path: '/palmath/', hosts: ['math.ramalok.kr'] },
    pal_monitor: { name: 'PAL 모니터', path: '/pal_monitor/' },
    'poland-quiz': { name: '폴란드 퀴즈', path: '/poland-quiz/' },
    'pal-canva': { name: 'PAL 캔바', path: '/pal-canva/' },
    doraksil: { name: '도락실', path: '/doraksil/' },
    'birye-sikdang': { name: '비례식당', path: '/birye-sikdang/' },
    'jjedu-ms-canva': { name: '쩨듀 MS 캔바', path: '/jjedu-ms-canva/' },
    console: { name: 'PAL 콘솔', path: '/console' },
    admin: { name: 'PAL 관리자', path: '/admin', hosts: ['admin.ramalok.kr', 'adminpalhomepage.vercel.app'] }
  };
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
      var byPopup = !!popupOrigin && claimed === id && (byHost || popupOrigin === hubOrigin);
      if (byHost || byPath || byPopup) return { id: id, name: s.name, verified: true };
    }
    if (!popupOrigin && target.pathname === '/' && !claimed) return { id: 'home', name: LIST.home.name, verified: true };
    return null;
  }
  window.PalServices = { list: LIST, identify: identify };
})();
