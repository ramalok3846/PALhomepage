// ============================================================
// Firebase 설정
// Firebase 콘솔 > 프로젝트 설정 > 일반 > "내 앱" 에서 웹 앱을 추가하면
// 아래 값들을 그대로 복사해 넣을 수 있어요.
// (databaseURL은 이미 알려주신 값으로 채워뒀습니다.)
// ============================================================
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "pal-inte-db.firebaseapp.com",
  databaseURL: "https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/",
  projectId: "pal-inte-db",
  storageBucket: "pal-inte-db.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();
const googleProvider = new firebase.auth.GoogleAuthProvider();
