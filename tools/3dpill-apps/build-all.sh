#!/usr/bin/env bash
# 설치 파일(.exe, .apk) 전체 빌드 + download/info.json (크기·SHA-256) 갱신.
#   ANDROID_HOME=... KEYSTORE=... KEYPASS=... bash tools/3dpill-apps/build-all.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; HERE="$ROOT/tools/3dpill-apps"; OUT="${OUT:-$ROOT/3dpill/download}"; export OUT
bash "$HERE/build-windows.sh"
bash "$HERE/build-android.sh"
node -e '
const fs=require("fs"),c=require("crypto"),o=process.argv[1],f=n=>{const b=fs.readFileSync(o+"/"+n);return{size:b.length,sha256:c.createHash("sha256").update(b).digest("hex")}};
fs.writeFileSync(o+"/info.json",JSON.stringify({version:"1.1.0",built:new Date().toISOString().slice(0,10),files:{exe:f("SmartPill3D-Setup.exe"),apk:f("SmartPill3D.apk")}},null,1)+"\n");' "$OUT"
cat "$OUT/info.json"
