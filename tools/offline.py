#!/usr/bin/env python3
"""Makes the offline copy.

  python3 tools/offline.py install   ->  package-out/jfm-offline.zip  (first-time install, includes update-key)
  python3 tools/offline.py update    ->  package-out/jfm-update-<version>.zip  (signed, no key inside; works in the offline copy and the backend copy)
  python3 tools/offline.py backend DIR  ->  puts app/, starter/ and update-key in DIR (used by tools/package.sh)
"""
import hashlib
import hmac
import io
import json
import os
import secrets
import subprocess
import sys
import tempfile
import time
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "package-out")
KEY = os.path.join(ROOT, ".update-key")


def key():
    if not os.path.exists(KEY):
        old = os.umask(0o077)
        with open(KEY, "w") as fh:
            fh.write(secrets.token_hex(32))
        os.umask(old)
    with open(KEY, "rb") as fh:
        return fh.read().strip()


def payload(version, notes):
    buf = io.BytesIO()
    with tempfile.TemporaryDirectory() as tmp:
        site = os.path.join(tmp, "site")
        subprocess.run(["node", "-e", 'require("./src/build")(require("./src/store").load(),process.argv[1],true)', site], cwd=ROOT, check=True)
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            def add(path, arc):
                if os.path.isdir(path):
                    for name in sorted(os.listdir(path)):
                        if name != "__pycache__":
                            add(os.path.join(path, name), arc + "/" + name)
                else:
                    z.write(path, arc)
            add(site, "site")
            add(os.path.join(ROOT, "offline", "jfm_app"), "jfm_app")
            add(os.path.join(ROOT, "offline", "JFM.pyw"), "JFM.pyw")
            add(os.path.join(ROOT, "offline", "READ ME.txt"), "READ ME.txt")
    return buf.getvalue()


def backend(version, notes):
    """The backend program (app/) and the real site's content (starter/). Visitors' reports and likes are left out."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        def add(path, arc):
            if os.path.isdir(path):
                for name in sorted(os.listdir(path)):
                    add(os.path.join(path, name), arc + "/" + name)
            elif os.path.exists(path):
                z.write(path, arc)
        for name in ("src", "public", "admin", "package.json", "README.md"):
            add(os.path.join(ROOT, name), "app/" + name)
        for name in ("site.json", "readmes", "about", "links.json", "ideas.json"):
            add(os.path.join(ROOT, "data", name), "starter/" + name)
        z.writestr("app/answers.json", subprocess.run(["node", "-e", 'console.log(JSON.stringify(require("./src/likes").answers()))'], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
        z.writestr("app/version.json", json.dumps({"version": version, "notes": notes}))
    return buf.getvalue()


def app_hash():
    h = hashlib.sha256()
    for d, _, files in sorted(os.walk(os.path.join(ROOT, "offline"))):
        for f in sorted(files):
            if "__pycache__" not in d:
                h.update(f.encode())
                with open(os.path.join(d, f), "rb") as fh:
                    h.update(fh.read())
    return h.hexdigest()


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    if what not in ("install", "update", "backend"):
        sys.exit(__doc__)
    os.makedirs(OUT, exist_ok=True)
    version = time.strftime("%Y.%m.%d.%H%M%S")
    if what == "backend":
        with zipfile.ZipFile(io.BytesIO(backend(version, "First install."))) as z:
            z.extractall(sys.argv[2])
        with open(os.path.join(sys.argv[2], "update-key"), "wb") as fh:
            fh.write(key())
        return
    notes = " ".join(sys.argv[2:])
    data = payload(version, notes)
    last = os.path.join(ROOT, ".offline-last.json")
    try:
        with open(last) as fh:
            prev = json.load(fh)
    except (OSError, ValueError):
        prev = {}
    back = backend(version, notes) if what == "update" else b""
    manifest = json.dumps({"version": version, "backend_sha256": hashlib.sha256(back).hexdigest(), "made": time.strftime("%Y-%m-%d %H:%M"), "notes": notes, "sha256": hashlib.sha256(data).hexdigest(), "app_changed": prev.get("app") != app_hash()}).encode()
    if what == "update":
        path = os.path.join(OUT, "jfm-update-%s.zip" % version)
        with zipfile.ZipFile(path, "w", zipfile.ZIP_STORED) as z:
            z.writestr("manifest.json", manifest)
            z.writestr("payload.zip", data)
            z.writestr("backend.zip", back)
            z.writestr("signature", hmac.new(key(), manifest, hashlib.sha256).hexdigest())
    else:
        path = os.path.join(OUT, "jfm-offline.zip")
        with zipfile.ZipFile(io.BytesIO(data)) as src, zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for info in src.infolist():
                z.writestr("JFM/" + info.filename, src.read(info))
            z.writestr("JFM/update-key", key())
            z.writestr("JFM/version.json", json.dumps({"version": version, "made": time.strftime("%Y-%m-%d %H:%M"), "notes": "First install."}))
    with open(last, "w") as fh:
        json.dump({"version": version, "app": app_hash()}, fh)
    print(path)


if __name__ == "__main__":
    main()
