"""bank-verify.py 추가 풀이기 16: 3세대 문장형·창의 문제(시드 Z…). 엔진 코드를 쓰지 않고 지문만 읽어 방정식·열거로 다시 풀어요. install(globals()) 로 등록돼요."""
import re
import math
import sympy as sp


def install(G):
    solver = G['solver']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        t = re.sub(r'\\text\{([^}]*)\}', r'\1', t)
        return t.replace('\\%', '%').replace('^\\circ', '°').strip()

    def I(s): return int(s)

    @solver('[3세대] 문장형 · 창의·사고(초등)')
    def s_gen3_elem(q):
        t = mt(q)
        x = sp.Symbol('x')
        m = re.search(r'한 상자에\s*(\d+)\s*개씩 들어 있는 과자를\s*(\d+)\s*상자 샀습니다\. 그중\s*(\d+)\s*개를 동생에게 주고, 남은 과자를\s*(\d+)\s*명이 똑같이 나누어', t)
        if m:
            a, b, c, d = map(I, m.groups()); return R(a * b - c, d)
        m = re.search(r'한 자루에\s*(\d+)\s*원인 연필\s*(\d+)\s*자루와 한 개에\s*(\d+)\s*원인 지우개\s*(\d+)\s*개를 사고\s*(\d+)\s*원을 냈습니다', t)
        if m:
            a, b, c, d, e = map(I, m.groups()); return Int(e - (a * b + c * d))
        m = re.search(r'^(\d+)명의 학생이 버스를 타고.*버스 한 대에는\s*(\d+)\s*명까지 탈 수 있을 때, 필요한 버스는 최소', t)
        if m:
            n, k = I(m.group(1)), I(m.group(2)); buses = 0; left = n
            while left > 0: left -= k; buses += 1
            return Int(buses)
        m = re.search(r'사탕이 모두\s*(\d+)\s*개 있습니다\. 한 봉지에\s*(\d+)\s*개씩 가득 채워 담아 판다면, 봉지에 담지 못하고 남는', t)
        if m: return Int(I(m.group(1)) % I(m.group(2)))
        m = re.search(r'오전\s*(\d+)\s*시\s*(\d+)\s*분에 출발하여 오후\s*(\d+)\s*시\s*(\d+)\s*분에 도착', t)
        if m:
            h1, m1, h2, m2 = map(I, m.groups()); return Int((h2 + 12) * 60 + m2 - (h1 * 60 + m1))
        m = re.search(r'모두\s*(\d+)\s*쪽입니다\. 어제는 전체의 \\frac\{1\}\{(\d+)\} 을 읽고, 오늘은 남은 쪽의 \\frac\{1\}\{(\d+)\} 을 읽었습니다', t)
        if m:
            T, a, b = map(I, m.groups()); left = T - R(T, a); return left - left * R(1, b)
        m = re.search(r'학생은 모두\s*(\d+)\s*명이고, 그중 남학생이 차지하는 비율이\s*(\d+)%', t)
        if m:
            n, p = I(m.group(1)), I(m.group(2)); return n - R(n * p, 100)
        m = re.search(r'세 과목의 평균 점수는\s*(\d+)\s*점입니다\. 국어가\s*(\d+)\s*점, 수학이\s*(\d+)\s*점일 때 영어', t)
        if m:
            a, k, mm = map(I, m.groups()); return Int(3 * a - k - mm)
        m = re.search(r'사탕\s*(\d+)\s*개와 초콜릿\s*(\d+)\s*개를 남김없이 똑같이 나누어, 최대한 많은 친구', t)
        if m: return Int(math.gcd(I(m.group(1)), I(m.group(2))))
        m = re.search(r'(\d+)\s*분마다 출발하는 버스와\s*(\d+)\s*분마다 출발하는 버스가 지금 동시에 출발했습니다', t)
        if m:
            a, b = I(m.group(1)), I(m.group(2)); k = 1
            while (k % a) or (k % b): k += 1
            return Int(k)
        m = re.search(r'정삼각형을\s*(\d+)\s*개 만들려면 성냥개비는 모두', t)
        if m and '3개, 2개를 만들 때는 5개' in t:
            n = I(m.group(1)); return Int(3 + 2 * (n - 1))
        m = re.search(r'^(\d+)명이 모두 서로 한 번씩 악수를 합니다', t)
        if m:
            n = I(m.group(1)); return Int(sum(1 for i in range(n) for j in range(i + 1, n)))
        m = re.search(r'^(\d+)개 팀이 토너먼트 방식', t)
        if m: return Int(I(m.group(1)) - 1)
        m = re.search(r'1부터\s*(\d+)\s*까지의 자연수 중에서\s*(\d+)\s*의 배수도\s*(\d+)\s*의 배수도 아닌 수', t)
        if m:
            n, a, b = map(I, m.groups()); return Int(sum(1 for i in range(1, n + 1) if i % a and i % b))
        m = re.search(r'어떤 수에\s*(\d+)\s*를 곱하고\s*(\d+)\s*를 더한 다음\s*(\d+)\s*로 나누었더니\s*(\d+)\s*가 되었습니다', t)
        if m:
            a, b, c, d = map(I, m.groups()); s = sp.solve((a * x + b) / c - d, x); return s[0] if s else None
        m = re.search(r'십의 자리 숫자가 일의 자리 숫자보다 크고, 두 숫자의 합이\s*(\d+)\s*인 두 자리 수는 모두 몇 개', t)
        if m:
            s_ = I(m.group(1)); return Int(sum(1 for n in range(10, 100) if n // 10 > n % 10 and n // 10 + n % 10 == s_))
        m = re.search(r'가로와 세로가 각각\s*(\d+)\s*칸인 정사각형 모양의 격자판', t)
        if m:
            n = I(m.group(1)); return Int(sum((n - k + 1) ** 2 for k in range(1, n + 1)))
        return None

    @solver('[3세대] 문장형 · 창의·사고(중등)')
    def s_gen3_mid(q):
        t = mt(q)
        x = sp.Symbol('x', positive=True)
        m = re.search(r'(\d+)km 떨어져 있습니다\. \S+는 시속\s*(\d+)km, \S+는 시속\s*(\d+)km 로 서로를 향해 동시에 출발', t)
        if m:
            D, v1, v2 = map(I, m.groups()); s = sp.solve((v1 + v2) * x - D, x); return s[0] if s else None
        m = re.search(r'농도가\s*(\d+)% 인 소금물\s*(\d+)g 에 물\s*(\d+)g 을 더 넣었습니다', t)
        if m:
            p, w, add = map(I, m.groups()); return R(p * w, w + add)
        m = re.search(r'혼자 하면\s*(\d+)\s*일, \S+가 혼자 하면\s*(\d+)\s*일이 걸립니다\. 두 사람이 함께', t)
        if m:
            a, b = I(m.group(1)), I(m.group(2)); return 1 / (R(1, a) + R(1, b))
        m = re.search(r'어른 입장료는\s*(\d+)\s*원, 어린이 입장료는\s*(\d+)\s*원입니다\. 어른과 어린이 합쳐서 모두\s*(\d+)\s*명이 입장했고 입장료 합계가\s*(\d+)\s*원', t)
        if m:
            pa, pc, n, tot = map(I, m.groups()); sol = [a for a in range(0, n + 1) if pa * a + pc * (n - a) == tot]
            return Int(sol[0]) if len(sol) == 1 else None
        m = re.search(r'한 개에\s*(\d+)\s*원인 사탕을 사고\s*(\d+)\s*원인 상자 하나에 담아 가려고 합니다\. 가진 돈이\s*(\d+)\s*원일 때', t)
        if m:
            p, q_, M = map(I, m.groups()); k = 0
            while q_ + p * (k + 1) <= M: k += 1
            return Int(k)
        m = re.search(r'가로의 길이가 세로의 길이보다\s*(\d+)m 더 길고, 넓이가\s*(\d+)m\^2 일 때', t)
        if m:
            d, A = I(m.group(1)), I(m.group(2)); s = sp.solve(x * (x + d) - A, x); return s[0] if len(s) == 1 else None
        m = re.search(r'1부터\s*(\d+)\s*까지의 자연수 중에서 약수의 개수가 홀수인 수', t)
        if m:
            n = I(m.group(1)); return Int(sum(1 for i in range(1, n + 1) if sum(1 for d in range(1, i + 1) if i % d == 0) % 2 == 1))
        m = re.search(r'두 눈의 합이\s*(\d+)\s*이상일 확률', t)
        if m:
            s_ = I(m.group(1)); return R(sum(1 for a in range(1, 7) for b in range(1, 7) if a + b >= s_), 36)
        m = re.search(r'^(\d+)명의 학생 중에서 회장 1명과 부회장 1명을 뽑으려고 합니다', t)
        if m:
            n = I(m.group(1)); return Int(sum(1 for a in range(n) for b in range(n) if a != b))
        m = re.search(r'하루에\s*(-?\d+)°C 씩 일정하게 내려가고 있습니다\. 오늘 낮 기온이\s*(-?\d+)°C 일 때,\s*(\d+)\s*일 뒤', t)
        if m:
            a, tt, k = map(I, m.groups()); return Int(tt - a * k)
        return None
