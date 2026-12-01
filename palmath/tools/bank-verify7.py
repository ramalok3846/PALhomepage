"""bank-verify.py 추가 풀이기 6. install(globals()) 로 등록돼요."""
import re
import math
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t)

    def num(s): return sp.nsimplify(s, rational=True)

    def mats(t):
        out = []
        for body in re.findall(r'\\begin\{pmatrix\}(.*?)\\end\{pmatrix\}', t, flags=re.S):
            out.append([[num(c.strip()) for c in r.split('&')] for r in body.split('\\\\') if r.strip()])
        return out

    @solver('행렬 응용(판매량·가중 점수)')
    def s_aidata(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '')
        ms = mats(t)
        m = re.search(r'두 달 동안\s*(\d+)번 지점의 상품\s*(\d+)의 총 판매량', t)
        if m and len(ms) == 2:
            i, j = int(m.group(1)) - 1, int(m.group(2)) - 1; return ms[0][i][j] + ms[1][i][j]
        m = re.search(r'반영 비율이\s*\((\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)\)\s*일 때\s*(\d+)번째 학생의 최종 점수', t)
        if m and len(ms) == 1:
            row = ms[0][int(m.group(3)) - 1]; return row[0] * num(m.group(1)) + row[1] * num(m.group(2))
        return None

    @solver('삼각비 sin')
    def s_sin(q):
        m = re.search(r'\\angle C\s*=\s*90\^\\circ,\s*\\overline\{BC\}\s*=\s*(\d+),\s*\\overline\{AC\}\s*=\s*(\d+),\s*\\overline\{AB\}\s*=\s*(\d+)\s*일 때\s*\\sin A', mt(q))
        if not m or int(m.group(1)) ** 2 + int(m.group(2)) ** 2 != int(m.group(3)) ** 2: return None
        return R(int(m.group(1)), int(m.group(3)))

    @solver('수·반올림·단위 묶음')
    def s_num3(q):
        t = mt(q)
        m = re.search(r'^(\d+)\s*억은\s*1\s*만이 몇 개', t.strip())
        if m: return Int(int(m.group(1)) * 10000)
        m = re.search(r'^(\d+)\s*를\s*(일|십|백|천)의 자리까지 나타내려고 합니다\. 반올림하면', t.strip())
        if m:
            k = {'일': 0, '십': 1, '백': 2, '천': 3}[m.group(2)]; n = int(m.group(1)); u = 10 ** k
            return Int(((n + u // 2) // u) * u)
        m = re.search(r'큰 원의 반지름은\s*(\d+)cm,\s*작은 원의 반지름은\s*(\d+)cm\s*예요\. 두 원을 겹치지 않게 붙였을 때 두 원의 중심 사이의 거리', t)
        if m: return Int(int(m.group(1)) + int(m.group(2)))
        m = re.search(r'^(\d+)\s*:\s*(\d+)\s*=\s*(\d+)\s*:\s*\\square', t.strip())
        if m: return R(int(m.group(2)) * int(m.group(3)), int(m.group(1)))
        return None

    @solver('배수 고르기')
    def s_multiple(q):
        m = re.search(r'다음 중\s*(\d+)\s*의 배수는 어느 것인가요', mt(q))
        if not m or not q.get('choices'): return None
        idx = []
        for i, c in enumerate(q['choices']):
            v = re.search(r'\d+', c.replace('{,}', ''))
            if not v: return None
            if int(v.group(0)) % int(m.group(1)) == 0: idx.append(i)
        return ('IDX', idx[0]) if len(idx) == 1 else None

    @solver('기하 공식(현·거리·직선)')
    def s_geo7(q):
        t = mt(q)
        m = re.search(r'반지름이\s*(\d+)cm\s*인 원에서 중심으로부터\s*(\d+)cm\s*떨어진 현의 길이', t)
        if m: return 2 * sp.sqrt(int(m.group(1)) ** 2 - int(m.group(2)) ** 2)
        m = re.search(r'점\s*\((-?\d+),\s*(-?\d+)\)\s*에서 직선\s*(-?\d*)x\s*([+-])\s*(\d*)y\s*([+-])\s*(\d+)\s*=\s*0\s*까지의 거리', t)
        if m:
            a = int(m.group(3) or 1) if m.group(3) not in ('-',) else -1
            b = int(m.group(5) or 1) * (1 if m.group(4) == '+' else -1); c0 = int(m.group(7)) * (1 if m.group(6) == '+' else -1)
            return abs(a * int(m.group(1)) + b * int(m.group(2)) + c0) / sp.sqrt(a * a + b * b)
        m = re.search(r'\\theta\s*가 제1사분면의 각이고\s*\\sin\\theta\s*=\s*\\frac\{(\d+)\}\{(\d+)\}\s*일 때\s*\\cos\\theta', t)
        if m: s = R(int(m.group(1)), int(m.group(2))); return sp.sqrt(1 - s * s)
        m = re.search(r'\|x\s*([+-])\s*(\d+)\|\s*<\s*(\d+)\s*를 만족하는 정수\s*x\s*의 개수', t)
        if m:
            a = int(m.group(2)) * (1 if m.group(1) == '+' else -1); b = int(m.group(3))
            return Int(len([v for v in range(-300, 300) if abs(v + a) < b]))
        m = re.search(r'서로 다른\s*(\d+)\s*개의 점 중 어느 세 점도 한 직선 위에 있지 않을 때, 두 점을 지나는 직선은 모두 몇', t)
        if m: return sp.binomial(int(m.group(1)), 2)
        m = re.search(r'평행한 두 직선.*\\angle a\s*=\s*(\d+)\^\\circ\s*일 때\s*\\angle b\s*의 크기는\?\s*\((동위각|엇각|동측내각)\)', t)
        if m: return Int(int(m.group(1))) if m.group(2) != '동측내각' else Int(180 - int(m.group(1)))
        return None

    @solver('방정식 문장제(나이·연속수·정비례)')
    def s_word7(q):
        t = mt(q)
        m = re.search(r'연속하는 두 자연수의 합이\s*(\d+)\s*일 때, 두 수 중 큰 수', t)
        if m: n = int(m.group(1)); return R(n + 1, 2) if n % 2 else None
        m = re.search(r'형은 동생보다\s*(\d+)\s*살 많고 두 사람의 나이의 합은\s*(\d+)\s*살이에요\. 동생의 나이', t)
        if m: return R(int(m.group(2)) - int(m.group(1)), 2)
        m = re.search(r'y\s*가\s*x\s*에 정비례하고\s*x\s*=\s*(-?\d+)\s*일 때\s*y\s*=\s*(-?\d+)\s*이에요.*x\s*=\s*(-?\d+)\s*일 때', t)
        if m: return R(int(m.group(2)), int(m.group(1))) * int(m.group(3))
        return None

    @solver('점근선 y=c')
    def s_asym2(q):
        m = re.search(r'함수\s*y\s*=\s*(\d+)\^x\s*\+\s*(\d+)\s*의 그래프의 점근선의 방정식', mt(q))
        return f'y={m.group(2)}' if m else None

    @solver('유리함수 점근선 교점')
    def s_rational_asym(q):
        m = re.search(r'유리함수\s*y\s*=\s*\\frac\{(-?\d+)\}\{x\s*([+-])\s*(\d+)\}\s*([+-])\s*(\d+)\s*의 두 점근선의 교점', mt(q))
        if not m: return None
        h = -int(m.group(3)) if m.group(2) == '+' else int(m.group(3)); k = int(m.group(5)) * (1 if m.group(4) == '+' else -1)
        return f'({h},{k})'
