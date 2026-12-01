#!/usr/bin/env bash
# 문제은행 자동 확장 한 번 돌리기 (GitHub Actions 가 매일 호출 / 직접 실행도 가능)
#   이용 통계 읽기 → 단원·난이도별 배분 → 새 시드로 후보 생성 → Python 독립 검증 → 통과분만 기존 은행에 덧붙이기 → 무결성 시험
# 환경변수: PER(단원당 후보 수, 기본 8) · ADD(한 번에 늘릴 최대 문항, 기본 3000) · MAX(은행 최대 문항, 기본 30000)
set -uo pipefail
cd "$(dirname "$0")/../.."
T=$(mktemp -d); PREFIX="G$(date -u +%Y%m%d%H%M)-"
node palmath/tools/bank-grow.mjs palmath/data/bank.json "$T/alloc.json" || echo '{}' > "$T/alloc.json"
node palmath/tools/bank-dump.mjs "$T/cand.jsonl" "${PER:-8}" "$PREFIX" "$T/alloc.json" || exit 1
python3 palmath/tools/bank-verify.py "$T/cand.jsonl" "$T/ver.json" | tee "$T/ver.txt" | head -4   # 불일치가 있어도 계속(통과분만 은행에 들어가요)
node palmath/tools/bank-build.mjs "$T/cand.jsonl" "$T/ver.json" palmath/data/bank.json --merge palmath/data/bank.json --max "${MAX:-30000}" --add-max "${ADD:-3000}" --issues palmath/data/bank-issues.json || exit 1
node palmath/tests/bank.test.js || exit 1
