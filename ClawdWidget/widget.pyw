"""Clawd 바탕화면 위젯. 127.0.0.1:48765 로 상태를 받아 애니메이션을 보여준다."""
import json
from fractions import Fraction
import os
import queue
import sys
import threading
import time
import tkinter as tk
from http.server import BaseHTTPRequestHandler, HTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 48765
KEY = "#010203"  # 이 색은 투명하게 처리된다
CONF = os.path.join(HERE, "position.json")
LABEL = {"idle": "쉬는 중", "idle-doze": "졸는 중", "hello": "안녕!", "thinking": "생각 중",
         "bash": "명령 실행 중", "browser": "브라우저 보는 중", "reading": "읽는 중",
         "writing": "쓰는 중", "search": "검색 중", "ask": "대답을 기다려요",
         "done": "다 했어요", "crash": "문제가 생겼어요"}
inbox = queue.Queue()
hotkeys = queue.Queue()  # F8 을 누르면 "toggle", 등록에 실패하면 "fail"


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        # 웹페이지가 몰래 보내는 요청은 받지 않는다
        if self.headers.get("X-Clawd") != "1" or self.headers.get("Host") != f"127.0.0.1:{PORT}":
            self.send_response(403)
            self.end_headers()
            return
        try:
            data = json.loads(self.rfile.read(min(int(self.headers["Content-Length"]), 4096)))
            inbox.put((str(data["state"]), str(data.get("message", ""))[:60],
                       str(data.get("worker", ""))[:20]))
            self.send_response(204)
        except Exception:
            self.send_response(400)
        self.end_headers()

    def log_message(self, *args):
        pass


class Server(HTTPServer):
    allow_reuse_address = os.name != "nt"  # 윈도우에서 두 번 실행되는 것 방지


WORKING = ("thinking", "bash", "browser", "reading", "writing", "search")
MAX_PANELS = 2


class Panel:
    """Claude 작업 하나를 맡는 Clawd 한 마리."""

    def __init__(self, owner, worker):
        self.worker, self.message = worker, ""
        self.state, self.index, self.since, self.due = "idle", 0, time.time(), 0
        self.frame = tk.Frame(owner.body, bg=KEY)
        self.pic = tk.Label(self.frame, bg=KEY, bd=0)
        self.pic.pack()
        self.text = tk.Label(self.frame, padx=10, pady=3)
        for w in (self.frame, self.pic, self.text):
            owner.bind_mouse(w)


