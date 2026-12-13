#!/usr/bin/env bash
# 스마트 약통 3D 윈도우 앱(.exe) 빌드 (리눅스·맥에서도 크로스 빌드). 필요: Go 1.21+
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; HERE="$ROOT/tools/3dpill-apps"; OUT="${OUT:-$ROOT/3dpill/download}"
mkdir -p "$HERE/windows/web/3dpill" "$OUT"
find "$HERE/windows/web/3dpill" -mindepth 1 -delete
(cd "$ROOT/3dpill" && tar cf - --exclude=./download --exclude=./sw.js .) | (cd "$HERE/windows/web/3dpill" && tar xf -)
(cd "$HERE/windows" && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui" -o "$OUT/SmartPill3D.exe" .)
ls -la "$OUT/SmartPill3D.exe"
