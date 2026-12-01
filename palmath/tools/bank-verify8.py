"""bank-verify.py 추가 풀이기 7: 그림(SVG 좌표)에서 값을 읽는 풀이기 + 참/거짓 판정표 + 남은 공식. install(globals()) 로 등록돼요."""
import re
import math
import xml.etree.ElementTree as ET
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t)

    def full(q):
        return re.sub(r'\\text\{([^}]*)\}', r'\1', q['stem'].replace('$', '').replace('{,}', '').replace('<br>', ' '))

    def num(s): return sp.nsimplify(s, rational=True)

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

    def tidy(v):
        r = round(v, 2)
        return Int(round(r)) if abs(r - round(r)) < 0.06 else sp.nsimplify(round(v * 10) / 10, rational=True)

    def is_num(s): return bool(re.fullmatch(r'-?\d+(\.\d+)?', s or ''))

    # ---------- 좌표 보정 ----------
    def fit(pairs):
        """(픽셀, 값) 목록 → 픽셀→값 함수 (선형이 아니면 None)"""
        if len(pairs) < 2: return None
        (p0, v0), (p1, v1) = pairs[0], pairs[-1]
        if p1 == p0: return None
        sc = (v1 - v0) / (p1 - p0)
        if any(abs(v0 + (p - p0) * sc - v) > 0.02 for p, v in pairs): return None
        return lambda p: v0 + (p - p0) * sc

    def plane(E):
        """좌표평면: 눈금선(#E7E1FF) 뒤에 붙은 숫자 글자로 x(세로선)·y(가로선) 보정"""
        xs, ys = [], []; last = None
        for t, a, tx in E:
            if t == 'line' and a.get('stroke') == '#E7E1FF':
                if f(a.get('x1')) == f(a.get('x2')): last = ('x', f(a['x1']))
                elif f(a.get('y1')) == f(a.get('y2')): last = ('y', f(a['y1']))
                else: last = None
            elif t == 'text' and last and is_num(tx):
                (xs if last[0] == 'x' else ys).append((last[1], float(tx))); last = None
            elif t == 'text': last = None
        fx, fy = fit(xs), fit(ys)
        return (fx, fy) if fx and fy else None

    def curve(E):
        paths = [a for t, a, tx in E if t == 'path' and a.get('stroke') == '#7C5CFC' and a.get('d', '').count('L') > 10]
        if len(paths) != 1: return None
        return [tuple(float(v) for v in p.split(',')) for p in re.findall(r'[-\d.]+,[-\d.]+', paths[0]['d'])]

    @solver('그래프에서 기울기·꼭짓점 읽기(SVG)')
    def s_graph(q):
        t = mt(q)
        kind = ('slope' if re.search(r'일차함수의 기울기는\?', t) or re.search(r'정비례 관계\s*y\s*=\s*ax\s*의 그래프예요\. 상수\s*a', t) else
                'vertex' if '포물선의 꼭짓점의 좌표' in t else None)
        if not kind: return None
        E = els(q)
        if not E: return None
        pl = plane(E); cv = curve(E)
        if not pl or not cv: return None
        fx, fy = pl
        inside = [(px, py) for px, py in cv if 24 <= py <= 276 and 24 <= px <= 280]  # 화면 안의 점
        if kind == 'slope':
            if len(inside) < 4: return None
            (x0, y0), (x1, y1) = inside[0], inside[-1]
            dx = fx(x1) - fx(x0)
            if abs(dx) < 1e-6: return None
            s = (fy(y1) - fy(y0)) / dx
            return tidy(s) if abs(s - round(s * 2) / 2) < 0.03 else None
        ext = max(inside, key=lambda p: p[1]) if (inside[0][1] < max(p[1] for p in inside) - 1 and inside[-1][1] < max(p[1] for p in inside) - 1) else min(inside, key=lambda p: p[1])
        vx, vy = fx(ext[0]), fy(ext[1])
        if abs(vx - round(vx)) > 0.15 or abs(vy - round(vy)) > 0.15: return None
        return f'({int(round(vx))},{int(round(vy))})'

    def line_ticks(E, y1_range=(25, 90)):
        """수직선/상자그림의 눈금: (x픽셀, 값)"""
        ticks = []; last = None
        for t, a, tx in E:
            if t == 'line' and f(a.get('x1')) == f(a.get('x2')) and f(a.get('y1')) is not None and f(a.get('y2')) is not None and abs(f(a['y2']) - f(a['y1'])) in (6, 10) and a.get('stroke') in ('#5B3FD9', '#6E6690'): last = f(a['x1'])
            elif t == 'text' and last is not None and re.fullmatch(r'-?\d+', tx or ''): ticks.append((last, float(tx))); last = None
            elif t == 'text': last = None
        return fit(ticks)

    @solver('수직선: 부등식 범위·두 점 차이(SVG)')
    def s_numline(q):
        t = mt(q)
        E = els(q)
        if not E: return None
        fx = line_ticks(E)
        if not fx: return None
        if '수직선에 나타낸 x 의 범위를 부등식으로 나타내면' in t:
            red = [a for tg, a, tx in E if tg == 'line' and a.get('stroke') == '#E0457B']
            circ = [a for tg, a, tx in E if tg == 'circle' and a.get('stroke') == '#E0457B']
            if len(red) != 1 or len(circ) != 1: return None
            b = fx(f(circ[0]['cx'])); b = int(round(b)) if abs(b - round(b)) < 0.05 else None
            if b is None: return None
            cx = f(circ[0]['cx']); ends = [f(red[0]['x1']), f(red[0]['x2'])]; other = max(ends, key=lambda v: abs(v - cx))  # 원에서 먼 쪽 끝이 화살표 쪽
            right = other > cx; opened = (circ[0].get('fill') or '').lower() == '#fff'
            op = ('>' if right else '<') if opened else ('\\ge' if right else '\\le')
            return f'x{op}{b}'
        if '두 점 A, B 에 대응하는 수의 차' in t:
            pts = {}
            for tg, a, tx in E:
                pass
            cs = [(a, tx) for tg, a, tx in E if tg == 'circle' and a.get('fill') in ('#E0457B', '#2FA67E')]
            # 글자는 원 바로 뒤에 붙어요: A(빨강), B(초록)
            idx = [i for i, (tg, a, tx) in enumerate(E) if tg == 'circle' and a.get('fill') in ('#E0457B', '#2FA67E')]
            for i in idx:
                if i + 1 < len(E) and E[i + 1][0] == 'text' and E[i + 1][2] in ('A', 'B'): pts[E[i + 1][2]] = fx(f(E[i][1]['cx']))
            if set(pts) != {'A', 'B'}: return None
            d = pts['B'] - pts['A']
            return tidy(d) if abs(d - round(d)) < 0.05 else None
        return None

    @solver('히스토그램·상자그림·산점도·격자 읽기(SVG)')
    def s_stats_fig(q):
        t = mt(q)
        E = els(q)
        if not E: return None
        if '히스토그램에서 계급의 크기가' in t and '전체 학생 수' in t:
            grid = [f(a['y1']) for tg, a, tx in E if tg == 'line' and a.get('stroke') == '#E7E1FF' and a.get('y1') == a.get('y2')]
            labs = [(f(a['y']), float(tx)) for tg, a, tx in E if tg == 'text' and f(a.get('x')) is not None and f(a['x']) < 46 and is_num(tx)]
            if len(grid) < 2 or len(grid) != len(labs): return None
            cal = fit([(g, v) for g, (ty, v) in zip(grid, labs)])
            if not cal: return None
            base = max(grid)
            hs = [cal(f(a['y'])) for tg, a, tx in E if tg == 'rect' and (a.get('stroke') == '#5B3FD9') and abs(f(a['y']) + f(a['height']) - base) < 0.6 and (a.get('fill') or '').startswith('rgba(124,92,252')]
            if not hs: return None
            tot = sum(tidy(h) for h in hs)
            return tot
        if '상자그림에서 사분범위' in t:
            fx = line_ticks(E)
            rects = [a for tg, a, tx in E if tg == 'rect']
            if not fx or len(rects) != 1: return None
            v = fx(f(rects[0]['x']) + f(rects[0]['width'])) - fx(f(rects[0]['x']))
            return tidy(v) if abs(v - round(v)) < 0.1 else None
        if '산점도를 보고 두 변량 사이의 상관관계' in t:
            pts = [(f(a['cx']), f(a['cy'])) for tg, a, tx in E if tg == 'circle' and a.get('fill') == '#5B3FD9' and f(a.get('r')) == 4]
            if len(pts) < 5: return None
            mx = sum(p[0] for p in pts) / len(pts); my = sum(p[1] for p in pts) / len(pts)
            sxy = sum((p[0] - mx) * (p[1] - my) for p in pts); sx = math.sqrt(sum((p[0] - mx) ** 2 for p in pts)); sy = math.sqrt(sum((p[1] - my) ** 2 for p in pts))
            if sx == 0 or sy == 0: return None
            r = -sxy / (sx * sy)  # 화면 y 는 아래로 커지므로 부호를 뒤집어요
            if r > 0.6: return '양의 상관관계'
            if r < -0.6: return '음의 상관관계'
            return '상관관계가 없다' if abs(r) < 0.3 else None
        if '초록색 칸은 모두 몇 칸' in t:
            return Int(sum(1 for tg, a, tx in E if tg == 'rect' and a.get('fill') == 'rgba(88,201,163,.4)'))
        return None

    # ---------- 참/거짓 판정 ----------
    def impl_truth(stmt):
        """'A 이면 B 이다' 를 x 값 표본으로 확인: 항상 참이면 True, 반례가 있으면 False, 읽지 못하면 None"""
        m = re.fullmatch(r'\s*(.+?)\s*이면\s*(.+?)\s*이다\s*', stmt.replace('$', ''))
        if not m: return None
        A, B = m.group(1), m.group(2)

        def pred(s):
            s = s.strip()
            mm = re.fullmatch(r'x\s*가\s*(\d+)의 배수', s)
            if mm: k = int(mm.group(1)); return lambda v: v == int(v) and int(v) % k == 0
            mm = re.fullmatch(r'x\s*는\s*(\d+)의 배수', s)
            if mm: k = int(mm.group(1)); return lambda v: v == int(v) and int(v) % k == 0
            s2 = s.replace('^2', '**2').replace('^{2}', '**2').replace('\\ge', '>=').replace('\\le', '<=').replace('\\ne', '!=')
            s2 = re.sub(r'(?<![<>=!])=(?!=)', '==', s2)
            if not re.fullmatch(r'[x0-9\s*+\-<>=!.()]+', s2): return None
            return lambda v: bool(eval(s2, {'__builtins__': {}}, {'x': v}))
        pa, pb = pred(A), pred(B)
        if not pa or not pb: return None
        samples = [i / 2 for i in range(-40, 41)] + list(range(-100, 101))
        return all((not pa(v)) or pb(v) for v in samples)

    @solver('명제 참/거짓(표본 검사)')
    def s_props(q):
        if '참인 명제를 모두 고르세요' not in mt(q) or not q.get('choices'): return None
        out = []
        for i, c in enumerate(q['choices']):
            r_ = impl_truth(c)
            if r_ is None: return None
            if r_: out.append(i)
        return ('SET', tuple(out))

    SHAPE = {  # (선대칭, 점대칭)
        '정삼각형': (True, False), '이등변삼각형': (True, False), '정사각형': (True, True), '직사각형': (True, True), '마름모': (True, True),
        '평행사변형': (False, True), '사다리꼴': (False, False), '정오각형': (True, False), '정육각형': (True, True), '원': (True, True), '정팔각형': (True, True),
        '등변사다리꼴': (True, False), '연': (True, False), '직각삼각형': (False, False)}

    @solver('선대칭·점대칭 도형 고르기(성질표)')
    def s_symm(q):
        t = mt(q)
        m = re.search(r'다음 중 (선대칭도형이면서 점대칭도형인|점대칭도형이지만 선대칭도형은 아닌|선대칭도형이지만 점대칭도형은 아닌) 도형은', t)
        if not m or not q.get('choices'): return None
        want = {'선대칭도형이면서 점대칭도형인': (True, True), '점대칭도형이지만 선대칭도형은 아닌': (False, True), '선대칭도형이지만 점대칭도형은 아닌': (True, False)}[m.group(1)]
        idx = []
        for i, c in enumerate(q['choices']):
            k = re.sub(r'[\s$]', '', c)
            if k not in SHAPE: return None
            if SHAPE[k] == want: idx.append(i)
        return ('IDX', idx[0]) if len(idx) == 1 else None

    SENT = {  # 문장 → 참/거짓 (초등 도형 용어 · 합동 조건)
        '정사각형은 네 변의 길이가 모두 같다.': True, '직사각형은 네 각이 모두 직각이다.': True, '직각삼각형은 직각이 1개 있다.': True,
        '선분은 끝이 없이 한없이 늘인 곧은 선이다.': False, '직사각형의 마주 보는 변의 길이는 서로 다르다.': False, '직각삼각형은 변이 4개이다.': False,
        '한 변의 길이와 그 양 끝 각의 크기가 각각 같다': True, '두 변의 길이와 그 끼인각의 크기가 각각 같다': True, '세 변의 길이가 각각 같다': True,
        '두 변의 길이와 그 끼인각이 아닌 다른 한 각의 크기가 각각 같다': False, '세 각의 크기가 각각 같다': False}

    @solver('옳은 설명·합동 조건 고르기(판정표)')
    def s_sent(q):
        t = mt(q)
        if not re.search(r'(다음 중 옳은 설명을 모두 고르세요|두 삼각형이 합동이 되는 조건인 것을 모두 고르세요)', t) or not q.get('choices'): return None
        out = []
        for i, c in enumerate(q['choices']):
            k = re.sub(r'\s+', ' ', c.replace('$', '')).strip()
            if k not in SENT: return None
            if SENT[k]: out.append(i)
        return ('SET', tuple(out))

    # ---------- 남은 공식 ----------
    @solver('확률·구·절댓값·정의역·역함수 등')
    def s_misc8(q):
        t = mt(q)
        m = re.search(r'^1\s*부터\s*(\d+)\s*까지의 수 중에서\s*(\d+)\s*의 배수는 모두 몇 개', t.strip())
        if m: return Int(int(m.group(1)) // int(m.group(2)))
        m = re.search(r'P\(A\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\},\s*P\(A \\cap B\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\}\s*일 때\s*P\(B\|A\)', t)
        if m: return R(int(m.group(3)), int(m.group(4))) / R(int(m.group(1)), int(m.group(2)))
        m = re.search(r'반지름이\s*(\d+)cm\s*인 구의 부피', t)
        if m: return R(4, 3) * int(m.group(1)) ** 3 * sp.pi
        m = re.search(r'밑면의 반지름이\s*(\d+)cm,\s*높이가\s*(\d+)cm\s*인 원기둥의 겉넓이', t)
        if m: r_, h = int(m.group(1)), int(m.group(2)); return 2 * sp.pi * r_ * (r_ + h)
        m = re.search(r'^\\sqrt\{(\d+)\}\s*을\s*a\\sqrt\{b\}\s*꼴로', t.strip())
        if m: return sp.sqrt(int(m.group(1)))
        m = re.search(r'^\\frac\{1\}\{\\sqrt\{(\d+)\}\}\s*의 분모를 유리화', t.strip())
        if m: return 1 / sp.sqrt(int(m.group(1)))
        m = re.search(r'^\\frac\{(\d+)\}\{\\sqrt\{(\d+)\}\}\s*의 분모를 유리화', t.strip())
        if m: return int(m.group(1)) / sp.sqrt(int(m.group(2)))
        m = re.search(r'선분 AB 의 길이가\s*(\d+)cm\s*이고 점 M 이 선분 AB 의 중점일 때, 선분 AM', t)
        if m: return R(int(m.group(1)), 2)
        m = re.search(r'^(\d+)\s*각형의 내각의 크기의 합', t.strip())
        if m: return Int(180 * (int(m.group(1)) - 2))
        m = re.search(r'^(\d+)\s*명 중 회장 1명, 부회장\s*(\d+)명을 뽑는 방법의 수', t.strip())
        if m: n, k = int(m.group(1)), int(m.group(2)); return n * sp.binomial(n - 1, k)
        m = re.search(r'건물에서\s*(\d+)m\s*떨어진 지점에서 건물 꼭대기를 올려본각이\s*(\d+)\^\\circ\s*일 때 건물의 높이', t)
        if m: return sp.simplify(int(m.group(1)) * sp.tan(sp.rad(int(m.group(2)))))
        m = re.search(r'호 AB 에 대한 원주각의 크기가\s*(\d+)\^\\circ\s*일 때 중심각', t)
        if m: return Int(2 * int(m.group(1)))
        m = re.search(r'무리함수\s*y\s*=\s*\\sqrt\{(-?\d*)x\s*([+-])\s*(\d+)\}\s*의 정의역에 속하는 가장 작은 정수', t)
        if m:
            a = int(m.group(1) or 1) if m.group(1) != '-' else -1; b = int(m.group(3)) * (1 if m.group(2) == '+' else -1)
            return Int(sp.ceiling(R(-b, a))) if a > 0 else None
        m = re.search(r'B\\left\((\d+),\s*\\frac\{(\d+)\}\{(\d+)\}\\right\)\s*을 따를 때\s*E\(X\)', t)
        if m: return int(m.group(1)) * R(int(m.group(2)), int(m.group(3)))
        m = re.search(r'^구\s*\(x\s*([+-])\s*(\d+)\)\^2\s*\+\s*\(y\s*([+-])\s*(\d+)\)\^2\s*\+\s*\(z\s*([+-])\s*(\d+)\)\^2\s*=\s*(\d+)\s*의 반지름', t.strip())
        if m: return sp.sqrt(int(m.group(7)))
        m = re.search(r'점\s*\((-?\d+),\s*(-?\d+)\)\s*와\s*y\s*축에 대하여 대칭인 점', t)
        if m: return f'({-int(m.group(1))},{int(m.group(2))})'
        m = re.search(r'점\s*\((-?\d+),\s*(-?\d+)\)\s*와\s*x\s*축에 대하여 대칭인 점', t)
        if m: return f'({int(m.group(1))},{-int(m.group(2))})'
        m = re.search(r'^\|(-?\d+)\|\s*\+\s*\|(-?\d+)\|\s*의 값', t.strip())
        if m: return Int(abs(int(m.group(1))) + abs(int(m.group(2))))
        m = re.search(r'^\\sqrt\{(\d+)\}\s*보다 작은 가장 큰 정수', t.strip())
        if m: return Int(sp.floor(sp.sqrt(int(m.group(1)) - 1e-9)) if int(math.isqrt(int(m.group(1)))) ** 2 != int(m.group(1)) else int(math.isqrt(int(m.group(1)))) - 1) if False else Int(math.isqrt(int(m.group(1)) - 1))
        m = re.search(r'꼭짓점이\s*(\d+)\s*개, 면이\s*(\d+)\s*개일 때 모서리의 개수', t)
        if m: return Int(int(m.group(1)) + int(m.group(2)) - 2)
        m = re.search(r'^\\sin\s*(\d+)\^\\circ\s*의 값', t.strip())
        if m: return sp.simplify(sp.sin(sp.rad(int(m.group(1)))))
        m = re.search(r'^\((\d+)\s*\+\s*(\d+)i\)\((\d+)\s*\+\s*(\d+)i\)\s*를', t.strip())
        if m: a, b, c, d = (int(v) for v in m.groups()); return sp.expand((a + b * sp.I) * (c + d * sp.I))
        m = re.search(r'함수\s*f\(x\)\s*=\s*(\d+)x\s*\+\s*(\d+)\s*의 역함수\s*f\^\{-1\}\s*에 대하여\s*f\^\{-1\}\((-?\d+)\)', t)
        if m: return R(int(m.group(3)) - int(m.group(2)), int(m.group(1)))
        m = re.search(r'세 변의 길이가\s*(\d+),\s*(\d+),\s*(\d+)\s*인 삼각형은 직각삼각형인가요', t)
        if m:
            a, b, c = sorted(int(v) for v in m.groups())
            return '직각삼각형이다' if a * a + b * b == c * c else '직각삼각형이 아니다'
        m = re.search(r'다항식\s*x\^3\s*\+\s*(-?\d+)x\^2\s*\+\s*kx\s*([+-])\s*(\d+)\s*이\s*x\s*\+\s*(\d+)\s*로 나누어떨어질 때 상수\s*k', t)
        if m:
            k = sp.Symbol('k'); b0 = int(m.group(3)) * (1 if m.group(2) == '+' else -1); r0 = -int(m.group(4))
            s = sp.solve(r0 ** 3 + int(m.group(1)) * r0 ** 2 + k * r0 + b0, k); return s[0] if len(s) == 1 else None
        m = re.search(r'중심이\s*\((-?\d+),\s*(-?\d+)\)\s*이고 반지름이\s*(\d+)\s*인 원의 방정식', t)
        if m:
            h, k, r_ = int(m.group(1)), int(m.group(2)), int(m.group(3))
            if h == 0 or k == 0: return None
            return f'(x{"-" if h > 0 else "+"}{abs(h)})^2+(y{"-" if k > 0 else "+"}{abs(k)})^2={r_ * r_}'
        m = re.search(r'이차함수\s*y\s*=\s*(\d+)x\^2\s*\+\s*(\d+)x\s*\+\s*(\d+)\s*의 꼭짓점의 좌표', t)
        if m:
            a, b, c = (int(v) for v in m.groups()); h = R(-b, 2 * a); k = c - R(b * b, 4 * a)
            return f'({h},{k})' if h.q == 1 and k.q == 1 else None
        return None

    @solver('명제의 역·이·대우')
    def s_converse(q):
        t = mt(q)
        m = re.search(r'명제\s*p\s*\\to\s*q\s*의 (역|이|대우)는', t)
        if not m: return None
        return {'역': 'q \\to p', '이': '\\sim p \\to \\sim q', '대우': '\\sim q \\to \\sim p'}[m.group(1)]
