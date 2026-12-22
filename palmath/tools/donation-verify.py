"""기부된 문제 검증소 — 엔진·은행 코드를 쓰지 않고 지문의 수식을 sympy 로 직접 풀어 기부자가 적은 정답과 맞는지 확인해요.
입력: JSON 목록 [{"stem","choices","answer"}...]  →  출력: [{"status","reason","kind","value"}...]
status: verified(독립 풀이 일치) · rejected(오류·부적합) · review(자동으로 풀 수 없어 사람이 확인해야 해요 — 은행에는 아직 넣지 않아요)
사용법: python3 donation-verify.py in.json out.json
안전: 기부 글은 믿을 수 없으므로 eval 을 쓰지 않고, 허용 글자(숫자·연산·sqrt·pi·x)만 남은 식만 sympy 에 넘겨요(시간 제한도 둬요).
"""
import json
import re
import signal
import sys
import sympy as sp
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application, convert_xor

X = sp.Symbol('x')
TRANS = standard_transformations + (implicit_multiplication_application, convert_xor)
ALLOWED = re.compile(r'^[0-9+\-*/().^\s,x=]|sqrt|pi')
URL = re.compile(r'https?://|www\.|<\s*script|javascript:|onerror\s*=', re.I)
PRIVATE = re.compile(r'\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b|[\w.+-]+@[\w-]+\.[\w.]+|\b\d{6}[-\s]?[1-4]\d{6}\b')  # 전화번호·이메일·주민번호 모양


class Timeout(Exception):
    pass


def _alarm(sig, frm):
    raise Timeout()


signal.signal(signal.SIGALRM, _alarm)


def tex_to_py(s):
    """LaTeX 한 토막 → 파이썬 식 글(허용 글자만 남기고, 못 바꾸면 None)"""
    t = s.strip().strip('$')
    t = t.replace('\\left', '').replace('\\right', '').replace('\\!', '').replace('\\,', '').replace('\\ ', ' ')
    t = t.replace('\\times', '*').replace('\\cdot', '*').replace('\\div', '/').replace('×', '*').replace('÷', '/').replace('−', '-')
    t = t.replace('\\pi', 'pi').replace('π', 'pi')
    for _ in range(6):  # 중첩 분수 · 제곱근
        t = re.sub(r'\\d?frac\{([^{}]*)\}\{([^{}]*)\}', r'((\1)/(\2))', t)
        t = re.sub(r'\\sqrt\{([^{}]*)\}', r'sqrt(\1)', t)
    t = re.sub(r'\^\{([^{}]*)\}', r'^(\1)', t)
    t = t.replace('{', '(').replace('}', ')')
    t = re.sub(r'(?<=\d),(?=\d{3}\b)', '', t)  # 천 단위 쉼표
    rest = re.sub(r'sqrt|pi|x', '', t)
    if re.search(r'[^0-9+\-*/().^\s=]', rest) or len(t) > 160:
        return None
    for m in re.finditer(r'\^\s*\(?\s*(\d+)', t):  # 너무 큰 거듭제곱 막기
        if int(m.group(1)) > 30:
            return None
    return t


def to_value(py):
    signal.alarm(3)
    try:
        return sp.nsimplify(parse_expr(py, transformations=TRANS, local_dict={'x': X, 'pi': sp.pi, 'sqrt': sp.sqrt}, evaluate=True))
    finally:
        signal.alarm(0)


def answer_value(txt):
    """정답 글 → 수 (정수·소수·분수·\\frac·sqrt·pi). 못 읽으면 None"""
    t = txt.strip()
    t = re.sub(r'\s*(cm|m|km|g|kg|L|mL|개|명|원|도|°|%|초|분|시간|배|번)\s*\^?\d?\s*$', '', t)
    t = re.sub(r'^x\s*=\s*', '', t)
    py = tex_to_py(t)
    if py is None or py == '':
        return None
    try:
        v = to_value(py)
        return v if v.is_number else None
    except Exception:
        return None


