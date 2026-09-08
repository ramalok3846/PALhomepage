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
  currentUser: () => auth.currentUser,
};

// 초기화 완료 이벤트 (다른 스크립트가 window.palAuth 준비를 기다릴 때 사용)
window.dispatchEvent(new Event("pal-firebase-ready"));
