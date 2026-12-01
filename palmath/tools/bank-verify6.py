"""bank-verify.py 추가 풀이기 5: 남은 유형 중 규칙이 분명한 것들. install(globals()) 로 등록돼요."""
import re
import math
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

    def mat_entries(t):
        out = []
        for body in re.findall(r'\\begin\{pmatrix\}(.*?)\\end\{pmatrix\}', t, flags=re.S):
            out.append([[num(c.strip()) for c in r.split('&')] for r in body.split('\\\\') if r.strip()])
        return out

    @solver('숫자가 나타내는 값·자리')
    def s_digit_value(q):
        t = mt(q)
        m = re.search(r'(\d+)\s*에서 숫자\s*(\d)\s*가 나타내는 값', t)
        if not m: return None
        n, d = m.group(1), m.group(2)
        pl = re.search(r'(십만|백만|천만|억|만|천|백|십|일)의 자리', t)
        k = {'일': 0, '십': 1, '백': 2, '천': 3, '만': 4, '십만': 5, '백만': 6, '천만': 7, '억': 8}[pl.group(1)] if pl else None
        if k is None or len(n) <= k or n[-1 - k] != d: return None
        return Int(int(d) * 10 ** k)

    @solver('분수 크기 비교(과/와)')
    def s_frac_cmp2(q):
        m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}\s*[와과]\s*\\frac\{(\d+)\}\{(\d+)\}\s*중 더 (큰|작은) 분수', mt(q))
        if not m: return None
        a, b = R(int(m.group(1)), int(m.group(2))), R(int(m.group(3)), int(m.group(4)))
        return max(a, b) if m.group(5) == '큰' else min(a, b)

    @solver('원·구·정다각형 공식')
    def s_circ(q):
        t = mt(q)
        m = re.search(r'반지름이\s*(\d+)cm\s*인 원의 지름', t)
        if m: return Int(2 * int(m.group(1)))
        m = re.search(r'반지름이\s*(\d+)cm\s*인 구의 겉넓이', t)
        if m: return 4 * int(m.group(1)) ** 2 * sp.pi
        m = re.search(r'지름이\s*(\d+)cm\s*인 원의 넓이를 구하세요\. \(원주율\s*(\d+(?:\.\d+)?)\)', t)
        if m: return num(m.group(2)) * R(int(m.group(1)), 2) ** 2
        m = re.search(r'원주가\s*(\d+(?:\.\d+)?)cm\s*인 원의 반지름.*원주율\s*(\d+(?:\.\d+)?)', t)
        if m: return num(m.group(1)) / (2 * num(m.group(2)))
        m = re.search(r'밑면의 반지름이\s*(\d+)cm\s*인 원기둥의 전개도에서 옆면의 가로 길이.*원주율\s*(\d+(?:\.\d+)?)', t)
        if m: return 2 * num(m.group(2)) * int(m.group(1))
        m = re.search(r'정(\d+)각형의 한 내각의 크기', t)
        if m: n = int(m.group(1)); return R(180 * (n - 2), n)
        m = re.search(r'한 외각의 크기가\s*(\d+)\^\\circ\s*인 정다각형은 정몇각형', t)
        if m: return R(360, int(m.group(1)))
        m = re.search(r'한 변이\s*(\d+)cm\s*인 정사각형의 넓이', t)
        if m: return Int(int(m.group(1)) ** 2)
        m = re.search(r'한 모서리의 길이가\s*(\d+)cm\s*인 정육면체의 부피', t)
        if m: return Int(int(m.group(1)) ** 3)
        m = re.search(r'반지름이\s*(\d+),\s*중심각이\s*\\frac\{\\pi\}\{(\d+)\}\s*인 부채꼴의 호의 길이', t)
        if m: return R(int(m.group(1)), int(m.group(2))) * sp.pi
        return None

    @solver('속력·비·비율')
    def s_ratio(q):
        t = mt(q).replace('\\%', '%')
        m = re.search(r'시속\s*(\d+)\s*km 로 갔다가 같은 길을 시속\s*(\d+)\s*km 로 돌아왔다\. 왕복 평균 속력', t)
        if m: a, b = int(m.group(1)), int(m.group(2)); return R(2 * a * b, a + b)
        m = re.search(r'비례식\s*(\d+)\s*:\s*(\d+)\s*=\s*\\square\s*:\s*(\d+)', t)
        if m: return R(int(m.group(1)) * int(m.group(3)), int(m.group(2)))
        m = re.search(r'기준량이\s*(\d+),\s*비교하는 양이\s*(\d+)\s*일 때 비율을 백분율', t)
        if m: return R(100 * int(m.group(2)), int(m.group(1)))
        m = re.search(r'^비\s*(\d+)\s*:\s*(\d+)\s*의 비율을 분수로', t.strip())
        if m: return R(int(m.group(1)), int(m.group(2)))
        m = re.search(r'(\d+)번의 경기에서\s*(\d+)번 이겼어요\. 승률은 몇 %', t)
        if m: return R(100 * int(m.group(2)), int(m.group(1)))
        m = re.search(r'주머니에 흰 공\s*(\d+)개와 빨간 공\s*(\d+)개가 들어 있어요.*흰 공일 가능성', t)
        if m: return R(int(m.group(1)), int(m.group(1)) + int(m.group(2)))
        m = re.search(r'닮은 두 도형의 닮음비가\s*(\d+):(\d+)\s*일 때 넓이의 비', t)
        if m: return f'{int(m.group(1)) ** 2}:{int(m.group(2)) ** 2}'
        return None

    @solver('일차방정식 x의 값(보조 수식 포함)')
    def s_lineq(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S)
        M = re.findall(r'\$([^$]+)\$', t)
        plain = re.sub(r'\$[^$]*\$', '$', t)
        if len(M) == 2 and re.fullmatch(r'[a-z]', M[1]) and '=' in M[0] and re.search(r'를 만족하는 \$ 의 값은', plain) and 'cases' not in M[0] and '\\log' not in M[0] and '\\sqrt' not in M[0] and '^{x' not in M[0]:
            v = sp.Symbol(M[1]); lhs, rhs = M[0].split('=', 1)
            sol = sp.solve(sp.Eq(P(lhs, **{M[1]: v}), P(rhs, **{M[1]: v})), v)
            return sol[0] if len(sol) == 1 else None
        return None

    @solver('삼각비·삼각형 각')
    def s_tri2(q):
        t = mt(q)
        m = re.search(r'\\angle x\s*와\s*(\d+)\^\\circ\s*의 합이 평각', t)
        if m: return Int(180 - int(m.group(1)))
        m = re.search(r'직각이등변삼각형.*\\tan 45\^\\circ\s*의 값', t)
        if m: return Int(1)
        m = re.search(r'\\angle C\s*=\s*90\^\\circ,\s*\\overline\{BC\}\s*=\s*(\d+),\s*\\overline\{AC\}\s*=\s*(\d+),\s*\\overline\{AB\}\s*=\s*(\d+)\s*일 때\s*\\cos A', t)
        if m: return R(int(m.group(2)), int(m.group(3))) if int(m.group(1)) ** 2 + int(m.group(2)) ** 2 == int(m.group(3)) ** 2 else None
        m = re.search(r'원에 내접하는 사각형 ABCD 에서\s*\\angle A\s*=\s*(\d+)\^\\circ\s*일 때\s*\\angle C', t)
        if m: return Int(180 - int(m.group(1)))
        m = re.search(r'AB 가 원의 지름이고 점 P 가 원 위의 점일 때\s*\\angle APB', t)
        if m: return Int(90)
        m = re.search(r'삼각형의 두 내각의 크기가\s*(\d+)\^\\circ,\s*(\d+)\^\\circ\s*일 때.*이웃하지 않는 외각', t)
        if m: return Int(int(m.group(1)) + int(m.group(2)))
        m = re.search(r'접점을 T 라 하자\. 반지름\s*\\overline\{OT\}\s*=\s*(\d+),\s*\\overline\{OP\}\s*=\s*(\d+)\s*일 때 접선의 길이', t)
        if m: return sp.sqrt(int(m.group(2)) ** 2 - int(m.group(1)) ** 2)
        m = re.search(r'직각삼각형 ABC 의 두 변의 길이가\s*(\d+)cm,\s*(\d+)cm\s*일 때 외접원의 반지름', t)
        if m: return sp.sqrt(int(m.group(1)) ** 2 + int(m.group(2)) ** 2) / 2
        return None

    @solver('확률·통계 단순 공식')
    def s_stat2(q):
        t = mt(q)
        m = re.search(r'서로 독립이고\s*P\(A\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\},\s*P\(B\)\s*=\s*\\frac\{(\d+)\}\{(\d+)\}\s*일 때\s*P\(A \\cap B\)', t)
        if m: return R(int(m.group(1)), int(m.group(2))) * R(int(m.group(3)), int(m.group(4)))
        m = re.search(r'N\((\d+),\s*(\d+)\^2\)\s*을 따를 때\s*X\s*=\s*(\d+)\s*를 표준화한 Z', t)
        if m: return R(int(m.group(3)) - int(m.group(1)), int(m.group(2)))
        m = re.search(r'모표준편차가\s*(\d+)\s*인 모집단에서 크기가\s*(\d+)\s*인 표본을.*표본평균.*표준편차', t)
        if m: return int(m.group(1)) / sp.sqrt(int(m.group(2)))
        return None

    @solver('수열·규칙 공식(삼각수·성냥개비)')
    def s_seq2(q):
        t = mt(q)
        m = re.search(r'삼각수\s*1,\s*3,\s*6,\s*10,\s*15,\s*\\dots\s*의 제\s*(\d+)\s*항', t)
        if m: n = int(m.group(1)); return Int(n * (n + 1) // 2)
        m = re.search(r'필요한 성냥개비는\s*(\d+)n\s*\+\s*(\d+)\s*개이다\.\s*n\s*=\s*(\d+)', t)
        if m: return Int(int(m.group(1)) * int(m.group(3)) + int(m.group(2)))
        return None

    @solver('행렬 성분·스칼라배')
    def s_mat2(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '')
        m = re.search(r'A\s*=\s*\\begin\{pmatrix\}.*?\\end\{pmatrix\}\s*일 때\s*(\d+)A\s*의 모든 성분의 합', t, flags=re.S)
        if m:
            ms = mat_entries(t)
            return int(m.group(1)) * sum(sum(r) for r in ms[0]) if ms else None
        m = re.search(r'a_\{ij\}\s*=\s*i\s*\+\s*j\s*일 때\s*a_\{(\d)(\d)\}', t)
        if m: return Int(int(m.group(1)) + int(m.group(2)))
        return None

    @solver('벡터 크기·접선·정사영·극값')
    def s_calc3(q):
        t = mt(q)
        m = re.search(r'\\vec\{a\}\s*=\s*\((-?\d+),\s*(-?\d+)\)\s*일 때\s*\|\\vec\{a\}\|', t)
        if m: return sp.sqrt(int(m.group(1)) ** 2 + int(m.group(2)) ** 2)
        m = re.search(r'넓이가\s*(\d+)\s*인 도형이 평면\s*\\alpha\s*와 이루는 각이\s*(\d+)\^\\circ\s*일 때.*정사영의 넓이', t)
        if m: return sp.simplify(int(m.group(1)) * sp.cos(sp.rad(int(m.group(2)))))
        m = re.search(r'원\s*x\^2\s*\+\s*y\^2\s*=\s*(\d+)\s*위의 점\s*\((-?\d+),\s*(-?\d+)\)\s*에서의 접선의 기울기', t)
        if m and int(m.group(2)) ** 2 + int(m.group(3)) ** 2 == int(m.group(1)) and int(m.group(3)) != 0:
            return R(-int(m.group(2)), int(m.group(3)))
        m = re.search(r'함수\s*f\(x\)\s*=\s*(.+?)\s*의 (극댓값|극솟값)은', t)
        if m:
            f = P(m.group(1)); cs = sp.solve(sp.diff(f, x), x)
            vals = [f.subs(x, c) for c in cs if c.is_real and (sp.diff(f, x, 2).subs(x, c) < 0) == (m.group(2) == '극댓값') and sp.diff(f, x, 2).subs(x, c) != 0]
            return vals[0] if len(vals) == 1 else None
        m = re.search(r'이차함수\s*y\s*=\s*(-?\d*)\((x [+-] \d+)\)\^2\s*([+-])\s*(\d+)\s*의 (최댓값|최솟값)', t)
        if m:
            a = int(m.group(1)) if m.group(1) not in ('', '-') else (-1 if m.group(1) == '-' else 1)
            if (a < 0) == (m.group(5) == '최댓값'): return Int(int(m.group(4)) * (1 if m.group(3) == '+' else -1))
        m = re.search(r'\|x\s*\+\s*(\d+)\|\s*<\s*(\d+)\s*를 만족하는 정수\s*x\s*의 개수', t)
        if m: a, b = int(m.group(1)), int(m.group(2)); return Int(len([v for v in range(-200, 200) if abs(v + a) < b]))
        m = re.search(r'\\log 2\s*=\s*(\d+\.\d+)\s*일 때\s*\\log (\d+)\s*의 값', t)
        if m:
            n = int(m.group(2)); k = int(math.log2(n))
            return k * num(m.group(1)) if 2 ** k == n else None
        return None

    @solver('순환소수(자리·분수)')
    def s_rec2(q):
        t = mt(q)
        m = re.search(r'^0\.\\dot\{(\d)\}\\dot\{(\d)\}\s*의 소수점 아래\s*(\d+)\s*번째 자리의 숫자', t.strip())
        if m: return Int(int(m.group(1 + (int(m.group(3)) - 1) % 2)))
        m = re.search(r'순환소수\s*0\.\\dot\{(\d)\}\\dot\{(\d)\}\s*를 분수로', t)
        if m: return R(int(m.group(1) + m.group(2)), 99)
        return None

    @solver('수 응용(곱·묶음·소수 판정)')
    def s_num2(q):
        t = mt(q)
        m = re.search(r'(\d+)\s*개씩 들어 있어요\.\s*[가-힣]+\s*(\d+)\s*개에는 [가-힣]+\s*모두 몇 개', t)
        if m: return Int(int(m.group(1)) * int(m.group(2)))
        m = re.search(r'[가-힣]+\s*(\d+)\s*개를\s*(\d+)\s*명에게 똑같이 나누어 주면 한 명이 몇 개씩', t)
        if m: return R(int(m.group(1)), int(m.group(2)))
        m = re.search(r'한 봉지에 사탕이\s*(\d+)\s*개씩\s*(\d+)\s*봉지 있고, 낱개로\s*(\d+)\s*개가 더 있어요', t)
        if m: return Int(int(m.group(1)) * int(m.group(2)) + int(m.group(3)))
        m = re.search(r'연속하는 두 자연수의 곱이\s*(\d+)\s*일 때 두 수의 합', t)
        if m:
            n = int(m.group(1)); a = [v for v in range(1, n + 1) if v * (v + 1) == n]
            return Int(2 * a[0] + 1) if len(a) == 1 else None
        m = re.search(r'^(\d+)\s*에 가장 작은 자연수\s*a\s*를 곱하여 어떤 자연수의 제곱', t.strip())
        if m:
            n = int(m.group(1)); f = sp.factorint(n); a = 1
            for p_, e in f.items():
                if e % 2: a *= p_
            return Int(a)
        m = re.search(r'^([A-Z]+)\s*의\s*(\d+)개의 문자를 모두 일렬로 나열', t.strip())
        if m:
            w = m.group(1)
            if len(w) != int(m.group(2)): return None
            from collections import Counter
            r_ = sp.factorial(len(w))
            for c in Counter(w).values(): r_ /= sp.factorial(c)
            return r_
        return None

    @solver('소수·유한소수 고르기(보기 판정)')
    def s_pick_choice(q):
        t = mt(q)
        if not q.get('choices'): return None
        if re.search(r'^다음 중 소수인 것은\?', t.strip()):
            idx = [i for i, c in enumerate(q['choices']) if re.fullmatch(r'\s*\$?\s*(\d+)\s*\$?\s*', c) and sp.isprime(int(re.search(r'\d+', c).group(0)))]
            return ('IDX', idx[0]) if len(idx) == 1 else None
        if re.search(r'유한소수로 나타낼 수 있는 분수는\?', t):
            idx = []
            for i, c in enumerate(q['choices']):
                m = re.search(r'\\frac\{(\d+)\}\{(\d+)\}', c)
                if not m: return None
                d = R(int(m.group(1)), int(m.group(2))).q
                for p_ in (2, 5):
                    while d % p_ == 0: d //= p_
                if d == 1: idx.append(i)
            return ('IDX', idx[0]) if len(idx) == 1 else None
        return None

    PARA_OK = {'두 쌍의 대변이 각각 평행하다': True, '두 쌍의 대변의 길이가 각각 같다': True, '한 쌍의 대변이 평행하고 그 길이가 같다': True, '두 대각선이 서로를 이등분한다': True,
               '두 대각선의 길이가 같다': False, '한 쌍의 대변이 평행하다': False}

    @solver('평행사변형이 되는 조건(지식표)')
    def s_para_cond(q):
        if '사각형이 평행사변형이 되는 조건을 모두 고르세요' not in mt(q) or not q.get('choices'): return None
        out = []
        for i, c in enumerate(q['choices']):
            k = re.sub(r'[\s$]', '', c)
            hit = [v for kk, v in PARA_OK.items() if re.sub(r'\s', '', kk) == k]
            if not hit: return None
            if hit[0]: out.append(i)
        return ('SET', tuple(out))

    @solver('부분적분·치환 정적분')
    def s_defint2(q):
        t = mt(q)
        m = re.search(r'\\int_(-?\d+)\^\{?(-?\d+)\}?\s*(.+?)\s*(?:\\,)?\s*dx\s*의 값을 구하세요', t)
        if not m: return None
        body = m.group(3).replace('\\,', '')
        body = re.sub(r'(?<![A-Za-z\\])xe\^', 'x*e^', body)
        f = P(re.sub(r'e\^\{?([^{}\s]+)\}?', r'exp(\1)', body))
        return sp.simplify(sp.integrate(f, (x, int(m.group(1)), int(m.group(2)))))
