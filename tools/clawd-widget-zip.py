"""ClawdWidget/ 폴더를 다운로드용 zip 으로 묶어요. 위젯 파일을 고친 뒤 실행하세요.
사용: python tools/clawd-widget-zip.py"""
import pathlib
import zipfile

SRC = pathlib.Path(__file__).resolve().parent.parent / "ClawdWidget"
OUT = SRC / "download" / "ClawdWidget.zip"
SKIP = {"position.json"}  # 내 컴퓨터의 위젯 위치·설정이라 빼요

files = [p for p in sorted(SRC.rglob("*"))
         if p.is_file() and p.name not in SKIP and not {"download", "__pycache__"} & set(p.relative_to(SRC).parts)]
with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for p in files:
        info = zipfile.ZipInfo("ClawdWidget/" + p.relative_to(SRC).as_posix(), (2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, p.read_bytes())
print(f"{OUT.name}: 파일 {len(files)}개, {OUT.stat().st_size // 1024}KB")
