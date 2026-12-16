/* PAL플레이스 — 데이터 저장소 (초안: 브라우저 localStorage).
   나중에 서버(Firebase 등)로 옮길 때는 이 파일의 load/save 만 바꾸면 돼요. */
(function () {
  var KEY = 'palplace.v1';
  function seed() {
    return {
      profile: { name: '나', avatar: '' },
      // 샘플 장소(초안용). 사용자가 '장소 직접 추가'로 늘려요.
      places: [
        { id: 'p1', name: 'PAL 카페', cat: '카페', addr: '샘플 주소 1', emoji: '☕' },
        { id: 'p2', name: '달빛 책방', cat: '서점', addr: '샘플 주소 2', emoji: '📚' },
        { id: 'p3', name: '보라 미용실', cat: '미용실', addr: '샘플 주소 3', emoji: '💇' },
        { id: 'p4', name: '한입 분식', cat: '음식점', addr: '샘플 주소 4', emoji: '🍜' },
        { id: 'p5', name: '숲속 캠핑장', cat: '여행', addr: '샘플 주소 5', emoji: '🏕️' }
      ],
      visits: [], reviews: [], saved: [], fav: { home: null, school: null, often: null }, coupons: []
    };
  }
  var S;
  function load() {
    try { S = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { S = seed(); }
    return S;
  }
  var warned = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { if (!warned) { warned = true; alert('저장 공간이 가득 찼어요. 사진 수를 줄여 주세요.'); } }
  }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  window.PPStore = {
    get: function () { return S || load(); }, save: save, uid: uid,
    reset: function () { localStorage.removeItem(KEY); load(); },
    exportJson: function () { return JSON.stringify(S, null, 2); }
  };
  load();
})();
