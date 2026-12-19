// PAL 소개 첫 화면(시험): 내려가며 나타나기 · 서비스/규칙 메뉴 · 폰 바로가기 시트
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  // 내려가며 나타나기
  var items = all('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.15 });
    items.forEach(function (el) { io.observe(el); });
  } else items.forEach(function (el) { el.classList.add('in'); });

  // 컴퓨터: 위쪽 드롭다운
  all('.ld-dd > button').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var dd = b.parentNode, open = dd.classList.contains('open');
      all('.ld-dd').forEach(function (x) { x.classList.remove('open'); x.firstChild.setAttribute('aria-expanded', 'false'); });
      if (!open) { dd.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
    });
  });
  document.addEventListener('click', function () { all('.ld-dd').forEach(function (x) { x.classList.remove('open'); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { all('.ld-dd').forEach(function (x) { x.classList.remove('open'); }); close(); } });

  // 폰: 아래 바로가기 시트
  function open(which) {
    $('#ldS').hidden = which !== 'svc'; $('#ldR').hidden = which !== 'rule';
    $('#ldT').textContent = which === 'svc' ? '서비스 바로가기' : '이용 규칙';
    document.body.classList.add('sheet-open');
  }
  function close() { document.body.classList.remove('sheet-open'); }
  $('#ldSvc').addEventListener('click', function () { open('svc'); });
  $('#ldRule').addEventListener('click', function () { open('rule'); });
  $('#ldBg').addEventListener('click', close);
  $('#ldSheet').addEventListener('click', function (e) { if (e.target.closest('a')) close(); });

  var y = String(new Date().getFullYear());
  all('.yr').forEach(function (el) { el.textContent = y; });
})();
