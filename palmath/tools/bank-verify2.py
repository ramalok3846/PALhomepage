"""bank-verify.py 의 추가 풀이기 모음 (초등 그림 읽기·단위·도형 개수 등).
엔진 코드를 쓰지 않고 지문(LaTeX/평문)과 그림(SVG 좌표)만 읽어서 정답을 다시 계산해요.
bank-verify.py 가 불러서 install(globals()) 로 풀이기를 등록해요."""
import re
import xml.etree.ElementTree as ET
import sympy as sp


def install(G):
    solver = G['solver']; _plain = G['_plain']; maths = G['maths']; S = G['S']

    Int = sp.Integer
    R = sp.Rational

    # ---------- SVG 읽기 ----------
    def els(q):
        f = q.get('figure')
        if not f: return None
        try: root = ET.fromstring(f)
        except Exception: return None
        out = []

        def walk(e):
            t = e.tag.split('}')[-1]
            if t == 'defs': return
            out.append((t, e.attrib, (e.text or '').strip()))
            for c in e: walk(c)
        walk(root)
        return out

    def fnum(x):
        try: return float(x)
        except Exception: return None

    def tidy(v):
        r = round(v, 2)
        if abs(r - round(r)) < 0.06: return Int(round(r))
        return sp.nsimplify(round(v * 10) / 10, rational=True)

    def calib(E):
        """왼쪽 눈금 글자(x<46, 숫자)와 눈금선(#E7E1FF 가로선)으로 y→값 변환을 만들어요."""
        grid = [fnum(a['y1']) for t, a, x in E if t == 'line' and a.get('stroke') == '#E7E1FF' and a.get('y1') == a.get('y2')]
        labs = [(fnum(a['y']), fnum(x)) for t, a, x in E if t == 'text' and fnum(a.get('x')) is not None and fnum(a['x']) < 46 and fnum(x) is not None]
        if len(grid) < 2 or len(grid) != len(labs): return None
        for g, (ty, v) in zip(grid, labs):
            if abs(g - (ty - 4)) > 1.5: return None
        (g0, v0), (g1, v1) = (grid[0], labs[0][1]), (grid[-1], labs[-1][1])
        sc = (v1 - v0) / (g1 - g0)
        for g, (ty, v) in zip(grid, labs):
            if abs(v0 + (g - g0) * sc - v) > 0.01: return None
        return lambda y: tidy(v0 + (y - g0) * sc)

    def label_at(E, cx, ymin):
        best = None
        for t, a, x in E:
            if t == 'text' and x and not re.fullmatch(r'-?\d+(\.\d+)?', x) and fnum(a.get('y')) is not None and fnum(a['y']) > ymin and abs(fnum(a['x']) - cx) < 2:
                best = x
        return best

    def bars(q):
        E = els(q)
        if not E: return None
        cal = calib(E)
        if not cal: return None
        base = max(fnum(a['y1']) for t, a, x in E if t == 'line' and a.get('stroke') == '#E7E1FF')
        out = []
        for t, a, x in E:
            if t == 'rect' and a.get('fill') == '#7C5CFC' and abs(fnum(a['y']) + fnum(a['height']) - base) < 0.6:
                cx = fnum(a['x']) + fnum(a['width']) / 2
                out.append((label_at(E, cx, base), cal(fnum(a['y']))))
        return out or None

    def uniq_extreme(vals, f):
        m = f(v for _, v in vals)
        hit = [l for l, v in vals if v == m]
        return hit[0] if len(hit) == 1 else None

    @solver('막대그래프 읽기(SVG 좌표)')
    def s_bar(q):
        st = _plain(q)
        B = bars(q)
        if not B or any(l is None for l, _ in B): return None
        if re.search(r'모두 몇', st): return sum(v for _, v in B)
        m = re.search(r'(.)요일에 읽은 책은 몇 권', st)
        if m:
            hit = [v for l, v in B if l == m.group(1)]
            return hit[0] if len(hit) == 1 else None
        if '가장 많은' in st: return uniq_extreme(B, max)
        if '가장 적은' in st: return uniq_extreme(B, min)
        return None

    def points(q):
        E = els(q)
        if not E: return None
        cal = calib(E)
        if not cal: return None
        path = [a for t, a, x in E if t == 'path' and a.get('stroke') == '#5B3FD9' and 'L' in a.get('d', '')]
        if len(path) != 1: return None
        pts = [tuple(float(v) for v in p.split(',')) for p in re.findall(r'[-\d.]+,[-\d.]+', path[0]['d'])]
        base = max(fnum(a['y1']) for t, a, x in E if t == 'line' and a.get('stroke') == '#E7E1FF')
        return [(label_at(E, cx, base), cal(cy)) for cx, cy in pts]

    @solver('꺾은선그래프 읽기(SVG 좌표)')
    def s_line(q):
        st = _plain(q)
        P_ = points(q)
        if not P_ or any(l is None for l, _ in P_): return None
        m = re.search(r'(\d+월)의 기온은', st)
        if m:
            hit = [v for l, v in P_ if l == m.group(1)]
            return hit[0] if len(hit) == 1 else None
        if '가장 높은' in st: return uniq_extreme(P_, max)
        if '가장 낮은' in st: return uniq_extreme(P_, min)
        if '변화가 가장 큰' in st:
            d = [(f'{P_[i][0]}과 {P_[i + 1][0]} 사이', abs(P_[i + 1][1] - P_[i][1])) for i in range(len(P_) - 1)]
            return uniq_extreme(d, max)
        return None

    @solver('눈금자 막대 길이(SVG 좌표)')
    def s_ruler(q):
        if '막대의 길이는 몇 cm' not in _plain(q): return None
        E = els(q)
        if not E: return None
        ticks = {}
        for t, a, x in E:
            if t == 'text' and re.fullmatch(r'\d+', x or '') and fnum(a.get('x')) is not None: ticks[int(x)] = fnum(a['x'])
        if 0 not in ticks or 1 not in ticks: return None
        unit = ticks[1] - ticks[0]
        if any(abs(ticks[k] - ticks[0] - k * unit) > 0.05 for k in ticks): return None
        rects = [a for t, a, x in E if t == 'rect' and a.get('fill') == '#58C9A3']
        if len(rects) != 1 or abs(fnum(rects[0]['x']) - ticks[0]) > 0.05: return None
        v = fnum(rects[0]['width']) / unit
        return tidy(v) if abs(v * 2 - round(v * 2)) < 0.05 else None

    @solver('그림의 별 개수(SVG)')
    def s_stars(q):
        if '그림의 별은 모두 몇 개' not in _plain(q): return None
        E = els(q)
        if not E: return None
        return Int(sum(1 for t, a, x in E if t == 'polygon' and len(re.findall(r'[-\d.]+,[-\d.]+', a['points'])) == 10 and a.get('fill') == '#F2B84B'))

    NAMES = {3: '삼각형', 4: '사각형', 5: '오각형', 6: '육각형', 7: '칠각형', 8: '팔각형'}

    @solver('도형 이름(SVG 꼭짓점 수)')
    def s_shape_name(q):
        if '도형의 이름은' not in _plain(q): return None
        E = els(q)
        if not E: return None
        polys = [a for t, a, x in E if t == 'polygon']
        circ = [a for t, a, x in E if t == 'circle']
        if len(polys) == 1 and not circ:
            n = len(re.findall(r'[-\d.]+,[-\d.]+', polys[0]['points']))
            return NAMES.get(n)
        if len(circ) == 1 and not polys: return '원'
        return None

    @solver('시계 읽기(SVG 바늘 각도)')
    def s_clock(q):
        if '시계가 나타내는 시각' not in _plain(q): return None
        E = els(q)
        if not E: return None
        import math
        hands = {}
        for t, a, x in E:
            if t == 'line' and a.get('stroke') in ('#5B3FD9', '#E0457B') and fnum(a['x1']) == 90 and fnum(a['y1']) == 90 and (fnum(a['x2']) != 90 or fnum(a['y2']) != 90 or True):
                dx, dy = fnum(a['x2']) - 90, fnum(a['y2']) - 90
                if abs(dx) + abs(dy) > 25:
                    hands[a['stroke']] = (math.degrees(math.atan2(dx, -dy)) % 360, math.hypot(dx, dy))
        if len(hands) != 2: return None
        (ah, lh), (am, lm) = hands['#5B3FD9'], hands['#E0457B']
        if lh >= lm: return None
        minute = round(am / 6) % 60
        hour = round((ah - minute * 0.5) / 30) % 12 or 12
        return f'{hour}시' if minute == 0 else f'{hour}시 {minute}분'

    @solver('시각 + 시간')
    def s_clock_add(q):
        m = re.search(r'(\d+)시\s*(?:(\d+)분)?에\s*.*?시작해서\s*\$?(\d+)\$?\s*분\s*동안', _plain(q).replace('$', ''))
        if not m: return None
        tot = int(m.group(1)) * 60 + int(m.group(2) or 0) + int(m.group(3))
        h, mi = divmod(tot, 60); h = (h - 1) % 12 + 1
        return f'{h}시 {mi}분'

    # ---------- 평문 풀이기 ----------
    KOR = {'삼': 3, '사': 4, '오': 5, '육': 6, '칠': 7, '팔': 8}

    @solver('다각형 변·꼭짓점·대각선')
    def s_polygon(q):
        t = _plain(q)
        m = re.search(r'(삼|사|오|육|칠|팔)각형의 (변|꼭짓점)은 모두 몇 개', t)
        if m: return Int(KOR[m.group(1)])
        m = re.search(r'(\d+)각형의 대각선은 모두 몇 개', t)
        if m: n = int(m.group(1)); return Int(n * (n - 3) // 2)
        m = re.search(r'(\d+)각형에서 한 꼭짓점에서 그을 수 있는 대각선', t)
        if m: return Int(int(m.group(1)) - 3)
        m = re.search(r'(삼|사|오|육|칠|팔)각형의 대각선은', t)
        if m: n = KOR[m.group(1)]; return Int(n * (n - 3) // 2)
        return None

    @solver('각기둥·각뿔·직육면체 면/모서리/꼭짓점')
    def s_solid(q):
        t = _plain(q)
        m = re.search(r'(\d+)각(기둥|뿔)의 (면|모서리|꼭짓점)', t)
        if m:
            n = int(m.group(1)); prism = m.group(2) == '기둥'
            return Int({'면': n + 2 if prism else n + 1, '모서리': 3 * n if prism else 2 * n, '꼭짓점': 2 * n if prism else n + 1}[m.group(3)])
        m = re.search(r'직육면체의 (면|모서리|꼭짓점)은 모두 몇 개', t)
        if m: return Int({'면': 6, '모서리': 12, '꼭짓점': 8}[m.group(1)])
        return None

    @solver('변이 있는 도형 수')
    def s_has_side(q):
        t = _plain(q)
        if '변이 있는 도형은 모두 몇 개' not in t: return None
        tot = 0
        for name, n in re.findall(r'(삼각형|사각형|오각형|육각형|원)\s*(\d+)\s*개', t):
            if name != '원': tot += int(n)
        return Int(tot)

    @solver('마름모 네 변의 합')
    def s_rhombus(q):
        m = re.search(r'한 변이\s*(\d+)\s*cm\s*인 (?:마름모|정사각형)의 네 변의 길이의 합', _plain(q))
        return Int(4 * int(m.group(1))) if m else None

    @solver('평행사변형 이웃한 각')
    def s_para_adj(q):
        m = re.search(r'평행사변형에서 한 각이\s*(\d+)\\?\^?\\?circ?\s*일 때,? 이웃한 각', q['stem'].replace('$', ''))
        return Int(180 - int(m.group(1))) if m else None

    @solver('단위 환산(km·kg·L·m)')
    def s_units2(q):
        t = _plain(q)
        m = re.search(r'^(\d+)\s*km\s*(\d+)\s*m\s*는 몇 m', t)
        if m: return Int(int(m.group(1)) * 1000 + int(m.group(2)))
        m = re.search(r'^(\d+)\s*L\s*(\d+)\s*mL\s*는 몇 mL', t)
        if m: return Int(int(m.group(1)) * 1000 + int(m.group(2)))
        m = re.search(r'^(\d+)\s*kg\s*(\d+)\s*g\s*는 몇 g', t)
        if m: return Int(int(m.group(1)) * 1000 + int(m.group(2)))
        m = re.search(r'^(\d+)\s*kg\s*(\d+)\s*g\s*([+-])\s*(\d+)\s*kg\s*(\d+)\s*g\s*는.*g 단위', t)
        if m:
            a = int(m.group(1)) * 1000 + int(m.group(2)); b = int(m.group(4)) * 1000 + int(m.group(5))
            return Int(a + b if m.group(3) == '+' else a - b)
        m = re.search(r'^(\d+)\s*L\s*(\d+)\s*mL\s*([+-])\s*(\d+)\s*L\s*(\d+)\s*mL\s*는.*mL 단위', t)
        if m:
            a = int(m.group(1)) * 1000 + int(m.group(2)); b = int(m.group(4)) * 1000 + int(m.group(5))
            return Int(a + b if m.group(3) == '+' else a - b)
        return None

    @solver('쌓기나무 개수(가로×세로×층)')
    def s_blocks(q):
        m = re.search(r'가로\s*(\d+)\s*개,\s*세로\s*(\d+)\s*개,\s*(\d+)\s*층으로 직육면체', _plain(q))
        return Int(int(m.group(1)) * int(m.group(2)) * int(m.group(3))) if m else None

    @solver('직육면체 모서리 길이 합(그림 글자)')
    def s_cuboid_edges(q):
        if '모든 모서리의 길이의 합' not in _plain(q): return None
        E = els(q)
        if not E: return None
        v = [int(x) for t, a, x in E if t == 'text' for x in re.findall(r'^(\d+)cm$', x or '')]
        return Int(4 * sum(v)) if len(v) == 3 else None

    @solver('두 수 비교')
    def s_cmp(q):
        t = _plain(q)
        m = re.search(r'두 수\s*(\d+)\s*와\s*(\d+)\s*중에서 더 (큰|작은) 수', t)
        if not m: return None
        a, b = int(m.group(1)), int(m.group(2))
        return Int(max(a, b) if m.group(3) == '큰' else min(a, b))

    @solver('자릿값 조립')
    def s_place(q):
        t = _plain(q)
        m = re.search(r'십 모형\s*(\d+)\s*개와 낱개\s*(\d+)\s*개', t)
        if m: return Int(int(m.group(1)) * 10 + int(m.group(2)))
        m = re.search(r'(\d+)\s*천\s*(\d+)\s*백\s*(\d+)\s*십\s*(\d+)\s*일', t)
        if m: return Int(int(m.group(1)) * 1000 + int(m.group(2)) * 100 + int(m.group(3)) * 10 + int(m.group(4)))
        m = re.search(r'(\d+)\s*만\s*(\d+)\s*천\s*(\d+)\s*백\s*(\d+)\s*십\s*(\d+)\s*일', t)
        if m: return Int(int(m.group(1)) * 10000 + int(m.group(2)) * 1000 + int(m.group(3)) * 100 + int(m.group(4)) * 10 + int(m.group(5)))
        return None

    @solver('□ 알맞은 수(등차)')
    def s_blank_seq(q):
        st = re.sub(r'<br>.*', '', q['stem'], flags=re.S)
        if '\\square' not in st or '알맞은 수' not in st or '=' in st: return None
        m = re.match(r'\s*((?:\$-?\d+\$,\s*)+)\$\\square\s*\$', st)
        if not m: return None
        v = [int(x) for x in re.findall(r'-?\d+', m.group(1))]
        if len(v) < 2: return None
        d = v[1] - v[0]
        return Int(v[-1] + d) if all(v[i + 1] - v[i] == d for i in range(len(v) - 1)) else None

    @solver('나눗셈 몫·몫(소수)')
    def s_div(q):
        t = q['stem'].replace('$', '')
        m = re.search(r'(\d+)\s*\\div\s*(\d+)\s*의 몫을 소수로', t)
        if m: return R(int(m.group(1)), int(m.group(2)))
        m = re.search(r'(\d+)\s*\\div\s*(\d+)\s*의 몫을 구하세요', t)
        if m: return Int(int(m.group(1)) // int(m.group(2)))
        return None

    def frac_of(t):
        out = []
        for a, b in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', t): out.append(R(int(a), int(b)))
        return out

    @solver('분수 ÷ 자연수(말하기)')
    def s_fracdiv_word(q):
        t = _plain(q)
        m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}\s*(?:m|L|kg|cm)?\s*를\s*(\d+)\s*명이 똑같이 나누어', q['stem'].replace('$', ''))
        return R(int(m.group(1)), int(m.group(2)) * int(m.group(3))) if m else None

    @solver('분수의 덧셈·뺄셈(대분수·말하기)')
    def s_fracaddsub(q):
        raw = q['stem'].replace('$', '')
        raw = re.sub(r'<br>.*', '', raw, flags=re.S)
        m = re.match(r'\s*(\d+)\\frac\{(\d+)\}\{(\d+)\}\s*([+-])\s*(\d+)\\frac\{(\d+)\}\{(\d+)\}\s*를 계산', raw)
        if m:
            a = int(m.group(1)) + R(int(m.group(2)), int(m.group(3))); b = int(m.group(5)) + R(int(m.group(6)), int(m.group(7)))
            return a + b if m.group(4) == '+' else a - b
        m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}\s*L?\s*있었어요.*?\\frac\{(\d+)\}\{(\d+)\}\s*L?\s*를 마셨다면 남은', raw)
        if m: return R(int(m.group(1)), int(m.group(2))) - R(int(m.group(3)), int(m.group(4)))
        return None

    @solver('분수만큼(전체의 a/b)')
    def s_fracof(q):
        m = re.search(r'(?:[가-힣]+)\s*(\d+)\s*개의\s*\\frac\{(\d+)\}\{(\d+)\}\s*는 몇 개', q['stem'].replace('$', ''))
        return R(int(m.group(1)) * int(m.group(2)), int(m.group(3))) if m else None

    @solver('규칙: 타일 둘레·성냥개비·관계식')
    def s_rules(q):
        raw = q['stem'].replace('$', '')
        m = re.search(r'타일을\s*1\s*개,\s*2\s*개,\s*3\s*개.*?둘레가\s*([\d,\s]+),\s*\\dots.*?타일\s*(\d+)\s*개를 붙였을 때', raw)
        if m:
            v = [int(x) for x in re.findall(r'\d+', m.group(1))]
            d = v[1] - v[0]
            return Int(v[0] + (int(m.group(2)) - 1) * d) if len(v) >= 2 and all(v[i + 1] - v[i] == d for i in range(len(v) - 1)) else None
        m = re.search(r'삼각형을\s*1\s*개 만들 때 성냥개비가\s*3\s*개 필요해요\. 삼각형을\s*(\d+)\s*개 만들면.*\(삼각형을 따로따로', raw)
        if m: return Int(3 * int(m.group(1)))
        m = re.search(r'삼각형을\s*1\s*개 만들 때 성냥개비가\s*3\s*개 필요해요\. 삼각형을\s*(\d+)\s*개 만들면.*\(삼각형을 이어서', raw)
        if m: return Int(2 * int(m.group(1)) + 1)
        m = re.search(r'△\s*=\s*\\square\s*\\times\s*(\d+).*?\\square\s*=\s*(\d+)\s*일 때', raw)
        if m: return Int(int(m.group(1)) * int(m.group(2)))
        return None

    @solver('지름→반지름')
    def s_radius(q):
        m = re.search(r'지름이\s*(\d+)\s*cm\s*인 원의 반지름', _plain(q))
        return R(int(m.group(1)), 2) if m else None
