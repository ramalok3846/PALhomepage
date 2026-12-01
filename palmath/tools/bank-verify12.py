"""bank-verify.py 추가 풀이기 11: 남은 지원 안 되던 유형(그림 읽기·대칭이동·사분면·조건 판정 등). install(globals()) 로 등록돼요."""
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

    def fmt(v):
        v = sp.nsimplify(v)
        return str(v)

    # ---------- 좌표·대칭이동·중점 ----------
    @solver('[지원 확대] 좌표 대칭이동·중점·사분면')
    def s_coord(q):
        t = mt(q)
        m = re.search(r'^두 점\s*A\((-?\d+),\s*(-?\d+),\s*(-?\d+)\),\s*B\((-?\d+),\s*(-?\d+),\s*(-?\d+)\)\s*의 중점의 좌표', t)
        if m:
            v = [int(a) for a in m.groups()]; return '(' + ','.join(fmt(R(v[i] + v[i + 3], 2)) for i in range(3)) + ')'
        m = re.search(r'^점\s*\((-?\d+),\s*(-?\d+),\s*(-?\d+)\)\s*를\s*(원점|x 축|y 축|z 축|xy 평면|yz 평면|zx 평면)에 대하여 대칭이동한 점의 좌표', t)
        if m:
            a, b, c3 = (int(v) for v in m.groups()[:3]); w = m.group(4)
            r_ = {'원점': (-a, -b, -c3), 'x 축': (a, -b, -c3), 'y 축': (-a, b, -c3), 'z 축': (-a, -b, c3), 'xy 평면': (a, b, -c3), 'yz 평면': (-a, b, c3), 'zx 평면': (a, -b, c3)}[w]
            return '(' + ','.join(str(v) for v in r_) + ')'
        m = re.search(r'^점\s*\((-?\d+),\s*(-?\d+)\)\s*를\s*(원점|x 축|y 축)에 대하여 대칭이동한 점의 좌표', t)
        if m:
            a, b = int(m.group(1)), int(m.group(2)); r_ = {'원점': (-a, -b), 'x 축': (a, -b), 'y 축': (-a, b)}[m.group(3)]; return f'({r_[0]},{r_[1]})'
        m = re.search(r'^점\s*A\((-?\d+),\s*(-?\d+)\)\s*는 제몇 사분면 위의 점', t)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            if a == 0 or b == 0: return None
            return f'제{1 if a > 0 and b > 0 else 2 if a < 0 < b else 3 if a < 0 and b < 0 else 4}사분면'
        m = re.search(r'^점\s*\((-?\d+),\s*(-?\d+)\)\s*와\s*y\s*축에 대하여 대칭인 점', t)
        if m: return f'({-int(m.group(1))},{int(m.group(2))})'
        return None

    @solver('[지원 확대] 이차함수 꼭짓점·이차방정식 해·행렬 덧셈·기약분수')
    def s_misc12(q):
        t = mt(q)
        m = re.search(r'^이차함수\s*y\s*=\s*(.+?)\s*의 (?:그래프의 )?꼭짓점의 좌표', t)
        if m:
            f_ = P(m.group(1)); pl = sp.Poly(sp.expand(f_), x)
            if pl.degree() != 2: return None
            a, b, c3 = pl.all_coeffs(); h = -R(b, 2 * a); k = f_.subs(x, h)
            return f'({h},{k})'
        m = re.search(r'^이차방정식\s*x\^2\s*=\s*(\d+)\s*의 해', t)
        if m:
            r_ = sp.sqrt(int(m.group(1)))
            return f'x=\\pm{r_}' if r_.is_Integer else None
        m = re.search(r'^흰 공\s*(\d+)\s*개, 빨간 공\s*(\d+)\s*개가 들어 있는 주머니에서 공을 한 개씩 두 번 꺼낼 때\(꺼낸 공은 다시 넣지 않는다\)\s*모두 흰 공일 확률', t)
        if m: a, b = int(m.group(1)), int(m.group(2)); return R(a, a + b) * R(a - 1, a + b - 1)
        m = re.search(r'^다항식\s*(.+?)\s*이\s*x\s*([+-])\s*(\d+)\s*로 나누어떨어질 때 상수\s*k', t)
        if m:
            k = sp.Symbol('k'); f_ = P(m.group(1), k=k); r0 = -int(m.group(3)) if m.group(2) == '+' else int(m.group(3))
            s = sp.solve(f_.subs(x, r0), k); return s[0] if len(s) == 1 else None
        m = re.search(r'^\\frac\{(\d+)\}\{(\d+)\}\s*를 약분하여 기약분수로', t)
        if m: return R(int(m.group(1)), int(m.group(2)))
        return None

    # ---------- 그림 읽기 ----------
    COLOR = {'#7C5CFC': '보라색', '#58C9A3': '초록색', '#F08AB5': '분홍색', '#F2B84B': '노란색', '#E0457B': '빨간색', '#5B3FD9': '남색'}

    @solver('[지원 확대] 규칙 모양 이어 가기(SVG)')
    def s_shape_rule(q):
        if '규칙에 따라 ?에 들어갈 모양은 무엇인가요' not in mt(q): return None
        E = els(q)
        if not E: return None
        seq = []
        for tg, a, tx in E:
            if tg in ('circle', 'rect', 'polygon') and a.get('fill') in COLOR:
                nm = {'circle': '원', 'rect': '사각형', 'polygon': '삼각형' if len(re.findall(r'[-\d.]+,[-\d.]+', a.get('points', ''))) == 3 else None}[tg]
                if nm is None: return None
                seq.append(f"{COLOR[a['fill']]} {nm}")
        if len(seq) < 4: return None
        for p_ in range(1, len(seq) // 2 + 1):
            if all(seq[i] == seq[i % p_] for i in range(len(seq))): return seq[len(seq) % p_]
        return None

    @solver('[지원 확대] 수 모형(SVG 칸 수)')
    def s_blocks_fig(q):
        if '수 모형이 나타내는 수를 구하세요' not in mt(q): return None
        E = els(q)
        if not E: return None
        # 큰 사각형(46x46)=백 모형, 막대(가로 10 세로 46 등)=십 모형, 작은 정사각형(10x10)=일 모형 — 크기로 구분
        big = mid = small = 0
        for tg, a, tx in E:
            if tg == 'rect' and f(a.get('width')) is not None and f(a.get('height')) is not None:
                w, h = f(a['width']), f(a['height'])
                if abs(w - 46) < 0.5 and abs(h - 46) < 0.5: big += 1          # 46×46 = 백 모형
                elif w < 12 and abs(h - 46) < 0.5: mid += 1                    # 9×46 = 십 모형(막대)
                elif w < 12 and h < 12: small += 1                             # 9×9 = 일 모형
        v = big * 100 + mid * 10 + small
        return Int(v) if v else None

    @solver('[지원 확대] 삼각형 각 □(그림 글자)')
    def s_tri_blank(q):
        if '삼각형에서 □ 의 크기를 구하세요' not in mt(q): return None
        E = els(q)
        if not E: return None
        labs = [tx for tg, a, tx in E if tg == 'text']
        known = [int(m.group(1)) for s_ in labs for m in [re.fullmatch(r'(\d+)°', s_)] if m]
        if len(known) == 2 and any('□' in s_ for s_ in labs): return Int(180 - sum(known))
        return None

    @solver('[지원 확대] 사각형 이름(정사각형·직사각형)')
    def s_quad_rect(q):
        if '그림과 같은 사각형의 이름은' not in mt(q): return None
        E = els(q)
        if not E: return None
        rects = [a for tg, a, tx in E if tg == 'rect']
        if len(rects) == 1:
            w, h = f(rects[0]['width']), f(rects[0]['height']); return '정사각형' if abs(w - h) < 0.05 else '직사각형'
        return None

    @solver('[지원 확대] 수직선 범위 이상·이하·초과·미만(SVG)')
    def s_range_fig(q):
        if '수직선에 나타낸 수의 범위는' not in mt(q): return None
        E = els(q)
        if not E: return None
        ticks = []; last = None
        for tg, a, tx in E:
            if tg == 'line' and f(a.get('x1')) == f(a.get('x2')) and f(a.get('y2')) - f(a.get('y1')) == 10: last = f(a['x1'])
            elif tg == 'text' and last is not None and re.fullmatch(r'-?\d+', tx or ''): ticks.append((last, float(tx))); last = None
        fx = fit(ticks)
        if not fx: return None
        seg = [a for tg, a, tx in E if tg == 'line' and a.get('stroke') == '#E0457B' and f(a.get('y1')) == f(a.get('y2'))]
        circ = [a for tg, a, tx in E if tg == 'circle' and a.get('stroke') == '#E0457B']
        if len(seg) != 1 or len(circ) != 2: return None
        ends = sorted(circ, key=lambda a: f(a['cx']))
        lo, hi = fx(f(ends[0]['cx'])), fx(f(ends[1]['cx']))
        if abs(lo - round(lo)) > 0.05 or abs(hi - round(hi)) > 0.05: return None
        op = lambda a: (a.get('fill') or '').lower() == '#fff'  # 흰 속 = 포함하지 않음
        return f"{round(lo)} {'초과' if op(ends[0]) else '이상'} {round(hi)} {'미만' if op(ends[1]) else '이하'}"
