/* PAL플레이스 — 데이터 저장소 (초안: 브라우저 localStorage). 서버로 옮길 때는 이 파일의 load/save 만 바꾸면 돼요. */
(function () {
  var KEY = 'palplace.v2', S, warned = false;
  function ok(o) { return o && o.v === 2 && Array.isArray(o.places) && Array.isArray(o.reviews) && Array.isArray(o.visits) && Array.isArray(o.lists); }
  function load() { try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; } if (!ok(S)) S = PPSeed(); return S; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { if (!warned) { warned = true; alert('저장 공간이 가득 찼어요. 사진 수를 줄이거나 내보내기 후 정리해 주세요.'); } } }
  window.PPStore = {
    get: function () { return S || load(); }, save: save,
    uid: function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} S = PPSeed(); },
    exportJson: function () { return JSON.stringify(S, null, 2); },
    importJson: function (t) { var o = JSON.parse(t); if (!ok(o)) throw new Error('형식이 달라요'); S = o; save(); }
  };
  load();
})();