class Widget:
    def __init__(self, root):
        self.root = root
        with open(os.path.join(HERE, "anim", "anim.json"), encoding="utf-8") as f:
            self.meta = json.load(f)
        conf = {}
        try:
            with open(CONF, encoding="utf-8") as f:
                conf = json.load(f)
        except (OSError, ValueError):
            pass
        self.pct = conf.get("pct", conf.get("zoom", 2) * 100)
        self.top = tk.BooleanVar(value=conf.get("top", False))
        self.back_on = tk.BooleanVar(value=conf.get("back", True))
        self.alpha = tk.IntVar(value=conf.get("alpha", 50))
        self.light = tk.BooleanVar(value=conf.get("light", False))
        self.show_text = tk.BooleanVar(value=conf.get("text", True))
        self.zoomvar = tk.IntVar(value=self.pct)
        self.stack = tk.BooleanVar(value=conf.get("stack", False))
        self.show_name = tk.BooleanVar(value=conf.get("name", True))
        self.use_message = tk.BooleanVar(value=conf.get("message", True))
        self.font_size = tk.IntVar(value=conf.get("font", 10))
        self.labels = {**LABEL, **conf.get("labels", {})}
        self.settings = self.editor = None
        self.panels = []
        self.cache = {}

        root.overrideredirect(True)
        root.configure(bg=KEY)
        if sys.platform == "win32":
            root.attributes("-transparentcolor", KEY)
        x = conf.get("x", root.winfo_screenwidth() - 460)
        y = conf.get("y", root.winfo_screenheight() - 300)
        x = max(0, min(x, root.winfo_screenwidth() - 100))
        y = max(0, min(y, root.winfo_screenheight() - 100))
        root.geometry(f"+{x}+{y}")

        self.body = tk.Frame(root, bg=KEY)
        self.body.pack()

        # 반투명 배경은 별도 창이다. 그래야 Clawd 는 선명하게 남는다
        self.back = tk.Toplevel(root)
        self.back.overrideredirect(True)
        self.back.configure(bg=KEY)
        if sys.platform == "win32":
            self.back.attributes("-transparentcolor", KEY)
        self.canvas = tk.Canvas(self.back, bg=KEY, highlightthickness=0)
        self.canvas.pack(fill="both", expand=True)
        self.bind_mouse(self.canvas)
        self.box = None
        root.bind("<Configure>", lambda e: self.sync_back())

        self.panels.append(Panel(self, ""))
        self.set_state("hello", "", "")
        root.after(200, self.apply_all)
        self.hidden = False
        self.start_hotkey()
        self.tick()
        self.poll()

    def start_hotkey(self):
        """F8 로 위젯을 숨기고 다시 보이게 한다. 다른 앱을 쓰는 중에도 동작한다."""
        if sys.platform != "win32":
            return

        def run():
            import ctypes
            from ctypes import wintypes
            user32 = ctypes.windll.user32
            if not user32.RegisterHotKey(None, 1, 0x4000, 0x77):  # 반복 없음, F8
                hotkeys.put("fail")
                return
            msg = wintypes.MSG()
            while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                if msg.message == 0x0312:
                    hotkeys.put("toggle")

        threading.Thread(target=run, daemon=True).start()

    def toggle(self):
        self.hidden = not self.hidden
        if self.hidden:
            self.root.withdraw()
            self.back.withdraw()
        else:
            self.root.deiconify()
            self.apply_all()

    def bind_mouse(self, w):
        w.bind("<ButtonPress-1>", self.press)
        w.bind("<B1-Motion>", self.drag)
        w.bind("<ButtonRelease-1>", lambda e: self.save())
        w.bind("<Button-3>", self.open_settings)
        w.bind("<Double-Button-1>", self.open_claude)

    def frames(self, state):
        key = (state, self.pct)
        if key not in self.cache:
            m = self.meta[state]
            ratio = Fraction(self.pct, 100).limit_denominator(4)
            sheet = tk.PhotoImage(file=os.path.join(HERE, "anim", state + ".png"))
            out = []
            for i in range(len(m["ms"])):
                img = tk.PhotoImage()
                img.tk.call(img, "copy", sheet, "-from", i * m["w"], 0, (i + 1) * m["w"], m["h"],
                            "-zoom", ratio.numerator, "-subsample", ratio.denominator)
                out.append(img)
            self.cache[key] = out
        return self.cache[key]

    def set_state(self, state, message, worker):
        if state not in LABEL:
            return
        panel = next((p for p in self.panels if p.worker == worker), None)
        if panel is None:
            # 쉬고 있는 자리가 있으면 그 자리를 쓰고, 둘 다 일하면 가장 오래된 자리를 바꾼다
            free = [p for p in self.panels if p.state not in WORKING + ("ask",)]
            if free:
                panel = free[0]
            elif len(self.panels) < MAX_PANELS:
                panel = Panel(self, worker)
                self.panels.append(panel)
                self.root.after(100, self.keep_on_screen)
            else:
                panel = min(self.panels, key=lambda p: p.since)
            panel.worker = worker
        if state != panel.state:
            panel.index, panel.due = 0, 0
        panel.state, panel.message, panel.since = state, message, time.time()
        self.layout()

    def keep_on_screen(self):
        # 두 마리가 되어 화면 밖으로 나가면 안쪽으로 당긴다
        self.root.update_idletasks()
        x, y = self.root.winfo_x(), self.root.winfo_y()
        nx = max(0, min(x, self.root.winfo_screenwidth() - self.root.winfo_reqwidth() - 10))
        ny = max(0, min(y, self.root.winfo_screenheight() - self.root.winfo_reqheight() - 10))
        if (nx, ny) != (x, y):
            self.root.geometry(f"+{nx}+{ny}")

    def caption(self, p):
        text = (self.use_message.get() and p.message) or self.labels[p.state]
        if len(self.panels) > 1 and self.show_name.get() and p.worker:
            text = f"[{p.worker}] {text}"
        return text

    def layout(self):
        light = self.light.get()
        for p in self.panels:
            p.frame.pack_forget()
        for p in self.panels:
            p.frame.pack(side="top" if self.stack.get() else "left", padx=4)
            p.text.config(text=self.caption(p), font=("맑은 고딕", self.font_size.get()),
                          bg="#ffffff" if light else "#262624", fg="#262624" if light else "#f5f4ee")
            if self.show_text.get():
                p.text.pack()
            else:
                p.text.pack_forget()

    def drop(self, panel):
        self.panels.remove(panel)
        panel.frame.destroy()
        self.layout()

    def tick(self):
        now = time.time()
        for p in self.panels:
            if now >= p.due:
                frames = self.frames(p.state)
                i = p.index % len(frames)
                p.pic.config(image=frames[i])
                p.index, p.due = i + 1, now + self.meta[p.state]["ms"][i] / 1000
        self.root.after(30, self.tick)

    def poll(self):
        while not hotkeys.empty():
            if hotkeys.get() == "toggle":
                self.toggle()
            else:
                self.set_state("crash", "F8 키를 쓸 수 없어요", self.panels[0].worker)
        while not inbox.empty():
            self.set_state(*inbox.get())
        for p in list(self.panels):
            age = time.time() - p.since
            finished = p.state in ("hello", "done", "crash") and age > 15
            stale = p.state in WORKING and age > 600  # 끝났다는 신호가 없을 때
            if (finished or stale or p.state in ("idle", "idle-doze")) and len(self.panels) > 1:
                self.drop(p)
            elif finished or stale:
                self.set_state("idle", "", p.worker)
            elif p.state == "idle" and age > 300:
                self.set_state("idle-doze", "", p.worker)
        self.root.after(200, self.poll)

    def apply_all(self):
        self.layout()
        if self.back_on.get():
            self.back.deiconify()
        else:
            self.back.withdraw()
        self.back.attributes("-alpha", self.alpha.get() / 100)
        self.root.update_idletasks()
        self.box = None
        self.sync_back()
        self.apply_top()

    def sync_back(self):
        """배경 창을 Clawd 창 위치와 크기에 맞춘다."""
        if not hasattr(self, "back"):
            return
        pad = 10
        w, h = self.root.winfo_width() + pad * 2, self.root.winfo_height() + pad * 2
        x, y = self.root.winfo_x() - pad, self.root.winfo_y() - pad
        box = (w, h, x, y, self.light.get())
        if box == self.box:
            return
        self.box = box
        self.back.geometry(f"{w}x{h}+{x}+{y}")
        r, color = 18, "#f0eee6" if self.light.get() else "#1f1e1d"
        self.canvas.delete("all")
        for ox, oy in ((0, 0), (w - 2 * r, 0), (0, h - 2 * r), (w - 2 * r, h - 2 * r)):
            self.canvas.create_oval(ox, oy, ox + 2 * r - 1, oy + 2 * r - 1, fill=color, outline=color)
        self.canvas.create_rectangle(r, 0, w - r, h, fill=color, width=0)
        self.canvas.create_rectangle(0, r, w, h - r, fill=color, width=0)

    def apply_top(self):
        top = self.top.get()
        self.back.attributes("-topmost", top)
        self.root.attributes("-topmost", top)
        if sys.platform == "win32":
            try:
                import ctypes
                from ctypes import wintypes
                u = ctypes.windll.user32
                u.FindWindowW.restype = u.GetParent.restype = wintypes.HWND
                u.GetParent.argtypes = [wintypes.HWND]
                setlong = getattr(u, "SetWindowLongPtrW", u.SetWindowLongW)
                setlong.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_void_p]
                # 항상 위가 아니면 바탕화면에 붙여서 Win+D 를 눌러도 남게 한다
                desk = None if top else u.FindWindowW("Progman", None)
                back = u.GetParent(self.back.winfo_id())
                setlong(back, -8, desk)
                # Clawd 창의 주인을 배경 창으로 두면 늘 배경 위에 그려진다
                setlong(u.GetParent(self.root.winfo_id()), -8, back if self.back_on.get() else desk)
            except Exception:
                pass
        self.root.lift()
        self.save()

    def resize(self):
        self.pct = self.zoomvar.get()
        self.cache.clear()
        for p in self.panels:
            p.due = 0
        self.apply_all()

    def open_claude(self, event=None):
        try:
            os.startfile("claude://")  # 켜져 있으면 창을 앞으로 가져온다
        except (OSError, AttributeError):
            self.set_state("crash", "Claude를 못 열었어요", self.panels[0].worker)

    def open_settings(self, event=None):
        if self.settings and self.settings.winfo_exists():
            self.settings.lift()
            return
        win = self.settings = tk.Toplevel(self.root)
        win.title("Clawd 설정")
        win.resizable(False, False)
        win.attributes("-topmost", True)
        x = min(event.x_root if event else 200, win.winfo_screenwidth() - 300)
        y = min(event.y_root if event else 200, win.winfo_screenheight() - 640)
        win.geometry(f"+{max(0, x)}+{max(0, y)}")
        f = tk.Frame(win, padx=18, pady=14)
        f.pack()
        opts = dict(font=("맑은 고딕", 10), anchor="w")
        for label, var in (("다른 앱 위에 보이기", self.top), ("뒤에 반투명 배경", self.back_on),
                           ("밝은 배경", self.light), ("두 마리를 위아래로 놓기", self.stack)):
            tk.Checkbutton(f, text=label, variable=var, command=self.apply_all, **opts).pack(fill="x")
        tk.Label(f, text="배경 진하기 (%)", **opts).pack(fill="x", pady=(10, 0))
        tk.Scale(f, from_=10, to=90, orient="horizontal", length=220, variable=self.alpha,
                 command=lambda v: self.apply_all()).pack(fill="x")
        tk.Scale(f, from_=50, to=400, resolution=25, orient="horizontal", length=220,
                 label="크기 (%)", variable=self.zoomvar, command=lambda v: self.resize()).pack(fill="x")
        tk.Label(f, text="아래 글자", font=("맑은 고딕", 10, "bold"), anchor="w").pack(
            fill="x", pady=(12, 0))
        for label, var in (("글자 보이기", self.show_text), ("Claude가 보낸 말 쓰기", self.use_message),
                           ("두 마리일 때 작업 이름 보이기", self.show_name)):
            tk.Checkbutton(f, text=label, variable=var, command=self.apply_all, **opts).pack(fill="x")
        tk.Scale(f, from_=8, to=16, orient="horizontal", label="글자 크기", variable=self.font_size,
                 command=lambda v: self.apply_all()).pack(fill="x")
        tk.Button(f, text="상태별 문구 바꾸기…", command=self.open_editor).pack(fill="x", pady=(6, 0))
        buttons = tk.Frame(f)
        buttons.pack(fill="x", pady=(14, 0))
        tk.Button(buttons, text="위젯 끄기", command=self.quit).pack(side="left")
        tk.Button(buttons, text="닫기", width=8, command=win.destroy).pack(side="right")

    def open_editor(self):
        if self.editor and self.editor.winfo_exists():
            self.editor.lift()
            return
        win = self.editor = tk.Toplevel(self.root)
        win.title("상태별 문구")
        win.attributes("-topmost", True)
        f = tk.Frame(win, padx=16, pady=12)
        f.pack()
        entries = {}
        for row, key in enumerate(LABEL):
            tk.Label(f, text=LABEL[key], anchor="w").grid(row=row, column=0, sticky="w", padx=(0, 8))
            entries[key] = tk.Entry(f, width=24)
            entries[key].insert(0, self.labels[key])
            entries[key].grid(row=row, column=1, pady=1)

        def done():
            for key, entry in entries.items():
                self.labels[key] = entry.get().strip()[:40] or LABEL[key]
            self.apply_all()
            win.destroy()

        tk.Label(f, text="'Claude가 보낸 말 쓰기'를 끄면 이 문구만 보여요.").grid(
            row=len(LABEL), columnspan=2, pady=(8, 4))
        tk.Button(f, text="저장", width=10, command=done).grid(row=len(LABEL) + 1, columnspan=2)

    def press(self, e):
        self.off = (e.x_root - self.root.winfo_x(), e.y_root - self.root.winfo_y())

    def drag(self, e):
        self.root.geometry(f"+{e.x_root - self.off[0]}+{e.y_root - self.off[1]}")

    def save(self):
        try:
            with open(CONF, "w", encoding="utf-8") as f:
                json.dump({"x": self.root.winfo_x(), "y": self.root.winfo_y(),
                           "pct": self.pct, "top": self.top.get(), "back": self.back_on.get(),
                           "alpha": self.alpha.get(), "light": self.light.get(),
                           "text": self.show_text.get(), "stack": self.stack.get(),
                           "name": self.show_name.get(), "message": self.use_message.get(),
                           "font": self.font_size.get(),
                           "labels": {k: v for k, v in self.labels.items() if v != LABEL[k]}},
                          f, ensure_ascii=False)
        except OSError:
            pass

    def quit(self):
        self.save()
        self.root.destroy()


if __name__ == "__main__":
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        sys.exit(0)  # 이미 실행 중
    threading.Thread(target=server.serve_forever, daemon=True).start()
    root = tk.Tk()
    Widget(root)
    root.mainloop()
