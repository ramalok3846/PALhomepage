/* PAL 2027 (/test) — 스크롤 연출 (외부 라이브러리 없이) */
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
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var vh = window.innerHeight, vw = window.innerWidth;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  /* ---------- 로딩: 같은 탭에서 처음 한 번만 ---------- */
  (function loader() {
    var seen = false;
    try { seen = sessionStorage.getItem("tx_seen") === "1"; sessionStorage.setItem("tx_seen", "1"); } catch (e) {}
    if (seen || reduce) { body.classList.add("is-revisit"); body.classList.remove("is-loading"); return; }
    var bar = $("#tx-loadbar"), start = performance.now(), dur = 900;
    function step(t) {
      var p = clamp((t - start) / dur, 0, 1);
      bar.style.width = (ease(p) * 100) + "%";
      if (p < 1) requestAnimationFrame(step);
      else setTimeout(function () { body.classList.remove("is-loading"); window.scrollTo(0, 0); }, 120);
    }
    requestAnimationFrame(step);
  })();

  /* ---------- 요약 문단: 글자 나누기 (+ 강조 구절) ---------- */
  var manifesto = $("#tx-manifesto"), chars = [];
  (function split() {
    var text = manifesto.textContent.trim(), hlSet = {};
    (manifesto.dataset.hl || "").split(",").forEach(function (ph) {
      ph = ph.trim(); if (!ph) return;
      var at = text.indexOf(ph);
      while (at > -1) { for (var k = 0; k < ph.length; k++) hlSet[at + k] = 1; at = text.indexOf(ph, at + ph.length); }
    });
    manifesto.setAttribute("aria-label", text);
    manifesto.textContent = "";
    var pos = 0;
    text.split(" ").forEach(function (word, i, arr) {
      var w = document.createElement("span");
      w.style.display = "inline-block"; w.setAttribute("aria-hidden", "true");
      for (var j = 0; j < word.length; j++) {
        var c = document.createElement("span");
        c.className = "c" + (hlSet[pos + j] ? " hl" : ""); c.textContent = word[j];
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
  var track = $("#tx-track"), trackMax = 0, hbar = $("#tx-hbar"), hmonth = $("#tx-hmonth");
  var cards = $$(".tx-card", track);
  var flip = $(".tx-flip"), flipBg = $("#tx-flip-bg"), digit = $("#tx-digit"), flipLabel = $("#tx-flip-label"), brandY = $("#tx-brand-y");
  var revealBg = $("#tx-reveal-bg"), revealIn = $("#tx-reveal-in");
  var prog = $("#tx-progress"), top = $(".tx-top");
  var stack = $$(".tx-stack-card");
  var footWord = $(".tx-foot-word");
  var marquees = $$(".tx-marquee").map(function (m) {
    var inner = $(".tx-marquee-in", m), copy = inner.innerHTML;
    inner.innerHTML = copy + copy; // 끊김 없게 두 번
    $$("a", inner).slice($$("a", inner).length / 2).forEach(function (a) { a.setAttribute("tabindex", "-1"); a.setAttribute("aria-hidden", "true"); });
    return { inner: inner, dir: +m.dataset.speed, x: 0 };
  });

  function measure() {
    vh = window.innerHeight; vw = window.innerWidth;
    tops = pins.map(function (el) { var r = el.getBoundingClientRect(); return { top: r.top + window.scrollY, h: el.offsetHeight }; });
    trackMax = Math.max(0, track.scrollWidth - vw);
  }
  function progress(i, y) { var t = tops[i]; return clamp((y - t.top) / Math.max(1, t.h - vh), 0, 1); }
  measure();

  var sy = window.scrollY, last = sy, vel = 0, lastY = sy, nextYear = false;

  function frame() {
    var y = window.scrollY;
    sy = reduce ? y : lerp(sy, y, 0.16);
    if (Math.abs(sy - y) < 0.1) sy = y;
    vel = lerp(vel, y - lastY, 0.1); lastY = y;

    prog.style.transform = "scaleX(" + (y / Math.max(1, doc.scrollHeight - vh)) + ")";
    if (Math.abs(y - last) > 6) { top.classList.toggle("is-hidden", y > last && y > vh * 0.6); last = y; }

    // 1. 히어로 — 숫자마다 다른 속도로 위로 흩어지며 사라짐
    var p0 = progress(0, sy);
    heroLines.forEach(function (l, i) {
      l.style.transform = "translate3d(0," + (-p0 * (20 + i * 22)).toFixed(1) + "%,0)";
    });
    heroIn.style.opacity = String(1 - smooth((p0 - 0.3) / 0.5));
    heroIn.style.transform = "scale(" + (1 - p0 * 0.08).toFixed(4) + ")";
    hint.style.opacity = String(1 - clamp(p0 * 5, 0, 1));

    // 2. 요약 문단 — 글자가 하나씩 밝아짐
    var p1 = progress(1, sy), lit = Math.floor(clamp(p1 * 1.2, 0, 1) * chars.length);
    for (var i = 0; i < chars.length; i++) {
      var on = i < lit;
      if (chars[i]._on !== on) { chars[i]._on = on; chars[i].classList.toggle("on", on); }
    }

    // 4. 가로 타임라인
    var p2 = progress(2, sy);
    track.style.transform = "translate3d(" + (-p2 * trackMax).toFixed(1) + "px,0,0)";
    hbar.style.transform = "scaleX(" + p2 + ")";
    var best = 0, bestD = 1e9;
    cards.forEach(function (c, k) {
      var r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - vw / 2);
      if (d < bestD) { bestD = d; best = k; }
    });
    var m = cards[best].dataset.month; if (hmonth.textContent !== m) hmonth.textContent = m;

    // 5. 흐르는 띠 — 스크롤 속도만큼 빨라짐
    marquees.forEach(function (mq) {
      var half = mq.inner.scrollWidth / 2;
      mq.x -= (reduce ? 0 : (0.6 + Math.abs(vel) * 0.35)) * mq.dir * (vel < 0 ? -1 : 1);
      if (mq.x < -half) mq.x += half; if (mq.x > 0) mq.x -= half;
      mq.inner.style.transform = "translate3d(" + mq.x.toFixed(1) + "px,0,0)";
    });

    // 6. 2026 → 2027 — 마지막 숫자가 넘어가며 배경이 바뀜
    var p3 = progress(3, sy), q = smooth((p3 - 0.2) / 0.4);
    digit.style.transform = "translate3d(0," + (-q * 50).toFixed(2) + "%,0)";
    flipBg.style.opacity = String(q);
    var nx = q > 0.5 || y > tops[3].top + tops[3].h;
    if (nx !== nextYear) {
      nextYear = nx;
      flip.classList.toggle("is-next", nx);
      flipLabel.textContent = nx ? "Hello, 2027" : "그리고, 다음 해";
      brandY.textContent = nx ? "2027" : "2026";
    }

    // 7. 겹쳐 쌓이는 카드 — 뒤 카드가 덮을수록 작고 어두워짐
    for (var k = 0; k < stack.length - 1; k++) {
      var next = stack[k + 1].getBoundingClientRect().top, cur = stack[k].getBoundingClientRect().top;
      var cover = clamp(1 - (next - cur) / (vh * 0.8), 0, 1), inner = stack[k].firstElementChild;
      inner.style.transform = "scale(" + (1 - cover * 0.07).toFixed(4) + ")";
      inner.style.filter = "brightness(" + (1 - cover * 0.45).toFixed(3) + ")";
    }

    // 8. 원이 커지며 화면을 채움
    var p4 = progress(4, sy), q4 = smooth(p4 / 0.55);
    revealBg.style.clipPath = "circle(" + (3 + q4 * 72).toFixed(2) + "% at 50% 50%)";
    var ti = clamp((p4 - 0.4) / 0.3, 0, 1);
    revealIn.style.opacity = String(ti);
    revealIn.style.transform = "translateY(" + ((1 - ease(ti)) * 60).toFixed(1) + "px)";

    // 바닥 큰 글자 — 살짝 떠오름
    var fp = clamp(1 - footWord.getBoundingClientRect().top / vh, 0, 1);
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
    var to = +b.dataset.count, suf = b.dataset.suffix || "", t0 = performance.now(), d = reduce ? 1 : 1500;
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
    for (var i = 0; i < 24; i++) shards.push({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .9, a: Math.random() * 6.28, va: (Math.random() - .5) * .006, s: 6 + Math.random() * 16 });
    function size() { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); window.addEventListener("resize", size);
    window.addEventListener("pointermove", function (e) { tmx = e.clientX / vw; tmy = e.clientY / vh; });
    function draw(t) {
      if (window.scrollY < vh * 1.8) {
        mx = lerp(mx, tmx, .05); my = lerp(my, tmy, .05);
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighter";
        orbs.forEach(function (o) {
          var x = (o.x + Math.sin(t * o.sp + o.ph) * .08 + (mx - .5) * .1) * W;
          var y = (o.y + Math.cos(t * o.sp * 1.3 + o.ph) * .08 + (my - .5) * .1) * H;
          var r = o.r * Math.max(W, H), g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, "rgba(" + o.c + ",.34)"); g.addColorStop(1, "rgba(" + o.c + ",0)");
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        });
        ctx.globalCompositeOperation = "source-over";
        shards.forEach(function (s) {
          if (!reduce) { s.a += s.va; s.y -= .00018 * s.z; if (s.y < -.05) s.y = 1.05; }
          var x = (s.x + (mx - .5) * .06 * s.z) * W, y = (s.y + (my - .5) * .06 * s.z) * H, r = s.s * s.z;
          ctx.save(); ctx.translate(x, y); ctx.rotate(s.a);
          ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * .87, r * .5); ctx.lineTo(-r * .87, r * .5); ctx.closePath();
          ctx.strokeStyle = "rgba(238,240,247," + (.1 + s.z * .16) + ")"; ctx.lineWidth = 1; ctx.stroke();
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
    var cx = -100, cy = -100, rx = cx, ry = cy;
    cur.classList.add("is-idle");
    window.addEventListener("pointermove", function (e) { cx = e.clientX; cy = e.clientY; cur.classList.remove("is-idle"); });
    document.addEventListener("pointerleave", function () { cur.classList.add("is-idle"); });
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
