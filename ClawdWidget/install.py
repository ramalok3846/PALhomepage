"""위젯을 Claude 데스크톱 앱에 연결한다. 기존 설정은 백업 후 clawd 항목만 추가."""
import glob
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable.replace("pythonw.exe", "python.exe")
PYW = PY.replace("python.exe", "pythonw.exe")


def config_dirs():
    found = [os.path.join(os.environ["APPDATA"], "Claude")]
    found += glob.glob(os.path.join(os.environ["LOCALAPPDATA"], "Packages", "*Claude*",
                                    "LocalCache", "Roaming", "Claude"))
    return [d for d in found if os.path.isdir(d)]


def connect(folder):
    path = os.path.join(folder, "claude_desktop_config.json")
    conf = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8-sig") as f:
            text = f.read().strip()
        conf = json.loads(text) if text else {}
        shutil.copy(path, path + time.strftime(".backup-%Y%m%d-%H%M%S"))
    conf.setdefault("mcpServers", {})["clawd-widget"] = {
        "command": PY, "args": [os.path.join(HERE, "mcp_server.py")]}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(conf, f, ensure_ascii=False, indent=2)
    print("연결 완료:", path)


def main():
    dirs = config_dirs()
    if not dirs:
        print("Claude 설정 폴더를 못 찾았어요. Claude 데스크톱 앱을 한 번 실행한 뒤 다시 해 주세요.")
    for d in dirs:
        try:
            connect(d)
        except ValueError:
            print("설정 파일 형식이 깨져 있어 건드리지 않았어요:", d)
    if input("윈도우를 켤 때 위젯도 자동 실행할까요? (y/n) ").strip().lower() == "y":
        startup = os.path.join(os.environ["APPDATA"], "Microsoft", "Windows",
                               "Start Menu", "Programs", "Startup", "clawd-widget.bat")
        with open(startup, "w", encoding="mbcs") as f:
            f.write(f'@start "" "{PYW}" "{os.path.join(HERE, "widget.pyw")}"\n')
        print("자동 실행 등록:", startup)
    subprocess.Popen([PYW, os.path.join(HERE, "widget.pyw")])
    print("위젯을 켰어요. Claude 앱을 트레이에서 '종료'한 뒤 다시 켜 주세요.")


main()
