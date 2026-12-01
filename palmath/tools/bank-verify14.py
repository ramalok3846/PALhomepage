"""bank-verify.py 추가 풀이기 13: 새 문제 틀 2차(확장 시드 X…)용 풀이기. 엔진 코드를 쓰지 않고 지문만 읽어 다시 풀어요. install(globals()) 로 등록돼요."""
import re
import math
import sympy as sp


def install(G):
    solver = G['solver']; P = G['P']; x = G['x']
    Int = sp.Integer; R = sp.Rational

    def mt(q):
        t = re.sub(r'<br>.*', '', q['stem'], flags=re.S).replace('$', '').replace('{,}', '')
        return re.sub(r'\\text\{([^}]*)\}', r'\1', t).strip()

    @solver('[새 틀 2차] 경우의 수·로그·삼각·금융')
    def s_new2_high(q):
        t = mt(q)
        m = re.search(r'^(\d+)명의 학생 중에서 회장 1명, 부회장\s*(\d+)명을 뽑는 방법의 수는\?\s*\(부회장끼리는 구별하지 않는다\)', t)
        if m: n, k = int(m.group(1)), int(m.group(2)); return n * sp.binomial(n - 1, k)
        m = re.search(r'^서로 다른 모자\s*(\d+)개와 서로 다른 신발\s*(\d+)켤레', t)
        if m: return int(m.group(1)) * int(m.group(2))
        m = re.search(r'^_\{(\d+)\}\\mathrm\{C\}_\{(\d+)\}\s*의 값은', t)
        if m: return sp.binomial(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^_\{(\d+)\}\\mathrm\{P\}_\{(\d+)\}\s*의 값은', t)
        if m: return sp.ff(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^_\{(\d+)\}\\mathrm\{C\}_\{(\d+)\}\s*=\s*_\{\1\}\\mathrm\{C\}_\{k\}\s*를 만족하는\s*k\s*중\s*k \\ne \2\s*인 값', t)
        if m: return int(m.group(1)) - int(m.group(2))
        m = re.search(r'^(\d+)개의 서로 다른 문자를 일렬로 나열하는 방법의 수', t)
        if m: return sp.factorial(int(m.group(1)))
        m = re.search(r'^(\d+)명 중 대표\s*3명을 뽑는 방법의 수', t)
        if m: return sp.binomial(int(m.group(1)), 3)
        m = re.search(r'^\\log_\{(\d+)\}\s*(\d+)\s*의 값은', t)
        if m: return sp.log(int(m.group(2)), int(m.group(1)))
        m = re.search(r'^\\log_\{(\d+)\}\s*(\d+)\s*\+\s*\\log_\{\1\}\s*(\d+)\s*의 값은', t)
        if m: return sp.log(int(m.group(2)), int(m.group(1))) + sp.log(int(m.group(3)), int(m.group(1)))
        m = re.search(r'^(\d+)\^\{x\}\s*=\s*(\d+)\s*을 만족하는\s*x\s*의 값', t)
        if m: return sp.log(int(m.group(2)), int(m.group(1)))
        m = re.search(r'^\(\\sqrt\{(\d+)\}\)\^\{(\d+)\}\s*의 값은', t)
        if m: return sp.sqrt(int(m.group(1))) ** int(m.group(2))
        m = re.search(r'^(\d+)\^\\circ\s*를 호도법\(라디안\)으로 나타낸 값은\s*\\frac\{a\}\{b\}\\pi\s*이다\.\s*a \+ b', t)
        if m: r_ = R(int(m.group(1)), 180); return r_.p + r_.q
        m = re.search(r'^함수\s*y\s*=\s*(\d+)\\sin x\s*\+\s*(\d+)\s*의 최댓값', t)
        if m: return int(m.group(1)) + int(m.group(2))
        m = re.search(r'^함수\s*y\s*=\s*(\d+)\\cos x\s*-\s*(\d+)\s*의 최솟값', t)
        if m: return -int(m.group(1)) - int(m.group(2))
        m = re.search(r'^함수\s*y\s*=\s*\\sin\((\d+)x\)\s*의 주기는\s*\\frac\{a\}\{b\}\\pi', t)
        if m: r_ = R(2, int(m.group(1))); return r_.p + r_.q
        m = re.search(r'^원금\s*(\d+)\s*만 원을 연이율\s*(\d+)\\%\s*단리로\s*(\d+)\s*년 예금할 때, 이자\(만 원\)', t)
        if m: return R(int(m.group(1)) * int(m.group(2)) * int(m.group(3)), 100)
        m = re.search(r'^첫째 달에\s*(\d+)\s*만 원을 저금하고 매달\s*(\d+)\s*만 원씩 저금액을 늘릴 때,\s*(\d+)\s*번째 달의 저금액', t)
        if m: return int(m.group(1)) + (int(m.group(3)) - 1) * int(m.group(2))
        m = re.search(r'^첫째 해 수입이\s*(\d+)\s*억 원이고 매년\s*(\d+)\s*배씩 늘어나는 회사의\s*(\d+)\s*년째 수입', t)
        if m: return int(m.group(1)) * int(m.group(2)) ** (int(m.group(3)) - 1)
        return None

    @solver('[새 틀 2차] 소수·약수·삼각비·확률(중등)')
    def s_new2_mid(q):
        t = mt(q)
        m = re.search(r'^(\d+)\s*의 약수의 개수는', t)
        if m: return Int(len(sp.divisors(int(m.group(1)))))
        m = re.search(r'^(\d+)\s*이하의 소수의 개수는', t)
        if m: return Int(sp.primepi(int(m.group(1))))
        m = re.search(r'^두 수\s*(\d+)\s*와\s*(\d+)\s*의 최대공약수는', t)
        if m: return sp.igcd(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^두 수\s*(\d+)\s*와\s*(\d+)\s*의 최소공배수는', t)
        if m: return sp.ilcm(int(m.group(1)), int(m.group(2)))
        m = re.search(r'^(\d+)\s*의 모든 소인수의 합은', t)
        if m: return Int(sum(sp.factorint(int(m.group(1))).keys()))
        m = re.search(r'^직각삼각형 ABC 에서\s*\\angle C = 90\^\\circ,\s*\\overline\{BC\} = (\d+),\s*\\overline\{AC\} = (\d+),\s*\\overline\{AB\} = (\d+)\s*일 때 \\sin A', t)
        if m and int(m.group(1)) ** 2 + int(m.group(2)) ** 2 == int(m.group(3)) ** 2: return R(int(m.group(1)), int(m.group(3)))
        m = re.search(r'^\\sin (\d+)\^\\circ\s*\+\s*\\cos (\d+)\^\\circ\s*의 값은', t)
        if m: return sp.simplify(sp.sin(sp.rad(int(m.group(1)))) + sp.cos(sp.rad(int(m.group(2)))))
        m = re.search(r'^직각이등변삼각형에서 직각을 낀 한 변의 길이가\s*(\d+)cm\s*이다\. 이 삼각형의 넓이', t)
        if m: return R(int(m.group(1)) ** 2, 2)
        if re.search(r'^서로 다른 주사위 두 개를 동시에 던질 때, 두 눈이 같을 확률', t): return R(1, 6)
        m = re.search(r'^빨간 공\s*(\d+)\s*개, 파란 공\s*(\d+)\s*개가 들어 있는 주머니에서 한 개를 꺼낼 때, 빨간 공이 아닐 확률', t)
        if m: return R(int(m.group(2)), int(m.group(1)) + int(m.group(2)))
        m = re.search(r'^동전\s*(\d+)\s*개를 동시에 던질 때, 적어도 한 개는 앞면이 나올 확률', t)
        if m: return 1 - R(1, 2 ** int(m.group(1)))
        return None

    @solver('[새 틀 2차] 초등: 측정·시각·수·원·사각형·이동·회전체')
    def s_new2_elem(q):
        t = mt(q)
        m = re.search(r'^무게가\s*(\d+)kg\s*(\d+)g\s*인 물건의 무게는 모두 몇 g', t)
        if m: return int(m.group(1)) * 1000 + int(m.group(2))
        m = re.search(r'^물의 양이\s*(\d+)L\s*(\d+)mL\s*일 때, 모두 몇 mL', t)
        if m: return int(m.group(1)) * 1000 + int(m.group(2))
        m = re.search(r'^(\d+)cm\s*는 몇 mm', t)
        if m: return int(m.group(1)) * 10
        m = re.search(r'^길이가\s*(\d+)m\s*인 끈을\s*(\d+)cm\s*씩 자르면 모두 몇 도막', t)
        if m: return R(int(m.group(1)) * 100, int(m.group(2)))
        m = re.search(r'^(\d+)\s*시간\s*(\d+)\s*분과\s*(\d+)\s*시간\s*(\d+)\s*분을 합하면 모두 몇 분', t)
        if m: a, b, d, e = (int(v) for v in m.groups()); return (a + d) * 60 + b + e
        m = re.search(r'^(\d+)시 (\d+)분부터 (\d+)시 (\d+)분까지는 모두 몇 분', t)
        if m: a, b, d, e = (int(v) for v in m.groups()); return (d * 60 + e) - (a * 60 + b)
        m = re.search(r'^오전 (\d+)시부터 오후 (\d+)시까지는 모두 몇 시간', t)
        if m: return 12 - int(m.group(1)) + int(m.group(2))
        m = re.search(r'^(\d+)일은 모두 몇 시간', t)
        if m: return int(m.group(1)) * 24
        m = re.search(r'^(\d+)\s*보다\s*(\d+)\s*큰 수는 얼마', t)
        if m: return int(m.group(1)) + int(m.group(2))
        m = re.search(r'^(\d+)\s*보다\s*(\d+)\s*작은 수는 얼마', t)
        if m: return int(m.group(1)) - int(m.group(2))
        m = re.search(r'^(\d+)\s*부터\s*10\s*씩 뛰어 세었을 때\s*(\d+)\s*번째 수', t)
        if m: return int(m.group(1)) + (int(m.group(2)) - 1) * 10
        m = re.search(r'^(\d+)\s*와\s*(\d+)\s*사이에 있는 수는 모두 몇 개', t)
        if m: return int(m.group(2)) - int(m.group(1)) - 1
        m = re.search(r'^십의 자리 숫자가\s*(\d+),\s*일의 자리 숫자가\s*(\d+)\s*인 두 자리 수', t)
        if m: return int(m.group(1)) * 10 + int(m.group(2))
        m = re.search(r'^반지름이\s*(\d+)cm\s*인 원의 넓이는 몇 cm\^2 인가요\? \(원주율은\s*(3|3\.14)\)', t)
        if m: return int(m.group(1)) ** 2 * sp.Rational(m.group(2))
        m = re.search(r'^지름이\s*(\d+)cm\s*인 원의 넓이는 몇 cm\^2 인가요\? \(원주율은\s*(3|3\.14)\)', t)
        if m: return sp.Rational(m.group(2)) * R(int(m.group(1)), 2) ** 2
        m = re.search(r'^가로가\s*(\d+)cm,\s*세로가\s*(\d+)cm\s*인 직사각형의 넓이는', t)
        if m: return int(m.group(1)) * int(m.group(2))
        m = re.search(r'^한 변이\s*(\d+)cm\s*인 정사각형의 둘레는', t)
        if m: return 4 * int(m.group(1))
        m = re.search(r'^밑변이\s*(\d+)cm,\s*높이가\s*(\d+)cm\s*인 평행사변형의 넓이', t)
        if m: return int(m.group(1)) * int(m.group(2))
        m = re.search(r'^윗변이\s*(\d+)cm,\s*아랫변이\s*(\d+)cm,\s*높이가\s*(\d+)cm\s*인 사다리꼴의 넓이', t)
        if m: return R((int(m.group(1)) + int(m.group(2))) * int(m.group(3)), 2)
        m = re.search(r'^두 대각선의 길이가\s*(\d+)cm,\s*(\d+)cm\s*인 마름모의 넓이', t)
        if m: return R(int(m.group(1)) * int(m.group(2)), 2)
        m = re.search(r'^정(\d+)각형의 대칭축은 모두 몇 개', t)
        if m: return int(m.group(1))
        m = re.search(r'^정(\d+)각형의 한 외각의 크기는 몇 도', t)
        if m: return R(360, int(m.group(1)))
        m = re.search(r'^점\s*\((-?\d+),\s*(-?\d+)\)\s*를\s*x\s*축의 방향으로\s*(\d+)\s*만큼 평행이동한 점의\s*x\s*좌표', t)
        if m: return int(m.group(1)) + int(m.group(3))
        m = re.search(r'^밑면의 반지름이\s*(\d+)cm,\s*높이가\s*(\d+)cm\s*인 원기둥의 옆면의 넓이는.*원주율은\s*(3|3\.14)\)', t)
        if m: return 2 * sp.Rational(m.group(3)) * int(m.group(1)) * int(m.group(2))
        m = re.search(r'^밑면의 반지름이\s*(\d+)cm\s*인 원기둥의 밑면의 둘레는.*원주율은\s*(3|3\.14)\)', t)
        if m: return 2 * sp.Rational(m.group(2)) * int(m.group(1))
        m = re.search(r'^반지름이\s*(\d+)cm\s*인 구의 지름은 몇 cm', t)
        if m: return 2 * int(m.group(1))
        return None
