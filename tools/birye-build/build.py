#!/usr/bin/env python3
"""birye-sikdang/ (PAL 비례식당) 정적 폴더를 다시 만드는 도구.

사용법:  python3 tools/birye-build/build.py <PAL-birye-sikdang/public 경로>

입력(<public>)은 ramalok3846/PAL-birye-sikdang 리포의 public/ 폴더(가볍게 만든 연보라 버전)입니다.
이 도구는 그것을 /birye-sikdang/ 하위 경로에서 돌아가게 바꿉니다:
  * /assets, /fonts, /privacy ... 절대경로를 /birye-sikdang/ 아래로 옮김
  * /api/*  ->  /api/birye/*   (Vercel 서버리스 함수: api/birye/[...path].js)
  * vinext(RSC) 런타임은 쓰지 않고 React 로 직접 마운트(app/boot.js) → 하위 경로에서도 안전
  * 개인정보/이미지출처 페이지는 스크립트 없는 정적 페이지로 변환
모든 치환은 개수를 검증하므로 번들이 달라지면 조용히 넘어가지 않고 실패합니다.
"""
import glob
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(REPO, "birye-sikdang")
BASE = "/birye-sikdang"


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


def sub(s, old, new, count, label):
    n = s.count(old)
    if n != count:
        raise SystemExit(f"[{label}] {old[:60]!r}: expected {count}, found {n}")
    return s.replace(old, new)


ENGINE_EXPORTS = ["ba", "Pi", "Xi", "Nr", "Ni", "lc", "uc", "ya", "_a", "va", "no", "Xa", "Za", "Ya", "mi", "Eo", "xn", "Mr", "Ri"]


def make_engine(page_js):
    """화면 번들(page-*.js)에서 게임 엔진(순수 함수)만 꺼내 서버(Node)용 CommonJS 로 만듭니다.
    React·아이콘 import 는 가짜(stub)로 바꾸고, 마지막 export 대신 필요한 함수만 내보냅니다.
    → 자체(Firebase) 백엔드가 화면과 '완전히 같은 규칙'으로 게임 상태를 계산합니다."""
    m = re.match(r'import\{r as e\}from"[^"]+";import\{i as t,n,r\}from"[^"]+";import\{r as i,t as a\}from"[^"]+";', page_js)
    if not m:
        raise SystemExit("[engine] import header not recognised")
    body = page_js[m.end():]
    tail = "export{Gl as default};"
    if not body.endswith(tail):
        raise SystemExit("[engine] export tail not recognised")
    body = body[: -len(tail)]
    for name in ENGINE_EXPORTS:  # 최상위 선언 확인
        if not re.search(r"(?:function %s\(|[,;]%s=|var %s=)" % ((re.escape(name),) * 3), body):
            raise SystemExit(f"[engine] top-level symbol {name} not found")
    head = (
        "// 자동 생성 파일 — tools/birye-build/build.py 가 화면 번들에서 만듭니다. 직접 고치지 마세요.\n"
        "/* eslint-disable */\n'use strict';\n"
        "const __F=Symbol('F');\n"
        "const __React={forwardRef:(f)=>({render:f}),createElement:()=>({}),createContext:()=>({Provider:{},Consumer:{}}),"
        "memo:(f)=>f,lazy:(f)=>f,Fragment:__F,Suspense:__F,useState:()=>[undefined,()=>{}],useRef:()=>({current:null}),"
        "useEffect:()=>{},useCallback:(f)=>f,useMemo:(f)=>f()};\n"
        "const e=(m)=>m,t=()=>__React,n=()=>({}),r=()=>({jsx:()=>({}),jsxs:()=>({}),Fragment:__F});\n"
        "const i=(...a)=>a.filter(Boolean).join(' '),a=function(){return null};\n"
    )
    return head + body + "\nmodule.exports={" + ",".join(ENGINE_EXPORTS) + "};\n"


