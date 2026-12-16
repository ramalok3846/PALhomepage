// `cap add android` 로 만든 네이티브 프로젝트에 우리 설정을 넣어요. (GitHub Actions 가 매번 새로 만들어요)
//   node scripts/patch-native.mjs android   버전 번호 · (있으면) 정식 서명 설정
// 환경변수: APP_VERSION_CODE(빌드 번호, 기본 1) · PAL_KEYSTORE_FILE · PAL_KEYSTORE_PASSWORD · PAL_KEY_ALIAS · PAL_KEY_PASSWORD(정식 서명, 없으면 디버그 서명)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
const code = Math.max(1, parseInt(process.env.APP_VERSION_CODE || '1', 10) || 1);
const name = pkg.version;

function edit(file, fn) {
  const p = path.join(app, file);
  const before = fs.readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) throw new Error(file + ' 를 고치지 못했어요 (템플릿이 바뀌었는지 확인해 주세요)');
  fs.writeFileSync(p, after);
}

if (process.argv[2] === 'android') {
  edit('android/app/build.gradle', (s) => {
    s = s.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${name}"`);
    const signing = `
    signingConfigs {
        release {
            def ks = System.getenv("PAL_KEYSTORE_FILE")
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv("PAL_KEYSTORE_PASSWORD")
                keyAlias System.getenv("PAL_KEY_ALIAS")
                keyPassword System.getenv("PAL_KEY_PASSWORD") ?: System.getenv("PAL_KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {`;
    s = s.replace(/\n    buildTypes \{/, signing);
    s = s.replace(/release \{\n(\s*)minifyEnabled true/, (m, sp) => `release {\n${sp}if (System.getenv("PAL_KEYSTORE_FILE")) signingConfig signingConfigs.release\n${sp}minifyEnabled true`);
    return s;
  });
  console.log(`android: versionCode ${code}, versionName ${name}${process.env.PAL_KEYSTORE_FILE ? ', 정식 서명' : ''}`);
} else {
  console.error('사용법: node scripts/patch-native.mjs android');
  process.exit(1);
}
