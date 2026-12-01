"""bank-verify.py 추가 풀이기 10: 새 문제 틀(확장 시드 X…)용 풀이기. 엔진 코드를 쓰지 않고 지문만 읽어 다시 풀어요. install(globals()) 로 등록돼요."""
import re
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t).strip()

    def I(s): return int(s.replace(' ', ''))

    @solver('[새 틀] 일차함수')
    def s_new_linfn(q):
        t = mt(q)
        m = re.search(r'^일차함수\s*y\s*=\s*(.+?)\s*에서\s*x\s*=\s*(-?\d+)\s*일 때\s*y\s*의 값', t)
        if m: return P(m.group(1)).subs(x, int(m.group(2)))
        m = re.search(r'^두 점\s*\((-?\d+),\s*(-?\d+)\),\s*\((-?\d+),\s*(-?\d+)\)\s*를 지나는 직선의\s*y\s*절편', t)
        if m:
            x1, y1, x2, y2 = (int(v) for v in m.groups()); return y1 - R(y2 - y1, x2 - x1) * x1 if x1 != x2 else None
        m = re.search(r'^기울기가\s*(-?\d+)\s*이고\s*y\s*절편이\s*(-?\d+)\s*인 직선의\s*x\s*절편', t)
        if m:
            a, b = int(m.group(1)), int(m.group(2)); return R(-b, a) if a else None
        m = re.search(r'^두 직선\s*y\s*=\s*(.+?)\s*와\s*y\s*=\s*(.+?)\s*의 교점의\s*x\s*좌표', t)
        if m:
            s = sp.solve(sp.Eq(P(m.group(1)), P(m.group(2))), x); return s[0] if len(s) == 1 else None
        m = re.search(r'^기울기가\s*(-?\d+)\s*이고 점\s*\((-?\d+),\s*(-?\d+)\)\s*를 지나는 직선의\s*y\s*절편', t)
        if m: a, p_, q_ = (int(v) for v in m.groups()); return q_ - a * p_
        m = re.search(r'^직선\s*y\s*=\s*(.+?)\s*와\s*x\s*축,\s*y\s*축으로 둘러싸인 삼각형의 넓이', t)
        if m:
            f = sp.Poly(P(m.group(1)), x); a, b = f.coeff_monomial(x), f.coeff_monomial(1)
            return abs(b) * abs(R(b, a)) / 2 if a != 0 else None
        return None

    @solver('[새 틀] 확률(중등)')
    def s_new_prob(q):
        t = mt(q)
        m = re.search(r'^서로 다른 두 개의 주사위를 동시에 던질 때, 눈의 합이\s*(\d+)\s*일 확률', t)
        if m:
            k = int(m.group(1)); return R(sum(1 for i in range(1, 7) for j in range(1, 7) if i + j == k), 36)
        m = re.search(r'^동전\s*(\d+)\s*개를 동시에 던질 때, 모두 앞면이 나올 확률', t)
        if m: return R(1, 2 ** int(m.group(1)))
        m = re.search(r'^흰 공\s*(\d+)\s*개, 검은 공\s*(\d+)\s*개가 들어 있는 주머니에서 한 개를 꺼낼 때, 흰 공일 확률', t)
        if m: return R(int(m.group(1)), int(m.group(1)) + int(m.group(2)))
        m = re.search(r'^흰 공\s*(\d+)\s*개, 검은 공\s*(\d+)\s*개가 들어 있는 주머니에서 두 개를 동시에 꺼낼 때, 모두 흰 공일 확률', t)
        if m: a, b = int(m.group(1)), int(m.group(2)); return R(sp.binomial(a, 2), sp.binomial(a + b, 2))
        m = re.search(r'^1\s*부터\s*(\d+)\s*까지의 자연수가 하나씩 적힌 카드 중에서 한 장을 뽑을 때,\s*(\d+)\s*의 배수가 나올 확률', t)
        if m: n, k = int(m.group(1)), int(m.group(2)); return R(sum(1 for v in range(1, n + 1) if v % k == 0), n)
        m = re.search(r'^두 사건 A, B 가 서로 영향을 주지 않고, A 가 일어날 확률이\s*\\frac\{1\}\{(\d+)\}, B 가 일어날 확률이\s*\\frac\{1\}\{(\d+)\}\s*일 때, 두 사건이 모두', t)
        if m: return R(1, int(m.group(1)) * int(m.group(2)))
        return None

    @solver('[새 틀] 닮음·평면도형')
    def s_new_fig(q):
        t = mt(q)
        m = re.search(r'^닮음비가\s*(\d+):(\d+)\s*인 두 닮은 도형에서 작은 도형의 둘레가\s*(\d+)cm\s*이면 큰 도형의 둘레', t)
        if m: return R(int(m.group(3)) * int(m.group(2)), int(m.group(1)))
        m = re.search(r'^닮음비가\s*(\d+):(\d+)\s*인 두 닮은 입체도형에서 작은 입체도형의 부피가\s*(\d+)cm\^3\s*이면 큰 입체도형의 부피', t)
        if m: return R(int(m.group(3)) * int(m.group(2)) ** 3, int(m.group(1)) ** 3)
        m = re.search(r'^\\triangle ABC \\backsim \\triangle DEF\s*이고\s*\\overline\{AB\}:\\overline\{DE\}\s*=\s*(\d+):(\d+)\s*이다\.\s*\\overline\{BC\}\s*=\s*(\d+)cm\s*일 때\s*\\overline\{EF\}', t)
        if m: return R(int(m.group(3)) * int(m.group(2)), int(m.group(1)))
        m = re.search(r'^평행사변형 ABCD 에서\s*\\overline\{AB\}\s*=\s*(\d+)cm,\s*\\overline\{BC\}\s*=\s*(\d+)cm\s*일 때, 평행사변형의 둘레', t)
        if m: return 2 * (int(m.group(1)) + int(m.group(2)))
        m = re.search(r'^마름모의 두 대각선의 길이가\s*(\d+)cm,\s*(\d+)cm\s*일 때, 마름모의 넓이', t)
        if m: return R(int(m.group(1)) * int(m.group(2)), 2)
        m = re.search(r'^가로가\s*(\d+)cm,\s*세로가\s*(\d+)cm\s*인 직사각형의 대각선의 길이', t)
        if m: return sp.sqrt(int(m.group(1)) ** 2 + int(m.group(2)) ** 2)
        m = re.search(r'^삼각형의 두 내각의 크기가\s*(\d+)\^\\circ,\s*(\d+)\^\\circ\s*일 때, 나머지 한 내각', t)
        if m: return 180 - int(m.group(1)) - int(m.group(2))
        return None

    PN = {'정삼각형': 3, '정사각형': 4, '정오각형': 5, '정육각형': 6}

    @solver('[새 틀] 초등 도형·규칙·입체·원')
    def s_new_elem(q):
        t = mt(q)
        m = re.search(r'^삼각형\s*(\d+)\s*개, 사각형\s*(\d+)\s*개, 오각형\s*(\d+)\s*개가 있어요\. 변은 모두 몇 개', t)
        if m: a, b, d = (int(v) for v in m.groups()); return 3 * a + 4 * b + 5 * d
        m = re.search(r'^삼각형\s*(\d+)\s*개, 사각형\s*(\d+)\s*개, 육각형\s*(\d+)\s*개가 있어요\. 꼭짓점은 모두 몇 개', t)
        if m: a, b, d = (int(v) for v in m.groups()); return 3 * a + 4 * b + 6 * d
        m = re.search(r'^한 변의 길이가\s*(\d+)cm\s*인\s*(정삼각형|정사각형|정오각형|정육각형)의 모든 변의 길이의 합', t)
        if m: return int(m.group(1)) * PN[m.group(2)]
        m = re.search(r'^사각형\s*(\d+)\s*개와 삼각형\s*(\d+)\s*개가 있어요\. 꼭짓점의 수는', t)
        if m: return abs(4 * int(m.group(1)) - 3 * int(m.group(2)))
        m = re.search(r'^가로가\s*(\d+)cm,\s*세로가\s*(\d+)cm\s*인 직사각형의 네 변의 길이의 합', t)
        if m: return 2 * (int(m.group(1)) + int(m.group(2)))
        m = re.search(r'^(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*\\dots\s*와 같이 일정한 수만큼 커지는 규칙으로 수를 늘어놓았어요\.\s*(\d+)\s*번째 수', t)
        if m:
            a, b = int(m.group(1)), int(m.group(2)); v = [int(m.group(i)) for i in range(1, 5)]
            return a + (int(m.group(5)) - 1) * (b - a) if all(v[i + 1] - v[i] == b - a for i in range(3)) else None
        m = re.search(r'^(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*\\dots\s*와 같이 앞의 수에\s*(\d+)\s*를 곱한 규칙으로 수를 늘어놓았어요\.\s*(\d+)\s*번째 수', t)
        if m:
            a, r_ = int(m.group(1)), int(m.group(5)); v = [int(m.group(i)) for i in range(1, 5)]
            return a * r_ ** (int(m.group(6)) - 1) if all(v[i + 1] == v[i] * r_ for i in range(3)) else None
        m = re.search(r'^(\d+),\s*(\d+),\s*(\d+),\s*\\dots\s*와 같이\s*(\d+)\s*씩 커지는 규칙으로 늘어놓은 수의 처음\s*(\d+)\s*개의 합', t)
        if m:
            a, b, c3, d, n = (int(v) for v in m.groups())
            return R(n * (2 * a + (n - 1) * d), 2) if b - a == d == c3 - b else None
        m = re.search(r'^성냥개비로 정사각형을 한 줄로 이어 붙여 만들어요\. 정사각형\s*1\s*개에 성냥개비\s*4\s*개, 한 개씩 늘 때마다\s*3\s*개가 더 필요해요\. 정사각형을\s*(\d+)\s*개 만들 때', t)
        if m: return 4 + 3 * (int(m.group(1)) - 1)
        m = re.search(r'^한 모서리의 길이가\s*(\d+)cm\s*인 정육면체의 모든 모서리의 길이의 합', t)
        if m: return 12 * int(m.group(1))
        m = re.search(r'^가로\s*(\d+)cm,\s*세로\s*(\d+)cm,\s*높이\s*(\d+)cm\s*인 직육면체의 (부피|겉넓이)', t)
        if m:
            a, b, h = (int(m.group(i)) for i in (1, 2, 3)); return a * b * h if m.group(4) == '부피' else 2 * (a * b + b * h + h * a)
        m = re.search(r'^밑면이 한 변\s*(\d+)cm\s*인 정(\d+)각형이고 높이가\s*(\d+)cm\s*인\s*\d+각기둥의 모든 모서리의 길이의 합', t)
        if m: a, n, h = (int(v) for v in m.groups()); return 2 * n * a + n * h
        m = re.search(r'^지름이\s*(\d+)cm\s*인 원의 반지름', t)
        if m: return R(int(m.group(1)), 2)
        m = re.search(r'^지름이\s*(\d+)cm\s*인 원의 둘레는 몇 cm 인가요\? \(원주율은\s*3\.14\)', t)
        if m: return int(m.group(1)) * sp.Rational('3.14')
        m = re.search(r'^반지름이\s*(\d+)cm\s*인 원의 둘레는 몇 cm 인가요\? \(원주율은\s*(?:3|3\.14)\)', t)
        if m: return 2 * sp.Rational('3.14') * int(m.group(1))
        return None

    @solver('[새 틀] 경우의 수·이차방정식·복소수')
    def s_new_high1(q):
        t = mt(q)
        m = re.search(r'^서로 다른\s*(\d+)명 중에서\s*(\d+)명을 뽑아 일렬로 세우는 방법의 수', t)
        if m: return sp.ff(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^서로 다른 책\s*(\d+)권 중에서\s*(\d+)권을 고르는 방법의 수', t)
        if m: return sp.binomial(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^(\d+)명이 원탁에 둘러앉는 방법의 수', t)
        if m: return sp.factorial(int(m.group(1)) - 1)
        m = re.search(r'^문자 A 가\s*(\d+)개, B 가\s*(\d+)개, C 가\s*(\d+)개 있을 때, 이 문자\s*(\d+)개를 모두 일렬로 나열', t)
        if m:
            a, b, d, n = (int(v) for v in m.groups())
            return sp.factorial(n) / (sp.factorial(a) * sp.factorial(b) * sp.factorial(d)) if a + b + d == n else None
        m = re.search(r'^\(1 \+ x\)\^\{(\d+)\}\s*의 전개식에서 모든 항의 계수의 합', t)
        if m: return 2 ** int(m.group(1))
        m = re.search(r'^서로 다른\s*(\d+)종류의 과일 중에서 중복을 허락하여\s*(\d+)개를 고르는 방법의 수', t)
        if m: n, r_ = int(m.group(1)), int(m.group(2)); return sp.binomial(n + r_ - 1, r_)
        m = re.search(r'^숫자\s*([\d, ]+)\s*중에서 중복을 허락하여\s*(\d+)자리 자연수를 만들 때', t)
        if m: return len([v for v in m.group(1).split(',') if v.strip()]) ** int(m.group(2))
        m = re.search(r'^이차방정식\s*(.+?)\s*=\s*0\s*의 판별식\s*D\s*의 값', t)
        if m:
            pl = sp.Poly(P(m.group(1)), x); a, b, c3 = pl.all_coeffs(); return b * b - 4 * a * c3
        m = re.search(r'^이차방정식\s*(.+?)\s*=\s*0\s*의 두 근을\s*\\alpha, \\beta\s*라 할 때,\s*\(\\alpha - 1\)\(\\beta - 1\)\s*의 값', t)
        if m:
            pl = sp.Poly(P(m.group(1)), x); a, b, c3 = pl.all_coeffs(); s_, p_ = -R(b, a), R(c3, a); return p_ - s_ + 1
        m = re.search(r'^\((.+?)\)\^2\s*의 (실수부분|허수부분)은', t)
        if m:
            z = sp.expand((P(m.group(1)).subs(G['LOC'].get('i', sp.I), sp.I)) ** 2); return sp.re(z) if m.group(2) == '실수부분' else sp.im(z)
        m = re.search(r'^복소수\s*z\s*=\s*(.+?)\s*에 대하여\s*z\\overline\{z\}\s*의 값', t)
        if m: z = P(m.group(1)).subs(G['LOC'].get('i', sp.I), sp.I); return sp.expand(z * sp.conjugate(z))
        m = re.search(r'^이차부등식\s*(.+?)\s*\\le\s*0\s*을 만족하는 정수\s*x\s*의 합', t)
        if m:
            f = sp.lambdify(x, P(m.group(1)), 'math'); vals = [v for v in range(-300, 301) if f(v) <= 0]
            return Int(sum(vals)) if vals and len(vals) < 590 else None
        return None

    @solver('[새 틀] 이차곡선·미적분·수열 합')
    def s_new_high2(q):
        t = mt(q)
        m = re.search(r'^처음\s*(\d+)\s*개의 자연수의 합', t)
        if m: n = int(m.group(1)); return R(n * (n + 1), 2)
        m = re.search(r'^처음\s*(\d+)\s*개의 홀수의 합', t)
        if m: return int(m.group(1)) ** 2
        m = re.search(r'^한 변의 길이가\s*(\d+)cm\s*인 정사각형을 한 줄로\s*(\d+)\s*개 이어 붙여 만든 직사각형의 둘레', t)
        if m: return 2 * (int(m.group(1)) * int(m.group(2)) + int(m.group(1)))
        m = re.search(r'^\\int_0\^\{(\d+)\}\s*\((.+?)\)\\,dx\s*의 값', t)
        if m: return sp.integrate(P(m.group(2)), (x, 0, int(m.group(1))))
        m = re.search(r'^\\int_(\d+)\^\{(\d+)\}\s*\((.+?)\)\\,dx\s*의 값', t)
        if m: return sp.integrate(P(m.group(3)), (x, int(m.group(1)), int(m.group(2))))
        m = re.search(r'^\\int_0\^\{2\}\s*\((.+?)\)\\,dx\s*의 값', t)
        if m: return sp.integrate(P(m.group(1)), (x, 0, 2))
        m = re.search(r"^함수\s*f\(x\)\s*=\s*(.+?)\s*일 때\s*f'\\left\(\\frac\{\\pi\}\{2\}\\right\)\s*의 값", t)
        if m: return sp.diff(P(m.group(1)), x).subs(x, sp.pi / 2)
        return None
