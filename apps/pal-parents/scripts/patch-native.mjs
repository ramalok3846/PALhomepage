// `cap add android|ios` 로 만든 네이티브 프로젝트에 우리 설정을 넣어요. (GitHub Actions 가 매번 새로 만들어요)
//   node scripts/patch-native.mjs android   버전 번호 · (있으면) 정식 서명 설정
//   node scripts/patch-native.mjs ios       버전 번호 · 암호화 사용 안 함 표시 · 세로 화면
// 환경변수
//   APP_VERSION_CODE   빌드 번호 (기본 1, Actions 에서는 실행 번호)
//   PAL_KEYSTORE_FILE · PAL_KEYSTORE_PASSWORD · PAL_KEY_ALIAS · PAL_KEY_PASSWORD   안드로이드 정식 서명 (없으면 디버그 서명)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchAndroid } from '../../native/patch-android.mjs'; // 알림 권한 · 배터리 최적화 제외 요청(PalNative) · 마이크/카메라 권한(앱 전화)

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
const code = Math.max(1, parseInt(process.env.APP_VERSION_CODE || '1', 10) || 1);
const name = pkg.version;
const which = process.argv[2];

function edit(file, fn) {
  const p = path.join(app, file);
  const before = fs.readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) throw new Error(file + ' 를 고치지 못했어요 (템플릿이 바뀌었는지 확인해 주세요)');
  fs.writeFileSync(p, after);
}

if (which === 'android') {
  edit('android/app/build.gradle', (s) => {
    s = s.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${name}"`);
    // 정식 서명: 환경변수가 있을 때만 씀 (키 파일은 저장소에 넣지 않아요)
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
  patchAndroid(app);
  // 세로 화면 고정
  edit('android/app/src/main/AndroidManifest.xml', (s) => s.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="portrait"'));
  console.log(`android: versionCode ${code}, versionName ${name}${process.env.PAL_KEYSTORE_FILE ? ', 정식 서명' : ''}`);
} else if (which === 'ios') {
  const proj = 'ios/App/App.xcodeproj/project.pbxproj';
  edit(proj, (s) => s.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${name};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${code};`));
  edit('ios/App/App/Info.plist', (s) => {
    let o = s;
    if (!o.includes('ITSAppUsesNonExemptEncryption')) o = o.replace(/<\/dict>\s*<\/plist>\s*$/, '\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n</dict>\n</plist>\n');
    // 아이폰은 세로만 (아이패드는 그대로)
    o = o.replace(/(<key>UISupportedInterfaceOrientations<\/key>\s*<array>)[\s\S]*?(<\/array>)/, '$1\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t$2');
    return o;
  });
  console.log(`ios: version ${name} (${code})`);
} else {
  console.error('사용법: node scripts/patch-native.mjs android|ios');
  process.exit(1);
}
