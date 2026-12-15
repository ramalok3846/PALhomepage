/* PAL /test — 스크롤 연출 (외부 라이브러리 없이) */
(function () {
  "use strict";
  var doc = document.documentElement, body = document.body;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var vh = window.innerHeight, vw = window.innerWidth;

  /* ---------- 로딩 ---------- */
  (function loader() {
    var n = $("#tx-count"), bar = $("#tx-loadbar"), start = performance.now(), dur = reduce ? 200 : 1400;
    function step(t) {
      var p = clamp((t - start) / dur, 0, 1), v = Math.round(ease(p) * 100);
      n.textContent = v; bar.style.width = v + "%";
      if (p < 1) requestAnimationFrame(step);
      else setTimeout(function () { body.classList.remove("is-loading"); window.scrollTo(0, 0); }, 150);
    }
    requestAnimationFrame(step);
  })();
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  /* ---------- 선언문 글자 나누기 ---------- */
  var manifesto = $("#tx-manifesto"), chars = [];
  (function split() {
    var text = manifesto.textContent, hl = ["PAL은", "가볍게", "한곳에"];
    manifesto.setAttribute("aria-label", text);
    manifesto.textContent = "";
    text.split(" ").forEach(function (word, i, arr) {
      var w = document.createElement("span");
      w.style.display = "inline-block"; w.setAttribute("aria-hidden", "true");
      var isHl = hl.indexOf(word.replace(/[,.—]/g, "")) > -1;
      Array.prototype.forEach.call(word, function (ch) {
        var c = document.createElement("span"); c.className = "c" + (isHl ? " hl" : ""); c.textContent = ch;
        w.appendChild(c); chars.push(c);
      });
      manifesto.appendChild(w);
      if (i < arr.length - 1) manifesto.appendChild(document.createTextNode(" "));
    });
  })();

  /* ---------- 고정 구역의 진행률 ---------- */
  var pins = $$("[data-pin]");
  var tops = [];
  function measure() {
    vh = window.innerHeight; vw = window.innerWidth;
    tops = pins.map(function (el) { var r = el.getBoundingClientRect(); return { el: el, top: r.top + window.scrollY, h: el.offsetHeight }; });
    trackMax = Math.max(0, track.scrollWidth - vw);
  }
  function progress(i, y) { var t = tops[i]; return clamp((y - t.top) / Math.max(1, t.h - vh), 0, 1); }

  var heroTitle = $("#tx-hero-title"), heroSub = $("#tx-hero-sub"), hint = $("#tx-scrollhint");
  var track = $("#tx-track"), trackMax = 0, hbar = $("#tx-hbar"), hidx = $("#tx-hidx");
  var cards = $$(".tx-card", track);
  $("#tx-htotal").textContent = String(cards.length).padStart(2, "0");
  var revealBg = $("#tx-reveal-bg"), revealIn = $("#tx-reveal-in");
  var prog = $("#tx-progress"), top = $(".tx-top");
  var stack = $$(".tx-stack-card");
  var footWord = $(".tx-foot-word");
  var marquees = $$(".tx-marquee").map(function (m) {
    var inner = $(".tx-marquee-in", m); inner.innerHTML += inner.innerHTML; // 끊김 없게 두 번
    return { inner: inner, dir: +m.dataset.speed, x: 0 };
  });

  var sy = window.scrollY, last = sy, vel = 0, lastY = sy;
  measure();

  function frame() {
    var y = window.scrollY;
    sy = reduce ? y : lerp(sy, y, 0.14);
    if (Math.abs(sy - y) < 0.1) sy = y;
    vel = lerp(vel, y - lastY, 0.1); lastY = y;

    // 전체 진행 막대
    var max = Math.max(1, doc.scrollHeight - vh);
    prog.style.transform = "scaleX(" + (y / max) + ")";

    // 상단: 내릴 때 숨기고 올릴 때 보이기
    if (Math.abs(y - last) > 6) { top.classList.toggle("is-hidden", y > last && y > vh * 0.5); last = y; }

    // 1. 히어로 — 글자가 커지며 빠져나감
    var p0 = progress(0, sy);
    var s = 1 + ease(p0) * 7;
    heroTitle.style.transform = "scale(" + s.toFixed(3) + ")";
    heroTitle.style.opacity = String(1 - clamp((p0 - 0.45) / 0.4, 0, 1));
    heroSub.style.opacity = hint.style.opacity = String(1 - clamp(p0 * 4, 0, 1));
    heroSub.style.transform = "translateY(" + (p0 * -80) + "px)";

    // 2. 선언문 — 글자 하나씩 밝아짐
    var p1 = progress(1, sy), lit = Math.floor(clamp(p1 * 1.15, 0, 1) * chars.length);
    for (var i = 0; i < chars.length; i++) {
      var on = i < lit;
      if (chars[i]._on !== on) { chars[i]._on = on; chars[i].classList.toggle("on", on); }
    }

    // 3. 흐르는 띠 — 스크롤 속도만큼 빨라짐
    marquees.forEach(function (m) {
      var half = m.inner.scrollWidth / 2;
      m.x -= (reduce ? 0 : (0.6 + Math.abs(vel) * 0.35)) * m.dir * (vel < 0 ? -1 : 1);
      if (m.x < -half) m.x += half; if (m.x > 0) m.x -= half;
      m.inner.style.transform = "translate3d(" + m.x.toFixed(1) + "px,0,0)";
    });

    // 4. 가로 스크롤
    var p2 = progress(2, sy);
    track.style.transform = "translate3d(" + (-p2 * trackMax).toFixed(1) + "px,0,0)";
    hbar.style.transform = "scaleX(" + p2 + ")";
    var idx = Math.min(cards.length, 1 + Math.round(p2 * (cards.length - 1)));
    var idxS = String(idx).padStart(2, "0"); if (hidx.textContent !== idxS) hidx.textContent = idxS;
    // 카드가 화면 가장자리에서 살짝 기울어짐
    cards.forEach(function (c) {
      var r = c.getBoundingClientRect(), mid = (r.left + r.width / 2) / vw - 0.5;
      c.firstElementChild.nextElementSibling.style.translate = (mid * 24).toFixed(1) + "px 0";
    });

    // 5. 쌓이는 카드 — 뒤 카드가 덮을수록 작고 어두워짐
    for (var k = 0; k < stack.length - 1; k++) {
      var next = stack[k + 1].getBoundingClientRect().top, cur = stack[k].getBoundingClientRect().top;
      var cover = clamp(1 - (next - cur) / (vh * 0.8), 0, 1);
      var inner = stack[k].firstElementChild;
      inner.style.transform = "scale(" + (1 - cover * 0.08).toFixed(4) + ")";
      inner.style.filter = "brightness(" + (1 - cover * 0.5).toFixed(3) + ")";
    }

    // 7. 원이 커지며 화면을 채움
    var p3 = progress(3, sy);
    var q3 = clamp(p3 / 0.55, 0, 1), rad = 3 + q3 * q3 * (3 - 2 * q3) * 72;
    revealBg.style.clipPath = "circle(" + rad.toFixed(2) + "% at 50% 50%)";
    var ti = clamp((p3 - 0.45) / 0.3, 0, 1);
    revealIn.style.opacity = String(ti);
    revealIn.style.transform = "translateY(" + ((1 - ease(ti)) * 60).toFixed(1) + "px)";

    // 바닥 큰 글자 — 살짝 떠오름
    var fr = footWord.getBoundingClientRect();
    var fp = clamp(1 - fr.top / vh, 0, 1);
    footWord.style.transform = "translateY(" + ((1 - fp) * 30).toFixed(1) + "%)";

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);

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
    var to = +b.dataset.count, suf = b.dataset.suffix || "", t0 = performance.now(), d = reduce ? 1 : 1600;
    (function tick(t) {
      var p = clamp((t - t0) / d, 0, 1);
      b.textContent = Math.round(ease(p) * to).toLocaleString("ko-KR") + suf;
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  /* ---------- 히어로 캔버스: 빛 덩어리 + 떠다니는 프리즘 ---------- */
  (function canvas() {
    var cv = $("#tx-canvas"), ctx = cv.getContext("2d"), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W, H, mx = 0.5, my = 0.5, tmx = 0.5, tmy = 0.5;
    var orbs = [
      { c: "107,99,240", r: .55, x: .3, y: .35, sp: .00021, ph: 0 },
      { c: "45,134,240", r: .5, x: .72, y: .6, sp: .00017, ph: 2 },
      { c: "63,91,223", r: .4, x: .5, y: .8, sp: .00025, ph: 4 }
    ];
    var shards = [];
    for (var i = 0; i < 26; i++) shards.push({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .9, a: Math.random() * 6.28, va: (Math.random() - .5) * .006, s: 6 + Math.random() * 18 });
    function size() { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); window.addEventListener("resize", size);
    window.addEventListener("pointermove", function (e) { tmx = e.clientX / vw; tmy = e.clientY / vh; });
    function draw(t) {
      if (window.scrollY < vh * 2.4) {
        mx = lerp(mx, tmx, .05); my = lerp(my, tmy, .05);
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighter";
        orbs.forEach(function (o) {
          var x = (o.x + Math.sin(t * o.sp + o.ph) * .08 + (mx - .5) * .1) * W;
          var y = (o.y + Math.cos(t * o.sp * 1.3 + o.ph) * .08 + (my - .5) * .1) * H;
          var r = o.r * Math.max(W, H);
          var g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, "rgba(" + o.c + ",.38)"); g.addColorStop(1, "rgba(" + o.c + ",0)");
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        });
        ctx.globalCompositeOperation = "source-over";
        shards.forEach(function (s) {
          if (!reduce) { s.a += s.va; s.y -= .00018 * s.z; if (s.y < -.05) s.y = 1.05; }
          var x = (s.x + (mx - .5) * .06 * s.z) * W, y = (s.y + (my - .5) * .06 * s.z) * H, r = s.s * s.z;
          ctx.save(); ctx.translate(x, y); ctx.rotate(s.a);
          ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * .87, r * .5); ctx.lineTo(-r * .87, r * .5); ctx.closePath();
          ctx.strokeStyle = "rgba(238,240,247," + (.12 + s.z * .18) + ")"; ctx.lineWidth = 1; ctx.stroke();
          ctx.restore();
        });
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  })();

  /* ---------- 커서 · 자석 버튼 ---------- */
  if (fine) {
    var cur = $(".tx-cursor"), dot = $(".tx-cursor-dot"), ring = $(".tx-cursor-ring"), label = $("#tx-cursor-label");
    var cx = vw / 2, cy = vh / 2, rx = cx, ry = cy;
    window.addEventListener("pointermove", function (e) { cx = e.clientX; cy = e.clientY; });
    (function loop() {
      rx = lerp(rx, cx, .18); ry = lerp(ry, cy, .18);
      dot.style.transform = "translate3d(" + cx + "px," + cy + "px,0)";
      ring.style.transform = "translate3d(" + rx + "px," + ry + "px,0)";
      requestAnimationFrame(loop);
    })();
    document.addEventListener("pointerover", function (e) {
      var a = e.target.closest("[data-cursor]");
      cur.classList.toggle("is-hover", !!(a && a.dataset.cursor));
      label.textContent = a ? a.dataset.cursor : "";
      ring.style.borderColor = a && !a.dataset.cursor ? "#fff" : "";
    });
    $$(".tx-magnet").forEach(function (b) {
      b.addEventListener("pointermove", function (e) {
        var r = b.getBoundingClientRect();
        b.style.transform = "translate(" + ((e.clientX - r.left - r.width / 2) * .3) + "px," + ((e.clientY - r.top - r.height / 2) * .4) + "px)";
      });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });
  }

  /* ---------- 안쪽 링크 부드럽게 ---------- */
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href"), el = id.length > 1 ? $(id) : null;
      e.preventDefault();
      window.scrollTo({ top: el ? el.getBoundingClientRect().top + window.scrollY : 0, behavior: reduce ? "auto" : "smooth" });
    });
  });
})();
