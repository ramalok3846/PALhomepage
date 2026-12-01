"""bank-verify.py 추가 풀이기 12: 마지막 남은 유형(그림 읽기 보강·충분/필요조건·확률 표현·삼각함수 값 등). install(globals()) 로 등록돼요."""
import re
import math
import xml.etree.ElementTree as ET
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t).strip()

    def f(v):
        try: return float(v)
        except Exception: return None

    def els(q):
        fg = q.get('figure')
        if not fg: return None
        try: root = ET.fromstring(fg)
        except Exception: return None
        out = []

        def walk(e):
            t = e.tag.split('}')[-1]
            if t == 'defs': return
            out.append((t, e.attrib, (e.text or '').strip()))
            for c in e: walk(c)
        walk(root)
        return out

    def fit(pairs):
        if len(pairs) < 2: return None
        (p0, v0), (p1, v1) = pairs[0], pairs[-1]
        if p1 == p0: return None
        sc = (v1 - v0) / (p1 - p0)
        return (lambda p: v0 + (p - p0) * sc) if all(abs(v0 + (p - p0) * sc - v) < 0.02 for p, v in pairs) else None

    # ---------- 그림: 자 / 띠그래프 / 상자그림 (눈금 읽기 보강) ----------
    @solver('[지원 확대] 눈금자 막대 길이 (소수 눈금)')
    def s_ruler2(q):
        if '막대의 길이는 몇 cm' not in mt(q): return None
        E = els(q)
        if not E: return None
        ticks = []; last = None
        for tg, a, tx in E:
            if tg == 'line' and f(a.get('x1')) == f(a.get('x2')) and f(a.get('y2')) - f(a.get('y1')) == 13: last = f(a['x1'])
            elif tg == 'text' and last is not None and re.fullmatch(r'\d+', tx or ''): ticks.append((last, float(tx))); last = None
        fx = fit(ticks)
        bars = [a for tg, a, tx in E if tg == 'rect' and a.get('fill') == '#58C9A3']
        if not fx or len(bars) != 1: return None
        v = fx(f(bars[0]['x']) + f(bars[0]['width'])) - fx(f(bars[0]['x']))
        return sp.nsimplify(round(v * 2) / 2, rational=True) if abs(v * 2 - round(v * 2)) < 0.06 else None

    @solver('[지원 확대] 띠그래프 비율로 인원 계산')
    def s_band(q):
        t = mt(q)
        m = re.search(r"^전체\s*(\d+)\s*명을 조사한 결과를 띠그래프로 나타냈어요\. '(.)'를 고른 학생은 몇 명", t)
        if not m: return None
        E = els(q)
        if not E: return None
        bars = []; names = []; pending = 0
        for tg, a, tx in E:
            if tg == 'rect' and f(a.get('height')) == 34: bars.append(f(a['width'])); pending += 1
            elif tg == 'text' and pending and re.fullmatch(r'[가-힣]', tx or ''): names.append(tx); pending -= 1
        if len(names) != len(bars) or m.group(2) not in names: return None
        v = int(m.group(1)) * bars[names.index(m.group(2))] / sum(bars)
        return Int(round(v)) if abs(v - round(v)) < 0.35 else None

    @solver('[지원 확대] 상자그림 사분범위 (눈금 보정)')
    def s_box2(q):
        if '상자그림에서 사분범위' not in mt(q): return None
        E = els(q)
        if not E: return None
        ticks = []; last = None
        for tg, a, tx in E:
            if tg == 'line' and f(a.get('x1')) == f(a.get('x2')) and f(a.get('y1')) == 78: last = f(a['x1'])
            elif tg == 'text' and last is not None and re.fullmatch(r'-?\d+(\.\d+)?', tx or ''): ticks.append((last, float(tx))); last = None
        # 눈금 간격이 일정하지 않을 수 있어(10,14,17,21 …) 구간별 선형 보간으로 읽어요
        if len(ticks) < 3: return None

        def val(px):
            for (p0, v0), (p1, v1) in zip(ticks, ticks[1:]):
                if p0 - 0.01 <= px <= p1 + 0.01: return v0 + (px - p0) * (v1 - v0) / (p1 - p0)
            return None
        rects = [a for tg, a, tx in E if tg == 'rect']
        if len(rects) != 1: return None
        q1, q3 = val(f(rects[0]['x'])), val(f(rects[0]['x']) + f(rects[0]['width']))
        if q1 is None or q3 is None: return None
        d = q3 - q1
        return Int(round(d)) if abs(d - round(d)) < 0.6 else None

    # ---------- 판정표 ----------
    def pred(s):
        s = s.strip().replace('$', '')
        s2 = s.replace('^2', '**2').replace('\\ge', '>=').replace('\\le', '<=')
        s2 = re.sub(r'(?<![<>=!])=(?!=)', '==', s2)
        if not re.fullmatch(r'[x0-9\s*+\-<>=!.()]+', s2): return None
        return lambda v: bool(eval(s2, {'__builtins__': {}}, {'x': v}))

    @solver('[지원 확대] 충분조건·필요조건 판정')
    def s_cond(q):
        m = re.search(r'^p:\s*(.+?),\s*q:\s*(.+?)\s*일 때\s*p\s*는\s*q\s*이기 위한 어떤 조건', mt(q))
        if not m: return None
        pa, pb = pred(m.group(1)), pred(m.group(2))
        if not pa or not pb: return None
        S = [i / 4 for i in range(-40, 41)]
        pq = all((not pa(v)) or pb(v) for v in S); qp = all((not pb(v)) or pa(v) for v in S)
        return '필요충분조건' if pq and qp else '충분조건' if pq else '필요조건' if qp else '아무 조건도 아니다'

    @solver('[지원 확대] 가능성을 말로 나타내기')
    def s_chance(q):
        t = mt(q)
        if '가능성을 말로 나타내면' not in t: return None
        if re.search(r'(해가 서쪽으로 질|흰 공만 들어 있는 주머니에서 흰 공을 꺼낼|내일 해가 뜰|1부터 6까지의 눈이 있는 주사위를 던져 6 이하)', t): return '확실하다'
        if re.search(r'(동전을 던졌을 때 (숫자|그림) 면이 나올|주사위를 던졌을 때 (짝수|홀수)가 나올)', t): return '반반이다'
        if re.search(r'(흰 공만 들어 있는 주머니에서 검은 공을 꺼낼|주사위를 (?:한 번 )?던졌을 때 7이 나올)', t): return '불가능하다'
        return None

    @solver('[지원 확대] 올림·버림·반올림 자리')
    def s_round3(q):
        m = re.search(r'^(\d+)\s*를\s*(일|십|백|천)의 자리까지 나타내려고 합니다\.\s*(올림|버림|반올림)하면', mt(q))
        if not m: return None
        n = int(m.group(1)); u = 10 ** {'일': 0, '십': 1, '백': 2, '천': 3}[m.group(2)]
        return Int(((n + u - 1) // u) * u if m.group(3) == '올림' else (n // u) * u if m.group(3) == '버림' else ((n + u // 2) // u) * u)

    @solver('[지원 확대] 순환소수 n번째 자리 · 삼각함수 값 · 원의 반지름 · 합성함수 · 몫')
    def s_misc13(q):
        t = mt(q)
        m = re.search(r'^0\.\\dot\{(\d)\}(\d*)\\dot\{(\d)\}\s*의 소수점 아래\s*(\d+)\s*번째 자리의 숫자', t)
        if m:
            digs = m.group(1) + m.group(2) + m.group(3); return Int(int(digs[(int(m.group(4)) - 1) % len(digs)]))
        m = re.search(r'^\\(sin|cos|tan)\\frac\{\\pi\}\{(\d)\}\s*의 값', t)
        if m: return sp.simplify({'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan}[m.group(1)](sp.pi / int(m.group(2))))
        m = re.search(r'^원\s*(.+?)\s*=\s*0\s*의 반지름의 길이', t)
        if m:
            y_ = G['y']; e_ = sp.expand(P(m.group(1))); cx = -e_.coeff(x, 1) / 2; cy = -e_.coeff(y_, 1) / 2
            r2 = cx ** 2 + cy ** 2 - e_.subs({x: 0, y_: 0}); return sp.sqrt(r2) if r2 > 0 else None
        m = re.search(r'^f\(x\)\s*=\s*(.+?),\s*g\(x\)\s*=\s*(.+?)\s*일 때\s*\(f \\circ g\)\((-?\d+)\)\s*의 값', t)
        if m: return P(m.group(1)).subs(x, P(m.group(2)).subs(x, int(m.group(3))))
        m = re.search(r'^(.+?)\s*을\s*x\s*([+-])\s*(\d+)\s*로 나눌 때의 몫', t)
        if m:
            a = int(m.group(3)) * (1 if m.group(2) == '-' else -1); qq, rr = sp.div(sp.Poly(P(m.group(1)), x), sp.Poly(x - a, x)); return ('EXPR', qq.as_expr())
        m = re.search(r'^점\s*\((-?\d+),\s*(-?\d+)\)\s*를 직선\s*y\s*=\s*x\s*에 대하여 대칭이동한 점의 좌표', t)
        if m: return f'({int(m.group(2))},{int(m.group(1))})'
        m = re.search(r'^\\tan A 의 값', t)
        m = re.search(r'\\angle C\s*=\s*90\^\\circ,\s*\\overline\{BC\}\s*=\s*(\d+),\s*\\overline\{AC\}\s*=\s*(\d+),\s*\\overline\{AB\}\s*=\s*(\d+)\s*일 때\s*\\tan A', t)
        if m and int(m.group(1)) ** 2 + int(m.group(2)) ** 2 == int(m.group(3)) ** 2: return R(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^\((.+?)\)\^2\s*을 전개했을 때\s*x\s*의 계수', t)
        if m: return sp.Poly(sp.expand(P(m.group(1)) ** 2), x).coeff_monomial(x)
        return None

    @solver('[지원 확대] 무리수 모두 고르기')
    def s_irrational(q):
        if '다음 중 무리수를 모두 고르세요' not in mt(q) or not q.get('choices'): return None
        out = []
        for i, c in enumerate(q['choices']):
            m = re.search(r'\$([^$]+)\$', c); tx = m.group(1) if m else c
            try: v = P(tx)
            except Exception: return None
            if getattr(v, 'free_symbols', None): return None
            v = sp.nsimplify(v) if v.is_Float else v
            if v.is_rational is None: return None
            if v.is_rational is False: out.append(i)
        return ('SET', tuple(out))

    # ---------- 그래프에서 좌극한·우극한 읽기 ----------
    def plane_axes(E):
        xs, ys = [], []; last = None
        for tg, a, tx in E:
            if tg == 'line' and a.get('stroke') == '#E7E1FF':
                last = ('x', f(a['x1'])) if f(a.get('x1')) == f(a.get('x2')) else ('y', f(a['y1'])) if f(a.get('y1')) == f(a.get('y2')) else None
            elif tg == 'text' and last and re.fullmatch(r'-?\d+', tx or ''):
                (xs if last[0] == 'x' else ys).append((last[1], float(tx))); last = None
            elif tg == 'text': last = None
        return xs, ys

    @solver('[지원 확대] 그래프에서 좌극한+우극한 읽기(SVG)')
    def s_limit_graph(q):
        m = re.search(r'^그림은 함수\s*y\s*=\s*f\(x\)\s*의 그래프이다\.\s*\\lim_\{x \\to (-?\d+)\^-\}\s*f\(x\)\s*\+\s*\\lim_\{x \\to \1\^\+\}\s*f\(x\)\s*의 값', mt(q))
        if not m: return None
        c0 = int(m.group(1)); E = els(q)
        if not E: return None
        xs, ys = plane_axes(E)
        fx, fy = fit(xs), fit(ys)
        if not fx or not fy or len(xs) < 2: return None
        (p0, v0), (p1, v1) = xs[0], xs[-1]; pxc = p0 + (c0 - v0) * (p1 - p0) / (v1 - v0)
        segs = [a for tg, a, tx in E if tg == 'line' and a.get('stroke') == '#5B3FD9']
        left = right = None
        for a in segs:
            pts = [(f(a['x1']), f(a['y1'])), (f(a['x2']), f(a['y2']))]
            if all(p_[0] <= pxc + 0.5 for p_ in pts):
                e = [p_ for p_ in pts if abs(p_[0] - pxc) < 0.6]; left = e[0][1] if e else left
            elif all(p_[0] >= pxc - 0.5 for p_ in pts):
                e = [p_ for p_ in pts if abs(p_[0] - pxc) < 0.6]; right = e[0][1] if e else right
        if left is None or right is None: return None
        v = fy(left) + fy(right)
        return Int(round(v)) if abs(v - round(v)) < 0.15 else None

    @solver('[지원 확대] 일차부등식 해 · 일차함수 x절편/평행이동 · 삼각함수 값 · 행렬 덧셈')
    def s_misc14(q):
        t = mt(q)
        m = re.search(r'^일차부등식\s*(.+?)\s*(>|<|\\ge|\\le)\s*(-?\d+)\s*의 해는', t)
        if m:
            pl = sp.Poly(P(m.group(1)), x); a, b = pl.coeff_monomial(x), pl.coeff_monomial(1)
            if a == 0: return None
            bound = R(int(m.group(3)) - b, a); op = m.group(2)
            if a < 0: op = {'>': '<', '<': '>', '\\ge': '\\le', '\\le': '\\ge'}[op]
            return f'x{op}{bound}'
        m = re.search(r'^일차함수\s*y\s*=\s*(.+?)\s*의\s*x\s*절편', t)
        if m:
            sol = sp.solve(P(m.group(1)), x); return sol[0] if len(sol) == 1 else None
        m = re.search(r'^일차함수\s*y\s*=\s*(.+?)\s*의 그래프를\s*y\s*축의 방향으로\s*(-?\d+)\s*만큼 평행이동한 그래프의 식', t)
        if m: return ('EXPR', P(m.group(1)) + int(m.group(2)))
        m = re.search(r'^\\(sin|cos|tan)\s*(.+?)\s*의 값은', t)
        if m and re.search(r'\\pi', m.group(2)): return sp.simplify({'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan}[m.group(1)](P(m.group(2))))
        m = re.search(r'일 때\s*A \+ B\s*는\?', mt(q))
        if m:
            full = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '')
            ms = re.findall(r'\\begin\{pmatrix\}(.*?)\\end\{pmatrix\}', full, flags=re.S)
            if len(ms) == 2:
                def mat(sx): return sp.Matrix([[sp.nsimplify(c.strip()) for c in r.split('&')] for r in sx.split('\\\\') if r.strip()])
                S_ = mat(ms[0]) + mat(ms[1]); return '\\begin{pmatrix}' + '\\\\'.join('&'.join(str(S_[i, j]) for j in range(S_.cols)) for i in range(S_.rows)) + '\\end{pmatrix}'
        return None
