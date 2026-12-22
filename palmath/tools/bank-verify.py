#!/usr/bin/env python3
"""PALMath 문제 이중 검증기 (100% 오프라인, 표준 라이브러리 + sympy)

JS 엔진이 만든 후보 문제(JSONL)를 **엔진 코드를 전혀 쓰지 않고** 다시 풀어 봐요.
  1) 구조 검사 : 보기 중복 없음 · 정답 보기가 하나뿐 · 정답이 보기 안에 있음 · TeX 괄호 균형 · SVG 구조(XML)와 NaN
  2) 독립 풀이 : 문제 지문(TeX)만 읽어 sympy/fractions 로 정답을 다시 계산해 엔진의 정답과 비교
     - 일반 식 계산·방정식·인수분해·전개·미분·적분·조합·확률·수열… (아래 SOLVERS)
     - 결합형(최상·킬러)은 하위 문제를 각각 다시 풀고 결합식도 다시 계산
결과 상태: verified(독립 풀이 일치) / mismatch(불일치 — 엔진 오류 의심) / structural_fail / unsolved(독립 풀이기가 아직 없음)
사용: python3 palmath/tools/bank-verify.py 후보.jsonl 결과.json
"""
import sys, re, json, math, itertools
import xml.etree.ElementTree as ET
from fractions import Fraction
from collections import Counter, defaultdict
import sympy as sp
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application, convert_xor

