// PAL 공용 Firebase 클라이언트 초기화
// 모든 페이지에서 이 파일 하나만 <script type="module" src="/js/firebase-init.js"></script>
// 로 불러오면 window.palAuth 에 필요한 함수들이 채워집니다.
// (프로젝트 설정값은 공개되어도 되는 클라이언트 config입니다 - Firebase 보안 규칙이
//  실제 접근 제어를 담당하며, 이 config 자체는 비밀값이 아닙니다.)

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  updateProfile,
  verifyBeforeUpdateEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  checkActionCode,
  updatePassword,
  sendEmailVerification,
  reauthenticateWithPopup,
  linkWithCredential,
  linkWithPopup,
  unlink,
  fetchSignInMethodsForEmail,
  signInWithCustomToken,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU",
  authDomain: "pal-inte-db.firebaseapp.com",
  databaseURL: "https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pal-inte-db",
  storageBucket: "pal-inte-db.firebasestorage.app",
  messagingSenderId: "411569829650",
  appId: "1:411569829650:web:b4d05e68c2fd1c4dd0e5cb",
  measurementId: "G-5HL52VSK1G",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// 페이지 전체에서 재사용할 수 있도록 window에 노출
window.palAuth = {
  auth,
  onAuthStateChanged: (cb) => onAuthStateChanged(auth, cb),
  signUp: (email, password, displayName) =>
    createUserWithEmailAndPassword(auth, email, password).then(async (cred) => {
      if (displayName) {
        await updateProfile(cred.user, { displayName });
      }
      return cred;
    }),
  signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
  // Google 로그인 - 매번 "계정 선택" 화면(및 최초 동의 시 이름/프로필 사진 등
  // 수집 정보 확인 화면)이 뜨도록 prompt: "select_account"를 지정합니다.
  // 이걸 지정하지 않으면 브라우저에 이미 로그인된 계정이 하나뿐일 때
  // 선택 화면 없이 바로 로그인되어 버립니다.
  // hint(가입한 이메일)를 주면 Google 로그인 창에서 그 계정이 먼저 골라져요.
  signInWithGoogle: (hint) => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters(hint ? { prompt: "select_account", login_hint: hint } : { prompt: "select_account" });
    return signInWithPopup(auth, provider);
  },
  // ---- 구글 ↔ 이메일 로그인 호환 (한 사람이 두 방법으로 같은 계정에 들어오게) ----
  // 현재 계정에 연결된 로그인 방법 ["google.com", "password"]
  providerIds: () => (auth.currentUser ? auth.currentUser.providerData.map((p) => p.providerId) : []),
  // 이메일로 이미 가입된 계정에 Google 로 로그인하려다 막혔을 때(auth/account-exists-with-different-credential) 그 Google 자격을 꺼내 둬요 → 이메일로 로그인한 뒤 linkCredential 로 연결
  credentialFromError: (err) => GoogleAuthProvider.credentialFromError(err),
  linkCredential: (cred) => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    return linkWithCredential(user, cred);
  },
  // Google 로 가입한 계정에 이메일·비밀번호 로그인을 추가해요 (이메일은 지금 계정의 이메일 그대로)
  linkPassword: (password) => {
    const user = auth.currentUser;
    if (!user || !user.email) return Promise.reject(new Error("로그인 상태가 아니거나 이메일이 없는 계정입니다."));
    return linkWithCredential(user, EmailAuthProvider.credential(user.email, password));
  },
  // 이메일로 가입한 계정에 Google 로그인을 추가해요
  linkGoogle: (hint) => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters(hint ? { prompt: "select_account", login_hint: hint } : { prompt: "select_account" });
    return linkWithPopup(user, provider);
  },
  unlinkProvider: (providerId) => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    return unlink(user, providerId);
  },
  // 이메일로 가입한 방법(["google.com"] 등). 이메일 열거 보호가 켜져 있으면 빈 목록이 와요 → 안내 문구는 어느 쪽이든 쓸 수 있게 써요.
  fetchSignInMethods: (email) => fetchSignInMethodsForEmail(auth, email).catch(() => []),
  signOut: () => signOut(auth),
  resetPassword: (email) => sendPasswordResetEmail(auth, email),
  getIdToken: (forceRefresh) => {
    const user = auth.currentUser;
    if (!user) return Promise.resolve(null);
    return user.getIdToken(!!forceRefresh);
  },
  // 비밀번호 재확인 후 계정 삭제 (이메일/비밀번호 계정 전용)
  reauthenticateAndDelete: async (password) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error("로그인 상태가 아니거나 이메일 계정이 아닙니다.");
    }
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
    await deleteUser(user);
  },
  // 프로필 사진(URL) 변경 - Google 로그인 사용자는 이미 photoURL이 채워져 있으며,
  // 이 함수로 직접 다른 이미지 URL로 덮어쓸 수도 있습니다.
  updatePhotoURL: async (photoURL) => {
    const user = auth.currentUser;
    if (!user) throw new Error("로그인 상태가 아닙니다.");
    await updateProfile(user, { photoURL: photoURL || null });
    // 최신 상태 반영을 위해 새로고침
    await user.reload();
    return auth.currentUser;
  },
  // 닉네임(표시 이름) 변경
  updateDisplayName: async (displayName) => {
    const user = auth.currentUser;
    if (!user) throw new Error("로그인 상태가 아닙니다.");
    await updateProfile(user, { displayName: displayName || null });
    await user.reload();
    return auth.currentUser;
  },
  // 이메일 변경 - 보안을 위해 새 이메일로 확인 메일을 보내고,
  // 사용자가 그 메일의 링크를 눌러야 실제로 이메일이 바뀝니다.
  // (비밀번호 계정은 재인증이 먼저 필요할 수 있어 reauthenticate 함수를 함께 제공합니다.)
  reauthenticateWithPassword: async (password) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error("로그인 상태가 아니거나 이메일 계정이 아닙니다.");
    }
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
  },
  updateUserEmail: async (newEmail) => {
    const user = auth.currentUser;
    if (!user) throw new Error("로그인 상태가 아닙니다.");
    await verifyBeforeUpdateEmail(user, newEmail);
    // 실제 이메일은 사용자가 새 주소로 온 확인 메일을 클릭해야 바뀝니다.
  },
  // 현재 비밀번호로 다시 인증한 뒤 새 비밀번호로 바꿉니다 (이메일/비밀번호 계정 전용).
  changePassword: async (currentPassword, newPassword) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error("로그인 상태가 아니거나 이메일 계정이 아닙니다.");
    }
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
    await updatePassword(user, newPassword);
  },
  // 가입 직후 이메일 인증 메일 발송 (인증 링크는 /verify-email 에서 처리)
  sendVerificationEmail: () => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    return sendEmailVerification(user);
  },
  // Google 계정 사용자가 탈퇴 등 민감 작업 전에 Google로 다시 인증
  // hint(가입한 이메일)를 주면 Google 로그인 창에서 그 계정이 먼저 골라져요. 다른 Google 계정으로 인증하면 auth/user-mismatch 로 거절돼요(같은 계정만 통과).
  reauthenticateWithGoogle: (hint) => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters(hint ? { prompt: "select_account", login_hint: hint } : { prompt: "select_account" });
    return reauthenticateWithPopup(user, provider);
  },
  // 현재 로그인한 계정을 Firebase Auth에서 삭제 (직전에 재인증이 되어 있어야 합니다)
  deleteCurrentUser: () => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    return deleteUser(user);
  },
  // 통합 로그인(SSO): 다른 주소(서브도메인)에서 받은 커스텀 토큰으로 이 주소에도 로그인 (js/pal-sso.js 가 사용)
  signInWithCustomToken: (token) => signInWithCustomToken(auth, token),
  // 법정대리인 동의: 보호자 이메일로 "로그인 링크"를 보내고, 링크를 연 보호자가 그 이메일로 본인 확인을 해요 (js/guardian.js)
  sendEmailLink: (email, continueUrl) => sendSignInLinkToEmail(auth, email, { url: continueUrl, handleCodeInApp: true }),
  isEmailLink: (href) => isSignInWithEmailLink(auth, href),
  signInWithEmailLink: (email, href) => signInWithEmailLink(auth, email, href),
  currentUser: () => auth.currentUser,
  // ---- 비밀번호 재설정 링크(oobCode) 처리용 ----
  // PAL 자체 디자인의 /reset-password 페이지에서 사용합니다.
  // (Firebase가 메일로 보내는 링크의 oobCode를 이 함수들로 검증/적용합니다.)
  verifyResetCode: (oobCode) => verifyPasswordResetCode(auth, oobCode),
  confirmReset: (oobCode, newPassword) => confirmPasswordReset(auth, oobCode, newPassword),
  // 이메일 변경 확인 링크 등 기타 action code 공용 처리
  applyActionCode: (oobCode) => applyActionCode(auth, oobCode),
  checkActionCode: (oobCode) => checkActionCode(auth, oobCode),
};

