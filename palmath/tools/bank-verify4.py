"""bank-verify.py 추가 풀이기 3: 남은 중·고·초등 유형. install(globals()) 로 등록돼요."""
import re
import math
import itertools
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational
    G['LOC']['i'] = sp.I  # 허수단위 (보기의 i 를 같은 값으로 읽어요)

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t)

    def num(s): return sp.nsimplify(s, rational=True)

    def cm_of(s):
        """'3 m 20 cm', '4 m', '350 cm', '2 km 300 m' → cm"""
        s = re.sub(r'\\text\{([^}]*)\}', r'\1', s).replace('$', '')
        tot = 0; found = False
        for v, u in re.findall(r'(\d+(?:\.\d+)?)\s*(km|m|cm|mm)', s):
            tot += num(v) * {'km': 100000, 'm': 100, 'cm': 1, 'mm': R(1, 10)}[u]; found = True
        return tot if found else None

    @solver('길이 비교(더 짧은/긴)')
    def s_length_cmp(q):
        t = mt(q)
        m = re.search(r'더 (짧은|긴) 길이는 어느 것', t)
        if not m or not q.get('choices'): return None
        vals = [cm_of(c) for c in q['choices']]
        if any(v is None for v in vals): return None
        best = min(vals) if m.group(1) == '짧은' else max(vals)
        idx = [i for i, v in enumerate(vals) if v == best]
        return ('IDX', idx[0]) if len(idx) == 1 else None

    @solver('규칙: △=□×k')
    def s_rel(q):
        m = re.search(r'△\s*=\s*\\square\s*\\(times|div)\s*(\d+).*?□\s*=\s*(\d+)\s*일 때', mt(q))
        if m: return Int(int(m.group(3)) * int(m.group(2))) if m.group(1) == 'times' else R(int(m.group(3)), int(m.group(2)))
        m = re.search(r'△\s*=\s*\\square\s*\+\s*(\d+).*?□\s*=\s*(\d+)\s*일 때', mt(q))
        return Int(int(m.group(1)) + int(m.group(2))) if m else None

    def mat(s):
        rows = [r.strip() for r in s.split('\\\\') if r.strip()]
        return sp.Matrix([[num(c.strip()) for c in r.split('&')] for r in rows])

    def mat_str(M):
        return '\\begin{pmatrix}' + '\\\\'.join('&'.join(str(M[i, j]) for j in range(M.cols)) for i in range(M.rows)) + '\\end{pmatrix}'

    @solver('행렬 곱·전치')
    def s_matrix(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '')
        ms = re.findall(r'\\begin\{pmatrix\}(.*?)\\end\{pmatrix\}', t, flags=re.S)
        if re.search(r'일 때\s*AB\s*는\?', t) and len(ms) == 2:
            return mat_str(mat(ms[0]) * mat(ms[1]))
        m = re.search(r'전치행렬\s*A\^T\s*의\s*\((\d+),\s*(\d+)\)\s*성분', t)
        if m and len(ms) == 1:
            A = mat(ms[0]); i, j = int(m.group(1)), int(m.group(2)); return A.T[i - 1, j - 1]
        return None

    @solver('벡터 내적·각·성분')
    def s_vec2(q):
        t = mt(q)
        m = re.search(r'\\vec\{a\}\s*=\s*\((-?\d+),\s*(-?\d+)\),\s*\\vec\{b\}\s*=\s*\((-?\d+),\s*(-?\d+)\)\s*', t)
        if not m: return None
        a = sp.Matrix([int(m.group(1)), int(m.group(2))]); b = sp.Matrix([int(m.group(3)), int(m.group(4))])
        if re.search(r'내적\s*\\vec\{a\}\s*\\cdot\s*\\vec\{b\}', t): return a.dot(b)
        if '이루는 각' in t:
            c = a.dot(b) / (a.norm() * b.norm())
            return sp.simplify(sp.acos(c) * 180 / sp.pi)
        mm = re.search(r'(\d+)\\vec\{a\}\s*([+-])\s*(\d*)\\vec\{b\}\s*의 성분', t)
        if mm:
            k1 = int(mm.group(1)); k2 = int(mm.group(3) or 1) * (1 if mm.group(2) == '+' else -1)
            v = k1 * a + k2 * b; return f'({v[0]},{v[1]})'
        return None

    @solver('극한(수열·함수)')
    def s_limit(q):
        t = mt(q)
        m = re.match(r'\s*\\lim_\{(n|x) \\to (\\infty|-?\d+)\}\s*(.+?)\s*의 값은\?', t)
        if not m or '\\begin' in t: return None
        v = sp.Symbol(m.group(1)); pt = sp.oo if m.group(2) == '\\infty' else int(m.group(2))
        expr = P(m.group(3), **{m.group(1): v}) if m.group(1) != 'x' else P(m.group(3))
        r = sp.limit(expr, v, pt)
        return r if r.is_finite else None

    @solver('정적분(다항·지수)')
    def s_defint(q):
        t = mt(q)
        m = re.search(r'\\int_(-?\d+)\^\{?(-?\d+|e)\}?\s*(.+?)\s*(?:\\,)?\s*dx\s*의 값', t)
        if not m: return None
        hi = sp.E if m.group(2) == 'e' else int(m.group(2))
        body = m.group(3).replace('\\,', '').replace('e^', 'E**').replace('\\frac', '\\frac')
        try: f = P(re.sub(r'e\^\{?([^{}\s]+)\}?', r'exp(\1)', m.group(3).replace('\\,', '')))
        except Exception: return None
        r = sp.integrate(f, (x, int(m.group(1)), hi))
        return sp.simplify(r)

    @solver('f\'(a) (지수 곱)')
    def s_deriv_e(q):
        m = re.search(r'f\(x\)\s*=\s*(.+?)\s*일 때\s*f\'\((-?\d+)\)\s*의 값은', mt(q))
        if not m or 'e' not in m.group(1): return None
        f = P(re.sub(r'e\^\{?([^{}\s]+)\}?', r'exp(\1)', m.group(1).replace('\\,', '')))
        return sp.simplify(sp.diff(f, x).subs(x, int(m.group(2))))

    @solver('입체 겉넓이·원뿔 부피')
    def s_solids2(q):
        t = mt(q)
        m = re.search(r'한 모서리의 길이가\s*(\d+)cm\s*인 정육면체의 겉넓이', t)
        if m: return Int(6 * int(m.group(1)) ** 2)
        m = re.search(r'밑면의 반지름이\s*(\d+)cm,\s*높이가\s*(\d+)cm\s*인 원뿔의 부피', t)
        if m: return R(int(m.group(1)) ** 2 * int(m.group(2)), 3) * sp.pi
        return None

    @solver('타원 두 초점 사이 거리')
    def s_focal(q):
        m = re.search(r'타원\s*\\frac\{x\^2\}\{(\d+)\}\s*\+\s*\\frac\{y\^2\}\{(\d+)\}\s*=\s*1\s*의 두 초점 사이의 거리', mt(q))
        if not m: return None
        a, b = int(m.group(1)), int(m.group(2))
        return 2 * sp.sqrt(abs(a - b))

    @solver('생활 수학(환율·단리·할인·균등상환·경사하강)')
    def s_life(q):
        t = mt(q).replace('\\%', '%')
        m = re.search(r'환율이\s*1\s*달러\s*=\s*(\d+)\s*원일 때\s*(\d+)\s*달러는 몇 원', t)
        if m: return Int(int(m.group(1)) * int(m.group(2)))
        m = re.search(r'원금\s*(\d+)\s*만 원을 연이율\s*(\d+)%\s*단리로\s*(\d+)\s*년 예금할 때', t)
        if m and '원리합계' in t: return int(m.group(1)) * (1 + R(int(m.group(2)), 100) * int(m.group(3)))
        m = re.search(r'정가\s*(\d+)\s*원인 물건을\s*(\d+)%\s*할인하고 부가가치세\s*(\d+)%\s*를 더해', t)
        if m: return int(m.group(1)) * (1 - R(int(m.group(2)), 100)) * (1 + R(int(m.group(3)), 100))
        m = re.search(r'대출\s*(\d+)\s*만 원을\s*(\d+)\s*개월 원금균등상환으로.*월 이자율이\s*(\d+)%\s*일 때 첫 달에', t)
        if m: return R(int(m.group(1)), int(m.group(2))) + int(m.group(1)) * R(int(m.group(3)), 100)
        m = re.search(r'f\(x\)\s*=\s*x\^2\s*에 경사하강법.*x_0\s*=\s*(-?\d+),\s*학습률\s*\\eta\s*=\s*([\d.]+)\s*일 때\s*x_1', t)
        if m: x0 = int(m.group(1)); return x0 - num(m.group(2)) * 2 * x0
        m = re.search(r'요금제 A 는 기본요금\s*(\d+)\s*원에 분당\s*(\d+)\s*원, 요금제 B 는 기본요금 없이 분당\s*(\d+)\s*원', t)
        if m:
            a, b, c = (int(v) for v in m.groups())
            return R(a, c - b) if c != b else None
        return None

    @solver('사다리·피타고라스·닮음 변')
    def s_pyth(q):
        t = mt(q)
        m = re.search(r'길이가\s*(\d+)m\s*인 사다리를 벽에서\s*(\d+)m\s*떨어진 바닥에 세웠을 때', t)
        if m: return sp.sqrt(int(m.group(1)) ** 2 - int(m.group(2)) ** 2)
        m = re.search(r'△ABC\s*∽\s*△DEF\s*이고\s*\\overline\{AB\}\s*=\s*(\d+)cm,\s*\\overline\{DE\}\s*=\s*(\d+)cm\s*이다\.\s*\\overline\{BC\}\s*=\s*(\d+)cm\s*일 때\s*\\overline\{EF\}', t)
        if m: return R(int(m.group(2)) * int(m.group(3)), int(m.group(1)))
        return None

    @solver('선형계획 최댓값')
    def s_lp(q):
        t = mt(q)
        m = re.match(r'\s*((?:\s*(?:x\s*\+\s*y|x|y)\s*\\(?:ge|le)\s*-?\d+\s*,?)+)\s*일 때\s*(\d+)x\s*\+\s*(\d+)y\s*의 (최댓값|최솟값)', t)
        if not m: return None
        cons = []
        for part in re.split(r',\s*', m.group(1).strip().rstrip(',')):
            mm = re.fullmatch(r'\s*(x\s*\+\s*y|x|y)\s*\\(ge|le)\s*(-?\d+)\s*', part)
            if not mm: return None
            co = {'x': (1, 0), 'y': (0, 1), 'x+y': (1, 1)}[re.sub(r'\s', '', mm.group(1))]
            sgn = 1 if mm.group(2) == 'le' else -1  # a*x+b*y <= c 로 통일
            cons.append((sgn * co[0], sgn * co[1], sgn * int(mm.group(3))))
        pts = []
        for (a1, b1, c1), (a2, b2, c2) in itertools.combinations(cons, 2):
            d = a1 * b2 - a2 * b1
            if d == 0: continue
            X = R(c1 * b2 - c2 * b1, d); Y = R(a1 * c2 - a2 * c1, d)
            if all(a * X + b * Y <= c for a, b, c in cons): pts.append((X, Y))
        if not pts: return None
        f = [int(m.group(2)) * X + int(m.group(3)) * Y for X, Y in pts]
        return max(f) if m.group(4) == '최댓값' else min(f)

    @solver('경우의 수(대표·회장)')
    def s_pick2(q):
        t = mt(q)
        m = re.search(r'(\d+)\s*명 중 대표\s*(\d+)\s*명을 뽑는 방법의 수', t)
        if m: return sp.binomial(int(m.group(1)), int(m.group(2)))
        m = re.search(r'(\d+)\s*명 중 회장\s*1\s*명,\s*부회장\s*1\s*명을 뽑는 방법의 수', t)
        if m: n = int(m.group(1)); return Int(n * (n - 1))
        m = re.search(r'집합\s*X\s*=\s*\\\{1, 2, \\dots, (\d+)\\\}\s*에서\s*X\s*로의 일대일대응의 개수', t)
        if m: return sp.factorial(int(m.group(1)))
        return None

    @solver('직사각형 둘레·넓이 이차방정식')
    def s_rect_quad(q):
        m = re.search(r'가로가 세로보다\s*(\d+)cm\s*더 긴 직사각형의 넓이가\s*(\d+)cm\^2\s*일 때 세로의 길이', mt(q))
        if not m: return None
        w = sp.Symbol('w', positive=True)
        s = sp.solve(sp.Eq(w * (w + int(m.group(1))), int(m.group(2))), w)
        return s[0] if len(s) == 1 else None

    @solver('복소수 거듭제곱 i^n')
    def s_ipow(q):
        m = re.search(r'^i\^\{?(\d+)\}?\s*의 값은', mt(q).strip())
        return sp.I ** int(m.group(1)) if m else None

    @solver('사인·코사인법칙')
    def s_laws(q):
        t = mt(q)
        m = re.search(r'삼각형 ABC 에서\s*b\s*=\s*(\d+),\s*c\s*=\s*(\d+),\s*A\s*=\s*(\d+)\^\\circ\s*일 때\s*a\s*의 값', t)
        if m:
            b, c, A = int(m.group(1)), int(m.group(2)), int(m.group(3))
            return sp.sqrt(sp.simplify(b * b + c * c - 2 * b * c * sp.cos(sp.rad(A))))
        m = re.search(r'외접원의 반지름이\s*(\d+)\s*이고\s*A\s*=\s*(\d+)\^\\circ\s*일 때\s*a\s*의 값', t)
        if m: return sp.simplify(2 * int(m.group(1)) * sp.sin(sp.rad(int(m.group(2)))))
        return None

    @solver('이항분포 분산')
    def s_binom_var(q):
        m = re.search(r'B\\left\((\d+),\s*\\frac\{(\d+)\}\{(\d+)\}\\right\)\s*을 따를 때\s*V\(X\)', mt(q).replace('\\left', '\\left'))
        if not m: return None
        n = int(m.group(1)); p = R(int(m.group(2)), int(m.group(3)))
        return n * p * (1 - p)

    @solver('문자식 대입')
    def s_subst(q):
        m = re.search(r'A\s*=\s*(.+?),\s*x\s*=\s*(-?\d+)\s*일 때\s*(.+?)\s*의 값은', mt(q))
        if not m: return None
        A = sp.Symbol('A')
        return P(m.group(3), A=P(m.group(1)).subs(x, int(m.group(2))))

    @solver('기약분수')
    def s_reduce(q):
        m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}\s*를 기약분수로', mt(q))
        return R(int(m.group(1)), int(m.group(2))) if m else None

    @solver('체급 범위(이상 미만)')
    def s_range_choice(q):
        m = re.search(r'(\d+)\s*kg\s*이상\s*(\d+)\s*kg\s*미만인 체급에 속하는 수', mt(q))
        if not m or not q.get('choices'): return None
        lo, hi = int(m.group(1)), int(m.group(2)); idx = []
        for i, c in enumerate(q['choices']):
            v = re.search(r'-?\d+(?:\.\d+)?', c.replace('{,}', ''))
            if not v: return None
            if lo <= num(v.group(0)) < hi: idx.append(i)
        return ('IDX', idx[0]) if len(idx) == 1 else None

    @solver('농도(소금 g / 소금물 g)')
    def s_conc(q):
        m = re.search(r'소금\s*(\d+)g\s*을 녹인 소금물\s*(\d+)g\s*의 진하기', mt(q))
        return R(100 * int(m.group(1)), int(m.group(2))) if m else None

    @solver('색칠한 부분 넓이(원 안의 원)')
    def s_ring(q):
        m = re.search(r'반지름이\s*(\d+)cm\s*인 원 안에 반지름이\s*(\d+)cm\s*인 원을 같은 중심으로.*원주율\s*(\d+(?:\.\d+)?)', mt(q))
        return num(m.group(3)) * (int(m.group(1)) ** 2 - int(m.group(2)) ** 2) if m else None

    @solver('맞꼭지각·원주각')
    def s_angles(q):
        m = re.search(r'\\angle a\s*=\s*(\d+)\^\\circ\s*의 맞꼭지각', mt(q))
        if m: return Int(int(m.group(1)))
        m = re.search(r'중심각의 크기가\s*(\d+)\^\\circ\s*일 때 원주각', mt(q))
        if m: return R(int(m.group(1)), 2)
        return None

    @solver('부채꼴 넓이(중심각)')
    def s_sector2(q):
        m = re.search(r'반지름이\s*(\d+)cm,\s*중심각이\s*(\d+)\^\\circ\s*인 부채꼴의 넓이', mt(q))
        return R(int(m.group(1)) ** 2 * int(m.group(2)), 360) * sp.pi if m else None

    @solver('순환소수·유한소수 판정')
    def s_recurring(q):
        t = mt(q)
        m = re.search(r'분수\s*\\frac\{(\d+)\}\{(\d+)\}\s*를 소수로 나타내면 유한소수인가요', t)
        if m:
            d = R(int(m.group(1)), int(m.group(2))).q
            for p_ in (2, 5):
                while d % p_ == 0: d //= p_
            return '유한소수' if d == 1 else '순환소수'
        m = re.search(r'순환소수\s*0\.\\dot\{(\d)\}\s*를 기약분수', t)
        if m: return R(int(m.group(1)), 9)
        return None

    @solver('실근 조건 최대 정수 k')
    def s_disc(q):
        m = re.search(r'이차방정식\s*x\^2\s*\+\s*(-?\d+)x\s*\+\s*k\s*=\s*0\s*이 실근을 가지도록 하는 정수\s*k\s*의 최댓값', mt(q))
        if not m: return None
        b = int(m.group(1)); return Int(math.floor(R(b * b, 4)))

    @solver('지수함수가 지나는 점')
    def s_expfn_pt(q):
        m = re.search(r'y\s*=\s*a\^x\s*의 그래프가 점\s*\((\d+),\s*(\d+)\)\s*을 지날 때 상수\s*a', mt(q))
        if not m: return None
        e, v = int(m.group(1)), int(m.group(2))
        s = [r_ for r_ in sp.solve(sp.Symbol('a', positive=True) ** e - v, sp.Symbol('a', positive=True))]
        return s[0] if len(s) == 1 else None

    @solver('평균 → 합')
    def s_mean_sum(q):
        m = re.search(r'(\d+)\s*명의 학생의 수학 점수의 평균이\s*(\d+)\s*점이에요\. 점수의 합', mt(q))
        return Int(int(m.group(1)) * int(m.group(2))) if m else None

    @solver('소수 뺄셈 문장제·□÷')
    def s_dec_word(q):
        t = mt(q)
        m = re.search(r'(\d+(?:\.\d+)?)\s*m 에서\s*(\d+(?:\.\d+)?)\s*m 를 잘라 썼어요', t)
        if m: return num(m.group(1)) - num(m.group(2))
        m = re.match(r'\s*(?:□|\\square)\s*\\div\s*(\d+)\s*=\s*(\d+)\s*일 때', t)
        if m: return Int(int(m.group(1)) * int(m.group(2)))
        return None

    @solver('삼각형 각에 따른 분류')
    def s_tri_angle(q):
        m = re.search(r'세 각이\s*(\d+)\^\\circ,\s*(\d+)\^\\circ,\s*(\d+)\^\\circ\s*인 삼각형은', mt(q))
        if not m: return None
        a = [int(v) for v in m.groups()]
        if sum(a) != 180: return None
        return '직각삼각형' if 90 in a else ('둔각삼각형' if max(a) > 90 else '예각삼각형')

    @solver('계급의 크기·상대도수')
    def s_relfreq(q):
        m = re.search(r'도수의 총합이\s*(\d+)\s*이고 어떤 계급의 도수가\s*(\d+)\s*일 때 그 계급의 상대도수', mt(q))
        return R(int(m.group(2)), int(m.group(1))) if m else None