def main(src):
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    chunks = os.path.join(src, "_next/static/chunks")
    page_src = glob.glob(os.path.join(chunks, "page-*.js"))[0]
    page_name = os.path.basename(page_src)
    framework = os.path.basename(glob.glob(os.path.join(chunks, "framework-*.js"))[0])
    runtime = os.path.basename(glob.glob(os.path.join(chunks, "rolldown-runtime-*.js"))[0])

    # 1) 이미지·영상·글꼴·로고 그대로 복사
    for d in ("assets", "fonts"):
        shutil.copytree(os.path.join(src, d), os.path.join(OUT, d))
    for f in ("favicon.svg", "logo.svg", "logo.png", "brand-pal.svg"):
        shutil.copy(os.path.join(src, f), os.path.join(OUT, f))

    # 2) JS: vinext 런타임(index, layout-segment-context)은 빼고 필요한 것만
    os.makedirs(os.path.join(OUT, "app/chunks"))
    icon = os.path.basename(glob.glob(os.path.join(chunks, "Icon-*.js"))[0])
    for name in (framework, runtime, icon):
        shutil.copy(os.path.join(chunks, name), os.path.join(OUT, "app/chunks", name))

    js = read(page_src)
    # 모든 /assets/ 앞은 ` 또는 " (문자열 시작) 임을 확인
    for m in re.finditer(r"/assets/", js):
        assert js[m.start() - 1] in "`\"", js[m.start() - 20:m.start() + 20]
    js = js.replace("/assets/", BASE + "/assets/")
    # 집 가구 이미지 경로 검증 정규식(/^\/assets\/house-furniture\/.../)도 같은 접두사로
    js = sub(js, r"/^\/assets\/house-furniture\/", r"/^\/birye-sikdang\/assets\/house-furniture\/", 1, "house-furniture regex")
    n_api = js.count("`/api/")
    assert n_api == js.count("/api/") == 35, n_api
    js = js.replace("`/api/", "`/api/birye/")
    js = sub(js, "`/brand-pal.svg`", f"(window.__birye_icon||`{BASE}/brand-pal.svg`)", 1, "brand-pal")
    js = sub(js, "href:`/`,children:[(0,$.jsx)(`span`,{className:`brand-mark`",
             f"href:`{BASE}/`,children:[(0,$.jsx)(`span`,{{className:`brand-mark`", 1, "brand link")
    js = sub(js, "`/?teacherPlay=`", f"`{BASE}/?teacherPlay=`", 1, "teacherPlay link")
    n = len(re.findall(r"`/(privacy|credits)", js))
    assert n == 8, n
    js = re.sub(r"`/(privacy|credits)", lambda m: "`" + BASE + "/" + m.group(1), js)
    # 최종 관리자 비밀번호 입력칸의 12자 이상 제한: 자체(Firebase) 백엔드에서는 비밀번호가 아니라 Firebase 로그인 창을 쓰므로 해제
    # (원본 백엔드는 서버에서 비밀번호를 직접 검증하므로 보안은 그대로예요)
    js = sub(js, "autoComplete:`current-password`,value:u,onChange:e=>d(e.target.value),placeholder:`비밀번호 입력`",
             "autoComplete:`current-password`,value:u,onChange:e=>d(e.target.value),placeholder:`비밀번호 입력`", 1, "operator input")
    js = sub(js, "type:`password`,minLength:12,maxLength:128,", "type:`password`,maxLength:128,", 1, "operator minLength")
    write(os.path.join(OUT, "app/chunks", page_name), js)
    write(os.path.join(REPO, "api/_birye/fallback/engine.generated.js"), make_engine(js))

    # 3) CSS — 연보라로 구워진 파일이 아니라 "원래 색" CSS(original/index.css)를 기준으로 쓰고,
    #    색·아이콘은 theme.js 가 맨 위 설정 블록(THEME = 번호)에 따라 적용합니다.
    css = read(os.path.join(HERE, "original", "index.css"))
    assert css.count("/assets/") == 13 and css.count("/fonts/") == 3
    css = css.replace("/assets/", BASE + "/assets/").replace("/fonts/", BASE + "/fonts/")
    css = read(os.path.join(HERE, "templates", "theme-header.css")) + css + (
        "\n/* 브랜드 아이콘 크기 (건드리지 않아도 됩니다) */\n"
        ".brand-mark .brand-pal{display:block;width:76%;height:auto}\n"
        'html[data-birye-icon="chef"] .brand-mark .brand-pal{width:58%}\n')
    write(os.path.join(OUT, "app/css/birye.css"), css)
    for f in ("brand-chef.svg", "favicon-chef.svg"):
        shutil.copy(os.path.join(HERE, "templates", f), os.path.join(OUT, f))

    # 4) 셸 / boot / shim
    tpl = {k: read(os.path.join(HERE, "templates", k)) for k in ("index.html", "boot.js", "shim.js", "theme.js")}
    vals = {"BASE": BASE, "CSS": "birye.css", "PAGE": page_name, "FRAMEWORK": framework, "RUNTIME": runtime}
    for k, v in tpl.items():
        for key, val in vals.items():
            v = v.replace("{{" + key + "}}", val)
        assert "{{" not in v, k
        tpl[k] = v
    write(os.path.join(OUT, "index.html"), tpl["index.html"])
    write(os.path.join(OUT, "app/boot.js"), tpl["boot.js"])
    write(os.path.join(OUT, "app/shim.js"), tpl["shim.js"])
    write(os.path.join(OUT, "app/theme.js"), tpl["theme.js"])

    # 5) 정책 페이지 = 스크립트 없는 정적 페이지
    for page in ("privacy", "credits"):
        html = read(os.path.join(src, page, "index.html"))
        html = re.sub(r"<script\b[^>]*>.*?</script>", "", html, flags=re.S)
        html = re.sub(r"<link rel=\"modulepreload\"[^>]*>", "", html)
        html = re.sub(r"<link rel=\"stylesheet\"[^>]*>",
                      f'<script src="{BASE}/app/theme.js"></script><noscript><link rel="stylesheet" href="{BASE}/app/css/birye.css"/></noscript>',
                      html, count=1)
        html = html.replace("/favicon.svg", BASE + "/favicon.svg")
        html = html.replace('href="/"', f'href="{BASE}/"')
        html = re.sub(r'(href|src)="/(assets|fonts)/', lambda m: f'{m.group(1)}="{BASE}/{m.group(2)}/', html)
        html = html.replace('href="/privacy', f'href="{BASE}/privacy').replace('href="/credits', f'href="{BASE}/credits')
        assert html.count("<script") == 1  # 테마 로더 하나뿐
        if page == "privacy":  # 운영 구조(Vercel + 원본 Cloudflare + 대비 Firebase)에 맞춘 문구 (tools/birye-build/privacy_patch.py)
            import privacy_patch
            html, _ = privacy_patch.apply(html)
        write(os.path.join(OUT, page, "index.html"), html)
    # 6) 기능별 주소(폴란드 퀴즈처럼): /birye-sikdang/teacher/ 등 -> 파라미터로 열기
    shortcuts = {"teacher": "teacher", "admin": "admin", "weeding": "weeding", "house": "house",
                 "practice": "practice", "ranking": "tab=ranking", "recipes": "tab=recipes",
                 "wardrobe": "tab=wardrobe", "restaurant": "tab=restaurant"}
    for folder, query in shortcuts.items():
        key = query if "=" in query else query
        write(os.path.join(OUT, folder, "index.html"),
              '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
              '<title>PAL 비례식당</title><meta name="robots" content="noindex">'
              f'<script>var q=location.search.replace(/^\\?/,"");location.replace("{BASE}/?{key}"+(q?"&"+q:""));</script>'
              f'<noscript><meta http-equiv="refresh" content="0;url={BASE}/?{key}"></noscript></head>'
              f'<body><a href="{BASE}/?{key}">PAL 비례식당으로 이동</a></body></html>\n')
    print("ok ->", OUT)


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]))
