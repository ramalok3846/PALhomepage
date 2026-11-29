#!/usr/bin/env bash
# 문제은행 다시 만들기: 후보 생성(Node) → 독립 검증(Python/sympy) → 통과한 것만 data/bank.json
# 필요: node, python3, sympy (pip install sympy).  사용: bash palmath/tools/bank-run.sh [단원당 개수=8]
set -euo pipefail
cd "$(dirname "$0")/../.."
T=$(mktemp -d)
node palmath/tools/bank-dump.mjs "$T/cand.jsonl" "${1:-8}"
python3 palmath/tools/bank-verify.py "$T/cand.jsonl" "$T/ver.json" | tee "$T/ver.txt"
grep -q '✗' "$T/ver.txt" && { echo "불일치(mismatch)가 있어요: 엔진 또는 검증기를 고친 뒤 다시 실행하세요"; exit 1; }
node palmath/tools/bank-build.mjs "$T/cand.jsonl" "$T/ver.json"
node palmath/tests/bank.test.js
