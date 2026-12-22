#!/usr/bin/env bash
# 문제은행 자동 확장 한 번(또는 여러 번) 돌리기 — GitHub Actions 가 계속 호출해요 / 직접 실행도 가능
#   단원 × 난이도 × 유형 칸마다 문제 수가 고르게 목표(기본 50, 다 차면 +10씩)에 닿도록 모자란 칸만 새 시드로 만들고,
#   Python 으로 독립 검증해서 통과한 것만 은행(data/bank-*.json)에 덧붙여요. (이용 통계·개인 기록은 쓰지 않아요)
# 환경변수: PERSONAL(1이면 이용 통계·회원 기록(합계)으로 단원별 배분을 조절 — grow 에서 켜요) · TRUST(1이면 기존 문제를 다시 만들어 확인하지 않음) · SKIPTEST(1이면 무결성 시험 생략) · ROUNDS(반복 횟수, 기본 1) · MAXC(한 번에 만들 후보 수, 기본 20000) · MAX(은행 최대 문항, 기본 200000)
set -uo pipefail
cd "$(dirname "$0")/../.."
for r in $(seq 1 "${ROUNDS:-1}"); do
  T=$(mktemp -d); PREFIX="W$(date -u +%y%m%d%H%M%S)r${r}-"  # W 로 시작하는 시드는 새로 추가한 모든 문제 틀(X·Y·Z·W 세대)도 써요
  AL=""; if [ -n "${PERSONAL:-}" ]; then node palmath/tools/bank-grow.mjs - "$T/alloc.json" && AL="--alloc $T/alloc.json"; fi   # 이용 통계·개인 맞춤 배분
  RS=""; [ -n "${RETRY_SAT:-}" ] && [ "$r" = 1 ] && RS="--retry-sat 1"   # 한계 칸 다시 시도는 첫 라운드에서만
  FLOOR=$(node palmath/tools/bank-coverage.mjs --print-floor 1) || exit 1
  node palmath/tools/bank-fill.mjs "$T/cand.jsonl" "$PREFIX" --floor "$FLOOR" --max "${MAXC:-20000}" $RS $AL || exit 1
  [ -s "$T/cand.jsonl" ] || { echo "모든 칸이 목표(${FLOOR})에 닿았거나 생성기 한계예요"; break; }
  python3 palmath/tools/bank-verify.py "$T/cand.jsonl" "$T/ver.json" > "$T/ver.txt"; head -2 "$T/ver.txt"
  node palmath/tools/bank-build.mjs "$T/cand.jsonl" "$T/ver.json" --merge 1 ${TRUST:+--trust 1} $AL --cap "$FLOOR" --max "${MAX:-1000000}" --issues palmath/data/bank-issues.json || exit 1
  rm -rf "$T"
done
node palmath/tools/bank-sig.mjs   # 새로 합쳐진 문제에 성격·틀 서명 붙이기(이미 있는 것은 건너뜀)
[ -n "${TRUST:-}" ] || node palmath/tools/bank-retier.mjs   # 난이도 1~3 을 추정 어려움으로 다시 나눔(전체 확인 실행에서만)
node palmath/tools/bank-coverage.mjs | head -3
[ -n "${SKIPTEST:-}" ] || NODE_OPTIONS=--max-old-space-size=6144 node palmath/tests/bank.test.js || exit 1
