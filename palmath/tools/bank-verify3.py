"""bank-verify.py 추가 풀이기 2: 중·고등 및 남은 초등 유형. install(globals()) 로 등록돼요."""
import re
import sympy as sp


def install(G):
    solver = G['solver']; _plain = G['_plain']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def raw(q):
        return re.sub(r'<br>.*', '', q['stem'], flags=re.S)

    def mathtext(q):
        return re.sub(r'\\text\{([^}]*)\}', r'\1', raw(q).replace('$', '').replace('{,}', ''))

    def num(s): return sp.nsimplify(s, rational=True)

    # ---------- 초등 ----------
    @solver('덧셈·뺄셈 문장제')
    def s_word(q):
        m = re.search(r'(\d+)\s*개 있었(?:는데|어요).*?(\d+)\s*개를? (더 받았|더 샀|더 모았|더 얻었)', mathtext(q))
        if m: return Int(int(m.group(1)) + int(m.group(2)))
        m = re.search(r'(\d+)\s*개 있었어요\. 그중\s*(\d+)\s*개를 (?:나누어 주었|먹었|썼|잃어버렸)다면 남은', mathtext(q))
        if m: return Int(int(m.group(1)) - int(m.group(2)))
        return None

    @solver('나눗셈 나머지')
    def s_rem2(q):
        m = re.search(r'(\d+)\s*\\div\s*(\d+)\s*의 나머지', mathtext(q))
        return Int(int(m.group(1)) % int(m.group(2))) if m else None

    @solver('두 수 크기 비교(큰/작은)')
    def s_cmp2(q):
        t = mathtext(q)
        m = re.search(r'더 (큰|작은) 수를 구하세요\.\s*([\d.,\s]+)$', t)
        if m:
            v = [num(a) for a in re.findall(r'\d+(?:\.\d+)?', m.group(2))]
            return max(v) if m.group(1) == '큰' else min(v)
        m = re.search(r'(\d+(?:\.\d+)?)\s*와\s*(\d+(?:\.\d+)?)\s*중 더 (큰|작은) 수', t)
        if m:
            a, b = num(m.group(1)), num(m.group(2)); return max(a, b) if m.group(3) == '큰' else min(a, b)
        m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}\s*와\s*\\frac\{(\d+)\}\{(\d+)\}\s*중 더 (큰|작은) 분수', t)
        if m:
            a, b = R(int(m.group(1)), int(m.group(2))), R(int(m.group(3)), int(m.group(4))); return max(a, b) if m.group(5) == '큰' else min(a, b)
        return None

    @solver('삼각형 이름·둘레')
    def s_tri(q):
        t = mathtext(q)
        m = re.search(r'세 변의 길이가\s*(\d+)\s*cm,\s*(\d+)\s*cm,\s*(\d+)\s*cm\s*인 삼각형의 이름', t)
        if m:
            a, b, c = sorted(int(v) for v in m.groups())
            if a + b <= c: return None
            if a == b == c: return '정삼각형'
            if a == b or b == c: return '이등변삼각형'
            if a * a + b * b == c * c: return '직각삼각형'
            return '삼각형'
        m = re.search(r'이등변삼각형의 두 변이\s*(\d+)\s*cm\s*로 같고 나머지 한 변이\s*(\d+)\s*cm', t)
        if m: return Int(2 * int(m.group(1)) + int(m.group(2)))
        return None

    @solver('최소공배수 문장제')
    def s_lcm_bus(q):
        m = re.search(r'(\d+)분마다 오는 버스와\s*(\d+)분마다 오는 버스.*?다시 동시에', mathtext(q))
        return sp.ilcm(int(m.group(1)), int(m.group(2))) if m else None

    @solver('끈 자르기(소수 나눗셈)')
    def s_rope(q):
        m = re.search(r'(\d+(?:\.\d+)?)\s*m 를\s*(\d+)\s*도막으로 똑같이', mathtext(q))
        return num(m.group(1)) / int(m.group(2)) if m else None

    @solver('원그래프 중심각')
    def s_pie(q):
        m = re.search(r'(\d+)\\%\s*를 차지하는 부분의 중심각', mathtext(q))
        return Int(360 * int(m.group(1)) // 100) if m else None

    # ---------- 중학교 ----------
    @solver('원기둥 부피')
    def s_cyl(q):
        t = mathtext(q)
        m = re.search(r'밑면의 반지름이\s*(\d+)\s*cm,\s*높이가\s*(\d+)\s*cm\s*인 원기둥의 부피', t)
        if not m: return None
        r_, h = int(m.group(1)), int(m.group(2))
        pm = re.search(r'원주율\s*(\d+(?:\.\d+)?)', t)
        return num(pm.group(1)) * r_ * r_ * h if pm else Int(r_ * r_ * h) * sp.pi

    @solver('부채꼴 호의 길이·넓이')
    def s_sector(q):
        t = mathtext(q)
        m = re.search(r'반지름이\s*(\d+)\s*cm,\s*중심각이\s*(\d+)\^\\circ\s*인 부채꼴의 호의 길이', t)
        if m: return R(2 * int(m.group(1)) * int(m.group(2)), 360) * sp.pi
        m = re.search(r'반지름이\s*(\d+),\s*중심각이\s*\\frac\{\\pi\}\{(\d+)\}\s*인 부채꼴의 넓이', t)
        if m: return R(1, 2) * int(m.group(1)) ** 2 * sp.pi / int(m.group(2))
        return None

    @solver('분산(모집단)')
    def s_var(q):
        m = re.search(r'다음 자료의 분산은\?\s*([\d,\s.]+)$', mathtext(q))
        if not m: return None
        v = [num(a) for a in re.findall(r'\d+(?:\.\d+)?', m.group(1))]
        mu = sum(v) / len(v)
        return sum((a - mu) ** 2 for a in v) / len(v)

    @solver('표준편차 비교')
    def s_sdcmp(q):
        m = re.search(r'A 반의 수학 점수의 표준편차는\s*(\d+)\s*점, B 반의 표준편차는\s*(\d+)\s*점.*고르게', mathtext(q))
        if not m: return None
        a, b = int(m.group(1)), int(m.group(2))
        return None if a == b else ('A 반' if a < b else 'B 반')

    @solver('닮음비와 넓이')
    def s_simarea(q):
        m = re.search(r'닮음비가\s*(\d+):(\d+)\s*인 두 닮은 도형에서 작은 도형의 넓이가\s*(\d+)cm\^2\s*이면 큰 도형의 넓이', mathtext(q))
        return R(int(m.group(3)) * int(m.group(2)) ** 2, int(m.group(1)) ** 2) if m else None

    @solver('직각삼각형·직사각형·직육면체 대각선')
    def s_diag(q):
        t = mathtext(q)
        m = re.search(r'가로\s*(\d+)\s*cm,\s*세로\s*(\d+)\s*cm\s*인 직사각형의 대각선', t)
        if m: return sp.sqrt(int(m.group(1)) ** 2 + int(m.group(2)) ** 2)
        m = re.search(r'가로\s*(\d+),\s*세로\s*(\d+),\s*높이\s*(\d+)\s*인 직육면체의 대각선', t)
        if m: return sp.sqrt(sum(int(v) ** 2 for v in m.groups()))
        return None

    @solver('반비례 값')
    def s_inv(q):
        m = re.search(r'y\s*가\s*x\s*에 반비례하고\s*x\s*=\s*(\d+)\s*일 때\s*y\s*=\s*(\d+)\s*이에요.*?x\s*=\s*(\d+)\s*일 때', mathtext(q))
        return R(int(m.group(1)) * int(m.group(2)), int(m.group(3))) if m else None

    @solver('삼각형 내심 각')
    def s_incenter(q):
        m = re.search(r'내심을 I 라 하자\.\s*\\angle A\s*=\s*(\d+)\^\\circ\s*일 때\s*\\angle BIC', mathtext(q))
        return 90 + R(int(m.group(1)), 2) if m else None

    # ---------- 고등학교 ----------
    @solver('타원 두 초점 거리의 합')
    def s_ellipse_sum(q):
        m = re.search(r'타원\s*\\frac\{x\^2\}\{(\d+)\}\s*\+\s*\\frac\{y\^2\}\{(\d+)\}\s*=\s*1\s*위의 점에서 두 초점까지의 거리의 합', mathtext(q))
        return 2 * sp.sqrt(max(int(m.group(1)), int(m.group(2)))) if m else None

    @solver('포물선 초점')
    def s_parab(q):
        m = re.search(r'포물선\s*y\^2\s*=\s*(-?\d+)x\s*의 초점의 좌표', mathtext(q))
        if m: return f'({R(int(m.group(1)), 4)},0)'
        m = re.search(r'포물선\s*x\^2\s*=\s*(-?\d+)y\s*의 초점의 좌표', mathtext(q))
        if m: return f'(0,{R(int(m.group(1)), 4)})'
        return None

    @solver('(x±a)^n 전개식의 계수')
    def s_binom(q):
        m = re.search(r'\(x\s*([+-])\s*(\d+)\)\^\{(\d+)\}\s*의 전개식에서\s*x\^\{?(\d+)\}?\s*의 계수', mathtext(q))
        if not m: return None
        a = int(m.group(2)) * (1 if m.group(1) == '+' else -1); n, k = int(m.group(3)), int(m.group(4))
        return sp.binomial(n, k) * a ** (n - k)

    @solver('바둑판 최단 경로')
    def s_lattice(q):
        m = re.search(r'가로\s*(\d+)\s*칸,\s*세로\s*(\d+)\s*칸을 최단 거리로', mathtext(q))
        return sp.binomial(int(m.group(1)) + int(m.group(2)), int(m.group(1))) if m else None

    @solver('두 곡선으로 둘러싸인 넓이')
    def s_between(q):
        m = re.search(r'곡선\s*y\s*=\s*([^\s].*?)\s*과 (?:직선|곡선)\s*y\s*=\s*(.*?)\s*로 둘러싸인 부분의 넓이', mathtext(q))
        if not m: return None
        f, g = P(m.group(1)), P(m.group(2))
        roots = sorted(r for r in sp.solve(sp.Eq(f, g), x) if r.is_real)
        if len(roots) != 2: return None
        return abs(sp.integrate(f - g, (x, roots[0], roots[1])))

    @solver('지수·정수 부등식 해의 개수')
    def s_ineq_count(q):
        m = re.search(r'부등식\s*(.+?)\s*([<>]|\\le|\\ge)\s*(.+?)\s*(?:를|을) 만족하는 자연수\s*x\s*의 개수', mathtext(q))
        if not m: return None
        l, r_ = P(m.group(1)), P(m.group(3)); op = m.group(2)
        cnt = 0
        for v in range(1, 400):
            a, b = l.subs(x, v), r_.subs(x, v)
            ok = {'<': a < b, '>': a > b, '\\le': a <= b, '\\ge': a >= b}[op]
            if ok: cnt += 1
        return None if cnt >= 300 else Int(cnt)

    @solver('벡터 수직·평행에서 k')
    def s_vec(q):
        t = mathtext(q)
        m = re.search(r'\\vec\{a\}\s*=\s*\((-?\d+),\s*(-?\d+)\),\s*\\vec\{b\}\s*=\s*\((-?[\dk]+),\s*(-?[\dk]+)\)\s*가 서로 (수직|평행)일 때\s*k', t)
        if not m: return None
        k = sp.Symbol('k'); a1, a2 = int(m.group(1)), int(m.group(2))
        b1, b2 = P(m.group(3), k=k), P(m.group(4), k=k)
        eq_ = a1 * b1 + a2 * b2 if m.group(5) == '수직' else a1 * b2 - a2 * b1
        s = sp.solve(eq_, k)
        return s[0] if len(s) == 1 else None

    @solver('극한에서 상수 a+b')
    def s_limab(q):
        m = re.search(r'\\lim_\{x \\to (-?\d+)\}\s*\\frac\{(.+?)\}\{x\s*([+-])\s*(\d+)\}\s*=\s*(-?\d+)\s*일 때 상수\s*a\s*\+\s*b', mathtext(q))
        if not m: return None
        c = int(m.group(1))
        if (-c if m.group(3) == '-' else c) != -c and False: return None
        den_c = int(m.group(4)) * (1 if m.group(3) == '+' else -1)
        if -den_c != c: return None
        a, b = sp.symbols('a b')
        N = P(m.group(2), a=a, b=b)
        s = sp.solve([N.subs(x, c), sp.diff(N, x).subs(x, c) - int(m.group(5))], [a, b], dict=True)
        return s[0][a] + s[0][b] if len(s) == 1 else None

    @solver('연속이 되는 k')
    def s_cont(q):
        m = re.search(r'\\frac\{(.+?)\}\{(.+?)\}\s*&\s*\(x\s*\\ne\s*(-?\d+)\)\s*\\\\\s*k\s*&\s*\(x\s*=\s*(-?\d+)\)', mathtext(q))
        if not m or m.group(3) != m.group(4): return None
        c = int(m.group(3))
        return sp.limit(P(m.group(1)) / P(m.group(2)), x, c)

    @solver('무한등비급수의 합')
    def s_geosum(q):
        m = re.search(r'\\sum_\{n=1\}\^\{\\infty\}\s*(\d+)\\left\(\\frac\{(-?\d+)\}\{(\d+)\}\\right\)\^\{n-1\}\s*의 값', mathtext(q).replace('\\left', '\\left').replace('\\right', '\\right'))
        if not m: return None
        r_ = R(int(m.group(2)), int(m.group(3)))
        return int(m.group(1)) / (1 - r_) if abs(r_) < 1 else None

    @solver('수열 수렴 조건 정수 개수')
    def s_conv(q):
        m = re.search(r'\\left\\\{\\left\(\\frac\{x\}\{(\d+)\}\\right\)\^n\\right\\\}\s*이 수렴하도록 하는 정수\s*x\s*의 개수', mathtext(q))
        if not m: return None
        d = int(m.group(1))  # -1 < x/d <= 1  →  -d < x <= d
        return Int(2 * d)

    @solver('점화식 a_{n+1}=r a_n (+d)')
    def s_recur(q):
        m = re.search(r'a_1\s*=\s*(-?\d+),\s*a_\{n\+1\}\s*=\s*(-?\d*)a_n\s*(?:([+-])\s*(\d+))?\s*을 만족할 때\s*a_(\d+)\s*의 값', mathtext(q))
        if not m: return None
        r_ = m.group(2); r_ = 1 if r_ == '' else (-1 if r_ == '-' else int(r_))
        d = int(m.group(4)) * (1 if m.group(3) == '+' else -1) if m.group(4) else 0
        a = int(m.group(1))
        for _ in range(int(m.group(5)) - 1): a = r_ * a + d
        return Int(a)

    @solver('소금물 농도')
    def s_salt(q):
        m = re.search(r'(\d+)%\s*소금물\s*(\d+)g\s*과\s*(\d+)%\s*소금물\s*(\d+)g\s*을 섞으면', mathtext(q).replace('\\%', '%'))
        if not m: return None
        p1, w1, p2, w2 = (int(v) for v in m.groups())
        return R(p1 * w1 + p2 * w2, (w1 + w2))  # 답은 퍼센트 수치 그대로

    @solver('기댓값 비교')
    def s_expect(q):
        m = re.search(r'확률\s*\\frac\{(\d+)\}\{(\d+)\}\s*로\s*(\d+)\s*만 원을 받고 아니면 0원\. 선택 B: 확실히\s*(\d+)\s*만 원', mathtext(q))
        if not m: return None
        a = R(int(m.group(1)) * int(m.group(3)), int(m.group(2))); b = Int(int(m.group(4)))
        return None if a == b else max(a, b)

    @solver('속도·이동 거리(다항 위치/속도)')
    def s_motion(q):
        t = mathtext(q)
        T = sp.Symbol('t')
        m = re.search(r'위치가\s*x\s*=\s*(.+?)\s*일 때,\s*t\s*=\s*(-?\d+)\s*에서의 속도', t)
        if m: return sp.diff(P(m.group(1), t=T), T).subs(T, int(m.group(2)))
        m = re.search(r'속도가\s*v\(t\)\s*=\s*(.+?)\s*이다\. t\s*=\s*(-?\d+)\s*에서 t\s*=\s*(-?\d+)\s*까지 점이 움직인 거리', t)
        if m:
            f = P(m.group(1), t=T); lo, hi = int(m.group(2)), int(m.group(3))
            return sp.integrate(f, (T, lo, hi)) if all(f.subs(T, lo + (hi - lo) * k / 10) > 0 for k in range(11)) else None
        return None

    @solver('등차중항')
    def s_arith_mid(q):
        m = re.search(r'세 수\s*(-?\d+),\s*x,\s*(-?\d+)\s*가 이 순서대로 등차수열', mathtext(q))
        return R(int(m.group(1)) + int(m.group(2)), 2) if m else None

    @solver('등비 증가 수입')
    def s_growth(q):
        m = re.search(r'첫해 수입이\s*(\d+)\s*만 원이고 매년\s*(\d+)\s*배씩 늘어나는.*?(\d+)\s*년째의 수입', mathtext(q))
        return Int(int(m.group(1)) * int(m.group(2)) ** (int(m.group(3)) - 1)) if m else None

    @solver('x+1/x 제곱합')
    def s_xinv(q):
        m = re.search(r'x\s*\+\s*\\frac\{1\}\{x\}\s*=\s*(-?\d+)\s*일 때\s*x\^2\s*\+\s*\\frac\{1\}\{x\^2\}', mathtext(q))
        return Int(int(m.group(1)) ** 2 - 2) if m else None

    @solver('함수의 개수 |Y|^|X|')
    def s_nfunc(q):
        m = re.search(r'집합\s*X\s*=\s*\\\{1, \\dots, (\d+)\\\}\s*에서\s*Y\s*=\s*\\\{1, \\dots, (\d+)\\\}\s*로의 함수의 개수', mathtext(q))
        return Int(int(m.group(2)) ** int(m.group(1))) if m else None

    @solver('지도 축척 실제 거리')
    def s_scale(q):
        m = re.search(r'축척이\s*1\s*:\s*(\d+)\s*인 지도에서 두 지점 사이의 거리가\s*(\d+(?:\.\d+)?)\s*cm\s*이다\. 실제 거리는 몇 km', mathtext(q))
        return num(m.group(2)) * int(m.group(1)) / 100000 if m else None

    @solver('로그방정식 log_b(x+c)=n')
    def s_logeq(q):
        m = re.search(r'방정식\s*\\log_\{(\d+)\}\(x\s*([+-])\s*(\d+)\)\s*=\s*(\d+)\s*의 해', mathtext(q))
        if not m: return None
        c = int(m.group(3)) * (1 if m.group(2) == '+' else -1)
        return Int(int(m.group(1)) ** int(m.group(4)) - c)

    @solver('이차함수·적분 기초(지수·로그)')
    def s_integ_e(q):
        t = mathtext(q)
        m = re.search(r'^\\int_(-?\d+)\^\{?(-?\d+|e)\}?\s*e\^x\s*dx\s*의 값', t.strip())
        if m:
            hi = sp.E if m.group(2) == 'e' else int(m.group(2)); return sp.E ** hi - sp.E ** int(m.group(1))
        m = re.search(r'\\int_(\d+)\^\{e\}\s*\\frac\{(\d+)\}\{x\}\\,dx\s*의 값', t)
        if m: return Int(int(m.group(2)))
        return None
