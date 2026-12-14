// `cap add android` 로 만든 android/ 프로젝트에 PAL 공용 네이티브 기능(PalNative: 알림 권한 · 배터리 최적화 제외 · 앱 고정)과 필요한 권한을 넣어요.
//   사용: import { patchAndroid } from '../../native/patch-android.mjs'; patchAndroid(appDir)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PERMS = ['POST_NOTIFICATIONS', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'WAKE_LOCK', 'RECORD_AUDIO', 'CAMERA', 'MODIFY_AUDIO_SETTINGS', 'VIBRATE', 'RECEIVE_BOOT_COMPLETED', 'SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES', 'INTERNET', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE'];

function findFile(dir, name) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findFile(p, name); if (r) return r; } else if (e.name === name) return p;
  }
  return null;
}

export function patchAndroid(appDir) {
  const java = path.join(appDir, 'android/app/src/main/java');
  // 1) 플러그인 소스 복사
  const dest = path.join(java, 'kr/ramalok/palnative');
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(path.join(here, 'PalNativePlugin.java'), path.join(dest, 'PalNativePlugin.java'));
  fs.copyFileSync(path.join(here, 'BootReceiver.java'), path.join(dest, 'BootReceiver.java'));
  fs.copyFileSync(path.join(here, 'PalFileProvider.java'), path.join(dest, 'PalFileProvider.java'));
  fs.copyFileSync(path.join(here, 'PalNotifier.java'), path.join(dest, 'PalNotifier.java'));
  fs.copyFileSync(path.join(here, 'PalNotifyService.java'), path.join(dest, 'PalNotifyService.java'));
  const xmlDir = path.join(appDir, 'android/app/src/main/res/xml'); fs.mkdirSync(xmlDir, { recursive: true });
  fs.writeFileSync(path.join(xmlDir, 'pal_file_paths.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n    <cache-path name="updates" path="updates/" />\n</paths>\n');
  // 2) MainActivity 에 플러그인 등록 (registerPlugin 은 super.onCreate 보다 먼저 불러야 해요)
  const main = findFile(java, 'MainActivity.java');
  if (!main) throw new Error('MainActivity.java 를 찾지 못했어요 (Capacitor 템플릿이 바뀌었는지 확인해 주세요)');
  const pkg = /^package\s+([\w.]+);/m.exec(fs.readFileSync(main, 'utf8'))[1];
  fs.writeFileSync(main, `package ${pkg};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import kr.ramalok.palnative.PalNativePlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PalNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`);
  // 3) 권한
  const mf = path.join(appDir, 'android/app/src/main/AndroidManifest.xml');
  let x = fs.readFileSync(mf, 'utf8');
  const add = PERMS.filter((p) => !x.includes(`android.permission.${p}"`)).map((p) => `    <uses-permission android:name="android.permission.${p}" />`).join('\n');
  if (add) x = x.replace(/<application/, `${add}\n    <application`);
  // 앱 업데이트(받은 APK 설치 화면)용 파일 공유자
  if (!x.includes('kr.ramalok.palnative.PalFileProvider')) {
    x = x.replace(/<\/application>/, `    <provider android:name="kr.ramalok.palnative.PalFileProvider" android:authorities="\${applicationId}.palfiles" android:exported="false" android:grantUriPermissions="true">
            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/pal_file_paths" />
        </provider>
    </application>`);
  }
  // 백그라운드 알림 확인(학부모 앱) 서비스
  if (!x.includes('kr.ramalok.palnative.PalNotifyService')) {
    x = x.replace(/<\/application>/, `    <service android:name="kr.ramalok.palnative.PalNotifyService" android:exported="false" android:foregroundServiceType="specialUse">
            <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="PAL parent notification polling" />
        </service>
    </application>`);
  }
  // 부팅 시 자동 실행용 수신기 (설정에서 켠 경우에만 동작)
  if (!x.includes('kr.ramalok.palnative.BootReceiver')) {
    x = x.replace(/<\/application>/, `    <receiver android:name="kr.ramalok.palnative.BootReceiver" android:enabled="true" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
    </application>`);
  }
  fs.writeFileSync(mf, x);
  console.log('android: PalNative 플러그인 · 권한(' + PERMS.join(', ') + ') 추가');
}