def math_segments(stem):
    segs = re.findall(r'\$([^$]+)\$', stem)
    return segs if segs else [stem]


def solve_stem(stem):
    """지문의 수식을 독립적으로 풀어 값(집합)을 돌려줘요. 풀 수 없으면 None"""
    calc_intent = re.search(r'계산|간단히|값은|값을|구하', stem)
    eq_intent = re.search(r'방정식|해를|근을|풀어|x\s*의 값', stem)
    cands = []
    for seg in math_segments(stem):
        py = tex_to_py(seg)
        if not py or not re.search(r'\d', py):
            continue
        cands.append(py)
    # 방정식: = 가 있고 변수 x 하나
    if eq_intent or any('=' in c and 'x' in c for c in cands):
        for py in cands:
            if py.count('=') == 1 and 'x' in py:
                l, r = py.split('=')
                try:
                    signal.alarm(3)
                    sol = sp.solve(sp.Eq(parse_expr(l, transformations=TRANS, local_dict={'x': X, 'pi': sp.pi, 'sqrt': sp.sqrt}), parse_expr(r, transformations=TRANS, local_dict={'x': X, 'pi': sp.pi, 'sqrt': sp.sqrt})), X)
                finally:
                    signal.alarm(0)
                if len(sol) == 1 and sol[0].is_number:
                    return ('value', sp.nsimplify(sol[0]))
                if 1 < len(sol) <= 4 and all(s.is_number for s in sol):
                    return ('set', set(sp.nsimplify(s) for s in sol))
        return None
    # 수식 계산: = 도 x 도 없는 가장 긴 식 하나
    pure = [c for c in cands if '=' not in c and 'x' not in c]
    if calc_intent and pure:
        py = max(pure, key=len)
        if not re.search(r'[+\-*/^]|sqrt|pi', py):
            return None  # 숫자 하나뿐이면 풀 게 없어요
        try:
            v = to_value(py)
            return ('value', v) if v.is_number else None
        except Exception:
            return None
    return None


