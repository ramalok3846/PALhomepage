"""bank-verify.py 추가 풀이기 17: 4세대 문장형 문제(시드 W…). 엔진 코드를 쓰지 않고 지문만 읽어 방정식·열거로 다시 풀어요. install(globals()) 로 등록돼요."""
import re
import math
import sympy as sp


def install(G):
    solver = G['solver']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        t = re.sub(r'\\text\{([^}]*)\}', r'\1', t)
        return t.replace('\\%', '%').strip()

    def I(s): return int(s)
    def Dc(s): return sp.nsimplify(s, rational=True)

    @solver('[4세대] 문장형(초등)')
    def s_gen4_elem(q):
        t = mt(q)
        m = re.search(r'어제 물을\s*([\d.]+) L 사용했고, 오늘은 어제보다\s*([\d.]+) L 더 적게 사용했습니다', t)
        if m:
            a, b = Dc(m.group(1)), Dc(m.group(2)); return a + (a - b)
        m = re.search(r'리본 1m 의 값이\s*(\d+)\s*원입니다\. 이 리본을\s*([\d.]+) m 사면', t)
        if m: return I(m.group(1)) * Dc(m.group(2))
        m = re.search(r'피자 한 판을 똑같이\s*(\d+)\s*조각으로 나누었습니다\. \S+가\s*(\d+)\s*조각, \S+가\s*(\d+)\s*조각을 먹었다면 남은 피자', t)
        if m:
            d, x, y = map(I, m.groups()); return R(d - x - y, d)
        m = re.search(r'끈의 길이가\s*(\d+)\s*m\s*(\d+)\s*cm 입니다\. 이 끈을 똑같은 길이로\s*(\d+)\s*도막이 되게 자르면', t)
        if m:
            a, b, k = map(I, m.groups()); return R(100 * a + b, k)
        m = re.search(r'한 줄에\s*(\d+)\s*명씩\s*(\d+)\s*줄로 서 있습니다\. 여기에\s*(\d+)\s*명이 더 와서 모두 한 줄에\s*(\d+)\s*명씩 다시 설 때', t)
        if m:
            a, b, c, d = map(I, m.groups()); return R(a * b + c, d)
        m = re.search(r'의 아버지는\s*(\d+)\s*세입니다\. \S+는 아버지보다\s*(\d+)\s*세 어리고, \S+의 어머니는 아버지보다\s*(\d+)\s*세 어립니다', t)
        if m:
            a, b, c = map(I, m.groups()); return Int(abs((a - b) - (a - c)))
        m = re.search(r'연필을 낱개로는 팔지 않고\s*(\d+)\s*자루씩 묶어서만 파는 가게가 있습니다\. 연필이\s*(\d+)\s*자루 필요할 때', t)
        if m:
            k, n = I(m.group(1)), I(m.group(2)); b = 0
            while b * k < n: b += 1
            return Int(b)
        m = re.search(r'12월\s*(\d+)\s*일부터 12월\s*(\d+)\s*일까지 매일 문제집을 한 쪽씩 풀었습니다', t)
        if m:
            d1, d2 = I(m.group(1)), I(m.group(2)); return Int(len(range(d1, d2 + 1)))
        m = re.search(r'사탕\s*(\d+)\s*개를 (\S+)와 (\S+)가\s*(\d+)\s*:\s*(\d+)\s*로 나누어 가졌습니다\. \3가 가진 사탕', t)
        if m:
            n, a, b = I(m.group(1)), I(m.group(4)), I(m.group(5)); return R(n * b, a + b)
        m = re.search(r'어떤 프린터는\s*(\d+)\s*분 동안\s*(\d+)\s*장을 인쇄합니다\. 같은 빠르기로\s*(\d+)\s*분 동안', t)
        if m:
            mm, p, n = map(I, m.groups()); return R(p * n, mm)
        m = re.search(r'가로\s*(\d+)\s*m, 세로\s*(\d+)\s*m 인 직사각형 모양의 밭 둘레에\s*(\d+)\s*m 간격으로 말뚝을 박으려고 합니다\. 네 모퉁이', t)
        if m:
            a, b, d = map(I, m.groups()); return R(2 * (a + b), d)
        m = re.search(r'학생 5 명의 키의 평균이\s*(\d+)\s*cm 였습니다\. 한 명이 전학을 가자 나머지 4 명의 키의 평균이\s*(\d+)\s*cm', t)
        if m:
            a, b = I(m.group(1)), I(m.group(2)); return Int(5 * a - 4 * b)
        m = re.search(r'계단 모양으로 쌓습니다\.\s*(\d+)\s*줄까지 쌓으려면', t)
        if m and '첫째 줄에 1개, 둘째 줄에 2개' in t:
            n = I(m.group(1)); return Int(sum(range(1, n + 1)))
        return None

    @solver('[4세대] 문장형(중등)')
    def s_gen4_mid(q):
        t = mt(q)
        x = sp.Symbol('x', positive=True)
        m = re.search(r'시속\s*(\d+)km 로 걸어서 먼저 출발하고,\s*(\d+)\s*시간 뒤에 \S+가 같은 곳에서 같은 방향으로 시속\s*(\d+)km 로 자전거를 타고 출발했습니다', t)
        if m:
            v1, tt, v2 = map(I, m.groups()); s = sp.solve(v2 * x - v1 * (x + tt), x); return s[0] if s else None
        m = re.search(r'원가가\s*(\d+)\s*원인 물건에\s*(\d+)%\s*의 이익을 붙여 정가를 매겼습니다\. .*정가의\s*(\d+)%\s*를 할인하여', t)
        if m:
            c, p, qq = map(I, m.groups()); return R(c) * R(100 + p, 100) * R(100 - qq, 100)
        m = re.search(r'용돈의 \\frac\{1\}\{(\d+)\} 을 문구점에서 쓰고, 남은 돈의 \\frac\{1\}\{(\d+)\} 을 저금했더니\s*(\d+)\s*원이 남았습니다', t)
        if m:
            a, b, r = map(I, m.groups()); s = sp.solve(x * R(a - 1, a) * R(b - 1, b) - r, x); return s[0] if s else None
        m = re.search(r'두 수의 합은\s*(\d+)\s*입니다\. 큰 수는 작은 수의\s*(\d+)\s*배보다\s*(\d+)\s*만큼 더 큽니다\. 큰 수를', t)
        if m:
            s_, k, d = map(I, m.groups()); sol = sp.solve(x + (k * x + d) - s_, x); return (k * sol[0] + d) if sol else None
        m = re.search(r'기본요금이\s*(\d+)\s*원이고 통화 1분마다\s*(\d+)\s*원이 더해지며, 요금제 B 는 기본요금이\s*(\d+)\s*원이고 통화 1분마다\s*(\d+)\s*원이 더해집니다', t)
        if m:
            a, p, b, qq = map(I, m.groups()); k = 0
            while not (b + qq * k < a + p * k): k += 1
            return Int(k)
        m = re.search(r'수학 시험을\s*(\d+)\s*번 보았더니 평균이\s*(\d+)\s*점이었습니다\. 다음 시험까지 합친\s*(\d+)\s*번의 평균을\s*(\d+)\s*점 이상', t)
        if m:
            n, avg, n2, goal = map(I, m.groups()); k = 0
            while (avg * n + k) < goal * n2: k += 1
            return Int(k)
        m = re.search(r'길이가\s*(\d+)m 인 사다리를 벽에서\s*(\d+)m 떨어진 바닥에 세웠더니', t)
        if m:
            L, d = I(m.group(1)), I(m.group(2)); h2 = L * L - d * d; h = math.isqrt(h2); return Int(h) if h * h == h2 else None
        return None

    @solver('[4세대] 문장형(고등)')
    def s_gen4_high(q):
        t = mt(q)
        m = re.search(r'첫째 줄에는\s*(\d+)\s*석이 있고, 뒷줄로 갈수록 한 줄마다\s*(\d+)\s*석씩 늘어납니다\. 모두\s*(\d+)\s*줄', t)
        if m:
            a, d, n = map(I, m.groups()); return Int(sum(a + d * k for k in range(n)))
        m = re.search(r'원금\s*(\d+)\s*원을 연이율 10% 의 복리로\s*(\d+)\s*년 동안 예금했습니다', t)
        if m:
            P, n = I(m.group(1)), I(m.group(2)); return R(P) * R(11, 10) ** n
        m = re.search(r'^(\d+)명의 학생이 한 줄로 서서 기념 사진을 찍으려고 합니다\. 그중 특정한 두 학생은 반드시 이웃해서', t)
        if m:
            n = I(m.group(1)); return Int(sum(1 for p in __import__('itertools').permutations(range(n)) if abs(p.index(0) - p.index(1)) == 1))
        m = re.search(r'A 기계가 전체 제품의\s*(\d+)%, B 기계가 나머지\s*(\d+)% 를 만듭니다\. A 기계가 만든 제품의 불량률은\s*(\d+)%, B 기계가 만든 제품의 불량률은\s*(\d+)%', t)
        if m:
            a, b, p, qq = map(I, m.groups()); return R(a * p, a * p + b * qq)
        m = re.search(r'h\(t\) = -5t\^2 \+\s*(\d+)t \(m\) 라고 합니다\. 던진 지\s*(\d+)\s*초 후의 순간 속도', t)
        if m:
            v, t0 = I(m.group(1)), I(m.group(2)); tt = sp.Symbol('t'); return sp.diff(-5 * tt ** 2 + v * tt, tt).subs(tt, t0)
        return None
