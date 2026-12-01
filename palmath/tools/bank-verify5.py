"""bank-verify.py 추가 풀이기 4: 비례·생활·그림 도형 읽기(SVG). install(globals()) 로 등록돼요."""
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
        return re.sub(r'\\text\{([^}]*)\}', r'\1', q['stem'].replace('$', '').replace('{,}', ''))

    def num(s): return sp.nsimplify(s, rational=True)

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

    def pts(s): return [tuple(float(v) for v in p.split(',')) for p in re.findall(r'[-\d.]+,[-\d.]+', s)]

    # ---------- 비례·생활 ----------
    @solver('비례·할인·연립(문장제)')
    def s_prop(q):
        t = mt(q).replace('\\%', '%')
        m = re.search(r'정가가\s*(\d+)\s*원인 물건을\s*(\d+)%\s*할인해서 팔아요', t)
        if m: return int(m.group(1)) * (100 - int(m.group(2))) / Int(100)
        m = re.search(r'연필\s*(\d+)\s*자루의 값이\s*(\d+)\s*원이에요\. 같은 연필\s*(\d+)\s*자루의 값', t)
        if m: return R(int(m.group(2)) * int(m.group(3)), int(m.group(1)))
        m = re.search(r'가로와 세로의 비가\s*(\d+)\s*:\s*(\d+)\s*인 직사각형에서 가로가\s*(\d+)cm\s*이면 세로', t)
        if m: return R(int(m.group(3)) * int(m.group(2)), int(m.group(1)))
        m = re.search(r'(\d+)개의 구슬을 지민이와 서준이가\s*(\d+)\s*:\s*(\d+)\s*로 나누어', t)
        if m: return R(int(m.group(1)) * int(m.group(2)), int(m.group(2)) + int(m.group(3)))
        m = re.search(r'닭과 토끼가 모두\s*(\d+)\s*마리 있고 다리의 수의 합이\s*(\d+)\s*개일 때, 토끼는 몇 마리', t)
        if m: return R(int(m.group(2)) - 2 * int(m.group(1)), 2)
        m = re.search(r'연필\s*x\s*자루와 지우개\s*y\s*개를 샀더니 모두\s*(\d+)\s*개이고 값은\s*(\d+)\s*원.*연필은 한 자루에\s*(\d+)\s*원, 지우개는 한 개에\s*(\d+)\s*원일 때 연필은 몇 자루', t)
        if m:
            n, tot, pa, pb = (int(v) for v in m.groups())
            X, Y = sp.symbols('X Y'); s = sp.solve([X + Y - n, pa * X + pb * Y - tot], [X, Y], dict=True)
            return s[0][X] if len(s) == 1 else None
        m = re.search(r'원그래프에서 A 는\s*(\d+)%,\s*B 는\s*(\d+)%\s*일 때 C 는 몇 %', t)
        if m: return Int(100 - int(m.group(1)) - int(m.group(2)))
        m = re.search(r'반지름이\s*(\d+)cm\s*인 원\s*(\d+)\s*개를 한 줄로 이어 붙였어요\. 전체 길이', t)
        if m: return Int(2 * int(m.group(1)) * int(m.group(2)))
        m = re.search(r'한 병에 물이\s*\\frac\{(\d+)\}\{(\d+)\}\s*L 씩 들어 있어요\.\s*(\d+)\s*병이면', t)
        if m: return R(int(m.group(1)) * int(m.group(3)), int(m.group(2)))
        m = re.search(r'1 m 의 무게가\s*(\d+(?:\.\d+)?)\s*kg 인 철근\s*(\d+)\s*m 의 무게', t)
        if m: return num(m.group(1)) * int(m.group(2))
        m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}\s*과\s*\\frac\{(\d+)\}\{(\d+)\}\s*을 통분할 때 공통분모가 될 수 있는 가장 작은 수', t)
        if m: return sp.ilcm(int(m.group(2)), int(m.group(4)))
        m = re.search(r'밑면의 가로가\s*(\d+)cm,\s*세로가\s*(\d+)cm\s*이고 부피가\s*(\d+)cm\^3\s*인 직육면체의 높이', t)
        if m: return R(int(m.group(3)), int(m.group(1)) * int(m.group(2)))
        m = re.search(r'반지름이\s*(\d+)cm\s*인 구를 위에서 본 모양의 넓이.*\\pi\s*=\s*(\d+(?:\.\d+)?)', t)
        if m: return num(m.group(2)) * int(m.group(1)) ** 2
        m = re.search(r'한 개에\s*(\d+)\s*원인 빵을 사려고 해요\. 상자 값\s*(\d+)\s*원을 합하여\s*(\d+)\s*원 이하로 사려면 빵을 최대', t)
        if m: return Int((int(m.group(3)) - int(m.group(2))) // int(m.group(1)))
        return None

    @solver('복리·적금·반올림')
    def s_compound(q):
        t = mt(q).replace('\\%', '%')
        m = re.search(r'원금\s*(\d+)\s*만 원을 연이율\s*(\d+)%\s*연복리로\s*(\d+)\s*년 예금할 때', t)
        v = None
        if m: v = int(m.group(1)) * (1 + R(int(m.group(2)), 100)) ** int(m.group(3))
        m2 = re.search(r'매년 초\s*(\d+)\s*만 원씩 연이율\s*(\d+)%\s*연복리로\s*(\d+)\s*년 동안 적립했을 때', t)
        if m2:
            r_ = R(int(m2.group(2)), 100); v = sum(int(m2.group(1)) * (1 + r_) ** k for k in range(1, int(m2.group(3)) + 1))
        if v is None: return None
        r_ = re.search(r'소수 (첫|둘)째 자리에서 반올림', t)
        if r_:
            d = 0 if r_.group(1) == '첫' else 1
            sc = 10 ** d
            return sp.floor(v * sc + R(1, 2)) / R(sc)
        return v

    @solver('확률 덧셈·E(X)')
    def s_prob2(q):
        t = full(q)
        m = re.search(r'P\(A\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\},\s*P\(B\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\},\s*P\(A \\cap B\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\}\s*일 때\s*P\(A \\cup B\)', t)
        if m:
            a, b, c, d, e, f = (int(v) for v in m.groups()); return R(a, b) + R(c, d) - R(e, f)
        if '확률분포가 다음과 같을 때' in t and 'E(X)' in t:
            tot = 0; ps = 0
            for xv, n, d in re.findall(r'P\(X=(-?\d+)\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\}', t):
                tot += int(xv) * R(int(n), int(d)); ps += R(int(n), int(d))
            return tot if ps == 1 else None
        return None

    @solver('삼각형·삼각비·호도법·주기')
    def s_geo_misc(q):
        t = mt(q)
        m = re.search(r'이등변삼각형 ABC 에서\s*AB\s*=\s*AC,\s*\\angle A\s*=\s*(\d+)\^\\circ\s*일 때\s*\\angle B', t)
        if m: return R(180 - int(m.group(1)), 2)
        m = re.search(r'빗변의 길이가\s*(\d+)cm\s*이고 한 변이\s*(\d+)cm\s*인 직각삼각형의 나머지 한 변', t)
        if m: return sp.sqrt(int(m.group(1)) ** 2 - int(m.group(2)) ** 2)
        m = re.search(r'빗변의 길이가\s*(\d+)\s*이고 한 예각이\s*(\d+)\^\\circ\s*인 직각삼각형에서 그 각의 밑변', t)
        if m: return sp.simplify(int(m.group(1)) * sp.cos(sp.rad(int(m.group(2)))))
        m = re.search(r'^(\d+)\^\\circ\s*를 호도법\(라디안\)으로 나타내면\?$', t.strip())
        if m: return R(int(m.group(1)), 180) * sp.pi
        m = re.search(r'함수\s*y\s*=\s*(\d+)\\sin\s*(\d+)x\s*의 주기', t)
        if m: return 2 * sp.pi / int(m.group(2))
        return None

    @solver('행렬식')
    def s_det(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '')
        m = re.search(r'A\s*=\s*\\begin\{pmatrix\}\s*(-?\d+)\s*&\s*(-?\d+)\s*\\\\\s*(-?\d+)\s*&\s*(-?\d+)\s*\\end\{pmatrix\}\s*일 때\s*ad - bc', t)
        if m:
            a, b, c, d = (int(v) for v in m.groups()); return Int(a * d - b * c)
        return None

    @solver('쌍곡선 점근선')
    def s_asym(q):
        m = re.search(r'쌍곡선\s*\\frac\{x\^2\}\{(\d+)\}\s*-\s*\\frac\{y\^2\}\{(\d+)\}\s*=\s*1\s*의 점근선의 방정식', mt(q))
        if not m: return None
        k = sp.sqrt(R(int(m.group(2)), int(m.group(1))))
        return f'y=\\pm {sp.latex(k)}x'

    # ---------- 그림 읽기 ----------
    @solver('색칠한 부분 분수(SVG 칸)')
    def s_shade(q):
        if '색칠한 부분을 분수로' not in mt(q): return None
        E = els(q)
        if not E: return None
        rects = [a for t, a, x in E if t == 'rect' and a.get('stroke') == '#5B3FD9']
        if not rects: return None
        shaded = [a for a in rects if a.get('fill') == '#7C5CFC']
        return R(len(shaded), len(rects))

    @solver('각의 종류(SVG 두 변)')
    def s_angle_kind(q):
        if '그림의 각은 예각, 직각, 둔각 중' not in mt(q): return None
        E = els(q)
        if not E: return None
        ls = [a for t, a, x in E if t == 'line' and a.get('stroke') == '#5B3FD9']
        if len(ls) != 2: return None
        o = (float(ls[0]['x1']), float(ls[0]['y1']))
        if (float(ls[1]['x1']), float(ls[1]['y1'])) != o: return None
        v = [(float(a['x2']) - o[0], float(a['y2']) - o[1]) for a in ls]
        ang = math.degrees(math.acos((v[0][0] * v[1][0] + v[0][1] * v[1][1]) / (math.hypot(*v[0]) * math.hypot(*v[1]))))
        if abs(ang - 90) < 0.6: return '직각'
        return '예각' if ang < 90 else '둔각'

    @solver('직각삼각형·삼각형 넓이(그림 글자)')
    def s_fig_tri(q):
        t = mt(q)
        E = els(q)
        if not E: return None
        labels = [x for tg, a, x in E if tg == 'text' and x]
        cm = [int(v) for v in (re.fullmatch(r'(\d+)cm', s_) and re.fullmatch(r'(\d+)cm', s_).group(1) for s_ in labels) if v]
        if '직각삼각형에서 빗변의 길이' in t and len(cm) == 2 and 'x' in labels:
            return sp.sqrt(cm[0] ** 2 + cm[1] ** 2)
        if '삼각형의 넓이는 몇' in t and len(cm) == 2:
            return R(cm[0] * cm[1], 2)
        return None

    @solver('사각형 이름(SVG 변·각)')
    def s_quad_name(q):
        if '그림과 같은 사각형의 이름은' not in mt(q): return None
        E = els(q)
        if not E: return None
        polys = [a for t, a, x in E if t == 'polygon']
        if len(polys) != 1: return None
        p = pts(polys[0]['points'])
        if len(p) != 4: return None
        v = [(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]) for i in range(4)]
        ln = [math.hypot(*a) for a in v]
        par = lambda a, b: abs(a[0] * b[1] - a[1] * b[0]) < 1e-6 * math.hypot(*a) * math.hypot(*b) + 1e-6
        pa, pb = par(v[0], v[2]), par(v[1], v[3])
        right = abs(v[0][0] * v[1][0] + v[0][1] * v[1][1]) < 1e-3 * ln[0] * ln[1] + 1e-6
        eqs = all(abs(l - ln[0]) < 0.02 for l in ln)
        if pa and pb:
            if right and eqs: return '정사각형'
            if right: return '직사각형'
            if eqs: return '마름모'
            return '평행사변형'
        if pa or pb: return '사다리꼴'
        return None
