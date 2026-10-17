// PAL Design - Firebase 초기화 (Auth + Realtime Database)
// 사이트 공용 Firebase 프로젝트(pal-inte-db)를 그대로 씁니다. 이 값은 공개되어도 되는
// 클라이언트 설정이며, 실제 접근 제어는 Realtime Database 보안 규칙이 담당합니다.
// (규칙은 pal-canva/database.rules.json 참고)

import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  remove,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU',
  authDomain: 'pal-inte-db.firebaseapp.com',
  databaseURL: 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'pal-inte-db',
  storageBucket: 'pal-inte-db.firebasestorage.app',
  messagingSenderId: '411569829650',
  appId: '1:411569829650:web:b4d05e68c2fd1c4dd0e5cb',
  measurementId: 'G-5HL52VSK1G',
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export { ref, get, set, update, remove };

export function waitUser() {
  return new Promise((resolve) => {
    const off = onAuthStateChanged(auth, (u) => {
      off();
      resolve(u);
    });
  });
}

export function onUser(cb) {
  return onAuthStateChanged(auth, cb);
}

/** 로그인 필수 페이지에서 사용: 로그인 안 돼 있으면 로그인 페이지로 보냅니다. */
export async function requireUser() {
  const u = await waitUser();
  if (!u) {
    const next = location.pathname + location.search;
    location.replace('/pal-canva/login/?next=' + encodeURIComponent(next));
    return new Promise(() => {});
  }
  return u;
}

export const authApi = {
  signIn: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
  signUp: async (email, pw, name) => {
    const cred = await createUserWithEmailAndPassword(auth, email, pw);
    if (name) await updateProfile(cred.user, { displayName: name });
    return cred;
  },
  google: () => {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(auth, p);
  },
  signOut: () => signOut(auth),
  reset: (email) => sendPasswordResetEmail(auth, email),
};

export function authErrorMessage(e) {
  const c = (e && e.code) || '';
  const map = {
    'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
    'auth/user-not-found': '가입된 계정을 찾을 수 없어요.',
    'auth/wrong-password': '비밀번호가 맞지 않아요.',
    'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요.',
    'auth/invalid-login-credentials': '이메일 또는 비밀번호가 맞지 않아요.',
    'auth/email-already-in-use': '이미 가입된 이메일이에요. 로그인해 주세요.',
    'auth/weak-password': '비밀번호는 6자 이상으로 입력해 주세요.',
    'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해주세요.',
    'auth/popup-closed-by-user': '로그인 창이 닫혔어요.',
    'auth/cancelled-popup-request': '로그인 창이 닫혔어요.',
    'auth/popup-blocked': '팝업이 차단됐어요. 팝업 허용 후 다시 시도해 주세요.',
    'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
    'auth/missing-password': '비밀번호를 입력해 주세요.',
    'auth/missing-email': '이메일을 입력해 주세요.',
  };
  return map[c] || '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}

export function isPermissionError(e) {
  return /permission[_ ]denied/i.test(String((e && (e.code || e.message)) || ''));
}
export const RULES_HELP = 'Firebase 규칙에 pal_canva 항목이 아직 없어서 저장이 거부됐어요. pal-canva/database.rules.merged.json 내용을 Firebase 콘솔 > Realtime Database > 규칙에 붙여넣고 게시해 주세요.';
