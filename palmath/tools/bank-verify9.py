"""bank-verify.py 추가 풀이기 8: 일차함수·식의 값·삼각비·역함수·원/띠그래프·넓이 그림 등. install(globals()) 로 등록돼요.
함수식 답은 ('EXPR', 식) 으로 돌려줘서 보기의 식과 "수학적으로 같은 식인지"로 비교해요(표기가 달라도 같은 식이면 일치)."""
import re
import math
import itertools
import xml.etree.ElementTree as ET
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t)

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

    # ---------- 함수·식 ----------
    @solver('일차·이차함수 식, 절편, 기울기, 평행이동, 역함수')
    def s_fn(q):
        t = mt(q)
        m = re.search(r'기울기가\s*(-?\d+)\s*이고 점\s*\((-?\d+),\s*(-?\d+)\)\s*을 지나는 일차함수의 식', t)
        if m: a, px, py = (int(v) for v in m.groups()); return ('EXPR', a * x + (py - a * px))
        m = re.search(r'일차함수\s*y\s*=\s*(.+?)\s*의 그래프의\s*y\s*절편', t)
        if m: return P(m.group(1)).subs(x, 0)
        m = re.search(r'일차함수\s*y\s*=\s*(.+?)\s*의 그래프의\s*x\s*절편', t)
        if m:
            s = sp.solve(P(m.group(1)), x); return s[0] if len(s) == 1 else None
        m = re.search(r'두 점\s*\((-?\d+),\s*(-?\d+)\),\s*\((-?\d+),\s*(-?\d+)\)\s*를 지나는 직선의 기울기', t)
        if m:
            x1, y1, x2, y2 = (int(v) for v in m.groups()); return R(y2 - y1, x2 - x1) if x2 != x1 else None
        m = re.search(r'이차함수\s*y\s*=\s*(-?\d*)x\^2\s*의 그래프를\s*x\s*축의 방향으로\s*(-?\d+),\s*y\s*축의 방향으로\s*(-?\d+)\s*만큼 평행이동', t)
        if m:
            a = -1 if m.group(1) == '-' else int(m.group(1) or 1); p, qq = int(m.group(2)), int(m.group(3)); return ('EXPR', a * (x - p) ** 2 + qq)
        m = re.search(r'함수\s*f\(x\)\s*=\s*(-?\d*)x\s*([+-])\s*(\d+)\s*의 역함수\s*f\^\{-1\}\s*에 대하여\s*f\^\{-1\}\((-?\d+)\)', t)
        if m:
            a = -1 if m.group(1) == '-' else int(m.group(1) or 1); b = int(m.group(3)) * (1 if m.group(2) == '+' else -1)
            return R(int(m.group(4)) - b, a) if a else None
        m = re.search(r'^x\s*=\s*(-?\d+)\s*일 때,\s*(.+?)\s*의 값은\?', t.strip())
        if m: return P(m.group(2)).subs(x, int(m.group(1)))
        m = re.search(r'(\d+)a\s*\+\s*(\d+)b\s*\(원\)\s*이에요\.\s*a\s*=\s*(\d+),\s*b\s*=\s*(\d+)\s*일 때 지불할 금액', t)
        if m: A, B, a, b = (int(v) for v in m.groups()); return Int(A * a + B * b)
        m = re.search(r'직선\s*y\s*=\s*(-?\d*)x\s*([+-]\s*\d+)?\s*에 수직이고 점.*을 지나는 직선의 기울기', t)
        if m:
            a = -1 if m.group(1) == '-' else int(m.group(1) or 1); return R(-1, a)
        m = re.search(r'점\s*\((-?\d+),\s*(-?\d+)\)\s*를 원점에 대하여 대칭이동한 점의 좌표', t)
        if m: return f'({-int(m.group(1))},{-int(m.group(2))})'
        m = re.search(r'두 점\s*A\((-?\d+),\s*(-?\d+)\),\s*B\((-?\d+),\s*(-?\d+)\)\s*를 잇는 선분\s*AB\s*를\s*(\d+):(\d+)\s*으로 내분하는 점의 좌표', t)
        if m:
            x1, y1, x2, y2, mm, nn = (int(v) for v in m.groups()); X = R(mm * x2 + nn * x1, mm + nn); Y = R(mm * y2 + nn * y1, mm + nn)
            return f'({X},{Y})'
        return None

    @solver('식의 값 · 전개식의 계수 · 지수의 합')
    def s_expr_num(q):
        t = mt(q)
        yv = G['y']
        m = re.search(r'^x\s*=\s*(-?\d+),\s*y\s*=\s*(-?\d+)\s*일 때,\s*(.+?)\s*의 값은\?', t.strip())
        if m: return P(m.group(3)).subs({x: int(m.group(1)), yv: int(m.group(2))})
        m = re.search(r'^(.+?)\s*를 전개했을 때\s*x\s*의 계수는', t.strip())
        if m: return sp.Poly(sp.expand(P(m.group(1))), x).coeff_monomial(x)
        m = re.search(r'^(.+?)\s*를 간단히 했을 때\s*x\^2\s*의 계수는', t.strip())
        if m: return sp.Poly(sp.expand(P(m.group(1))), x).coeff_monomial(x ** 2)
        m = re.search(r'^x\^\{(\d+)\}y\^\{(\d+)\}\s*\\times\s*x\^\{(\d+)\}y\^\{(\d+)\}\s*을 간단히 했을 때 x 와 y 의 지수의 합', t.strip())
        if m: return Int(sum(int(v) for v in m.groups()))
        return None

    @solver('삼각비 값·대변')
    def s_trig2(q):
        t = mt(q)
        m = re.search(r'^\\(sin|cos|tan)\s*(\d+)\^\\circ\s*의 값', t.strip())
        if m: return sp.simplify({'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan}[m.group(1)](sp.rad(int(m.group(2)))))
        m = re.search(r'빗변의 길이가\s*(\d+)\s*이고 한 예각이\s*(\d+)\^\\circ\s*인 직각삼각형에서 그 각의 대변\(높이\)의 길이', t)
        if m: return sp.simplify(int(m.group(1)) * sp.sin(sp.rad(int(m.group(2)))))
        return None

    @solver('부정적분 e^{kx}')
    def s_indef(q):
        m = re.search(r'^\\int e\^\{(\d+)x\}\\,dx\s*를 구하세요', mt(q).strip())
        if m:
            C = sp.Symbol('C'); k = int(m.group(1)); return ('EXPR', sp.exp(k * x) / k + C)
        return None

    # ---------- 그림 읽기 ----------
    @solver('원그래프·띠그래프(SVG 각도·너비)')
    def s_pie(q):
        t = mt(q)
        E = els(q)
        if not E: return None
        if "을 고른 학생은 몇 명" in t:
            m = re.search(r'전체\s*(\d+)\s*명을 조사한 결과를 띠그래프.*\'(.)\'를 고른 학생', t)
            if not m: return None
            rects = [(f(a['x']), f(a['width'])) for tg, a, tx in E if tg == 'rect' and f(a.get('height')) == 34 and a.get('stroke') == '#fff']
            labs = []; last = None
            for i, (tg, a, tx) in enumerate(E):
                if tg == 'rect' and f(a.get('height')) == 34 and a.get('stroke') == '#fff': last = True
                elif tg == 'text' and last and re.fullmatch(r'[가-힣]', tx or '') and len(labs) < len(rects): labs.append(tx)
            if len(labs) != len(rects) or m.group(2) not in labs: return None
            tot = sum(w for _, w in rects); w = rects[labs.index(m.group(2))][1]
            v = int(m.group(1)) * w / tot
            return Int(round(v)) if abs(v - round(v)) < 0.3 else None
        if '가장 많은 학생이 좋아하는 과목' in t:
            paths = [a for tg, a, tx in E if tg == 'path' and a.get('d', '').startswith('M') and ' A' in a['d']]
            legend = [(a.get('fill'), None) for tg, a, tx in E if tg == 'rect' and f(a.get('width')) == 14]
            names = [tx for tg, a, tx in E if tg == 'text' and re.search(r'\d+%$', tx or '')]
            if not paths or len(paths) != len(names): return None
            ang = []
            for a in paths:
                nums = [float(v) for v in re.findall(r'-?\d+(?:\.\d+)?', a['d'])]
                cx, cy, x1, y1, x2, y2 = nums[0], nums[1], nums[2], nums[3], nums[9], nums[10]  # M cx,cy L x1,y1 A rx,ry rot large sweep x2,y2
                a1 = math.atan2(x1 - cx, -(y1 - cy)); a2 = math.atan2(x2 - cx, -(y2 - cy)); d = (a2 - a1) % (2 * math.pi); ang.append(d)
            # 색(fill)으로 범례와 짝짓기: 범례 순서 = 조각 순서
            best = [i for i, v in enumerate(ang) if abs(v - max(ang)) < 1e-6]
            if len(best) != 1: return None
            return re.sub(r'\s*\d+%$', '', names[best[0]])
        return None

    @solver('마름모·사다리꼴·삼각형 넓이(SVG 비례로 라벨 짝짓기)')
    def s_area_fig(q):
        t = mt(q)
        E = els(q)
        if not E or not re.search(r'(마름모|사다리꼴)의 넓이는 몇', t): return None
        labs = [int(m.group(1)) for tg, a, tx in E if tg == 'text' for m in [re.fullmatch(r'(\d+)cm', tx or '')] if m]
        poly = [a for tg, a, tx in E if tg == 'polygon']
        if len(poly) != 1: return None
        pts = [tuple(float(v) for v in p.split(',')) for p in re.findall(r'[-\d.]+,[-\d.]+', poly[0]['points'])]
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        if '마름모' in t:
            if len(labs) != 2: return None
            px = [max(xs) - min(xs), max(ys) - min(ys)]
            for perm in itertools.permutations(labs):
                if abs(px[0] / perm[0] - px[1] / perm[1]) < 0.02 * px[0] / perm[0]: return R(perm[0] * perm[1], 2)
            return None
        if len(labs) != 3: return None
        top = min(ys); bot = max(ys)
        tw = max(p[0] for p in pts if p[1] == top) - min(p[0] for p in pts if p[1] == top); bw = max(p[0] for p in pts if p[1] == bot) - min(p[0] for p in pts if p[1] == bot)
        px = [tw, bw, bot - top]
        for perm in itertools.permutations(labs):
            sc = [px[i] / perm[i] for i in range(3)]
            if max(sc) - min(sc) < 0.02 * max(sc): return R((perm[0] + perm[1]) * perm[2], 2)
        return None
