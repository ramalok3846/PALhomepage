"""bank-verify.py 추가 풀이기 15: 국어 독해형 함정 문제(잘못 계산·비교 방향·이상/미만·양끝·연속 증감·평균·나이·단위·다리 수·자리 바꾸기·비복원).
엔진 코드를 쓰지 않고 지문만 읽어 방정식으로 다시 풀어요. install(globals()) 로 등록돼요."""
import re
import sympy as sp


def install(G):
    solver = G['solver']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        t = re.sub(r'\\text\{([^}]*)\}', r'\1', t)
        return t.replace('\\%', '%').strip()

    def count_int(lo, hi, lo_incl, hi_incl):
        """lo, hi 사이의 정수 개수를 직접 세어요(공식 대신 열거)."""
        return Int(sum(1 for v in range(lo - 2, hi + 3) if (v > lo or (lo_incl and v == lo)) and (v < hi or (hi_incl and v == hi))))

    @solver('[함정형] 국어 독해형 문장제')
    def s_trap(q):
        t = mt(q)
        x = sp.Symbol('x')
        # 잘못 계산: 더해야 → 곱했더니
        m = re.search(r'^어떤 수에\s*(\d+)\s*를 더해야 할 것을 잘못하여 곱했더니\s*(\d+)\s*가 되었습니다', t)
        if m:
            b, p = int(m.group(1)), int(m.group(2)); v = sp.solve(x * b - p, x)[0]; return v + b
        m = re.search(r'^어떤 수에서\s*(\d+)\s*를 빼야 할 것을 잘못하여 더했더니\s*(\d+)\s*가 되었습니다', t)
        if m:
            b, p = int(m.group(1)), int(m.group(2)); v = sp.solve(x + b - p, x)[0]; return v - b
        m = re.search(r'^어떤 수를\s*(\d+)\s*로 나누어야 할 것을 잘못하여 곱했더니\s*(\d+)\s*가 되었습니다', t)
        if m:
            b, p = int(m.group(1)), int(m.group(2)); v = sp.solve(x * b - p, x)[0]; return v / b
        # 불필요한 정보
        m = re.search(r'^(\S+?)는 사과\s*(\d+)\s*개, 배\s*(\d+)\s*개, 귤\s*(\d+)\s*개를 샀습니다\. 그중 귤\s*(\d+)\s*개를 먹었다면', t)
        if m: return Int(int(m.group(2)) + int(m.group(3)) + int(m.group(4)) - int(m.group(5)))
        # 비교 방향
        m = re.search(r'^(\S+?)는 (\S+?)보다 구슬이\s*(\d+)\s*개 더 많고, \2는 (\S+?)보다 구슬이\s*(\d+)\s*개 더 적습니다\. \4의 구슬이\s*(\d+)\s*개일 때', t)
        if m: return Int(int(m.group(6)) - int(m.group(5)) + int(m.group(3)))
        # 양 끝 / 원형 나무 심기
        m = re.search(r'^길이가\s*(\d+)m 인 길의 처음과 끝에도 나무를 심어\s*(\d+)m 간격으로 한쪽에만', t)
        if m: return Int(int(m.group(1)) // int(m.group(2)) + 1)
        m = re.search(r'^둘레가\s*(\d+)m 인 원 모양의 연못 둘레에\s*(\d+)m 간격으로', t)
        if m: return Int(int(m.group(1)) // int(m.group(2)))
        # 수의 범위
        m = re.search(r'^(\d+)\s*(이상|초과)\s*(\d+)\s*(이하|미만)인 자연수는', t)
        if m: return count_int(int(m.group(1)), int(m.group(3)), m.group(2) == '이상', m.group(4) == '이하')
        m = re.search(r'^부등식\s*(-?\d+)\s*(\\le|<|≤)\s*x\s*(\\le|<|≤)\s*(-?\d+)\s*을 만족하는 정수', t)
        if m: return count_int(int(m.group(1)), int(m.group(4)), m.group(2) != '<', m.group(3) != '<')
        # 연속 증감
        m = re.search(r'^원래 가격이\s*(\d+)\s*원인 물건의 가격을\s*(\d+)%\s*올렸다가 다시\s*(\d+)%\s*내렸습니다', t)
        if m:
            P_, a, b = int(m.group(1)), int(m.group(2)), int(m.group(3)); return R(P_) * R(100 + a, 100) * R(100 - b, 100)
        m = re.search(r'^정가가\s*(\d+)\s*원인 물건을\s*(\d+)%\s*할인한 뒤, 그 가격에서 다시\s*(\d+)%\s*추가 할인했습니다', t)
        if m:
            P_, a, b = int(m.group(1)), int(m.group(2)), int(m.group(3)); return R(P_) * R(100 - a, 100) * R(100 - b, 100)
        # 평균 변화
        m = re.search(r'^학생\s*(\d+)\s*명의 수학 평균이\s*(\d+)\s*점이었습니다\. 한 명이 더 시험을 보아\s*(\d+)\s*명의 평균이\s*(\d+)\s*점이 되었다면', t)
        if m:
            n, a, n2, b = (int(m.group(i)) for i in (1, 2, 3, 4)); return Int(b * n2 - a * n)
        # 나이
        m = re.search(r'^현재 아버지의 나이는\s*(\d+)\s*세, 아들의 나이는\s*(\d+)\s*세입니다\. 몇 년 후에 아버지의 나이가 아들 나이의\s*(\d+)\s*배가', t)
        if m:
            a, b, k = (int(m.group(i)) for i in (1, 2, 3)); s = sp.solve(a + x - k * (b + x), x); return s[0] if s else None
        # 단위(시속·분)
        m = re.search(r'^시속\s*(\d+)km 의 일정한 속력으로\s*(\d+)\s*분 동안 달렸습니다', t)
        if m: return R(int(m.group(1)) * int(m.group(2)), 60)
        # 닭과 토끼
        m = re.search(r'^닭과 토끼가 모두\s*(\d+)\s*마리 있고, 다리의 수를 모두 합하면\s*(\d+)\s*개입니다', t)
        if m:
            n, L = int(m.group(1)), int(m.group(2)); s = sp.solve(4 * x + 2 * (n - x) - L, x); return s[0] if s else None
        # 자리 바꾸기
        m = re.search(r'^십의 자리 숫자와 일의 자리 숫자의 합이\s*(\d+)\s*인 두 자리 자연수가 있습니다\. 이 수의 십의 자리와 일의 자리를 바꾼 수는 처음 수보다\s*(\d+)\s*만큼 큽니다', t)
        if m:
            s_, d = int(m.group(1)), int(m.group(2)); sols = [10 * a + b for a in range(1, 10) for b in range(0, 10) if a + b == s_ and (10 * b + a) - (10 * a + b) == d]
            return Int(sols[0]) if len(sols) == 1 else None
        # 비복원 추출
        m = re.search(r'^빨간 공\s*(\d+)\s*개, 파란 공\s*(\d+)\s*개가 들어 있는 주머니에서 공을 한 개씩 두 번 꺼냅니다\. 꺼낸 공은 다시 넣지 않을 때, 두 번 모두 빨간 공일 확률', t)
        if m:
            a, b = int(m.group(1)), int(m.group(2)); n = a + b; return R(a, n) * R(a - 1, n - 1)
        return None
