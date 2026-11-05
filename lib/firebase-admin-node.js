// Vercel(Node.js) 전용: firebase-admin SDK 로 admin 객체를 만들어요. (Cloudflare Worker 는 이 파일을 쓰지 않아요)
const DEFAULT_DB_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';

function realAdmin(env) {
  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: (env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
      }),
      databaseURL: env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL,
    });
  }
  return admin;
}

module.exports = { realAdmin };
