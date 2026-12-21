/* 최신 배포 정보(버전 · 크기 · SHA-256)를 서명된 목록 파일(release.json)에서 읽어 화면에 채워요.
 *  · 같은 파일을 PALbrowser 앱·런처가 읽고 서명(release.sig)을 확인해요. 이 페이지는 안내용으로만 보여 줘요.
 *  · 읽지 못하면 "확인 중…" 대신 "확인하지 못했어요"가 남아요(다운로드 자체는 영향이 없어요). */
(function () {
  'use strict';
  function $all(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function set(key, value) { $all('[data-rel="' + key + '"]').forEach(function (e) { e.textContent = value; }); }
  function size(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; }
  function fail() { $all('[data-rel]').forEach(function (e) { if (/확인 중/.test(e.textContent)) e.textContent = '확인하지 못했어요'; }); }

  fetch('/pal_browser/release.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (rel) {
      if (!rel || !rel.latest) { fail(); return; }
      set('version', rel.latest);
      set('ver-exe', rel.latest);
      if (rel.installer) { set('size-exe', '약 ' + size(rel.installer.size)); set('sha-exe', rel.installer.sha256); }
      var a = rel.android;
      if (a && a.apk) { set('ver-apk', a.version || rel.latest); set('size-apk', '약 ' + size(a.apk.size)); set('sha-apk', a.apk.sha256); }
      var box = document.getElementById('relNotes');
      if (box && rel.notes && rel.notes.length) {
        box.textContent = '';
        rel.notes.forEach(function (n) { var li = document.createElement('li'); li.textContent = n; box.appendChild(li); });
        var wrap = document.getElementById('relWrap'); if (wrap) wrap.hidden = false;
      }
      set('published', rel.published || '');
    })
    .catch(fail);
})();