def verify(it, mode='calc'):
    stem = (it.get('stem') or '').strip(); choices = [c for c in (it.get('choices') or []) if str(c).strip()]; ans = str(it.get('answer') or '').strip()
    blob = stem + ' ' + ' '.join(map(str, choices)) + ' ' + ans + ' ' + str(it.get('solution') or '')
    if URL.search(blob):
        return {'status': 'rejected', 'reason': '링크·스크립트 모양이 들어 있어요. 문제 글만 보내 주세요.'}
    if PRIVATE.search(blob):
        return {'status': 'rejected', 'reason': '전화번호·이메일·주민번호 같은 개인정보처럼 보이는 글이 있어요.'}
    if len(stem) < 5:
        return {'status': 'rejected', 'reason': '문제 글이 너무 짧아요.'}
    if not ans:
        return {'status': 'rejected', 'reason': '정답이 없어요.'}
    kind = 'choice' if len(choices) >= 2 else 'short'
    corr = None
    if kind == 'choice':
        if len(set(map(str, choices))) != len(choices):
            return {'status': 'rejected', 'reason': '같은 보기가 두 개 이상 있어요.'}
        m = re.fullmatch(r'\(?\s*([1-7①②③④⑤⑥⑦])\s*\)?\s*번?', ans)
        if m:
            d = m.group(1); corr = '①②③④⑤⑥⑦'.index(d) if d in '①②③④⑤⑥⑦' else int(d) - 1
        else:
            for i, c in enumerate(choices):
                if str(c).strip().strip('$') == ans.strip('$'):
                    corr = i
        if corr is None or not (0 <= corr < len(choices)):
            return {'status': 'rejected', 'reason': '정답이 보기 안에 없어요(정답은 보기 번호나 보기와 같은 값으로 적어 주세요).'}
    if mode == 'review':  # 영어처럼 정답을 식으로 증명할 수 없는 과목: 구조·중복·개인정보 검사만 하고 사람(Claude) 검수로 넘겨요
        return {'status': 'review', 'kind': kind, 'reason': '구조 검사를 통과했어요(보기·정답 위치 정상, 개인정보·링크 없음). 정답은 식으로 증명할 수 없는 과목이라 사람·Claude 검수를 통과해야 문제은행에 들어가요.'}
    res = None
    try:
        res = solve_stem(stem)
    except Timeout:
        return {'status': 'review', 'kind': kind, 'reason': '풀이 시간이 너무 오래 걸려 자동 확인을 멈췄어요. 사람이 확인해야 해요.'}
    except Exception:
        res = None
    if res is None:
        return {'status': 'review', 'kind': kind, 'reason': '이 유형은 자동으로 다시 풀 수 없어 사람이 확인해야 해요. 확인되기 전에는 문제은행에 넣지 않아요.'}
    kindv, val = res
    if kindv == 'set':  # 해가 여럿이면 모두 적어야 해요 (예: 2, 3)
        if kind == 'choice':
            return {'status': 'review', 'kind': kind, 'reason': '해가 여러 개인 객관식은 사람이 확인해야 해요.'}
        parts = [p for p in re.split(r'\s*(?:,|，|또는|와|과|or|and)\s*', re.sub(r'^x\s*=\s*', '', ans)) if p.strip()]
        got = set()
        for p_ in parts:
            v = answer_value(re.sub(r'^x\s*=\s*', '', p_))
            if v is None:
                return {'status': 'review', 'kind': kind, 'reason': '적어 주신 정답을 수로 읽을 수 없어 사람이 확인해야 해요.'}
            got.add(v)
        if got == set(val):
            return {'status': 'verified', 'kind': kind, 'value': ','.join(sorted(map(str, val))), 'reason': '독립 계산(sympy)으로 정답이 확인됐어요.'}
        return {'status': 'rejected', 'kind': kind, 'reason': '독립 계산 결과(해: %s)와 적어 주신 정답이 달라요. 해가 여러 개면 모두 적어 주세요.' % ', '.join(sorted(map(str, val)))}
    gv = answer_value(str(choices[corr]) if kind == 'choice' else ans)
    if gv is None:
        return {'status': 'review', 'kind': kind, 'reason': '적어 주신 정답을 수로 읽을 수 없어 사람이 확인해야 해요.'}
    ok = sp.simplify(gv - val) == 0
    if not ok:
        shown = sp.N(val, 8)
        return {'status': 'rejected', 'kind': kind, 'reason': '독립 계산 결과(%s)와 적어 주신 정답이 달라요. 정답을 다시 확인해 주세요.' % shown}
    if kind == 'choice':  # 정답이 아닌 보기가 같은 값이면 정답이 둘
        for i, c in enumerate(choices):
            if i != corr:
                v = answer_value(str(c))
                if v is not None and kindv == 'value' and sp.simplify(v - val) == 0:
                    return {'status': 'rejected', 'kind': kind, 'reason': '정답과 같은 값의 보기가 둘 이상 있어요.'}
    return {'status': 'verified', 'kind': kind, 'correct': corr, 'value': str(val), 'reason': '독립 계산(sympy)으로 정답이 확인됐어요.'}


MODE = sys.argv[3] if len(sys.argv) > 3 else 'calc'


def main():
    items = json.load(open(sys.argv[1], encoding='utf-8'))
    out = []
    for it in items:
        try:
            out.append(verify(it, MODE))
        except Exception as e:  # 검증기 오류는 통과로 처리하지 않고 사람 확인으로 넘겨요
            out.append({'status': 'review', 'reason': '자동 검증 중 오류가 있어 사람이 확인해야 해요.'})
    json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False)
    c = {}
    for r in out:
        c[r['status']] = c.get(r['status'], 0) + 1
    print('검증소 결과', c)


if __name__ == '__main__':
    main()
