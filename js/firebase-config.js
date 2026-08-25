// ============================================================
// Firebase 설정
// Firebase 콘솔 > 프로젝트 설정 > 일반 > "내 앱" 에서 웹 앱을 추가하면
// 아래 값들을 그대로 복사해 넣을 수 있어요.
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU",
  authDomain: "pal-inte-db.firebaseapp.com",
  databaseURL: "https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pal-inte-db",
  storageBucket: "pal-inte-db.firebasestorage.app",
  messagingSenderId: "411569829650",
  appId: "1:411569829650:web:b4d05e68c2fd1c4dd0e5cb",
  measurementId: "G-5HL52VSK1G"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();
const googleProvider = new firebase.auth.GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account consent' });
