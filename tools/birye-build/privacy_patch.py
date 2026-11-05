#!/usr/bin/env python3
"""개인정보 처리방침(/birye-sikdang/privacy/)을 현재 운영 구조에 맞게 고칩니다.

원본 방침은 "독립 Cloudflare 서비스"만 전제로 쓰였지만, 지금은
  * 화면·API 중계 = PAL 홈페이지(Vercel),
  * 저장·처리 = 1순위 원본 서버(Cloudflare Workers·D1), 연결 장애 시에만 대비 서버(Google Firebase, pal-inte-db)
구조입니다. 사실과 달라진 문구만 고치고, 확인하지 못한 조건(국가·보관기간 등)은 기존 방침처럼 "추가 확인 중"으로 적습니다.

사용:  python3 tools/birye-build/privacy_patch.py [privacy/index.html 경로]   (이미 적용돼 있으면 아무것도 안 함)
"""
import os
import sys

VERSION = "2026-11-05-hosting-vercel-firebase-1"
MARK = VERSION

EDITS = [
    # (설명, 찾을 문장, 바꿀 문장)
    ("scope",
     "이 방침은 비례식당의 독립 Cloudflare 서비스에 적용합니다.",
     "이 방침은 PAL 홈페이지(ramalok.kr) 안에서 제공하는 비례식당의 독립 서비스에 적용합니다. 화면과 요청 중계는 PAL 홈페이지(Vercel)가, 학급·게임 기록의 저장·처리는 기본적으로 원본 서버(Cloudflare)가 맡고, 원본 서버에 연결할 수 없을 때에 한해 대비 서버(Google Firebase)가 이어서 처리합니다."),
    ("technical-info",
     "Cloudflare가 서비스 제공 과정에서 처리하는 기술 정보의 범위는",
     "Cloudflare·Vercel(원본 서버 장애 시에는 Google)이 서비스 제공 과정에서 처리하는 기술 정보의 범위는"),
    ("backup-conditions",
     "Cloudflare의 별도 사업자 운영 기록·백업 조건은 실제 적용 서비스 조건을 확인합니다.",
     "Cloudflare·Vercel·Google의 별도 사업자 운영 기록·백업 조건은 실제 적용 서비스 조건을 확인합니다."),
    ("admin-access",
     "운영자는 Cloudflare 관리 권한을 필요한 사람으로 제한하고,",
     "운영자는 Cloudflare·Vercel·Firebase 관리 권한을 필요한 사람으로 제한하고,"),
    ("guest-access",
     "비로그인 체험도 Cloudflare를 통해 접속하므로",
     "비로그인 체험도 Vercel·Cloudflare(원본 서버 장애 시 Google)를 통해 접속하므로"),
]

# 6-2 위탁받는 자 표: Cloudflare 행 뒤(네이버클라우드 행 앞)에 두 행 추가
ROWS_6_2 = (
    "<tr><td>Vercel Inc.<br/>Vercel 호스팅·서버리스 함수<br/>(미국 소재)</td>"
    "<td>비례식당 화면(웹페이지) 제공과, 화면에서 오는 로그인·학급·게임 요청을 원본 서버(Cloudflare)나 대비 서버로 전달하는 중계. "
    "접속 시 IP·요청·기기 등 통신 정보와 전달되는 요청 내용을 처리합니다. 운영자는 요청 본문·비밀번호를 별도로 기록하거나 저장하지 않습니다.</td>"
    "<td>제공사 자체의 접속·실행 기록 보유 기준, 실제 처리 국가·재수탁 적용 범위는 추가 확인 중입니다.</td></tr>"
    "<tr><td>Google LLC<br/>Firebase Realtime Database·Authentication<br/>(미국 소재)</td>"
    "<td>원본 서버에 연결할 수 없을 때에 한해 쓰는 대비 서버의 저장·인증, 그리고 운영자의 관리자 로그인(PAL 통합 계정). "
    "대비 서버가 쓰이는 동안 입력되는 제1항의 계정·학급·학습·권리 요청·보안 기록과 암호화된 비밀번호 값을 저장합니다.</td>"
    "<td>데이터베이스 지역은 아시아·태평양(asia-southeast1)으로 설정돼 있으며 이 역시 한국 저장을 보장하지 않습니다. "
    "교사의 학생·학급·계정 삭제 요청은 대비 서버에서도 즉시 삭제로 처리합니다. 다만 대비 서버에는 이용 종료일이 지난 학급을 자동으로 파기하는 기능이 아직 없어 운영자가 학급 삭제로 직접 정리합니다. "
    "제공사의 복구·운영 기록 기준과 실제 처리 국가·재수탁 범위는 추가 확인 중입니다.</td></tr>"
)
ANCHOR_6_2 = "<tr><td>네이버클라우드<br/>NAVER WORKS 메일</td>"

# 6-3 국외 처리 표: 첫 행(이전받는 자) 뒤에 한 행 추가
ROW_6_3 = (
    "<tr><td>추가 이전받는 자·연락처</td><td>Vercel Inc.(미국 소재, 화면·요청 중계)와 Google LLC(미국 소재, 원본 서버 장애 시 대비 서버). "
    "소재지와 실제 처리국이 같다는 의미는 아니며, 대비 서버 데이터베이스 지역은 아시아·태평양(asia-southeast1)입니다. 서비스별 실제 국가·재수탁 처리 범위는 추가 확인 중입니다.</td></tr>"
)
ANCHOR_6_3 = "<tr><td>이전 항목·목적</td>"

CHANGELOG = (
    f"<p><b>2026. 11. 5.<!-- --> · <!-- -->{VERSION}</b></p>"
    "<p>비례식당을 PAL 홈페이지(Vercel) 안에서 제공하도록 바꾸면서 안내를 고쳤습니다. 화면·요청 중계는 Vercel이, 저장·처리는 기존과 같이 원본 서버(Cloudflare)가 맡습니다. "
    "원본 서버에 연결할 수 없을 때에 한해 대비 서버(Google Firebase)가 이어서 처리하며, 이 경우 위탁받는 자와 국외 처리 항목(6-2, 6-3)을 추가로 안내합니다. "
    "수집 항목·목적·보유기간과 기존 등록 확인 기록의 날짜·내용·버전·동의 범위는 바꾸지 않았습니다.</p>"
)
ANCHOR_8 = "8. 안내 변경 기록</h2>"


def apply(html):
    if MARK in html:
        return html, False
    for name, old, new in EDITS:
        n = html.count(old)
        if n != 1:
            raise SystemExit(f"[privacy:{name}] expected 1 match, found {n}: {old[:40]!r}")
        html = html.replace(old, new)
    for name, anchor, add, before in (("6-2", ANCHOR_6_2, ROWS_6_2, True), ("6-3", ANCHOR_6_3, ROW_6_3, True)):
        if html.count(anchor) != 1:
            raise SystemExit(f"[privacy:{name}] anchor count {html.count(anchor)}")
        html = html.replace(anchor, add + anchor)
    if html.count(ANCHOR_8) != 1:
        raise SystemExit("[privacy:8] anchor")
    html = html.replace(ANCHOR_8, ANCHOR_8 + CHANGELOG)
    return html, True


if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "birye-sikdang", "privacy", "index.html")
    src = open(path, encoding="utf-8").read()
    out, changed = apply(src)
    if changed:
        open(path, "w", encoding="utf-8").write(out)
    print("privacy: " + ("patched" if changed else "already up to date"), path)