TR = standard_transformations + (implicit_multiplication_application, convert_xor)
x, y, z, k, n, a, b, c = sp.symbols('x y z k n a b c')
LOC = {'x': x, 'y': y, 'z': z, 'k': k, 'n': n, 'a': a, 'b': b, 'c': c, 'pi': sp.pi, 'e': sp.E, 'sqrt': sp.sqrt, 'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan, 'log': sp.log, 'ln': sp.log, 'exp': sp.exp, 'root': sp.root}


# ---------------- LaTeX → sympy ----------------
def _match(s, i):
    """s[i]=='{' 에 대응하는 '}' 위치"""
    d = 0
    for j in range(i, len(s)):
        if s[j] == '{': d += 1
        elif s[j] == '}':
            d -= 1
            if d == 0: return j
    raise ValueError('brace')


def tex2py(s):
    s = s.strip()
    s = s.replace('\\left', '').replace('\\right', '').replace('\\,', '').replace('{,}', '').replace('\\!', '').replace('\\ ', ' ')
    s = re.sub(r'\\text\{[^}]*\}(\^\{?\d+\}?)?', '', s)  # 단위(cm^3 등)는 지워요
    s = s.replace('\\cdot', '*').replace('\\times', '*').replace('\\div', '@DIV@').replace('\\dfrac', '\\frac').replace('\\tfrac', '\\frac')
    s = s.replace('−', '-').replace('\\pi', 'pi').replace('\\%', '/100')
    s = re.sub(r'\^\\circ', '', s)
    s = s.replace('\\le', '<=').replace('\\ge', '>=')
    # 재귀적으로 \frac, \sqrt, ^{}, _{} 처리
    def conv(t):
        out = ''; i = 0
        while i < len(t):
            if t.startswith('\\frac', i):
                j = i + 5
                while t[j] == ' ': j += 1
                e1 = _match(t, j); num = t[j + 1:e1]
                j2 = e1 + 1
                while t[j2] == ' ': j2 += 1
                e2 = _match(t, j2); den = t[j2 + 1:e2]
                # 대분수: 앞의 숫자와 붙어 있으면 합
                if out and re.search(r'\d$', out) and not out.endswith(('*', '+', '-', '/', '(')):
                    m = re.search(r'(\d+)$', out)
                    out = out[:m.start()] + '(' + m.group(1) + '+(' + conv(num) + ')/(' + conv(den) + '))'
                else:
                    out += '((' + conv(num) + ')/(' + conv(den) + '))'
                i = e2 + 1; continue
            if t.startswith('\\log_{', i):
                e = _match(t, i + 5); base_ = conv(t[i + 6:e]); j = e + 1
                while j < len(t) and t[j] == ' ': j += 1
                m_ = re.match(r'\d+(?:\.\d+)?', t[j:])
                if m_: out += 'log(' + m_.group(0) + ',' + base_ + ')'; i = j + len(m_.group(0)); continue
                if t[j] == '(':
                    d_ = 0
                    for jj in range(j, len(t)):
                        if t[jj] == '(': d_ += 1
                        elif t[jj] == ')':
                            d_ -= 1
                            if d_ == 0: break
                    out += 'log(' + conv(t[j + 1:jj]) + ',' + base_ + ')'; i = jj + 1; continue
            if t.startswith('\\sqrt', i):
                j = i + 5
                if t[j] == '[':
                    jj = t.index(']', j); idx = t[j + 1:jj]; j = jj + 1; e = _match(t, j)
                    out += 'root(' + conv(t[j + 1:e]) + ',' + conv(idx) + ')'; i = e + 1; continue
                e = _match(t, j); out += 'sqrt(' + conv(t[j + 1:e]) + ')'; i = e + 1; continue
            if t[i] == '^' and i + 1 < len(t) and t[i + 1] == '{':
                e = _match(t, i + 1); out += '**(' + conv(t[i + 2:e]) + ')'; i = e + 1; continue
            if t[i] == '^':
                out += '**'; i += 1; continue
            if t[i] == '_' and i + 1 < len(t) and t[i + 1] == '{':
                e = _match(t, i + 1); out += '_' + re.sub(r'\W', '', t[i + 2:e]); i = e + 1; continue
            if t[i] == '{':
                e = _match(t, i); out += '(' + conv(t[i + 1:e]) + ')'; i = e + 1; continue
            if t[i] == '\\':
                m = re.match(r'\\([a-zA-Z]+)', t[i:])
                if m: out += m.group(1) + ' '; i += len(m.group(0)); continue
            out += t[i]; i += 1
        return out
    s = conv(s)
    s = s.replace('\\', '')
    # a ÷ 5xy = a ÷ (5·x·y): '÷' 바로 뒤의 항 묶음(숫자·문자^지수의 연속, 또는 괄호 묶음)을 괄호로 감싸요
    TERM = r'(?:\d+(?:\.\d+)?|[A-Za-z_]\w*(?:\*\*\([^()]*\))?(?:\*\*\d+)?|\([^()]*\)(?:\*\*\d+)?)'
    s = re.sub(r'@DIV@\s*(' + TERM + r'(?:\s*' + TERM + r')*)', lambda m: '/(' + m.group(1) + ')', s)
    s = s.replace('@DIV@', '/')
    # 거듭제곱 위첨자 유니코드 등 정리
    s = s.replace('²', '**2').replace('³', '**3')
    s = re.sub(r'(?<=\d)\s+(?=\d)', '', s)
    s = re.sub(r'(?<![\w.])0(?=[xyXY])', '0*', s)  # '0x' 를 16진수로 읽지 않도록
    return s


def P(tex, **sym):
    return parse_expr(tex2py(tex), local_dict=dict(LOC, **sym), transformations=TR, evaluate=True)


def S(tex):
    r = P(tex)
    return sp.nsimplify(r, rational=True) if r.is_Float else r


def ans_value(a):
    k_ = a['k']
    if k_ == 'int': return sp.Integer(a['v'])
    if k_ == 'dec': return sp.nsimplify(str(a['v']), rational=True)
    if k_ in ('frac', 'mixed'): return sp.Rational(a['n'], a['d'])
    return None


def eq(u, v):
    try:
        u = sp.nsimplify(u, rational=True) if getattr(u, 'is_Float', False) else u
        v = sp.nsimplify(v, rational=True) if getattr(v, 'is_Float', False) else v
        if sp.simplify(u - v) == 0: return True
        d_ = sp.N(u - v, 40)
        if d_.free_symbols: return False  # 문자가 남은 식은 수치로 비교하지 않아요
        return bool(abs(d_) < sp.Float('1e-12'))
    except Exception:
        return False


def eqr(u, v):
    """정답 비교: 정확히 같거나, 엔진이 소수 d자리(<=4)로 반올림해 보여 준 값과 같으면 통과"""
    if eq(u, v): return True
    try:
        v = sp.Rational(v)
        d = 0
        while d <= 4 and (v * 10 ** d).q != 1: d += 1
        if getattr(u, 'free_symbols', None): return False
        return bool(d <= 4 and d >= 1 and abs(sp.N(u - v, 30)) <= sp.Rational(1, 2 * 10 ** d) and not eq(u, round(u)))
    except Exception:
        return False


def maths(stem):
    return re.findall(r'\$([^$]+)\$', stem)


def first_math_of(choice):
    m = re.search(r'\$([^$]+)\$', choice)
    return m.group(1) if m else None


# ---------------- 독립 풀이기 ----------------
def num_in(txt):
    m = re.search(r'-?\d+(?:\.\d+)?', txt.replace(',', ''))
    return sp.nsimplify(m.group(0), rational=True) if m else None


def solve_stem(q):
    """지문만 보고 정답(sympy 값 또는 식)을 다시 계산해요. 모르면 None."""
    stem = q['stem']; head = re.sub(r'<br>.*', '', stem, flags=re.S); M = maths(head)
    plain = re.sub(r'\$[^$]*\$', '$', head)
    mm = M[0] if M else ''
    # 1) 순수 식 계산
    if len(M) == 1 and re.search(r'(계산하세요|의 값은\?|를 계산|값을 구하세요|의 값을 구하세요)\s*[.?]?\s*$', plain.strip()) and '=' not in mm and 'cases' not in mm and '\\sum' not in mm and '\\int' not in mm and '\\lim' not in mm and ('\\log' not in mm or '\\log_{' in mm) and '\\sin' not in mm and '\\cos' not in mm and '\\tan' not in mm and 'P' not in mm and 'C' not in mm and '\\overline' not in mm:
        if re.search(r'일 때|단,|\(단', plain): pass
        else:
            return S(mm)
    # 2) □ 채우기 (방정식)
    if len(M) == 1 and '\\square' in mm and '=' in mm:
        sq = sp.Symbol('sq'); lhs, rhs = mm.split('=', 1)
        l = P(lhs.replace('\\square', 'sq'), sq=sq); r = P(rhs.replace('\\square', 'sq'), sq=sq)
        sol = sp.solve(sp.Eq(l, r), sq)
        return sol[0] if len(sol) == 1 else None
    # 3) 일차/이차 방정식 해 한 개 (x)
    if len(M) == 1 and '=' in mm and re.search(r'(방정식|해는\?|해를 구하세요|만족하는 .* 값은\?)', plain) and not re.search(r'근|개수|합|곱', plain) and 'cases' not in mm and '\\log' not in mm and '^{x' not in mm and '\\sqrt' not in mm:
        lhs, rhs = mm.split('=', 1)
        try:
            sol = sp.solve(sp.Eq(P(lhs), P(rhs)), x)
            if len(sol) == 1: return sol[0]
        except Exception:
            return None
    # 4) 연립방정식 → x + y / xy
    if 'cases' in mm:
        mc = re.search(r'\\begin\{cases\}(.*?)\\end\{cases\}', mm, flags=re.S)
        if mc:
            eqs = [e.strip() for e in mc.group(1).split('\\\\') if e.strip()]
            E = [sp.Eq(P(e.split('=')[0]), P(e.split('=')[1])) for e in eqs]
            sol = sp.solve(E, [x, y], dict=True)
            if len(sol) == 1:
                if 'x + y' in plain + ' '.join(M[1:]) or re.search(r'x\s*\+\s*y', stem.split('$')[-2] if '$' in stem else ''):
                    return sol[0][x] + sol[0][y]
                if re.search(r'xy', stem): return sol[0][x] * sol[0][y]
    return None


# ----- 패턴 풀이기 (정규식으로 지문을 해석) -----
def fr(s):
    return sp.nsimplify(s.replace(',', ''), rational=True)


SOLVERS = []


def solver(name):
    def deco(f):
        SOLVERS.append((name, f)); return f
    return deco


def pl(q):
    """수식 조각을 $ 로 치환한 평문 + 수식 목록"""
    head = re.sub(r'<br>.*', '', q['stem'], flags=re.S)
    return re.sub(r'\$[^$]*\$', '$', head), maths(head)


@solver('시간→분')
def s_time(q):
    t, M = pl(q)
    m = re.search(r'(\d+) 시간 (\d+) 분은 몇 분', q['stem'].replace('$', ''))
    if m: return sp.Integer(int(m.group(1)) * 60 + int(m.group(2)))
    m = re.search(r'(\d+)\s*시간\s*(\d+)\s*분은 몇 분', re.sub(r'[$]', '', q['stem']))
    return None


@solver('x보다 d 큰 수')
def s_bigger(q):
    t, M = pl(q)
    if re.search(r'보다 \$ 큰 수는 얼마인가요', t) and len(M) == 2: return S(M[0]) + S(M[1])
    if re.search(r'바로 다음|보다 \$ 큰 수', t) and len(M) == 1 and '1 큰' in t: return S(M[0]) + 1


@solver('넓이·부피 공식')
def s_geo(q):
    """그림의 SVG 글자에서 수치를 읽어 공식으로 다시 계산"""
    st = q['stem']; svg = q.get('figure') or ''
    if not svg: return None
    texts = re.findall(r'<text[^>]*>([^<]*)</text>', svg)
    nums = [sp.nsimplify(m.group(1), rational=True) for t_ in texts for m in [re.match(r'^(\d+(?:\.\d+)?)\s*(?:cm|m)?$', t_.strip())] if m]
    t = re.sub(r'<[^>]+>|\$', '', st)
    if '직사각형의 둘레' in t and len(nums) == 2: return (nums[0] + nums[1]) * 2
    if '직사각형의 넓이' in t and len(nums) == 2: return nums[0] * nums[1]
    if '평행사변형의 넓이' in t and len(nums) >= 2: return nums[0] * nums[1]  # 밑변·높이(그림: la, lh 순서)
    if '직육면체의 부피' in t and len(nums) == 3: return nums[0] * nums[1] * nums[2]
    if '직육면체의 겉넓이' in t and len(nums) == 3: return 2 * (nums[0] * nums[1] + nums[1] * nums[2] + nums[0] * nums[2])
    return None


@solver('조합·순열 값')
def s_comb(q):
    t, M = pl(q)
    if len(M) == 1:
        m = re.match(r'_\{(\d+)\}\\mathrm\{([PC])\}_\{(\d+)\}', M[0])
        if m and '의 값은' in t:
            nn, rr = int(m.group(1)), int(m.group(3)); return sp.Integer(math.perm(nn, rr) if m.group(2) == 'P' else math.comb(nn, rr))
    return None


@solver('줄 세우기 n!')
def s_fact(q):
    t, M = pl(q)
    if re.search(r'명의 학생을 한 줄로 세우는 방법의 수', t) and len(M) == 1: return sp.factorial(int(S(M[0])))
    if re.search(r'원탁에 둘러앉는', t) and len(M) == 1: return sp.factorial(int(S(M[0])) - 1)
    return None


@solver('남녀 선출 조합')
def s_pick(q):
    t, M = pl(q)
    if re.search(r'남학생 \$ 명, 여학생 \$ 명 중에서 남학생 \$ 명, 여학생 \$ 명을 뽑는', t) and len(M) == 4:
        m1, f1, a1, b1 = [int(S(v)) for v in M]; return sp.Integer(math.comb(m1, a1) * math.comb(f1, b1))


@solver('분수의 크기·소수 변환')
def s_fracdec(q):
    t, M = pl(q)
    if re.search(r'를 소수로 나타내세요', t) and len(M) == 1: return S(M[0])
    return None


@solver('최대공약수·최소공배수')
def s_gcd(q):
    t, M = pl(q)
    if len(M) == 2 and re.search(r'와 \$ 의 최대공약수', t): return sp.gcd(int(S(M[0])), int(S(M[1])))
    if len(M) == 2 and re.search(r'와 \$ 의 최소공배수', t): return sp.lcm(int(S(M[0])), int(S(M[1])))
    if len(M) == 1 and re.search(r'의 약수는 모두 몇 개', t): return sp.Integer(len(sp.divisors(int(S(M[0])))))
    if len(M) == 1 and re.search(r'의 약수의 개수는', t): return sp.Integer(len(sp.divisors(int(S(M[0])))))
    return None


@solver('원의 넓이·원주')
def s_circle(q):
    t, M = pl(q)
    if re.search(r'원주율 \$3\.14\$|원주율 \$ 로|원주율', q['stem']) and len(M) >= 2:
        r_ = re.search(r'반지름이 \$(\d+)\\text\{cm\}\$ 인 원의 (원주|넓이)', q['stem'])
        if r_:
            rr = sp.Integer(int(r_.group(1)))
            pm = re.search(r'원주율(?:은| 은)?\s*\$?(\d+(?:\.\d+)?)', q['stem'])  # 지문에 적힌 원주율을 읽어요(없거나 못 읽으면 풀지 않아요)
            if not pm: return None
            pi_ = sp.Rational(pm.group(1))
            return 2 * rr * pi_ if r_.group(2) == '원주' else rr * rr * pi_
    return None


@solver('도함수 f\'(a)')
def s_deriv(q):
    t, M = pl(q)
    mm = re.match(r"f\(x\) = (.+)", M[0]) if M else None
    if mm and len(M) == 2 and re.search(r"f'\(", M[1]):
        a0 = sp.Symbol('a0'); fx = P(mm.group(1)); at = P(re.search(r"f'\((-?\d+)\)", M[1]).group(1))
        return sp.diff(fx, x).subs(x, at)
    return None


@solver('정적분')
def s_int(q):
    m = re.search(r'\\int_0\^\{(\d+)\} \((.+?)\)\\,\s*dx', q['stem'])
    if m: return sp.integrate(P(m.group(2)), (x, 0, int(m.group(1))))
    m = re.search(r'\\int_0\^\{?(\d+)\}? e\^x dx', q['stem'])
    return None


def rt(e):
    """중근을 두 번 세는 근의 목록"""
    return sp.roots(sp.Poly(e, x), multiple=True)


@solver('이차방정식 근의 합·곱')
def s_quad(q):
    st = q['stem']
    m = re.search(r'이차방정식 \$(.+?) = 0\$ 의 두 근의 합', st)
    if m: return sum(rt(P(m.group(1))))
    m = re.search(r'이차방정식 \$(.+?) = 0\$ 의 두 근 중 큰 근', st)
    if m: return max(rt(P(m.group(1))))
    m = re.search(r'이차방정식 \$(.+?) = 0\$ 의 두 근의 곱', st)
    if m: return sp.prod(rt(P(m.group(1))))
    m = re.search(r'\\alpha, \\beta 라 할 때 \$\\alpha\^2 \+ \\beta\^2\$', st)
    m2 = re.search(r'이차방정식 \$(.+?) = 0\$ 의 두 근을', st)
    if m2 and m: r1 = rt(P(m2.group(1))); return sum(v ** 2 for v in r1)
    m = re.search(r'이차방정식 \$(.+?) = 0\$ 의 서로 다른 실근의 개수', st)
    if m:
        poly = sp.Poly(P(m.group(1)), x); A, B, C = poly.all_coeffs(); D = B * B - 4 * A * C
        return sp.Integer(2 if D > 0 else 1 if D == 0 else 0)
    return None


@solver('다항식 나머지')
def s_rem(q):
    st = q['stem']
    m = re.search(r'P\(x\) = (.+?)\$ 을 \$x ([+-] \d+)\$ 로 나눈 나머지', st)
    if m: return sp.rem(sp.Poly(P(m.group(1)), x), sp.Poly(P('x ' + m.group(2)), x)).as_expr()
    return None


@solver('집합 원소 수')
def s_sets(q):
    st = q['stem']
    m = re.search(r'n\(A\) = (\d+)\$, \$n\(B\) = (\d+)\$, \$n\(A \\cap B\) = (\d+)\$ 일 때', st)
    if m: return sp.Integer(int(m.group(1)) + int(m.group(2)) - int(m.group(3)))
    m = re.search(r'원소가 \$(\d+)\$ 개인 집합의 부분집합의 개수', st)
    if m: return sp.Integer(2 ** int(m.group(1)))
    return None


@solver('등차·등비·시그마')
def s_seq(q):
    st = q['stem']
    m = re.search(r'첫째항이 \$(-?\d+)\$, 공차가 \$(-?\d+)\$ 인 등차수열의 제 \$(\d+)\$ 항', st)
    if m: return int(m.group(1)) + (int(m.group(3)) - 1) * int(m.group(2))
    m = re.search(r'첫째항이 \$(-?\d+)\$, 공차가 \$(-?\d+)\$ 인 등차수열의 첫째항부터 제 \$(\d+)\$ 항까지의 합', st)
    if m: a1, d, nn = int(m.group(1)), int(m.group(2)), int(m.group(3)); return sp.Integer(sum(a1 + i * d for i in range(nn)))
    m = re.search(r'첫째항이 \$(-?\d+)\$, 공비가 \$(-?\d+)\$ 인 등비수열의 제 \$(\d+)\$ 항', st)
    if m: return sp.Integer(int(m.group(1)) * int(m.group(2)) ** (int(m.group(3)) - 1))
    m = re.search(r'첫째항이 \$(-?\d+)\$, 공비가 \$(-?\d+)\$ 인 등비수열의 첫째항부터 제 \$(\d+)\$ 항까지의 합', st)
    if m: a1, r_, nn = int(m.group(1)), int(m.group(2)), int(m.group(3)); return sp.Integer(sum(a1 * r_ ** i for i in range(nn)))
    m = re.search(r'\\sum_\{k=1\}\^\{(\d+)\} k\^2\$ 의 값', st)
    if m: return sp.Integer(sum(i * i for i in range(1, int(m.group(1)) + 1)))
    m = re.search(r'\\sum_\{k=1\}\^\{(\d+)\} \((.+?)\)\$ 의 값', st)
    if m: return sp.summation(P(m.group(2).replace('k', '*k') if False else m.group(2), k=k), (k, 1, int(m.group(1))))
    return None


@solver('확률·경우의 수(주사위·동전)')
def s_prob(q):
    st = re.sub(r'\$', '', q['stem'])
    m = re.search(r'주사위 2개를 동시에 던질 때 나온 눈의 합이 (\d+) 이 될 확률', st)
    if m: return sp.Rational(sum(1 for i, j in itertools.product(range(1, 7), repeat=2) if i + j == int(m.group(1))), 36)
    m = re.search(r'동전 (\d+) 개를 동시에 던질 때 모두 앞면이 나올 확률', st)
    if m: return sp.Rational(1, 2 ** int(m.group(1)))
    m = re.search(r'동전을 (\d+) 번 던질 때 앞면이 정확히 (\d+) 번 나올 확률', st)
    if m: return sp.Rational(math.comb(int(m.group(1)), int(m.group(2))), 2 ** int(m.group(1)))
    m = re.search(r'서로 다른 주사위 2개를 동시에 던질 때 눈의 합이 (\d+) 이상일 확률', st)
    if m: return sp.Rational(sum(1 for i, j in itertools.product(range(1, 7), repeat=2) if i + j >= int(m.group(1))), 36)
    m = re.search(r'흰 공 (\d+) 개와 검은 공 (\d+) 개가 든 주머니에서 공 1개를 꺼낼 때 흰 공이 아닐 확률', st)
    if m: return sp.Rational(int(m.group(2)), int(m.group(1)) + int(m.group(2)))
    return None


@solver('수직선 거리·좌표 거리')
def s_dist(q):
    t, M = pl(q)
    if re.search(r'두 점 \$.+\$, \$.+\$ 사이의 거리', q['stem']) and len(M) >= 2:
        pts = [re.findall(r'-?\d+', mm_) for mm_ in M[:2]]
        if all(len(p) in (2, 3) for p in pts) and len(pts[0]) == len(pts[1]):
            A_ = [int(v) for v in pts[0]]; B_ = [int(v) for v in pts[1]]
            return sp.sqrt(sum((u - v) ** 2 for u, v in zip(A_, B_)))
    return None


@solver('삼각형 내각·외각')
def s_angle(q):
    t, M = pl(q)
    nums = [int(v) for mm_ in M for v in re.findall(r'\d+', mm_)]
    if re.search(r'삼각형의 세 각 중 두 각이', t) and len(nums) == 2: return 180 - sum(nums)
    if re.search(r'사각형의 네 각 중 세 각이', t) and len(nums) == 3: return 360 - sum(nums)
    if re.search(r'꼭지각이 .* 한 밑각', t) and len(nums) == 1: return sp.Rational(180 - nums[0], 2)
    if re.search(r'이등변삼각형의 꼭지각', t) and len(nums) == 1: return sp.Rational(180 - nums[0], 2)
    if re.search(r'\d+각형의 내각의 크기의 합', q['stem']):
        mm_ = re.search(r'(\d+) 각형의 내각의 크기의 합', re.sub(r'\$', '', q['stem']))
        if mm_: return 180 * (int(mm_.group(1)) - 2)
    return None


@solver('평균·중앙값·최빈값')
def s_stats(q):
    st = q['stem']
    m = re.search(r'다음 자료의 (평균|중앙값|최빈값)은\? \$(.+?)\$', st)
    if m:
        v = [int(t_) for t_ in re.findall(r'-?\d+', m.group(2))]
        if m.group(1) == '평균': return sp.Rational(sum(v), len(v))
        if m.group(1) == '중앙값': return sp.Rational(sorted(v)[(len(v) - 1) // 2] + sorted(v)[len(v) // 2], 2)
        return sp.Integer(Counter(v).most_common(1)[0][0])
    m = re.search(r'다음 자료의 평균을 구하세요\. \$(.+?)\$', st)
    if m: v = [int(t_) for t_ in re.findall(r'-?\d+', m.group(1))]; return sp.Rational(sum(v), len(v))
    return None


@solver('제곱근·거듭제곱')
def s_pow(q):
    t, M = pl(q)
    if re.search(r'의 제곱근 중 양수인 것은', t) and len(M) == 1: return sp.sqrt(S(M[0]))
    m = re.search(r'\$(\d+)\^\{\\frac\{(\d+)\}\{(\d+)\}\}\$ 의 값은', q['stem'])
    if m: return sp.Integer(m.group(1) and int(m.group(1))) ** sp.Rational(int(m.group(2)), int(m.group(3)))
    return None



def _plain(q):
    return re.sub(r'<[^>]+>', ' ', q['stem']).replace('$', '').replace('\\text{', '').replace('}', '')


@solver('단위 환산(시간·길이)')
def s_units(q):
    t = _plain(q)
    m = re.search(r'(\d+)\s*m\s*(\d+)\s*cm\s*는 몇 cm', t)
    if m: return sp.Integer(int(m.group(1)) * 100 + int(m.group(2)))
    m = re.search(r'(\d+)\s*시간\s*(\d+)\s*분은 (?:모두 )?몇 분', t)
    if m: return sp.Integer(int(m.group(1)) * 60 + int(m.group(2)))
    return None


@solver('표·개수 합')
def s_tablesum(q):
    t = _plain(q)
    m = re.search(r'빨강\s*(\d+)\s*명,\s*파랑\s*(\d+)\s*명,\s*노랑\s*(\d+)\s*명', t)
    if m: return sp.Integer(sum(int(v) for v in m.groups()))
    m = re.search(r'삼각형\s*(\d+)\s*개와 사각형\s*(\d+)\s*개의 변', t)
    if m: return sp.Integer(3 * int(m.group(1)) + 4 * int(m.group(2)))
    return None


@solver('규칙(등차·등비·수열)')
def s_pattern(q):
    t = _plain(q)
    if '□' not in q['stem'] and '\\square' not in q['stem']: return None
    m = re.search(r'\$([^$]+)\$', q['stem'])
    if not m: return None
    body = m.group(1)
    if '\\square' not in body: return None
    xs = [v.strip() for v in body.split(',')]
    if xs[-1] != '\\square' or len(xs) < 4: return None
    try: v = [sp.Integer(int(a)) for a in xs[:-1]]
    except Exception: return None
    d = [v[i + 1] - v[i] for i in range(len(v) - 1)]
    if len(set(d)) == 1: return v[-1] + d[0]
    if v[0] != 0 and all(v[i] != 0 for i in range(len(v) - 1)):
        r = sp.Rational(v[1], v[0])
        if r != 1 and all(v[i + 1] == v[i] * r for i in range(len(v) - 1)): return v[-1] * r
    d2 = [d[i + 1] - d[i] for i in range(len(d) - 1)]
    if len(d2) >= 1 and len(set(d2)) == 1: return v[-1] + d[-1] + d2[0]
    return None


@solver('이상 미만 개수')
def s_range(q):
    m = re.search(r'(\d+)\s*(이상|초과)\s*(\d+)\s*(미만|이하)\s*인 자연수는 모두 몇 개', _plain(q))
    if not m: return None
    lo = int(m.group(1)) + (1 if m.group(2) == '초과' else 0); hi = int(m.group(3)) - (1 if m.group(4) == '미만' else 0)
    return sp.Integer(max(0, hi - lo + 1))


@solver('자리 숫자')
def s_digit(q):
    m = re.search(r'(\d+)\s*에서\s*(일|십|백|천)의 자리 숫자', _plain(q))
    if not m: return None
    k = {'일': 0, '십': 1, '백': 2, '천': 3}[m.group(2)]
    return sp.Integer(int(m.group(1)) // 10 ** k % 10)


@solver('평행사변형 성질')
def s_para(q):
    t = _plain(q)
    m = re.search(r'\\?overline\{?AC\}?\s*=\s*(\d+)\s*cm\s*일 때\s*\\?overline\{?AO', t) or re.search(r'AC\s*=\s*(\d+)\s*cm.*?AO', t)
    if m and '교점' in t: return sp.Rational(int(m.group(1)), 2)
    m = re.search(r'평행사변형 ABCD 에서 \\?angle A\s*=\s*(\d+)\^?\\?circ 일 때 \\?angle B', t)
    if m: return 180 - sp.Integer(int(m.group(1)))
    return None


@solver('합동 대응변·대응각')
def s_cong(q):
    m = re.search(r'(?:변 ㄱㄴ 이|각 ㄱ 이)\s*(\d+)\s*(?:cm|\\?circ|\^)', _plain(q))
    if m and '합동' in q['stem'] and '대응' in q['stem']: return sp.Integer(int(m.group(1)))
    return None


@solver('집합 부분집합 개수(포함)')
def s_subset(q):
    t = q['stem']
    m = re.search(r'\\\{1, 2, \\dots, (\d+)\\\}.*?원소 \$(\d+(?:, \d+)*)\$ 를 모두 포함', t)
    if not m: return None
    n = int(m.group(1)); k = len(m.group(2).split(','))
    return sp.Integer(2 ** (n - k))


@solver('무한등비급수')
def s_geoser(q):
    m = re.search(r'\$(\d+) \+ \1\\left\(\\frac\{(\d+)\}\{(\d+)\}\\right\)', q['stem'])
    if not m: return None
    a = int(m.group(1)); r = sp.Rational(int(m.group(2)), int(m.group(3)))
    return a / (1 - r)


@solver('쌍곡선·타원 초점')
def s_focus(q):
    m = re.search(r'쌍곡선 \$\\frac\{x\^2\}\{(\d+)\} - \\frac\{y\^2\}\{(\d+)\} = 1\$ 의 한 초점의 \$x\$ 좌표', q['stem'])
    if m: return sp.sqrt(int(m.group(1)) + int(m.group(2)))
    return None


@solver('지수방정식 a^(x+k)=N')
def s_expeq(q):
    m = re.search(r'방정식 \$(\d+)\^\{x \+ (\d+)\} = (\d+)\$ 의 해', q['stem'])
    if not m: return None
    a, k, N = int(m.group(1)), int(m.group(2)), int(m.group(3))
    e = sp.log(N, a)
    return sp.nsimplify(e - k) if e.is_Integer else None


@solver('곱의 법칙(옷 고르기)')
def s_mult(q):
    m = re.search(r'상의\s*\$(\d+)\$ 벌, 하의\s*\$(\d+)\$ 벌, 신발\s*\$(\d+)\$ 켤레', q['stem'])
    if m: return sp.Integer(int(m.group(1)) * int(m.group(2)) * int(m.group(3)))
    return None


@solver('이차곡선과 x축 넓이')
def s_area(q):
    m = re.search(r'곡선 \$y = x\((\d+) - x\)\$ 와 \$x\$ 축으로 둘러싸인 부분의 넓이', q['stem'])
    if not m: return None
    a = int(m.group(1)); X = sp.Symbol('X')
    return sp.integrate(X * (a - X), (X, 0, a))


@solver('표준편차(모집단)')
def s_sd(q):
    m = re.search(r'자료 \$([\d, ]+)\$ 의 표준편차', q['stem'])
    if not m: return None
    v = [sp.Integer(int(a)) for a in m.group(1).split(',')]
    mu = sum(v) / len(v)
    return sp.sqrt(sum((a - mu) ** 2 for a in v) / len(v))


@solver('식 간단히/전개/인수분해 (보기 동치)')
def s_equiv(q):
    return None  # choice 전용: 아래 choice_equiv 에서 처리


import importlib.util as _iu, os as _os
for _f in ('bank-verify2.py', 'bank-verify3.py', 'bank-verify4.py', 'bank-verify5.py', 'bank-verify6.py', 'bank-verify7.py', 'bank-verify8.py', 'bank-verify9.py', 'bank-verify10.py', 'bank-verify11.py', 'bank-verify12.py', 'bank-verify13.py', 'bank-verify14.py', 'bank-verify15.py', 'bank-verify16.py', 'bank-verify17.py'):  # 추가 풀이기 모음
    _fp = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), _f)
    if _os.path.exists(_fp):
        _sp = _iu.spec_from_file_location(_f[:-3].replace('-', '_'), _fp); _mod = _iu.module_from_spec(_sp); _sp.loader.exec_module(_mod); _mod.install(globals())


def numeric(r):
    return r is not None and not getattr(r, 'free_symbols', set())


def eval_solvers(q):
    try: r = solve_stem(q)
    except Exception: r = None
    if numeric(r): return r, 'generic'
    for name, f in SOLVERS:
        try:
            r = f(q)
        except Exception:
            r = None
        if numeric(r): return r, name
    return None, None


# ---------------- 구조 검사 ----------------
def balanced(s):
    d = 0
    for ch in s:
        if ch == '{': d += 1
        elif ch == '}': d -= 1
        if d < 0: return False
    return d == 0


def struct_check(c):
    q = c['q']; errs = []
    texts = [q['stem']] + (q['choices'] or []) + (q['solution'] or []) + [q['answerText'] or '']
    for t in texts:
        if t is None: errs.append('빈 텍스트'); continue
        if t.count('$') % 2: errs.append('$ 홀수')
        for m_ in maths(t):
            if not balanced(m_): errs.append('TeX 중괄호 불균형: ' + m_[:40])
        if re.search(r'undefined|NaN|\[object|Infinity', t): errs.append('깨진 값: ' + t[:40])
    if q['figure']:
        fg = q['figure']
        if re.search(r'NaN|undefined|Infinity', fg): errs.append('SVG 값 깨짐')
        try: ET.fromstring(fg)
        except Exception as e: errs.append('SVG XML 오류: ' + str(e)[:50])
    if q['kind'] == 'choice':
        ch = q['choices'];
        if len(set(ch)) != len(ch): errs.append('보기 중복')
        if not (isinstance(q['correct'], int) and 0 <= q['correct'] < len(ch)): errs.append('정답 번호 오류')
        if len(ch) < 4: errs.append('보기 4개 미만')
    if q['kind'] == 'multi':
        if not q['correctSet'] or len(q['correctSet']) < 2: errs.append('정답 多 인데 정답 2개 미만')
        if len(set(q['choices'])) != len(q['choices']): errs.append('보기 중복')
    if q['kind'] == 'short' and not q.get('ans'): errs.append('단답 정답 없음')
    return errs


def choice_value(q, i):
    t = first_math_of(q['choices'][i]) if q['choices'] else None
    if t is None: return None
    try: return S(t.replace('\\%', ''))  # 보기의 % 는 단위 표기라 수치만 읽어요
    except Exception: return None


def norm_txt(t):
    t = re.sub(r'\\text\{([^}]*)\}', r'\1', str(t))
    return re.sub(r'[\s$\\{}]', '', t)


def text_verdict(q, r, res):
    """풀이기가 문자열(도형 이름·시각·요일 등) 또는 ('IDX', 보기번호)를 돌려준 경우"""
    if isinstance(r, tuple) and r[0] == 'EXPR':
        # 함수식 답: 보기(또는 정답 표기)의 식과 수학적으로 같은 식인지로 비교해요
        def ex(txt):
            t0 = first_math_of(txt) or txt
            t0 = re.sub(r'^\s*[yf]\s*(\(x\))?\s*=\s*', '', t0)
            try: return P(t0)
            except Exception: return None
        def same(a, b): return a is not None and b is not None and sp.simplify(a - b) == 0
        if q['kind'] == 'choice':
            ok = same(r[1], ex(q['choices'][q['correct']])) and all(not same(r[1], ex(c)) for i, c in enumerate(q['choices']) if i != q['correct'])
        else: ok = same(r[1], ex(q['answerText']))
        res['status'] = 'verified' if ok else 'mismatch'
        if not ok: res['notes'] = [f'독립 {r[1]} 와 정답 표기가 다른 식']
        return res
    if isinstance(r, tuple):
        ok = q['kind'] == 'choice' and r[1] == q['correct']
        res['status'] = 'verified' if ok else 'mismatch'
        if not ok: res['notes'] = [f'독립 보기 {r[1] + 1} vs 엔진 {q.get("correct")}']
        return res
    tgt = norm_txt(r)
    if q['kind'] == 'short':
        ok = norm_txt(q['answerText']) == tgt
    elif q['kind'] == 'choice':
        ok = norm_txt(q['choices'][q['correct']]) == tgt and all(norm_txt(c) != tgt for i, c in enumerate(q['choices']) if i != q['correct'])
    else:
        res['status'] = 'unsolved'; return res
    res['status'] = 'verified' if ok else 'mismatch'
    if not ok: res['notes'] = [f'독립 {r} vs 엔진 {q["answerText"]}']
    return res


def verify(c):
    q = c['q']; res = {'id': c['id'], 'status': None, 'solver': None, 'notes': []}
    errs = struct_check(c)
    if errs: res['status'] = 'structural_fail'; res['notes'] = errs; return res
    if q['kind'] == 'essay':
        # 서술형은 "(서술형)" 안내만 붙은 같은 문제예요 → 단답형처럼 정답을 독립 풀이로 확인해 보고, 못 풀면 구조 검증으로 남겨요
        q2 = dict(q, kind='short', stem=re.sub(r'<br><b>\(서술형\).*$', '', q['stem'], flags=re.S), choices=None)
        if q2.get('ans') or q2.get('answerText'):
            r2 = verify(dict(c, q=q2))
            if r2['status'] == 'verified': r2['solver'] = (r2.get('solver') or '') + ' · 서술형(정답 독립 확인)'; r2['id'] = c['id']; return r2
            if r2['status'] == 'mismatch': r2['id'] = c['id']; return r2
        res['status'] = 'verified_structure'; return res
    # 결합형: 하위 문제를 각각 다시 풀고 결합식 재계산
    if q.get('sub'):
        vals = []
        for s in q['sub']:
            sub = {'stem': s['stem'], 'figure': s['figure'], 'choices': None, 'kind': 'short'}
            r, name = eval_solvers(sub)
            if r is None: res['status'] = 'unsolved'; return res
            exp = ans_value(s['ans'])
            if exp is None or not eqr(r, exp): res['status'] = 'mismatch'; res['notes'] = [f'하위 문제 불일치: 독립 {r} vs 엔진 {exp}']; return res
            vals.append(exp)  # 하위 정답이 반올림돼 표시되면 학생이 보는 값(표시값)으로 결합해요
        try:
            expr = q['expr'].replace('a', 'A_').replace('b', 'B_').replace('c', 'C_')
            env = {'A_': vals[0], 'B_': vals[1] if len(vals) > 1 else 0, 'C_': vals[2] if len(vals) > 2 else 0}
            final = P(expr, **env)
        except Exception as e:
            res['status'] = 'unsolved'; res['notes'] = ['결합식 해석 실패']; return res
        if q['kind'] == 'multi':  # 결합 + 정답 多: 결합 결과와 같은 값인 보기를 모두 골랐는지
            ok = True
            for i in range(len(q['choices'])):
                v = choice_value(q, i)
                if v is None: res['status'] = 'unsolved'; return res
                if eq(v, final) != (i in (q['correctSet'] or [])): ok = False
            res['status'] = 'verified' if ok else 'mismatch'; res['solver'] = '결합형(하위 풀이 + 결합식) · 정답 多'
            if not ok: res['notes'] = [f'결합 결과 독립 {final} 와 보기 정답 집합 불일치']
            return res
        exp = ans_value(q['ans']) if q['ans'] else None
        if exp is not None and q['kind'] in ('short',): ok = eqr(final, exp)
        elif q['kind'] == 'choice':
            cv = choice_value(q, q['correct']); ok = cv is not None and eqr(final, cv)
        else: ok = False
        res['status'] = 'verified' if ok else 'mismatch'; res['solver'] = '결합형(하위 풀이 + 결합식)'
        if not ok: res['notes'] = [f'결합 결과 독립 {final} vs 엔진']
        return res
    # 정답 多: 같은 값 보기 판정 (원 문제의 정답과 각 보기를 독립 평가)
    if q['kind'] == 'multi':
        r0, n0 = eval_solvers(q)
        if isinstance(r0, tuple) and r0[0] == 'SET':
            ok = set(r0[1]) == set(q['correctSet'] or [])
            res['status'] = 'verified' if ok else 'mismatch'; res['solver'] = n0
            if not ok: res['notes'] = [f'독립 정답 보기 {sorted(r0[1])} vs 엔진 {sorted(q["correctSet"] or [])}']
            return res
        base = ans_value(q['ans']) if q.get('ans') else None
        if base is None:
            res['status'] = 'unsolved'; return res
        for i, ch in enumerate(q['choices']):
            v = choice_value(q, i)
            if v is None: res['status'] = 'unsolved'; return res
            same = eq(v, base)
            if same != (i in q['correctSet']): res['status'] = 'mismatch'; res['notes'] = [f'보기 {i + 1} 값 {v} vs 정답 {base}']; return res
        res['status'] = 'verified'; res['solver'] = '정답 多(보기 동치 재계산)'; return res
    # 일반: 독립 풀이
    r, name = eval_solvers(q)
    if r is None:
        # 보기 동치 풀이(식 간단히/전개/인수분해)
        tt, M = pl(q)
        if q['kind'] == 'choice' and len(M) >= 1:
            base = None
            if re.search(r'(간단히 하면|전개하면|인수분해하면)', tt):
                try:
                    base = P(M[0] if not re.search(r'\(.+\)\s*(\^|\()', M[0]) or True else M[0])
                except Exception: base = None
                if base is not None:
                    cv = choice_value(q, q['correct'])
                    if cv is not None and eq(sp.expand(cv), sp.expand(base)):
                        ok_others = all(not (lambda v: v is not None and eq(sp.expand(v), sp.expand(base)))(choice_value(q, i)) for i in range(len(q['choices'])) if i != q['correct'])
                        res['status'] = 'verified' if ok_others else 'mismatch'; res['solver'] = '식 변형 동치(보기 전개 비교)'
                        if not ok_others: res['notes'] = ['다른 보기도 같은 식']
                        return res
                    if cv is not None: res['status'] = 'mismatch'; res['notes'] = ['정답 보기가 지문과 다른 식']; return res
        res['status'] = 'unsolved'; return res
    res['solver'] = name
    if isinstance(r, (str, tuple)): return text_verdict(q, r, res)
    exp = ans_value(q['ans']) if q.get('ans') else None
    if exp is None and q['kind'] == 'short':
        fm = first_math_of(q['answerText'])  # 정답 표기의 첫 수식이 순수한 수일 때만 그 값을 정답으로 읽어요(7\\pi 를 7 로 읽지 않도록)
        if fm is not None and re.fullmatch(r'-?\d+(?:\.\d+)?', fm.strip()): exp = num_in(fm)
    if q['kind'] == 'short':
        if exp is None: res['status'] = 'unsolved'; return res
        res['status'] = 'verified' if eqr(r, exp) else 'mismatch'
        if res['status'] == 'mismatch': res['notes'] = [f'독립 {r} vs 엔진 {exp}']
        return res
    # 객관식: 정답 보기의 값이 독립 풀이와 같고, 나머지 보기는 다름
    cv = choice_value(q, q['correct'])
    if cv is None:
        # 보기 값을 못 읽으면 엔진 정답과 독립 풀이만 비교
        if exp is not None: res['status'] = 'verified' if eq(r, exp) else 'mismatch'; return res
        res['status'] = 'unsolved'; return res
    if not eqr(r, cv): res['status'] = 'mismatch'; res['notes'] = [f'독립 {r} vs 정답 보기 {cv}']; return res
    for i in range(len(q['choices'])):
        if i == q['correct']: continue
        v = choice_value(q, i)
        if v is not None and eq(r, v): res['status'] = 'mismatch'; res['notes'] = [f'오답 보기 {i + 1} 도 정답과 같음']; return res
    res['status'] = 'verified'; return res


def main():
    src, dst = sys.argv[1], sys.argv[2]
    out = []; cnt = Counter(); per_topic = defaultdict(Counter); solvers = Counter(); bad = []
    for line in open(src, encoding='utf-8'):
        c = json.loads(line)
        try: r = verify(c)
        except Exception as e:
            r = {'id': c['id'], 'status': 'unsolved', 'solver': None, 'notes': ['검증기 예외: ' + str(e)[:60]]}
        r['topic'] = c['q']['topic']; r['stem'] = c['q']['stem'][:70]
        out.append(r); cnt[r['status']] += 1; per_topic[c['q']['topic']][r['status']] += 1
        if r.get('solver'): solvers[r['solver']] += 1
        if r['status'] in ('mismatch', 'structural_fail'): bad.append(r)
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False)
    tot = sum(cnt.values())
    print(f'총 {tot}개: ' + ', '.join(f'{k} {v}' for k, v in cnt.most_common()))
    ok = cnt['verified'] + cnt['verified_structure']
    print(f'독립 검증 통과(verified): {cnt["verified"]} ({cnt["verified"] / tot:.1%})  서술형 구조검증: {cnt["verified_structure"]}')
    print('풀이기별:', dict(solvers.most_common(12)))
    for r in bad[:25]: print('  ✗', r['status'], r['id'], r['topic'], r['stem'], r['notes'])
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
