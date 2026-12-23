"""Runs the offline copy of the site on this computer, and the page for getting updates."""
import html
import json
import os
import socket
import sys
import threading
import time
import urllib.parse
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from . import update

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORTS = range(4615, 4625)
NOTES = os.path.join(ROOT, "my-notes.json")
state = {"busy": False, "message": "", "error": False, "code": "", "restart": False}
lock = threading.Lock()


def log(msg):
    try:
        with open(os.path.join(ROOT, "jfm.log"), "a", encoding="utf-8") as fh:
            fh.write(time.strftime("%Y-%m-%d %H:%M:%S ") + str(msg) + "\n")
    except OSError:
        pass


def say(msg, error=False, busy=False, **more):
    with lock:
        state.update(message=msg, error=error, busy=busy, **more)
    log(("ERROR " if error else "") + msg)


def notes():
    try:
        with open(NOTES, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return []


def add_note(n):
    l = notes()
    l.append(n)
    with open(NOTES + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(l, fh, ensure_ascii=False, indent=1)
    os.replace(NOTES + ".tmp", NOTES)


def in_background(fn):
    def run():
        try:
            fn()
        except Exception as e:  # shown to the person on the page, and written to jfm.log
            say(str(e) or e.__class__.__name__, error=True)
    with lock:
        if state["busy"]:
            return False
        state["busy"] = True
    threading.Thread(target=run, daemon=True).start()
    return True


def receive(code):
    from .beamit import BeamIt
    say("Connecting to JustBeamIt…", busy=True)
    folder = os.path.join(ROOT, ".download")
    os.makedirs(folder, exist_ok=True)

    def progress(pct):
        say("Downloading… %d%%" % pct, busy=True)
    path = BeamIt().receive(code, folder, raw=True, on_progress=progress)[0]
    with open(path, "rb") as fh:
        data = fh.read()
    os.remove(path)
    finish(data)


def finish(data):
    say("Checking the update…", busy=True)
    m = update.install(ROOT, data)
    code_changed = m.get("app_changed", True)
    say("Updated to version %s. %s" % (m["version"], "Close JFM and open it again to finish." if code_changed else "Reload the site to see it."), restart=code_changed)


def send_notes():
    from .beamit import BeamIt
    l = notes()
    if not l:
        raise ValueError("You have no notes to send.")
    out = os.path.join(ROOT, "my-notes-to-send.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(l, fh, ensure_ascii=False, indent=1)
    say("Getting a code…", busy=True)
    BeamIt().send([out], on_code=lambda c: say("Your code is %s. Keep this window open until it has been collected (up to 10 minutes)." % c, busy=True, code=c))
    os.replace(NOTES, NOTES.replace(".json", "-sent-%s.json" % time.strftime("%Y%m%d-%H%M%S")))
    os.remove(out)
    say("Your notes were collected. Thank you.", code="")


PAGE = """<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline copy</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css"><style>
main{max-width:40rem}.box{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:1.1rem 1.2rem;margin:1.2rem 0}
.row{display:flex;gap:.6rem;flex-wrap:wrap}.row input[type=text]{flex:1;font-size:1.3rem;letter-spacing:.15em;text-transform:none;max-width:12rem}
#msg{font-weight:600;min-height:1.5em}#msg.err{color:var(--bad)}h2{margin-bottom:.5rem}.code{font-size:2rem;font-weight:800;letter-spacing:.15em}</style></head>
<body><header class="top"><div class="wrap"><a class="brand" href="/">%(name)s</a><span class="grow"></span><nav><a href="/">Back to the site</a></nav></div></header>
<main class="wrap"><h1>Offline copy</h1><p class="muted">Version %(version)s. %(notes)s</p>
<p id="msg" role="status" aria-live="polite"></p><p class="code" id="code"></p>
<section class="box"><h2>Get an update</h2><p>Type the 6-letter JustBeamIt code you were given.</p>
<form class="row" id="get"><input type="text" id="c" maxlength="6" autocomplete="off" spellcheck="false" aria-label="JustBeamIt code" required><button class="btn">Get update</button></form>
<p class="muted small" style="margin-top:1rem">Downloaded the update file yourself from justbeamit.com? <label class="linkish">Choose the file<input type="file" id="file" hidden></label></p></section>
<section class="box"><h2>Your notes</h2><p>Mistake reports and ideas you send from this copy are kept here: <strong id="n">%(count)d</strong>.</p>
<p class="row"><button class="btn ghost" id="send" type="button">Send them back by JustBeamIt</button></p></section>
<section class="box"><h2>Something wrong?</h2><p class="row"><button class="btn ghost" id="back" type="button">Go back to the previous version</button><button class="btn ghost" id="quit" type="button">Close JFM</button></p></section>
</main><script src="/_jfm/page.js"></script></body></html>"""

SCRIPT = r"""
var msg=document.getElementById('msg'),codeEl=document.getElementById('code');
function post(u,body,type){return fetch(u,{method:'POST',headers:{'X-JFM':'1','Content-Type':type||'application/json'},body:body}).then(function(r){return r.json()});}
function poll(){fetch('/_jfm/status').then(function(r){return r.json()}).then(function(s){msg.textContent=s.message;msg.className=s.error?'err':'';codeEl.textContent=s.code||'';document.querySelectorAll('button').forEach(function(b){b.disabled=s.busy&&b.id!=='quit'});if(s.busy)setTimeout(poll,700);}).catch(function(){msg.textContent='JFM has closed.';});}
document.getElementById('get').onsubmit=function(e){e.preventDefault();post('/_jfm/receive',JSON.stringify({code:document.getElementById('c').value.trim()})).then(poll);};
document.getElementById('file').onchange=function(){var f=this.files[0];if(f)post('/_jfm/file',f,'application/octet-stream').then(poll);};
document.getElementById('send').onclick=function(){post('/_jfm/send-notes','{}').then(poll);};
document.getElementById('back').onclick=function(){if(confirm('Go back to the version before the last update?'))post('/_jfm/back','{}').then(poll);};
document.getElementById('quit').onclick=function(){post('/_jfm/quit','{}').then(function(){msg.textContent='JFM is closed. You can close this tab.';});};
poll();
"""

PILL = b'<a href="/_jfm/" style="position:fixed;bottom:.8rem;right:.8rem;z-index:20;background:#142023;color:#fff;padding:.35rem .8rem;border-radius:99px;font:600 13px system-ui,sans-serif;text-decoration:none;opacity:.85">Offline copy &middot; updates</a></body>'


class Handler(SimpleHTTPRequestHandler):
    server_version = "JFM"

    def __init__(self, *a, **k):
        super().__init__(*a, directory=os.path.join(ROOT, "site"), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _ours(self):
        # Only this computer's browser, from this page: blocks other websites from using these buttons.
        host = (self.headers.get("Host") or "").split(":")[0]
        if host not in ("127.0.0.1", "localhost"):
            return False
        if self.headers.get("X-JFM") == "1":
            return True
        # Likes and messages come from the site's own script: JSON, from this page. A form on another website
        # can't send JSON without asking first, and its Origin would show where it came from.
        origin = self.headers.get("Origin")
        same = not origin or (urllib.parse.urlsplit(origin).hostname or "") in ("127.0.0.1", "localhost")
        json_type = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() == "application/json"
        return self.path in ("/report", "/like") and same and json_type

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/_jfm/status":
            with lock:
                return self._json(dict(state))
        if path in ("/_jfm", "/_jfm/"):
            v = update.current(ROOT)
            body = (PAGE % {"name": "JFM", "version": html.escape(v.get("version", "?")), "notes": html.escape(v.get("notes", "")), "count": len(notes())}).encode()
            return self._send(body, "text/html; charset=utf-8")
        if path == "/_jfm/page.js":
            return self._send(SCRIPT.encode(), "text/javascript")
        if path == "/_jfm/ping":
            return self._json({"jfm": True})
        f = self.translate_path(path)
        if os.path.isdir(f):
            f = os.path.join(f, "index.html")
        if f.endswith(".html") and os.path.isfile(f):
            with open(f, "rb") as fh:
                return self._send(fh.read().replace(b"</body>", PILL, 1), "text/html; charset=utf-8")
        return super().do_GET()

    def _send(self, body, ctype):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if not self._ours():
            return self._json({"ok": False}, 403)
        n = int(self.headers.get("Content-Length") or 0)
        if n > update.MAX_BYTES:
            return self._json({"ok": False, "errors": ["Too big."]}, 413)
        raw = self.rfile.read(n)
        try:
            body = json.loads(raw) if path != "/_jfm/file" and raw else {}
        except ValueError:
            body = {}
        if path == "/like":
            return self._json({"ok": True, "n": 1 if body.get("on") else 0})
        if path == "/report":
            text = {k: str(body.get(k, ""))[:3000] for k in ("kind", "page", "title", "reason", "idea", "link", "text", "contact")}
            if not (text["idea"] or text["text"]).strip():
                return self._json({"ok": False, "errors": ["Please write something first."]}, 400)
            text["when"] = time.strftime("%Y-%m-%dT%H:%M:%S")
            add_note(text)
            return self._json({"ok": True})
        if path == "/_jfm/receive":
            code = str(body.get("code", "")).strip()
            if len(code) != 6 or not code.isalnum():
                say("A JustBeamIt code has 6 letters and numbers.", error=True)
                return self._json({"ok": False})
            return self._json({"ok": in_background(lambda: receive(code))})
        if path == "/_jfm/file":
            return self._json({"ok": in_background(lambda: finish(raw))})
        if path == "/_jfm/send-notes":
            return self._json({"ok": in_background(send_notes)})
        if path == "/_jfm/back":
            return self._json({"ok": in_background(lambda: say("Went back to version %s. Close JFM and open it again." % update.go_back(ROOT).get("version")))})
        if path == "/_jfm/quit":
            self._json({"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return None
        return self._json({"ok": False}, 404)


def already_running():
    for port in PORTS:
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.3) as s:
                s.sendall(b"GET /_jfm/ping HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n")
                if b'"jfm": true' in s.recv(4096):
                    return port
        except OSError:
            continue
    return None


def main():
    port = already_running()
    if port:
        webbrowser.open("http://127.0.0.1:%d/" % port)
        return
    for port in PORTS:
        try:
            httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    else:
        log("No free port between 4615 and 4624.")
        return
    log("Started on port %d" % port)
    if "--no-browser" not in sys.argv:
        threading.Timer(0.5, lambda: webbrowser.open("http://127.0.0.1:%d/" % port)).start()
    httpd.serve_forever()
    log("Closed")
