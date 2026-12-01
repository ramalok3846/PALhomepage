"""bank-verify.py 추가 풀이기 9: 고등 대수·미적분·확률통계 남은 유형. install(globals()) 로 등록돼요."""
import re
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t)

    def rts(expr):
        return sp.roots(sp.Poly(expr, x), multiple=True)

    @solver('이차부등식 정수해 개수 · 근의 제곱합 · 삼차 근의 합 · 복소수 곱')
    def s_alg(q):
        t = mt(q)
        m = re.search(r'^이차부등식\s*(.+?)\s*([<>]|\\le|\\ge)\s*0\s*을 만족하는 정수\s*x\s*의 개수는', t.strip())
        if m:
            f = sp.lambdify(x, P(m.group(1)), 'math'); op = m.group(2)  # 정수 계수 다항식: 파이썬 정수로 정확히 계산
            cnt = 0
            for v in range(-300, 301):
                a = f(v); cnt += 1 if {'<': a < 0, '>': a > 0, '\\le': a <= 0, '\\ge': a >= 0}[op] else 0
            return None if cnt >= 590 else Int(cnt)
        m = re.search(r'^이차방정식\s*(.+?)\s*=\s*0\s*의 두 근을\s*\\alpha,\s*\\beta\s*라 할 때\s*\\alpha\^2\s*\+\s*\\beta\^2\s*의 값', t.strip())
        if m: return sum(r_ ** 2 for r_ in rts(P(m.group(1))))
        m = re.search(r'^삼차방정식\s*(.+?)\s*=\s*0\s*의 모든 근의 합', t.strip())
        if m:
            pl = sp.Poly(P(m.group(1)), x)
            return -pl.all_coeffs()[1] / pl.all_coeffs()[0] if pl.degree() == 3 else None
        m = re.search(r'^\((.+?)\)\((.+?)\)\s*를\s*x\s*\+\s*yi\s*꼴로', t.strip())
        if m:
            I = sp.I; loc = {'i': I}
            a = P(m.group(1)).subs(G['LOC'].get('i', I), I); b = P(m.group(2)).subs(G['LOC'].get('i', I), I)
            return sp.expand(a * b)
        m = re.search(r'^E\(X\)\s*=\s*(-?\d+)\s*일 때\s*E\((-?\d*)X\s*([+-])\s*(\d+)\)\s*의 값', t.strip())
        if m:
            a = -1 if m.group(2) == '-' else int(m.group(2) or 1); b = int(m.group(4)) * (1 if m.group(3) == '+' else -1); return a * int(m.group(1)) + b
        m = re.search(r'^함수\s*f\(x\)\s*=\s*(.+?)\s*에서\s*x\s*의 값이\s*(-?\d+)\s*에서\s*(-?\d+)\s*까지 변할 때의 평균변화율', t.strip())
        if m:
            f = P(m.group(1)); a, b = int(m.group(2)), int(m.group(3)); return (f.subs(x, b) - f.subs(x, a)) / (b - a) if a != b else None
        return None

    @solver('삼각함수 값·최대최소·정적분·접선')
    def s_trig_calc(q):
        t = mt(q)
        m = re.search(r'^\\theta\s*가 제(\d)사분면의 각이고\s*\\(sin|cos)\\theta\s*=\s*(-?)\\frac\{(\d+)\}\{(\d+)\}\s*일 때\s*\\(sin|cos|tan)\\theta\s*의 값', t.strip())
        if m:
            quad = int(m.group(1)); known = R(int(m.group(4)), int(m.group(5))) * (-1 if m.group(3) else 1)
            other = sp.sqrt(1 - known ** 2)
            sg = {1: (1, 1), 2: (1, -1), 3: (-1, -1), 4: (-1, 1)}[quad]  # (sin 부호, cos 부호)
            sn, cs = (known, sg[1] * other) if m.group(2) == 'sin' else (sg[0] * other, known)
            if (sn > 0) != (sg[0] > 0) or (cs > 0) != (sg[1] > 0): return None  # 주어진 값이 사분면과 맞지 않으면 읽지 않아요
            return {'sin': sn, 'cos': cs, 'tan': sn / cs}[m.group(6)]
        m = re.search(r'^함수\s*y\s*=\s*(-?\d*)\\(sin|cos)\s*x\s*([+-]\s*\d+)?\s*의 최댓값과 최솟값의 합', t.strip())
        if m:
            b = int(m.group(3).replace(' ', '')) if m.group(3) else 0; return Int(2 * b)
        m = re.search(r'^\\int_(0|\{?0\}?)\^\{?(\\frac\{\\pi\}\{(\d+)\}|\d*\\pi)\}?\s*\\(sin|cos)\s*x\\,dx\s*의 값', t.strip())
        if m:
            hi = P(m.group(2)); f = sp.sin(x) if m.group(4) == 'sin' else sp.cos(x); return sp.simplify(sp.integrate(f, (x, 0, hi)))
        m = re.search(r'^곡선\s*y\s*=\s*(.+?)\s*위의 점\s*\((-?\d+),\s*(-?\d+)\)\s*에서의 접선의 방정식', t.strip())
        if m:
            f = P(m.group(1)); a = int(m.group(2))
            if f.subs(x, a) != int(m.group(3)): return None
            return ('EXPR', sp.diff(f, x).subs(x, a) * (x - a) + f.subs(x, a))
        return None

    @solver('이차곡선 길이·미분(일반)·정적분(일반)')
    def s_conic_gen(q):
        t = mt(q).strip()
        m = re.search(r'^타원\s*\\frac\{x\^2\}\{(\d+)\}\s*\+\s*\\frac\{y\^2\}\{(\d+)\}\s*=\s*1\s*의 (장축|단축)의 길이', t)
        if m:
            a2, b2 = int(m.group(1)), int(m.group(2)); return 2 * sp.sqrt(max(a2, b2) if m.group(3) == '장축' else min(a2, b2))
        m = re.search(r'^쌍곡선\s*\\frac\{x\^2\}\{(\d+)\}\s*-\s*\\frac\{y\^2\}\{(\d+)\}\s*=\s*1\s*의 두 꼭짓점 사이의 거리', t)
        if m: return 2 * sp.sqrt(int(m.group(1)))
        m = re.search(r'^포물선\s*y\^2\s*=\s*(\d+)x\s*의 초점과 준선 사이의 거리', t)
        if m: return R(int(m.group(1)), 2)  # y²=4px → 초점과 준선 사이 거리 2p = (4p)/2
        m = re.search(r'^함수\s*f\(x\)\s*=\s*(.+?)\s*일 때\s*f\'\((.+?)\)\s*의 값은', t)
        if m and re.search(r'\\(ln|sin|cos)|e\^|^\(', m.group(1)):
            f = P(m.group(1)); return sp.simplify(sp.diff(f, x).subs(x, P(m.group(2))))
        m = re.search(r'^\\int_(\d+)\^(\d+)\s*\((.+?)\)\\,dx\s*의 값', t)
        if m: return sp.integrate(P(m.group(3)), (x, int(m.group(1)), int(m.group(2))))
        m = re.search(r'^\\int_0\^\{\\frac\{\\pi\}\{2\}\}\s*\((.+?)\)\\,dx\s*의 값', t)
        if m: return sp.integrate(P(m.group(1)), (x, 0, sp.pi / 2))
        return None

    @solver('다항식 부정적분')
    def s_poly_int(q):
        m = re.search(r'^\\int\s*\((.+?)\)\\,dx\s*를 구하세요', mt(q).strip()) or re.search(r'^\\int\s*\((.+?)\)\s*dx\s*를 구하세요', mt(q).strip())
        if not m: return None
        C = sp.Symbol('C'); return ('EXPR', sp.integrate(P(m.group(1)), x) + C)

    @solver('로그·지수함수의 정의역·점근선')
    def s_domain(q):
        t = mt(q)
        m = re.search(r'^함수\s*y\s*=\s*\\log_\{(\d+)\}\(x\s*([+-])\s*(\d+)\)\s*의 정의역', t.strip())
        if m:
            c = int(m.group(3)) * (1 if m.group(2) == '+' else -1); return f'x>{-c}'
        m = re.search(r'^함수\s*y\s*=\s*(\d+)\^x\s*([+-])\s*(\d+)\s*의 그래프의 점근선의 방정식', t.strip())
        if m: return f'y={int(m.group(3)) * (1 if m.group(2) == "+" else -1)}'
        return None

    @solver('선형계획(계수 생략 허용)')
    def s_lp2(q):
        import itertools
        m = re.match(r'\s*((?:\s*(?:x\s*\+\s*y|x|y)\s*\\(?:ge|le)\s*-?\d+\s*,?)+)\s*일 때\s*(\d*)x\s*\+\s*(\d*)y\s*의 (최댓값|최솟값)', mt(q))
        if not m: return None
        cons = []
        for part in re.split(r',\s*', m.group(1).strip().rstrip(',')):
            mm = re.fullmatch(r'\s*(x\s*\+\s*y|x|y)\s*\\(ge|le)\s*(-?\d+)\s*', part)
            if not mm: return None
            co = {'x': (1, 0), 'y': (0, 1), 'x+y': (1, 1)}[re.sub(r'\s', '', mm.group(1))]; sg = 1 if mm.group(2) == 'le' else -1
            cons.append((sg * co[0], sg * co[1], sg * int(mm.group(3))))
        pts = []
        for (a1, b1, c1), (a2, b2, c2) in itertools.combinations(cons, 2):
            d = a1 * b2 - a2 * b1
            if d == 0: continue
            X = R(c1 * b2 - c2 * b1, d); Y = R(a1 * c2 - a2 * c1, d)
            if all(a * X + b * Y <= c for a, b, c in cons): pts.append((X, Y))
        if not pts: return None
        A = int(m.group(2) or 1); B = int(m.group(3) or 1); fv = [A * X + B * Y for X, Y in pts]
        return max(fv) if m.group(4) == '최댓값' else min(fv)

    @solver('회전체 이름(판정표)')
    def s_rot(q):
        t = mt(q)
        m = re.search(r'^(직각삼각형을 한 직각변을 축으로|반원을 지름을 축으로|직사각형을 한 변을 축으로|직각삼각형을 빗변을 축으로)\s*돌려 만든 입체도형', t.strip())
        if not m: return None
        return {'직각삼각형을 한 직각변을 축으로': '원뿔', '반원을 지름을 축으로': '구', '직사각형을 한 변을 축으로': '원기둥'}.get(m.group(1))
