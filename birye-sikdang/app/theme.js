/* PAL 비례식당 테마 로더
 * app/css/birye.css 맨 위 "테마 설정" 블록을 읽어서 색·아이콘을 적용합니다.
 *   THEME = 번호          ← 숫자만 바꾸면 됩니다
 *   번호 = original|#색코드 | chef|pal
 * original 이면 원래 색 그대로, #색코드 이면 그 색 하나로 사이트 전체 색이 바뀝니다.
 */
(function () {
  "use strict";
  var BASE = "/birye-sikdang";
  var CSS_URL = BASE + "/app/css/birye.css";
  var html = document.documentElement;
  var FALLBACK = { color: "#9C7BD5", icon: "pal" };
  var REF_SAT = 0.52; // 기준 연보라(#9C7BD5)의 채도: 이 값이면 지금의 연보라와 똑같이 나옵니다

  html.style.visibility = "hidden"; // 색이 바뀌기 전 번쩍임 방지(아래 안전장치가 최대 4초 뒤 풀어 줘요)
  var revealed = false;
  function reveal() { if (!revealed) { revealed = true; html.style.visibility = ""; } }
  function fallbackLink() {
    if (document.getElementById("birye-theme-style")) return;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = CSS_URL; l.id = "birye-theme-style";
    document.head.appendChild(l);
  }
  setTimeout(function () { fallbackLink(); reveal(); }, 4000);

  // ---------- 설정 읽기 ----------
  function normHex(h) {
    h = String(h).replace("#", "");
    if (h.length === 3 || h.length === 4) h = h.split("").map(function (c) { return c + c; }).join("");
    return /^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h) ? "#" + h.slice(0, 6).toUpperCase() : null;
  }
  function parseConfig(text) {
    var m = /^\s*\/\*([\s\S]*?)\*\//.exec(text);
    if (!m) return FALLBACK;
    var block = m[1], sel = /^\s*THEME\s*=\s*(\d+)/im.exec(block);
    var entries = {}, re = /^\s*(\d+)\s*=\s*(original|#[0-9a-fA-F]{3,8})\s*\|\s*(chef|pal)\b/gim, e;
    while ((e = re.exec(block))) {
      var c = /^original$/i.test(e[2]) ? "original" : normHex(e[2]);
      if (c) entries[e[1]] = { color: c, icon: e[3].toLowerCase() };
    }
    var pick = sel && entries[sel[1]];
    if (!pick) {
      if (window.console) console.warn("[비례식당 테마] THEME 번호를 목록에서 찾지 못해 기본 테마를 씁니다.");
      pick = entries["2"] || entries[Object.keys(entries)[0]] || FALLBACK;
    }
    return pick;
  }

  // ---------- 색 변환 (따뜻한 노랑·갈색·빨강 계열 → 선택한 색의 색조) ----------
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h * 360, s, l];
  }
  function hsl2rgb(h, s, l) {
    h /= 360;
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    if (!s) { var v = Math.round(l * 255); return [v, v, v]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(function (x) { return Math.round(x * 255); });
  }
  function recolor(css, hex) {
    var rgb = [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); });
    var t = rgb2hsl(rgb[0], rgb[1], rgb[2]), hue = t[0], sc = t[1] < 0.05 ? 0 : Math.min(1.8, t[1] / REF_SAT);
    var h2 = function (n) { return (n < 16 ? "0" : "") + n.toString(16); };
    return css.replace(/(?<=[:,\s(])#([0-9a-fA-F]{3,8})(?![0-9a-zA-Z_-])(?!\{)/g, function (all, raw) {
      var full = raw.length === 3 || raw.length === 4 ? raw.split("").map(function (c) { return c + c; }).join("") : raw;
      if (full.length !== 6 && full.length !== 8) return all;
      var r = parseInt(full.slice(0, 2), 16), g = parseInt(full.slice(2, 4), 16), b = parseInt(full.slice(4, 6), 16), a = full.slice(6, 8);
      var x = rgb2hsl(r, g, b), H = x[0], s = x[1], l = x[2];
      if (s < 0.05) return all;
      if (!(H <= 62 || H >= 335)) return all;                                   // 초록·파랑 계열은 그대로
      if (H >= 38 && H <= 62 && s >= 0.7 && l >= 0.45 && l <= 0.88) return all; // 금색 포인트(코인·별)는 그대로
      var ns = l >= 0.9 ? 0.78 : l >= 0.72 ? Math.min(0.34, s * 0.45) : l >= 0.5 ? Math.min(0.5, s * 0.7) : Math.min(0.34, s * 0.55);
      ns = Math.min(1, ns * sc);
      if (l >= 0.6 && l < 0.9) l = l + (0.9 - l) * 0.3;
      var o = hsl2rgb(hue, ns, l);
      return "#" + h2(o[0]) + h2(o[1]) + h2(o[2]) + a;
    });
  }

  // ---------- 적용 ----------
  function applyIcon(icon) {
    window.__birye_icon = BASE + (icon === "chef" ? "/brand-chef.svg" : "/brand-pal.svg");
    html.setAttribute("data-birye-icon", icon);
    var fav = document.querySelector('link[rel~="icon"]');
    if (fav) fav.href = BASE + (icon === "chef" ? "/favicon-chef.svg" : "/favicon.svg?v=20261217");
  }
  window.__birye_theme = fetch(CSS_URL).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (text) {
    var cfg = parseConfig(text);
    var st = document.createElement("style"); st.id = "birye-theme-style";
    st.textContent = cfg.color === "original" ? text : recolor(text, cfg.color);
    document.head.appendChild(st);
    applyIcon(cfg.icon);
    html.setAttribute("data-birye-color", cfg.color);
    reveal();
    return cfg;
  }).catch(function (e) {
    if (window.console) console.error("[비례식당 테마]", e);
    applyIcon(FALLBACK.icon); fallbackLink(); reveal();
    return FALLBACK;
  });
})();
