/* 자동 생성 파일 — config/site.json 을 고친 뒤 `npm run sync` 로 갱신하세요. (직접 고치지 마세요) */
(function (g) {
  'use strict';
  var H = {"general":["ramalok.kr","www.ramalok.kr","palhomepage.vercel.app"],"admin":["admin.ramalok.kr","adminpalhomepage.vercel.app"],"adminToGeneral":{"admin.ramalok.kr":"ramalok.kr","adminpalhomepage.vercel.app":"palhomepage.vercel.app"},"generalToAdmin":{"ramalok.kr":"admin.ramalok.kr","www.ramalok.kr":"admin.ramalok.kr","palhomepage.vercel.app":"adminpalhomepage.vercel.app"},"adminPrefixes":["admin."]};
  function host(h) { return String(h || location.hostname).toLowerCase().replace(/:\d+$/, ''); }
  g.PalHosts = {
    isAdmin: function (h) { h = host(h); if (H.admin.indexOf(h) > -1) return true; return H.adminPrefixes.some(function (p) { return h.indexOf(p) === 0; }); },
    isGeneral: function (h) { return H.general.indexOf(host(h)) > -1; },
    /* 일반 도메인 → 짝이 되는 관리자 도메인 (없으면 '') */
    adminFor: function (h) { return H.generalToAdmin[host(h)] || ''; },
    /* 관리자 도메인 → 짝이 되는 일반 도메인 (없으면 '') */
    generalFor: function (h) { return H.adminToGeneral[host(h)] || ''; }
  };
})(window);
