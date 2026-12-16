# -*- coding: utf-8 -*-
"""巫术达芙妮离线图鉴 — 本地服务器 + 启动器。

纯标准库实现：启动本地 HTTP 服务，托管 app/ 静态文件，并用 /api/ratings
持久化用户评级数据。双击运行后自动打开默认浏览器。支持单实例。
"""
import os
import sys
import json
import time
import socket
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_PORT = 8765

# 最近一次浏览器心跳时间；None 表示还没收到过心跳（不触发自动退出）
LAST_SEEN = [None]
HEARTBEAT_TIMEOUT = 60  # 秒，仅在 EventSource 不可用时作为兜底
# EventSource 长连接：页面开着时连接保持（后台标签页不会被浏览器降频断开），关闭页面后连接断开
SSE_LOCK = threading.Lock()
SSE_COUNT = [0]
LAST_SSE_CLOSED = [0.0]
SSE_GRACE = 2.5  # 允许页面刷新时的短暂重连间隔


def _print(*a):
    # 窗口化打包（--noconsole）下 sys.stdout 可能为 None
    try:
        print(*a)
    except Exception:
        pass


def app_dir():
    """静态资源目录：打包后从 PyInstaller 解包目录读取，开发时取脚本旁 app/。"""
    if getattr(sys, "frozen", False):  # PyInstaller
        return os.path.join(sys._MEIPASS, "app")
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")


def ratings_path():
    """评级数据文件：优先放在可执行文件/脚本旁边，便于备份迁移。"""
    if getattr(sys, "frozen", False):
        return os.path.join(os.path.dirname(sys.executable), "ratings.json")
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "ratings.json")


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".glb": "model/gltf-binary",
        ".webp": "image/webp",
        ".webmanifest": "application/manifest+json",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=app_dir(), **kwargs)

    def _handle_events(self):
        """SSE 长连接：页面存活期间保持连接；浏览器关闭后连接断开。"""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        with SSE_LOCK:
            SSE_COUNT[0] += 1
        try:
            self.wfile.write(b"retry: 2000\n\n")
            self.wfile.flush()
            while True:
                time.sleep(1)
                self.wfile.write(b": ping\n\n")
                self.wfile.flush()
        except Exception:
            pass
        finally:
            with SSE_LOCK:
                SSE_COUNT[0] = max(0, SSE_COUNT[0] - 1)
                LAST_SSE_CLOSED[0] = time.time()
            self.close_connection = True

    def _ratings_read(self):
        try:
            with open(ratings_path(), "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return self._default_ratings()

    def _default_ratings(self):
        """内置默认评级：打包进 exe 时随附，发给他人也能直接查看内容。"""
        if getattr(sys, "frozen", False):
            p = os.path.join(sys._MEIPASS, "default_ratings.json")
            try:
                with open(p, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                return {}
        return {}

    def _ratings_write(self, data):
        tmp = ratings_path() + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, ratings_path())

    def _send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health":
            self._send_json({"ok": True, "app": "wizapp"})
            return
        if self.path == "/api/events":
            self._handle_events()
            return
        if self.path == "/api/ping":
            LAST_SEEN[0] = time.time()
            self._send_json({"ok": True})
            return
        if self.path.startswith("/api/ratings"):
            self._send_json(self._ratings_read())
            return
        super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/ratings"):
            try:
                n = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(n) if n else b"{}"
                data = json.loads(raw.decode("utf-8"))
                if not isinstance(data, dict):
                    raise ValueError("ratings must be an object")
                self._ratings_write(data)
                self._send_json({"ok": True})
            except Exception as e:
                self._send_json({"ok": False, "error": str(e)}, status=400)
            return
        super().do_POST()

    def log_message(self, fmt, *args):
        pass


def find_free_port(start=DEFAULT_PORT):
    for port in range(start, start + 100):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return start


def watchdog(httpd, timeout=HEARTBEAT_TIMEOUT, interval=1):
    """浏览器关闭后自动退出服务器。

    优先依据 EventSource 长连接（SSE_COUNT）：页面打开时连接保持，
    即使标签页在后台被浏览器节流也不会误退出；页面关闭后连接断开。
    EventSource 不可用时退回 /api/ping 心跳兜底。
    """
    while True:
        time.sleep(interval)
        now = time.time()
        with SSE_LOCK:
            active = SSE_COUNT[0]
            closed_at = LAST_SSE_CLOSED[0]
        if active > 0:
            continue
        if closed_at and now - closed_at > SSE_GRACE:
            with SSE_LOCK:
                if SSE_COUNT[0] > 0:
                    continue
            _print("浏览器已关闭，退出程序")
            httpd.shutdown()
            return
        if not closed_at and LAST_SEEN[0] is not None and now - LAST_SEEN[0] > timeout:
            _print("长时间无心跳，退出程序")
            httpd.shutdown()
            return


def main():
    # 单实例：默认端口已被占用（说明本程序已在运行），直接打开浏览器后退出
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        if probe.connect_ex(("127.0.0.1", DEFAULT_PORT)) == 0:
            _print("已在运行，直接打开浏览器")
            webbrowser.open(f"http://127.0.0.1:{DEFAULT_PORT}/")
            return

    port = find_free_port()
    httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    url = f"http://127.0.0.1:{port}/"
    _print(f"巫术达芙妮离线图鉴已启动：{url}")
    threading.Thread(target=watchdog, args=(httpd,), daemon=True).start()
    threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
