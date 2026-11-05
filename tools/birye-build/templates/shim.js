/* PAL 비례식당 — 관리자 로그인 브리지
 *
 * 비례식당 화면의 "최종 관리자 현황"은 /api/birye/operator 를 호출합니다.
 *  - 원본 백엔드가 연결돼 있으면: 서버가 그대로 원본에 전달합니다(원본 비밀번호 방식). 이 파일은 아무것도 바꾸지 않아요.
 *  - 원본에 연결이 안 돼 자체 백엔드(Firebase)로 동작 중이면: 서버가 { firebaseLoginRequired: true } 로 답하고,
 *    이 파일이 홈페이지와 같은 Firebase(pal-inte-db) 로그인 창을 띄워 관리자(admins/{uid}) 인증을 합니다.
 *    홈페이지(www)에서 이미 로그인한 브라우저라면 같은 Firebase 로그인 상태를 그대로 씁니다.
 */
(function () {
  "use strict";
  var FB = {
    apiKey: "AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU",
    authDomain: "pal-inte-db.firebaseapp.com",
    projectId: "pal-inte-db",
  };
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  var origFetch = window.fetch.bind(window);
  var sdkPromise = null;

  function loadSdk() {
    if (!sdkPromise) {
      sdkPromise = Promise.all([import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js")]).then(function (m) {
        var app = m[0].getApps()[0] || m[0].initializeApp(FB); // 기본 앱 이름 → 홈페이지와 로그인 상태 공유
        return { auth: m[1].getAuth(app), A: m[1] };
      }).catch(function (e) { sdkPromise = null; throw e; });
    }
    return sdkPromise;
  }

  function currentUser() {
    return loadSdk().then(function (s) {
      return (s.auth.authStateReady ? s.auth.authStateReady() : Promise.resolve()).then(function () { return s.auth.currentUser; });
    });
  }

  function loginDialog() {
    return loadSdk().then(function (s) {
      return new Promise(function (resolve, reject) {
        var wrap = document.createElement("div");
        wrap.setAttribute("role", "dialog");
        wrap.setAttribute("aria-modal", "true");
        wrap.style.cssText = "position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:rgba(40,30,70,.55);font-family:'School Round','Malgun Gothic',sans-serif";
        wrap.innerHTML =
          '<form style="width:min(92vw,380px);background:#fbf9ff;border:3px solid #5b43a3;border-radius:20px;padding:22px;display:grid;gap:12px;box-shadow:0 8px 0 #5b43a366">' +
          '<b style="font-size:20px;color:#4a3a86">관리자 로그인 (PAL 통합 계정)</b>' +
          '<small style="color:#6b5d99;line-height:1.5">홈페이지 관리자와 같은 Firebase 계정으로 로그인해요. 관리자로 등록된 계정만 들어갈 수 있어요.</small>' +
          '<input name="email" type="email" required autocomplete="username" placeholder="이메일" style="padding:12px;border:2px solid #cbbdf0;border-radius:12px;font:inherit">' +
          '<input name="pw" type="password" required autocomplete="current-password" placeholder="비밀번호" style="padding:12px;border:2px solid #cbbdf0;border-radius:12px;font:inherit">' +
          '<p data-err role="alert" style="margin:0;color:#b3261e;min-height:1.2em;font-size:14px"></p>' +
          '<button data-ok type="submit" style="padding:12px;border-radius:12px;border:0;background:#8a6fd1;color:#fff;font:inherit;font-weight:700">로그인</button>' +
          '<button data-google type="button" style="padding:12px;border-radius:12px;border:2px solid #8a6fd1;background:#fff;color:#4a3a86;font:inherit">Google로 로그인</button>' +
          '<button data-cancel type="button" style="padding:8px;border:0;background:none;color:#6b5d99;font:inherit;text-decoration:underline">취소</button></form>';
        document.body.appendChild(wrap);
        var form = wrap.querySelector("form"), err = wrap.querySelector("[data-err]");
        function done(user) { wrap.remove(); resolve(user); }
        function msg(e) {
          var c = e && e.code || "";
          err.textContent = /invalid|wrong|user-not-found|credential/.test(c) ? "이메일 또는 비밀번호가 맞지 않아요." :
            /too-many/.test(c) ? "시도가 너무 많아요. 잠시 후 다시 해 주세요." : "로그인하지 못했어요. 다시 시도해 주세요.";
        }
        form.addEventListener("submit", function (ev) {
          ev.preventDefault();
          err.textContent = "";
          s.A.signInWithEmailAndPassword(s.auth, form.email.value.trim(), form.pw.value).then(function (c) { done(c.user); }, msg);
        });
        wrap.querySelector("[data-google]").addEventListener("click", function () {
          err.textContent = "";
          s.A.signInWithPopup(s.auth, new s.A.GoogleAuthProvider()).then(function (c) { done(c.user); }, msg);
        });
        wrap.querySelector("[data-cancel]").addEventListener("click", function () { wrap.remove(); reject(new Error("cancelled")); });
        form.email.focus();
      });
    });
  }

  function withToken(init, token) {
    var h = new Headers((init && init.headers) || {});
    h.set("Authorization", "Bearer " + token);
    return Object.assign({}, init || {}, { headers: h });
  }

  var OPERATOR = /^\/api\/birye\/operator(?:[/?]|$)/;

  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    if (!OPERATOR.test(url.replace(/^https?:\/\/[^/]+/, ""))) return origFetch(input, init);

    // 1) 이미 로그인돼 있으면 토큰을 붙여서 보냄 (없으면 그대로 보냄 → 원본 백엔드 방식)
    return currentUser().catch(function () { return null; }).then(function (u) {
      return u ? u.getIdToken().then(function (t) { return withToken(init, t); }, function () { return init; }) : init;
    }).then(function (i1) {
      return origFetch(input, i1).then(function (res) {
        if (res.status !== 401 && res.status !== 403) return res;
        return res.clone().json().catch(function () { return null; }).then(function (j) {
          if (!j || !j.firebaseLoginRequired) return res;
          // 2) 자체 백엔드가 Firebase 관리자 로그인을 요구 → 로그인 창
          return loginDialog().then(function (user) {
            return user.getIdToken(true);
          }).then(function (t) { return origFetch(input, withToken(init, t)); }, function () { return res; });
        });
      });
    });
  };
})();
