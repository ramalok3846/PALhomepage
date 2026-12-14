// `cap add android` 로 만든 프로젝트에 PAL 공용 네이티브 기능과 버전을 넣어요. (GitHub Actions 가 매번 새로 만들어요)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchAndroid } from '../../native/patch-android.mjs';
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
const code = Math.max(1, parseInt(process.env.APP_VERSION_CODE || '1', 10) || 1);
const gradle = path.join(app, 'android/app/build.gradle');
let s = fs.readFileSync(gradle, 'utf8');
const before = s;
s = s.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${pkg.version}"`);
if (s === before) throw new Error('android/app/build.gradle 를 고치지 못했어요 (템플릿이 바뀌었는지 확인해 주세요)');
fs.writeFileSync(gradle, s);
patchAndroid(app);
console.log(`android: versionCode ${code}, versionName ${pkg.version}`);
