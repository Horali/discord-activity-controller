import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "clients"))
from controller_client import ControllerClient  # noqa: E402


def wait_for(fn, seconds=3.0):
    end = time.time() + seconds
    while time.time() < end:
        if fn():
            return True
        time.sleep(0.02)
    return False


def test_closed_controller_gives_none():
    c = ControllerClient("mlbb", "Mobile Legends", url="http://127.0.0.1:1", interval=10)
    assert c.light == "wait"
    c.start()
    assert wait_for(lambda: c.light == "none")
    assert c.switch is None
    c.stop()


def test_live_controller_gives_its_answer():
    seen = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            seen.append((self.headers.get("Content-Type"), self.headers.get("Origin"),
                         json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
            data = json.dumps({"light": "red", "switch": "off"}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    changes = []
    c = ControllerClient("mlbb", "Mobile Legends", url=f"http://127.0.0.1:{srv.server_port}",
                         interval=10, on_change=lambda: changes.append(1))
    c.update(online=True, showing=True, preview={"headline": "Playing MLBB"})
    c.start()
    assert wait_for(lambda: c.light == "red")
    assert c.switch == "off"
    assert changes == [1]
    ctype, origin, body = seen[0]
    assert ctype == "application/json" and origin is None
    assert body["id"] == "mlbb" and body["online"] is True and body["showing"] is True
    assert body["preview"] == {"headline": "Playing MLBB"}
    c.stop()
    srv.shutdown()
