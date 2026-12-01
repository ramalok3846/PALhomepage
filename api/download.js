// Vercel Serverless Function - 로그인(Firebase ID 토큰) 검증 후에만
// Firebase Storage에 있는 실제 파일의 임시 다운로드 링크를 발급합니다.
//
// 실제 exe/apk 파일은 이 저장소(GitHub)에 두지 않습니다. 저장소에 두면
// Vercel이 모든 파일을 기본적으로 정적 서빙하기 때문에, 로그인 없이도
// 파일 URL만 알면 누구나 내려받을 수 있어 보호가 되지 않습니다. 그래서
// 파일은 Firebase Storage에 올려두고, 다운로드 버튼을 누르면 브라우저가
// 이 API를 (로그인 토큰과 함께) 호출하고, 이 API가 토큰을 검증한 뒤
// 30초간만 유효한 서명된(signed) 다운로드 링크를 응답으로 돌려주는
// 방식으로 동작합니다. (링크 유효시간은 "발급 시점" 기준이며, 일단
// 다운로드가 시작된 이후에는 만료 시간이 지나도 전송 중인 다운로드
// 자체가 끊기지는 않습니다.)
//
// ── 필요한 환경변수 (Vercel 프로젝트 > Settings > Environment Variables) ──
// 절대 이 값들을 코드나 저장소에 커밋하지 마세요.
//
//   FIREBASE_PROJECT_ID      Firebase 프로젝트 ID                (예: pal-inte-db)
//   FIREBASE_CLIENT_EMAIL    서비스 계정 이메일
//   FIREBASE_PRIVATE_KEY     서비스 계정 비공개 키
//                            (Vercel 입력창에 줄바꿈 그대로 붙여넣으면 됩니다.
//                             혹시 \n 텍스트로 저장된 경우를 대비해 아래 코드에서
//                             자동으로 실제 줄바꿈으로 변환합니다)
//   FIREBASE_STORAGE_BUCKET  Storage 버킷 이름                    (예: pal-inte-db.firebasestorage.app)
//
// 서비스 계정 키 발급 방법:
//   Firebase 콘솔 → 프로젝트 설정(톱니바퀴) → 서비스 계정 탭 →
//   "새 비공개 키 생성" 클릭 → 다운로드된 JSON 파일을 열어
//   project_id / client_email / private_key 값을 위 3개 환경변수에
//   각각 그대로 붙여넣으면 됩니다.
//
// ── Firebase Storage에 파일 올리는 방법 ──
//   Firebase 콘솔 → Storage → releases/ 폴더를 만들고 그 안에
//   auxiliary_server.exe, auxiliary_server.apk, pal_main.exe, pal_main.apk
//   를 업로드하면 됩니다 (아래 FILE_MAP의 경로와 정확히 일치해야 합니다).
//   PALbrowser 는 같은 releases/ 폴더에 PALbrowserSetup.exe, PALbrowser.apk 를 올려요.
//   (새 버전을 올리면 pal_browser/download.html 의 버전·크기·SHA-256 도 함께 바꿔 주세요)
//   새 버전이 나오면 같은 경로에 파일을 다시 업로드(덮어쓰기)하면 됩니다.
//   ※ Python 소스(.py)는 배포하지 않으므로 FILE_MAP에 포함하지 않습니다.

const admin = require("firebase-admin");

// 외부에서 임의의 경로를 넣을 수 없도록, 요청 가능한 파일을 화이트리스트로만 매핑합니다.
const FILE_MAP = {
  "auxiliary_server.exe": "releases/auxiliary_server.exe",
  "auxiliary_server.apk": "releases/auxiliary_server.apk",
  "pal_main.exe": "releases/pal_main.exe",
  "pal_main.apk": "releases/pal_main.apk",
  "PALbrowserSetup.exe": "releases/PALbrowserSetup.exe",
  "PALbrowser.apk": "releases/PALbrowser.apk",
};

function getFirebaseApp() {
  if (admin.apps.length) return admin.app();
  return admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    }),
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  });
}

module.exports = async function handler(req, res) {
  // Cloudflare/브라우저가 이 응답을 캐시해 다른 사용자에게 그대로 내려주는 일이
  // 없도록 캐시를 명시적으로 금지합니다. (Cloudflare 측에도 별도로 /api/* 경로
  // 캐시 우회 규칙을 추가해야 합니다 - 배포 가이드 참고)
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "GET") {
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }

  const fileKey = req.query && req.query.file;
  const storagePath = fileKey ? FILE_MAP[fileKey] : null;
  if (!storagePath) {
    res.status(400).json({ error: "invalid_file" });
    return;
  }

  const authHeader = req.headers["authorization"] || "";
  const match = /^Bearer (.+)$/.exec(authHeader);
  if (!match) {
    res.status(401).json({ error: "missing_token" });
    return;
  }

  let app;
  try {
    app = getFirebaseApp();
  } catch (err) {
    console.error("firebase admin init failed", err && err.message);
    res.status(500).json({ error: "server_misconfigured" });
    return;
  }

  try {
    const decoded = await admin.auth(app).verifyIdToken(match[1]);
    if (!decoded || !decoded.uid) {
      res.status(401).json({ error: "invalid_token" });
      return;
    }
  } catch (err) {
    // 토큰 만료/위조 등 - 모두 인증 실패로 처리
    res.status(401).json({ error: "invalid_token" });
    return;
  }

  try {
    const bucket = admin.storage(app).bucket();
    const file = bucket.file(storagePath);
    const [exists] = await file.exists();
    if (!exists) {
      res.status(404).json({ error: "file_not_found" });
      return;
    }

    const [url] = await file.getSignedUrl({
      action: "read",
      expires: Date.now() + 30 * 1000, // 30초 후 만료 (발급 시점 기준)
      responseDisposition: 'attachment; filename="' + fileKey + '"',
    });

    res.status(200).json({ url: url, file: fileKey });
  } catch (err) {
    console.error("signed url generation failed", err && err.message);
    res.status(500).json({ error: "storage_error" });
  }
};
