/* PAL 2026 정리 · 2027 계획 (/test) — 스크롤 연출 (외부 라이브러리 없이) */
(function () {
  "use strict";
  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var vh = window.innerHeight, vw = window.innerWidth;

  /* ---------- 요약 문단: 글자 나누기 (+ 강조 구절) ---------- */
  var manifesto = $("#tx-manifesto"), chars = [];
  (function split() {
    var text = manifesto.textContent.trim(), hl = {};
    (manifesto.dataset.hl || "").split(",").forEach(function (ph) {
      ph = ph.trim(); if (!ph) return;
      for (var at = text.indexOf(ph); at > -1; at = text.indexOf(ph, at + ph.length))
        for (var k = 0; k < ph.length; k++) hl[at + k] = 1;
    });
    manifesto.setAttribute("aria-label", text);
    manifesto.textContent = "";
    var pos = 0;
    text.split(" ").forEach(function (word, i, arr) {
      var w = document.createElement("span");
      w.style.display = "inline-block"; w.setAttribute("aria-hidden", "true");
      for (var j = 0; j < word.length; j++) {
        var c = document.createElement("span");
        c.className = "c" + (hl[pos + j] ? " hl" : ""); c.textContent = word[j];
        w.appendChild(c); chars.push(c);
      }
      manifesto.appendChild(w);
      pos += word.length + 1;
      if (i < arr.length - 1) manifesto.appendChild(document.createTextNode(" "));
    });
  })();

  /* ---------- 요소 ---------- */
  var pins = $$("[data-pin]"), tops = [];
  var heroIn = $("#tx-hero-in"), heroLines = $$(".tx-hero-title .tx-line"), hint = $("#tx-scrollhint");
  var track = $("#tx-track"), trackMax = 0, hbar = $("#tx-hbar");
  var cards = $$(".tx-card", track), months = $$("#tx-months li"), monthNames = months.map(function (m) { return m.textContent; });
  var flip = $(".tx-flip"), flipBg = $("#tx-flip-bg"), digit = $("#tx-digit"), brandY = $("#tx-brand-y");
  var revealBg = $("#tx-reveal-bg"), revealIn = $("#tx-reveal-in");
  var prog = $("#tx-progress"), top = $(".tx-top");
  var stack = $$(".tx-stack-card"), footWord = $(".tx-foot-word");

  function measure() {
    vh = window.innerHeight; vw = window.innerWidth;
    tops = pins.map(function (el) { var r = el.getBoundingClientRect(); return { top: r.top + window.scrollY, h: el.offsetHeight }; });
    trackMax = Math.max(0, track.scrollWidth - vw);
  }
  function progress(i, y) { var t = tops[i]; return clamp((y - t.top) / Math.max(1, t.h - vh), 0, 1); }
  measure();

  var sy = window.scrollY, last = sy, nextYear = null, curMonth = -1;

  function frame() {
    var y = window.scrollY;
    sy = reduce ? y : lerp(sy, y, 0.18);
    if (Math.abs(sy - y) < 0.1) sy = y;

    prog.style.transform = "scaleX(" + (y / Math.max(1, doc.scrollHeight - vh)) + ")";
    if (Math.abs(y - last) > 6) { top.classList.toggle("is-hidden", y > last && y > vh * 0.6); last = y; }

    // 1. 첫 화면 — 숫자가 서로 다른 속도로 올라가며 사라짐
    var p0 = progress(0, sy);
    heroLines.forEach(function (l, i) { l.style.transform = "translate3d(0," + (-p0 * (14 + i * 16)).toFixed(1) + "%,0)"; });
    heroIn.style.opacity = String(1 - smooth((p0 - 0.3) / 0.55));
    hint.style.opacity = String(1 - clamp(p0 * 5, 0, 1));

    // 2. 요약 — 글자가 하나씩 진해짐
    var lit = Math.floor(clamp(progress(1, sy) * 1.2, 0, 1) * chars.length);
    for (var i = 0; i < chars.length; i++) {
      var on = i < lit;
      if (chars[i]._on !== on) { chars[i]._on = on; chars[i].classList.toggle("on", on); }
    }

    // 4. 가로 타임라인 + 지금 보이는 달 표시
    var p2 = progress(2, sy);
    track.style.transform = "translate3d(" + (-p2 * trackMax).toFixed(1) + "px,0,0)";
    hbar.style.transform = "scaleX(" + p2 + ")";
    var best = 0, bestD = 1e9;
    for (var c = 0; c < cards.length; c++) {
      var r = cards[c].getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - vw / 2);
      if (d < bestD) { bestD = d; best = c; }
    }
    var mi = monthNames.indexOf(cards[best].dataset.month);
    if (mi !== curMonth) { curMonth = mi; months.forEach(function (m, k) { m.classList.toggle("on", k === mi); }); }

    // 5. 2026 → 2027 — 마지막 숫자가 넘어가며 배경색이 바뀜
    var q = smooth((progress(3, sy) - 0.2) / 0.4);
    digit.style.transform = "translate3d(0," + (-q * 50).toFixed(2) + "%,0)";
    flipBg.style.opacity = String(q);
    var nx = q > 0.5 || y > tops[3].top + tops[3].h;
    if (nx !== nextYear) { nextYear = nx; flip.classList.toggle("is-next", nx); brandY.textContent = nx ? "2027" : "2026"; }

    // 6. 겹쳐 쌓이는 카드 — 뒤 카드가 덮을수록 살짝 작아짐
    for (var k = 0; k < stack.length - 1; k++) {
      var gap = stack[k + 1].getBoundingClientRect().top - stack[k].getBoundingClientRect().top;
      var cover = clamp(1 - gap / (vh * 0.8), 0, 1);
      stack[k].firstElementChild.style.transform = "scale(" + (1 - cover * 0.06).toFixed(4) + ")";
    }

    // 8. 마무리 — 원이 커지며 화면을 채움
    var p4 = progress(4, sy);
    revealBg.style.clipPath = "circle(" + (3 + smooth(p4 / 0.55) * 72).toFixed(2) + "% at 50% 50%)";
    var ti = clamp((p4 - 0.4) / 0.3, 0, 1);
    revealIn.style.opacity = String(ti);
    revealIn.style.transform = "translateY(" + ((1 - ease(ti)) * 40).toFixed(1) + "px)";

    // 바닥 큰 글자 — 아래에서 올라옴
    var fr = footWord.getBoundingClientRect(), fp = clamp((vh - fr.top) / Math.max(1, fr.height * 0.9), 0, 1); // 글씨 높이의 90% 만큼 올라오면 끝(맨 아래에서도 저작권 글씨와 겹치지 않아요)
    footWord.style.transform = "translateY(" + ((1 - fp) * 30).toFixed(1) + "%)";

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  /* ---------- 나타나기 · 숫자 세기 ---------- */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in"); io.unobserve(e.target);
      var b = e.target.querySelector("[data-count]"); if (b) countUp(b);
    });
  }, { threshold: 0.2 });
  $$("[data-reveal]").forEach(function (el) { io.observe(el); });
  function countUp(b) {
    var to = +b.dataset.count, suf = b.dataset.suffix || "", t0 = performance.now(), d = reduce ? 1 : 1300;
    (function tick(t) {
      var p = clamp((t - t0) / d, 0, 1);
      b.textContent = Math.round(ease(p) * to).toLocaleString("ko-KR") + (p >= 1 ? suf : "");
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  /* ---------- 월별 막대: 마우스를 올리면 값 표시 ---------- */
  (function tips() {
    var tip = $("#tx-tip"), fig = tip.parentNode;
    $$(".tx-bar").forEach(function (bar) {
      bar.addEventListener("pointerenter", function () {
        var f = fig.getBoundingClientRect(), r = bar.querySelector("i").getBoundingClientRect();
        tip.textContent = bar.dataset.tip; tip.hidden = false;
        tip.style.left = (r.left + r.width / 2 - f.left) + "px";
        tip.style.top = (r.top - f.top - 28) + "px";
      });
      bar.addEventListener("pointerleave", function () { tip.hidden = true; });
    });
  })();

  /* ---------- 링크 복사 ---------- */
  (function share() {
    var btn = $("#tx-share"); if (!btn) return;
    btn.addEventListener("click", function () {
      var url = location.origin + location.pathname, done = function () { btn.textContent = "복사했어요"; setTimeout(function () { btn.textContent = "링크 복사"; }, 1800); };
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt("이 주소를 복사하세요", url); });
      else prompt("이 주소를 복사하세요", url);
    });
  })();

  /* ---------- 타임라인: 키보드(Tab)로 카드에 가면 그 카드가 보이도록 스크롤 ---------- */
  track.addEventListener("focusin", function (e) {
    var card = e.target.closest(".tx-card"); if (!card || !trackMax) return;
    var t = tops[2], ratio = clamp((card.offsetLeft + card.offsetWidth / 2 - vw / 2) / trackMax, 0, 1);
    track.parentNode.scrollLeft = 0;
    window.scrollTo({ top: t.top + ratio * (t.h - vh), behavior: "auto" });
  });

  /* ---------- 목차 링크: 부드럽게 이동 ---------- */
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href"), el = id.length > 1 ? $(id) : null;
      e.preventDefault();
      window.scrollTo({ top: el ? el.getBoundingClientRect().top + window.scrollY : 0, behavior: reduce ? "auto" : "smooth" });
    });
  });
  /* 2026 한눈에: 링크 복사 */
  (function () { var b = $("#tx-copy2"); if (!b) return; b.addEventListener("click", function () { var u = location.origin + "/2026"; try { navigator.clipboard.writeText(u).then(function () { b.textContent = "복사했어요"; setTimeout(function () { b.textContent = "연말 정리 링크 복사"; }, 1800); }); } catch (e) { prompt("링크를 복사하세요", u); } }); })();
})();
