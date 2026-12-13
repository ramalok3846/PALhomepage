#!/usr/bin/env bash
# 스마트 약통 3D 안드로이드 앱(APK) 빌드. 필요: JDK 17+, Android SDK(build-tools 34, platform 34).
#   ANDROID_HOME=/경로/android KEYSTORE=/경로/pill3d.jks KEYPASS=비밀번호 bash tools/3dpill-apps/build-android.sh
# 서명 키(KEYSTORE)는 저장소에 올리지 마세요. 같은 키로 서명해야 앱을 덮어 업데이트할 수 있어요.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; HERE="$ROOT/tools/3dpill-apps"
: "${ANDROID_HOME:?ANDROID_HOME 이 필요해요}"; BT="$ANDROID_HOME/build-tools/34.0.0"; JAR="$ANDROID_HOME/platforms/android-34/android.jar"
OUT="${OUT:-$ROOT/3dpill/download}"; W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
KEYSTORE="${KEYSTORE:-$HOME/.pill3d/pill3d.jks}"; KEYPASS="${KEYPASS:-}"
if [ ! -f "$KEYSTORE" ]; then
  [ -n "$KEYPASS" ] || { echo "새 서명 키를 만들려면 KEYPASS 가 필요해요"; exit 1; }
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYPASS" -keypass "$KEYPASS" -alias pill3d -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Smart Pill 3D, O=PAL, C=KR" >/dev/null 2>&1
fi
# 앱 안에 넣을 웹 화면 (서비스 워커·다운로드 폴더 제외)
mkdir -p "$W/assets/3dpill"; (cd "$ROOT/3dpill" && tar cf - --exclude=./download --exclude=./sw.js .) | (cd "$W/assets/3dpill" && tar xf -)
node "$HERE/build-terms.mjs" >/dev/null; cp "$HERE/build/terms-android.txt" "$W/assets/terms.txt"
mkdir -p "$W/gen" "$W/cls" "$W/res.zip.d"
"$BT/aapt2" compile --dir "$HERE/android/res" -o "$W/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest "$HERE/android/AndroidManifest.xml" -A "$W/assets" --java "$W/gen" -o "$W/base.apk" "$W/res.zip" --min-sdk-version 24 --target-sdk-version 34 --version-code 2 --version-name 1.1.0
javac -g -nowarn --release 8 -classpath "$JAR" -d "$W/cls" $(find "$HERE/android/src" "$W/gen" -name '*.java') 2>&1 | grep -v "warning" || true
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$W" $(find "$W/cls" -name '*.class')
(cd "$W" && zip -q -j base.apk classes.dex)
"$BT/zipalign" -f -p 4 "$W/base.apk" "$W/aligned.apk"
mkdir -p "$OUT"
"$BT/apksigner" sign --v4-signing-enabled false --ks "$KEYSTORE" --ks-pass "pass:${KEYPASS:?KEYPASS 가 필요해요}" --key-pass "pass:$KEYPASS" --out "$OUT/SmartPill3D.apk" "$W/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT/SmartPill3D.apk" | head -4
ls -la "$OUT/SmartPill3D.apk"