// ---------- 프로필(이름·사진) 최신화 ----------
// 다른 화면·주소에서 이름이나 사진을 바꿨다면 이 화면에도 보이도록, 로그인 직후와 30분마다 한 번 계정 정보를 새로 읽어요.
// 바뀐 게 있으면 'pal-profile-updated' 이벤트를 보내요 (화면이 이름·사진을 다시 그려요).
onAuthStateChanged(auth, (u) => {
  if (!u) return;
  try {
    const k = "pal_prof_" + u.uid, last = Number(sessionStorage.getItem(k) || 0);
    if (Date.now() - last < 30 * 60 * 1000) return;
    sessionStorage.setItem(k, String(Date.now()));
    const before = (u.displayName || "") + "|" + (u.photoURL || "");
    u.reload().then(() => {
      const c = auth.currentUser;
      if (c && c.uid === u.uid && (c.displayName || "") + "|" + (c.photoURL || "") !== before) window.dispatchEvent(new Event("pal-profile-updated"));
    }).catch(() => {});
  } catch (e) {}
});

// ---------- 보안 설정 (관리자가 관리자 화면 > 보안 에서 정합니다: settings/security) ----------
// 읽기에 실패하면 아래 기본값으로 동작해요. 마지막으로 읽은 값은 이 브라우저에 저장해 두고 바로 적용합니다.
const SEC_URL = firebaseConfig.databaseURL + "/settings/security.json";
const SEC_KEY = "pal_security_v1";
const SEC_DEFAULT = {
  session: { idle: { enabled: true, minutes: 60, warn: true }, admin: { enabled: true, minutes: 60 } },
  login: { enabled: true, email: true, google: true, reasons: { all: { text: "", url: "", label: "" }, email: { text: "", url: "", label: "" }, google: { text: "", url: "", label: "" } } },
  persist: "local", // "local" = 한 번 로그인하면 유지, "session" = 브라우저를 닫으면 로그아웃
};
function mergeSec(v) {
  const o = JSON.parse(JSON.stringify(SEC_DEFAULT));
  try {
    const i = v && v.session && v.session.idle, a = v && v.session && v.session.admin, l = v && v.login;
    const mins = (x, d) => (Number.isFinite(Number(x)) && Number(x) >= 1 && Number(x) <= 1440 ? Math.floor(Number(x)) : d);
    if (i) { if (typeof i.enabled === "boolean") o.session.idle.enabled = i.enabled; o.session.idle.minutes = mins(i.minutes, 60); if (typeof i.warn === "boolean") o.session.idle.warn = i.warn; }
    if (a) { if (typeof a.enabled === "boolean") o.session.admin.enabled = a.enabled; o.session.admin.minutes = mins(a.minutes, 60); }
    if (l) {
      ["enabled", "email", "google"].forEach((k) => { if (typeof l[k] === "boolean") o.login[k] = l[k]; });
      // 로그인을 꺼 둔 이유(관리자가 직접 적은 안내 + 공지 연결). 숨기지 않고 비활성화된 버튼 옆에 이 안내를 보여 줘요.
      const reason = (r) => {
        r = r && typeof r === "object" ? r : {};
        const text = typeof r.text === "string" ? r.text.trim().slice(0, 300) : "";
        let url = typeof r.url === "string" ? r.url.trim().slice(0, 500) : "";
        if (!(/^\/(?!\/)/.test(url) || /^https:\/\//i.test(url))) url = "";
        const label = typeof r.label === "string" ? r.label.trim().slice(0, 30) : "";
        return { text, url, label };
      };
      ["all", "email", "google"].forEach((k) => { o.login.reasons[k] = reason(l.reasons && l.reasons[k]); });
    }
    if (v && (v.persist === "local" || v.persist === "session")) o.persist = v.persist;
  } catch (e) {}
  return o;
}
// 로그인 방식이 막혀 있나요? kind: "email" | "google" → 막혀 있지 않으면 null, 막혀 있으면 { all, text, url, label } (회원 로그인 전체가 꺼졌으면 all: true)
const BLOCK_DEFAULT = {
  all: "지금은 회원 로그인을 사용할 수 없어요. 잠시 후 다시 시도해 주세요.",
  email: "지금은 이메일 로그인을 사용할 수 없어요.",
  google: "지금은 Google 로그인을 사용할 수 없어요.",
};
function loginBlock(sec, kind) {
  const L = sec.login, all = L.enabled === false;
  if (!all && L[kind] !== false) return null;
  const key = all ? "all" : kind, r = L.reasons[key] || {};
  return { all, text: r.text || BLOCK_DEFAULT[key], url: r.url || "", label: r.label || "자세한 안내 보기" };
}
// 막힌 이유를 비활성 버튼 옆 안내 상자에 그려요 (el: 안내 상자 요소, blk: loginBlock 결과 또는 null)
function paintBlock(el, blk) {
  if (!el) return;
  el.textContent = "";
  el.hidden = !blk;
  if (!blk) return;
  el.className = "au-block";
  el.setAttribute("role", "note");
  const t = document.createElement("span");
  t.textContent = blk.text;
  el.appendChild(t);
  if (blk.url) { const a = document.createElement("a"); a.href = blk.url; a.textContent = blk.label; if (/^https:/i.test(blk.url)) { a.target = "_blank"; a.rel = "noopener noreferrer"; } el.appendChild(a); }
}
let security = SEC_DEFAULT;
try { security = mergeSec(JSON.parse(localStorage.getItem(SEC_KEY) || "null")); } catch (e) {}
const secListeners = [];
window.palSecurity = {
  get: () => security,
  block: (kind) => loginBlock(security, kind),
  paintBlock,
  onChange: (cb) => { secListeners.push(cb); },
  ready: fetch(SEC_URL, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((v) => {
      security = mergeSec(v);
      try { localStorage.setItem(SEC_KEY, JSON.stringify(v || null)); } catch (e) {}
      secListeners.forEach((f) => { try { f(security); } catch (e) {} });
      return security;
    })
    .catch(() => security),
};
// 로그인 유지 방식: "session" 이면 브라우저(탭)를 닫을 때 로그인이 풀려요. 다음 로그인부터 적용됩니다.
if (security.persist === "session") setPersistence(auth, browserSessionPersistence).catch(() => {});
else setPersistence(auth, browserLocalPersistence).catch(() => {});
window.palSecurity.onChange((sec) => { setPersistence(auth, sec.persist === "session" ? browserSessionPersistence : browserLocalPersistence).catch(() => {}); });

// ---------- 만 14세 미만 회원: 법정대리인 동의 전에는 로그인 상태를 유지하지 않아요 ----------
// minors/{uid} 기록이 있고 status 가 approved 가 아니면 바로 로그아웃해요. (가입·동의 대기 화면은 window.PAL_ALLOW_MINOR = true 로 예외)
// 서버 쪽(/api/sso-exchange · /api/billing)도 같은 기준으로 막아요. 이 검사는 화면 단의 보조 장치예요.
onAuthStateChanged(auth, async (user) => {
  if (!user || window.PAL_ALLOW_MINOR) return;
  const key = "pal_minor_ok_" + user.uid;
  try { const t = Number(sessionStorage.getItem(key)) || 0; if (t && Date.now() - t < 10 * 60 * 1000) return; } catch (e) {}
  try {
    const token = await user.getIdToken();
    const r = await fetch(`${firebaseConfig.databaseURL}/minors/${encodeURIComponent(user.uid)}.json?auth=${encodeURIComponent(token)}`, { cache: "no-store" });
    if (!r.ok) return;
    let v = await r.json();
    if (!v) { // minors 기록이 없어도 가입 때 만 14세 미만으로 기록됐다면(저장 실패 등) 동의 대기로 봐요
      const r2 = await fetch(`${firebaseConfig.databaseURL}/users/${encodeURIComponent(user.uid)}/consent/minor.json?auth=${encodeURIComponent(token)}`, { cache: "no-store" });
      if (r2.ok && (await r2.json()) === true) v = { status: "pending" };
    }
    if (v && v.status !== "approved") {
      try { await signOut(auth); } catch (e) {}
      window.dispatchEvent(new CustomEvent("pal-minor-blocked", { detail: { status: v.status } }));
    } else { try { sessionStorage.setItem(key, String(Date.now())); } catch (e) {} }
  } catch (e) { /* 읽지 못하면 다음 접속 때 다시 확인해요 */ }
});

// ---------- 자동 로그아웃 (통합 로그인 공통: 설정한 시간 동안 터치·키 입력이 없으면 로그아웃) ----------
// 같은 주소의 모든 탭·서비스가 마지막 활동 시각(localStorage)을 공유하므로, 한 곳에서 활동하면 전체가 유지됩니다.
// 시간·켜기/끄기는 관리자 화면 > 보안 에서 바꿔요. (관리자 화면은 window.PAL_ADMIN = true 로 구분해 따로 정해요)
// 개발용: window.PAL_IDLE_MS = 밀리초 를 이 파일보다 먼저 지정하면 그 값이 우선합니다.
(function idleGuard() {
  const KEY = "pal_last_active";
  const conf = () => {
    if (Number(window.PAL_IDLE_MS) > 0) return { enabled: true, ms: Number(window.PAL_IDLE_MS), warn: false };
    const c = window.PAL_ADMIN ? security.session.admin : security.session.idle;
    return { enabled: c.enabled !== false, ms: c.minutes * 60 * 1000, warn: !window.PAL_ADMIN && c.warn !== false && c.minutes >= 5 };
  };
  // 마지막 활동 시각은 이 주소의 localStorage 와, 서브도메인이 함께 보는 쿠키(pal_active)에 같이 적어요.
  // (m.·www. 어느 쪽에서든 쓰고 있으면 다른 쪽이 "활동 없음"으로 로그아웃시키지 않도록 둘 중 더 최근 값을 써요)
  const brand = /(^|\.)ramalok\.kr$/.test(location.hostname);
  const readCookie = () => { try { const m = /(?:^|;\s*)pal_active=(\d+)/.exec(document.cookie || ""); return m ? Number(m[1]) : 0; } catch (e) { return 0; } };
  const writeCookie = (t) => { if (!brand) return; try { document.cookie = "pal_active=" + t + "; Domain=.ramalok.kr; Path=/; Max-Age=86400; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); } catch (e) {} };
  const read = () => { let a = 0; try { a = Number(localStorage.getItem(KEY)) || 0; } catch (e) {} return Math.max(a, brand ? readCookie() : 0); };
  let lastWrite = 0;
  const touch = (force) => {
    const now = Date.now();
    if (!force && now - lastWrite < 10000) return;
    lastWrite = now;
    try { localStorage.setItem(KEY, String(now)); } catch (e) {}
    writeCookie(now);
    hideWarn();
  };
  // 로그아웃 1분 전 안내
  let warnEl = null;
  function showWarn(sec) {
    if (!warnEl) {
      warnEl = document.createElement("div");
      warnEl.setAttribute("role", "status"); warnEl.setAttribute("aria-live", "polite");
      warnEl.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;max-width:92vw;padding:12px 18px;border-radius:12px;background:#251f3f;color:#fff;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)";
      (document.body || document.documentElement).appendChild(warnEl);
    }
    warnEl.textContent = `활동이 없어 약 ${Math.max(1, Math.ceil(sec / 10) * 10)}초 뒤 자동 로그아웃돼요. 화면을 터치하면 유지돼요.`;
  }
  function hideWarn() { if (warnEl) { warnEl.remove(); warnEl = null; } }
  let timer = null;
  const check = async () => {
    const c = conf(), last = read();
    if (!auth.currentUser || !c.enabled) { hideWarn(); return; }
    if (!last) return;
    const idle = Date.now() - last;
    if (idle > c.ms) {
      stop();
      try { await signOut(auth); } catch (e) {}
      try { localStorage.removeItem(KEY); } catch (e) {}
      if (brand) { try { document.cookie = "pal_active=; Domain=.ramalok.kr; Path=/; Max-Age=0"; } catch (e) {} }
      hideWarn();
      window.dispatchEvent(new CustomEvent("pal-idle-logout", { detail: { idleMs: c.ms } }));
    } else if (c.warn && c.ms - idle <= 60000) showWarn((c.ms - idle) / 1000);
    else hideWarn();
  };
  const EVENTS = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"];
  const onAct = () => touch(false);
  const onVis = () => { if (document.visibilityState === "visible") check(); };
  function start() {
    if (timer) return;
    EVENTS.forEach((e) => window.addEventListener(e, onAct, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVis);
    timer = setInterval(check, 10000);
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer); timer = null;
    EVENTS.forEach((e) => window.removeEventListener(e, onAct, { capture: true }));
    document.removeEventListener("visibilitychange", onVis);
  }
  onAuthStateChanged(auth, async (u) => {
    if (!u) { stop(); hideWarn(); return; }
    const c = conf(), last = read();
    // 탭을 닫아 둔 사이 정한 시간이 지났으면 열자마자 로그아웃
    if (c.enabled && last && Date.now() - last > c.ms) { await check(); return; }
    touch(true);
    start();
  });
  // 설정을 방금 읽어 왔을 때(시간이 줄었거나 꺼졌을 수 있어요) 다시 판단
  window.palSecurity.onChange(() => { if (auth.currentUser) { check(); if (!timer) start(); } });
  Object.defineProperty(window.palAuth, "idleMs", { get: () => conf().ms });
})();

// 초기화 완료 이벤트 (다른 스크립트가 window.palAuth 준비를 기다릴 때 사용)
window.dispatchEvent(new Event("pal-firebase-ready"));

// 관리자 페이지(js/admin-home.js)가 같은 앱 인스턴스로 Realtime Database를 쓰도록 내보냅니다.
export { app };
