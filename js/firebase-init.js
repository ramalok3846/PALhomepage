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
  signInWithGoogle: () => signInWithPopup(auth, new GoogleAuthProvider()),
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
  currentUser: () => auth.currentUser,
};

// 초기화 완료 이벤트 (다른 스크립트가 window.palAuth 준비를 기다릴 때 사용)
window.dispatchEvent(new Event("pal-firebase-ready"));
