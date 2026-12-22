// PAL 공용 로그인 위젯
// 사용법: <script src="/js/auth-widget.js" defer></script>
// (firebase-init.js 보다 나중에, 혹은 순서 상관없이 넣어도 되지만
//  firebase-init.js가 window.palAuth를 채운 뒤에 동작하도록 이벤트로 대기함)
// 페이지의 .navbar 안에 오른쪽 정렬된 로그인 영역을 자동으로 삽입합니다.
// data-pal-auth-slot 속성을 가진 요소가 있으면 그 안에 넣고, 없으면 .navbar 끝에 붙입니다.

(function () {
  var STYLE = document.createElement("style");
  STYLE.textContent = [
    ".pal-auth-slot{display:flex;align-items:center;gap:12px;margin-left:20px;}",
    ".pal-auth-btn{background-color:#7c3aed;color:#fff;border:none;font-size:13px;font-weight:700;padding:8px 16px;cursor:pointer;white-space:nowrap;font-family:inherit;}",
    ".pal-auth-btn:hover{background-color:#6d28d9;}",
    ".pal-auth-user{display:flex;align-items:center;gap:8px;font-size:13px;color:#3f3854;}",
    ".pal-auth-user .pal-avatar{width:26px;height:26px;background-color:#f3e8ff;color:#7c3aed;border:1px solid #ddc9fb;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex-shrink:0;overflow:hidden;border-radius:50%;}",
    ".pal-auth-user .pal-avatar img{width:100%;height:100%;object-fit:cover;display:block;}",
    ".pal-auth-user .pal-email{max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".pal-auth-logout{background:none;border:1px solid #e9e2fc;color:#6b6280;font-size:12px;font-weight:600;padding:6px 10px;cursor:pointer;font-family:inherit;}",
    ".pal-auth-logout:hover{color:#7c3aed;border-color:#ddc9fb;}",
    ".pal-modal-overlay{position:fixed;inset:0;background-color:rgba(30,27,46,0.55);display:none;align-items:center;justify-content:center;padding:24px;z-index:2000;}",
    ".pal-modal-overlay.open{display:flex;}",
    ".pal-modal-box{background-color:#fff;width:100%;max-width:400px;border:1px solid #e9e2fc;}",
    ".pal-modal-header{padding:24px 28px 16px;border-bottom:1px solid #f1eefb;}",
    ".pal-modal-header h2{font-size:18px;font-weight:800;color:#1e1b2e;margin-bottom:4px;}",
    ".pal-modal-header p{font-size:12px;color:#6b6280;}",
    ".pal-modal-body{padding:20px 28px;}",
    ".pal-modal-tabs{display:flex;gap:0;margin-bottom:18px;border-bottom:1px solid #f1eefb;}",
    ".pal-modal-tab{flex:1;text-align:center;padding:8px 0;font-size:13px;font-weight:700;color:#9891ab;cursor:pointer;border-bottom:2px solid transparent;}",
    ".pal-modal-tab.active{color:#7c3aed;border-bottom-color:#7c3aed;}",
    ".pal-field{margin-bottom:12px;}",
    ".pal-field label{display:block;font-size:12px;font-weight:700;color:#3f3854;margin-bottom:4px;}",
    ".pal-field input{width:100%;padding:10px 12px;border:1px solid #e9e2fc;font-size:13px;font-family:inherit;color:#1e1b2e;background:#f8f7ff;}",
    ".pal-field input:focus{outline:none;border-color:#7c3aed;background:#fff;}",
    ".pal-submit-btn{width:100%;padding:12px;background-color:#7c3aed;color:#fff;border:none;font-size:14px;font-weight:700;cursor:pointer;margin-top:6px;font-family:inherit;}",
    ".pal-submit-btn:hover{background-color:#6d28d9;}",
    ".pal-submit-btn:disabled{background-color:#d9d2ee;cursor:not-allowed;}",
    ".pal-divider{display:flex;align-items:center;gap:10px;margin:16px 0;font-size:11px;color:#9891ab;}",
    ".pal-divider::before,.pal-divider::after{content:'';flex:1;height:1px;background-color:#f1eefb;}",
    ".pal-google-btn{width:100%;padding:11px;background-color:#fff;color:#3f3854;border:1px solid #e9e2fc;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;font-family:inherit;}",
    ".pal-google-btn:hover{background-color:#f8f7ff;}",
    ".pal-google-btn svg{width:16px;height:16px;}",
    ".pal-modal-msg{font-size:12px;padding:10px 12px;margin-bottom:12px;display:none;}",
    ".pal-modal-msg.error{display:block;background-color:#fef2f2;border:1px solid #fecaca;color:#991b1b;}",
    ".pal-modal-msg.success{display:block;background-color:#f3e8ff;border:1px solid #ddc9fb;color:#5b21b6;}",
    ".pal-modal-footer{padding:14px 28px 22px;text-align:center;}",
    ".pal-modal-close-link{font-size:12px;color:#9891ab;text-decoration:none;cursor:pointer;background:none;border:none;font-family:inherit;}",
    ".pal-modal-close-link:hover{color:#6b6280;}",
    ".pal-forgot-link{font-size:12px;color:#7c3aed;text-decoration:none;cursor:pointer;background:none;border:none;font-weight:600;font-family:inherit;padding:0;}",
  ].join("\n");
  document.head.appendChild(STYLE);

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") e.className = attrs[k];
        else if (k === "html") e.innerHTML = attrs[k];
        else e.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      e.appendChild(c);
    });
    return e;
  }

  // ---- 로그인/회원가입 모달 ----
  var overlay = el("div", { class: "pal-modal-overlay", id: "palAuthModal" }, [
    el("div", { class: "pal-modal-box" }, [
      el("div", { class: "pal-modal-header" }, [
        el("h2", { html: "PAL 계정" }),
        el("p", { html: "다운로드는 로그인 후 이용할 수 있습니다." }),
      ]),
      el("div", { class: "pal-modal-body" }, [
        el("div", { class: "pal-modal-tabs" }, [
          el("div", { class: "pal-modal-tab active", id: "palTabLogin", html: "로그인" }),
          el("div", { class: "pal-modal-tab", id: "palTabSignup", html: "회원가입" }),
        ]),
        el("div", { class: "pal-modal-msg", id: "palModalMsg" }),

        // 로그인 폼
        el("div", { id: "palLoginForm" }, [
          el("div", { class: "pal-field" }, [
            el("label", { html: "이메일" }),
            el("input", { type: "email", id: "palLoginEmail", autocomplete: "email" }),
          ]),
          el("div", { class: "pal-field" }, [
            el("label", { html: "비밀번호" }),
            el("input", { type: "password", id: "palLoginPassword", autocomplete: "current-password" }),
          ]),
          el("button", { type: "button", class: "pal-forgot-link", id: "palForgotBtn", html: "비밀번호를 잊으셨나요?" }),
          el("button", { type: "button", class: "pal-submit-btn", id: "palLoginSubmit", html: "로그인" }),
          el("div", { class: "pal-divider", html: "또는" }),
          el("button", { type: "button", class: "pal-google-btn", id: "palGoogleLoginBtn" }, [
            (function () {
              var s = el("span", { html: googleIconSvg() + " Google로 계속하기" });
              return s;
            })(),
          ]),
        ]),

        // 회원가입 폼
        el("div", { id: "palSignupForm", style: "display:none;" }, [
          el("div", { class: "pal-field" }, [
            el("label", { html: "닉네임" }),
            el("input", { type: "text", id: "palSignupName", autocomplete: "nickname" }),
          ]),
          el("div", { class: "pal-field" }, [
            el("label", { html: "이메일" }),
            el("input", { type: "email", id: "palSignupEmail", autocomplete: "email" }),
          ]),
          el("div", { class: "pal-field" }, [
            el("label", { html: "비밀번호 (6자 이상)" }),
            el("input", { type: "password", id: "palSignupPassword", autocomplete: "new-password" }),
          ]),
          el("button", { type: "button", class: "pal-submit-btn", id: "palSignupSubmit", html: "회원가입" }),
          el("div", { class: "pal-divider", html: "또는" }),
          el("button", { type: "button", class: "pal-google-btn", id: "palGoogleSignupBtn" }, [
            (function () {
              var s = el("span", { html: googleIconSvg() + " Google로 계속하기" });
              return s;
            })(),
          ]),
        ]),
      ]),
      el("div", { class: "pal-modal-footer" }, [
        el("button", { type: "button", class: "pal-modal-close-link", id: "palModalCloseBtn", html: "닫기" }),
      ]),
    ]),
  ]);

  function googleIconSvg() {
    return (
      '<svg viewBox="0 0 48 48" style="width:16px;height:16px;display:inline-block;vertical-align:-3px;margin-right:4px;">' +
      '<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.5 29.6 4.5 24 4.5 13.2 4.5 4.5 13.2 4.5 24S13.2 43.5 24 43.5c10.8 0 19.5-8.7 19.5-19.5 0-1.3-.1-2.6-.4-3.5z"/>' +
      '<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.5 29.6 4.5 24 4.5c-7.6 0-14.1 4.3-17.4 10.6z"/>' +
      '<path fill="#4CAF50" d="M24 43.5c5.5 0 10.4-1.9 14.3-5.1l-6.6-5.6c-2 1.5-4.7 2.6-7.7 2.6-5.2 0-9.6-3.5-11.2-8.2l-6.6 5.1C9.8 39.1 16.4 43.5 24 43.5z"/>' +
      '<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.4l6.6 5.6C40.9 36.3 43.5 30.6 43.5 24c0-1.3-.1-2.6-.4-3.5z"/>' +
      "</svg>"
    );
  }

  document.body.appendChild(overlay);

  var msgEl = document.getElementById("palModalMsg");
  function showMsg(text, type) {
    msgEl.textContent = text;
    msgEl.className = "pal-modal-msg " + (type || "error");
  }
  function clearMsg() {
    msgEl.className = "pal-modal-msg";
    msgEl.textContent = "";
  }

  var tabLogin = document.getElementById("palTabLogin");
  var tabSignup = document.getElementById("palTabSignup");
  var loginForm = document.getElementById("palLoginForm");
  var signupForm = document.getElementById("palSignupForm");

  function switchTab(which) {
    clearMsg();
    if (which === "login") {
      tabLogin.classList.add("active");
      tabSignup.classList.remove("active");
      loginForm.style.display = "";
      signupForm.style.display = "none";
    } else {
      tabSignup.classList.add("active");
      tabLogin.classList.remove("active");
      signupForm.style.display = "";
      loginForm.style.display = "none";
    }
  }
  tabLogin.addEventListener("click", function () {
    switchTab("login");
  });
  tabSignup.addEventListener("click", function () {
    switchTab("signup");
  });

  function openModal(tab) {
    clearMsg();
    switchTab(tab || "login");
    overlay.classList.add("open");
  }
  function closeModal() {
    overlay.classList.remove("open");
  }
  document.getElementById("palModalCloseBtn").addEventListener("click", closeModal);
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) closeModal();
  });

  function friendlyError(err) {
    var code = (err && err.code) || "";
    var map = {
      "auth/invalid-email": "이메일 형식이 올바르지 않습니다.",
      "auth/user-not-found": "가입되지 않은 이메일입니다.",
      "auth/wrong-password": "비밀번호가 올바르지 않습니다.",
      "auth/invalid-credential": "이메일 또는 비밀번호가 올바르지 않습니다. Google 로 가입한 계정이라면 Google 로 로그인해 주세요.",
      "auth/account-exists-with-different-credential": "이 이메일은 이메일·비밀번호로 가입된 계정입니다. 이메일로 로그인한 뒤 내 계정에서 Google 을 연결할 수 있어요.",
      "auth/email-already-in-use": "이미 가입된 이메일입니다. (Google 로 가입했다면 Google 로 로그인해 주세요)",
      "auth/weak-password": "비밀번호는 6자 이상이어야 합니다.",
      "auth/popup-closed-by-user": "로그인 창이 닫혔습니다.",
      "auth/too-many-requests": "너무 많은 시도가 있었습니다. 잠시 후 다시 시도해 주세요.",
    };
    return map[code] || "오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
  }

  function waitForAuth(cb) {
    if (window.palAuth) {
      cb();
    } else {
      window.addEventListener("pal-firebase-ready", cb, { once: true });
    }
  }

  waitForAuth(function () {
    document.getElementById("palLoginSubmit").addEventListener("click", function () {
      var email = document.getElementById("palLoginEmail").value.trim();
      var pw = document.getElementById("palLoginPassword").value;
      if (!email || !pw) {
        showMsg("이메일과 비밀번호를 입력해 주세요.");
        return;
      }
      window.palAuth
        .signIn(email, pw)
        .then(function () {
          closeModal();
        })
        .catch(function (err) {
          showMsg(friendlyError(err));
        });
    });

    document.getElementById("palSignupSubmit").addEventListener("click", function () {
      var name = document.getElementById("palSignupName").value.trim();
      var email = document.getElementById("palSignupEmail").value.trim();
      var pw = document.getElementById("palSignupPassword").value;
      if (!email || !pw) {
        showMsg("이메일과 비밀번호를 입력해 주세요.");
        return;
      }
      if (pw.length < 6) {
        showMsg("비밀번호는 6자 이상이어야 합니다.");
        return;
      }
      window.palAuth
        .signUp(email, pw, name)
        .then(function () {
          closeModal();
        })
        .catch(function (err) {
          showMsg(friendlyError(err));
        });
    });

    var googleHandler = function () {
      window.palAuth
        .signInWithGoogle()
        .then(function () {
          closeModal();
        })
        .catch(function (err) {
          showMsg(friendlyError(err));
        });
    };
    document.getElementById("palGoogleLoginBtn").addEventListener("click", googleHandler);
    document.getElementById("palGoogleSignupBtn").addEventListener("click", googleHandler);

    document.getElementById("palForgotBtn").addEventListener("click", function () {
      var email = document.getElementById("palLoginEmail").value.trim();
      if (!email) {
        showMsg("먼저 이메일을 입력해 주세요.");
        return;
      }
      window.palAuth
        .resetPassword(email)
        .then(function () {
          showMsg("비밀번호 재설정 메일을 보냈습니다. 받은편지함을 확인해 주세요.", "success");
        })
        .catch(function (err) {
          showMsg(friendlyError(err));
        });
    });
  });

  // ---- 네비게이션 우측 로그인 영역 ----
  function mountAuthSlot() {
    var slot = document.querySelector("[data-pal-auth-slot]");
    if (!slot) {
      var navbar = document.querySelector(".navbar");
      if (!navbar) return null;
      slot = el("div", { class: "pal-auth-slot" });
      navbar.appendChild(slot);
    } else {
      slot.classList.add("pal-auth-slot");
    }
    return slot;
  }

  function renderLoggedOut(slot) {
    slot.innerHTML = "";
    var btn = el("button", { class: "pal-auth-btn", type: "button", html: "로그인 / 회원가입" });
    btn.addEventListener("click", function () {
      // 통합 로그인 화면(Google · PAL 아이디 · 이메일)으로 가요. 스크립트를 못 불러왔을 때만 예전 창을 써요
      if (window.PalSSO && window.PalSSO.login) { window.PalSSO.login({ service: "pal_monitor" }); return; }
      openModal("login");
    });
    slot.appendChild(btn);
  }

  function renderLoggedIn(slot, user) {
    slot.innerHTML = "";
    var label = user.email ? user.email : user.displayName || "사용자";
    var initial = (user.displayName || user.email || "?").charAt(0).toUpperCase();
    var avatarEl;
    if (user.photoURL) {
      avatarEl = el("div", { class: "pal-avatar" }, [
        el("img", { src: user.photoURL, alt: "", referrerpolicy: "no-referrer" }),
      ]);
      // 프로필 사진 로딩에 실패하면(만료된 구글 URL 등) 이니셜로 대체
      avatarEl.querySelector("img").addEventListener("error", function () {
        avatarEl.innerHTML = "";
        avatarEl.textContent = initial;
      });
    } else {
      avatarEl = el("div", { class: "pal-avatar", html: initial });
    }
    var userBox = el("div", { class: "pal-auth-user" }, [
      avatarEl,
      el("span", { class: "pal-email", html: label }),
    ]);
    var logoutBtn = el("button", { class: "pal-auth-logout", type: "button", html: "로그아웃" });
    logoutBtn.addEventListener("click", function () {
      if (window.PalSSO && window.PalSSO.logout) window.PalSSO.logout({ page: true }); // 통합 로그아웃 화면(/logout)에서 안내하고 이 화면으로 돌아와요
      else window.palAuth.signOut();
    });
    slot.appendChild(userBox);
    slot.appendChild(logoutBtn);
  }

  waitForAuth(function () {
    var slot = mountAuthSlot();
    if (!slot) return;
    window.palAuth.onAuthStateChanged(function (user) {
      if (user) {
        renderLoggedIn(slot, user);
      } else {
        renderLoggedOut(slot);
      }
      // 다른 스크립트(download.html 등)가 상태를 알 수 있도록 전역 이벤트 발행
      window.dispatchEvent(new CustomEvent("pal-auth-changed", { detail: { user: user } }));
    });
  });

  // 외부에서 로그인 모달을 직접 열 수 있도록 공개 함수 제공
  window.palOpenAuthModal = openModal;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAuthSlot);
  } else {
    mountAuthSlot();
  }
})();
