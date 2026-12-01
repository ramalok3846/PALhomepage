#!/usr/bin/env bash
# PurpleTalk 테스트 실행기:  bash purpletalk/tools/test/run.sh rules|e2e|e2e2
# 준비(한 번): mkdir -p /tmp/ptt && cd /tmp/ptt && npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10.12.2   (PTT=다른폴더 로 바꿀 수 있어요)
# e2e 는 다른 터미널에서 npm run dev (8765) 를 켜 두고, playwright(Chromium) 가 필요해요.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$HERE/../../.."; PTT="${PTT:-/tmp/ptt}"
mkdir -p "$PTT/pt-test" && cp "$HERE"/*.mjs "$HERE"/stub-*.js "$HERE/firebase.json" "$PTT/pt-test/" && cp "$REPO/database.rules.all.json" "$PTT/pt-test/rules.json"
cd "$PTT/pt-test"; ln -sfn ../node_modules node_modules
case "${1:-rules}" in
  rules) ONLY=database; CMD="node rules.test.mjs";;
  e2e) ONLY=auth,database; CMD="node e2e.mjs";;
  e2e2) ONLY=auth,database; CMD="node e2e2.mjs";;
  *) echo "사용법: run.sh rules|e2e|e2e2"; exit 1;;
esac
"$PTT/node_modules/.bin/firebase" emulators:exec --only "$ONLY" --project demo-pt "$CMD" 2>&1 | grep -v "^i \|^⚠\|^$\|MetadataLookup\|trace-warnings"
