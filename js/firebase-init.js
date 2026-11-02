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
  signInWithCustomToken,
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
  signInWithGoogle: () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    return signInWithPopup(auth, provider);
  },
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
  reauthenticateWithGoogle: () => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("로그인 상태가 아닙니다."));
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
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

// ---------- 자동 로그아웃 (통합 로그인 공통: 기본 1시간 동안 터치·키 입력이 없으면 로그아웃) ----------
// 같은 주소의 모든 탭·서비스가 마지막 활동 시각(localStorage)을 공유하므로, 한 곳에서 활동하면 전체가 유지됩니다.
// 시간을 바꾸려면 이 파일을 불러오기 전에 window.PAL_IDLE_MS = 밀리초 를 지정하세요.
(function idleGuard() {
  const IDLE_MS = Number(window.PAL_IDLE_MS) > 0 ? Number(window.PAL_IDLE_MS) : 60 * 60 * 1000;
  const KEY = "pal_last_active";
  const read = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  let lastWrite = 0;
  const touch = (force) => {
    const now = Date.now();
    if (!force && now - lastWrite < 10000) return;
    lastWrite = now;
    try { localStorage.setItem(KEY, String(now)); } catch (e) {}
  };
  let timer = null;
  const check = async () => {
    const last = read();
    if (auth.currentUser && last && Date.now() - last > IDLE_MS) {
      stop();
      try { await signOut(auth); } catch (e) {}
      try { localStorage.removeItem(KEY); } catch (e) {}
      window.dispatchEvent(new CustomEvent("pal-idle-logout", { detail: { idleMs: IDLE_MS } }));
    }
  };
  const EVENTS = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"];
  const onAct = () => touch(false);
  const onVis = () => { if (document.visibilityState === "visible") check(); };
  function start() {
    if (timer) return;
    EVENTS.forEach((e) => window.addEventListener(e, onAct, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVis);
    timer = setInterval(check, 20000);
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer); timer = null;
    EVENTS.forEach((e) => window.removeEventListener(e, onAct, { capture: true }));
    document.removeEventListener("visibilitychange", onVis);
  }
  onAuthStateChanged(auth, async (u) => {
    if (!u) { stop(); return; }
    const last = read();
    // 탭을 닫아 둔 사이 1시간이 지났으면 열자마자 로그아웃
    if (last && Date.now() - last > IDLE_MS) { await check(); return; }
    touch(true);
    start();
  });
  window.palAuth.idleMs = IDLE_MS;
})();

// 초기화 완료 이벤트 (다른 스크립트가 window.palAuth 준비를 기다릴 때 사용)
window.dispatchEvent(new Event("pal-firebase-ready"));

// 관리자 페이지(js/admin-home.js)가 같은 앱 인스턴스로 Realtime Database를 쓰도록 내보냅니다.
export { app };
