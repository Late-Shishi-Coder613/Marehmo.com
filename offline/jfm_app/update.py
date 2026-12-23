"""Checking and installing update files.

An update file is a zip holding manifest.json, payload.zip and signature. The signature is made with the
secret in "update-key", which only the original install and the person making updates have. Nothing is
installed unless the signature and the payload's checksum match, so a wrong or tampered file does nothing.
"""
import hashlib
import hmac
import io
import json
import os
import shutil
import zipfile

MAX_BYTES = 300 * 1024 * 1024
PARTS = ("site", "jfm_app", "JFM.pyw", "READ ME.txt")


def _key(root):
    with open(os.path.join(root, "update-key"), "rb") as fh:
        return fh.read().strip()


def current(root):
    try:
        with open(os.path.join(root, "version.json"), encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {"version": "0"}


def _newer(a, b):
    def parts(v):
        return [int(x) if x.isdigit() else 0 for x in str(v).split(".")]
    return parts(a) > parts(b)


def check(root, data):
    """Returns (manifest, payload bytes) or raises ValueError with a plain message."""
    if len(data) > MAX_BYTES:
        raise ValueError("That file is too big to be an update.")
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        names = set(z.namelist())
        if "manifest.json" not in names and "JFM/update-key" in names:
            return _from_install(root, z)
        manifest_bytes = z.read("manifest.json")
        payload = z.read("payload.zip")
        signature = z.read("signature").strip()
    except (zipfile.BadZipFile, KeyError, OSError):
        raise ValueError("That is not a JFM update. Use the code for an update, or the jfm-update or jfm-offline zip file.")
    good = hmac.new(_key(root), manifest_bytes, hashlib.sha256).hexdigest().encode()
    if not hmac.compare_digest(good, signature):
        raise ValueError("This update was not made with your key, so it was not installed.")
    manifest = json.loads(manifest_bytes)
    if hashlib.sha256(payload).hexdigest() != manifest.get("sha256"):
        raise ValueError("The update file is damaged. Ask for it again.")
    return manifest, payload


def _from_install(root, z):
    """A full install zip (jfm-offline.zip) also works as an update, if it carries the same key as this copy."""
    if not hmac.compare_digest(z.read("JFM/update-key").strip(), _key(root)):
        raise ValueError("This copy of JFM was made with a different key, so it was not installed.")
    try:
        version = json.loads(z.read("JFM/version.json")).get("version", "0")
    except (KeyError, ValueError):
        raise ValueError("That JFM zip is missing its version.")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as out:
        for info in z.infolist():
            name = info.filename
            if not name.startswith("JFM/") or info.is_dir() or name in ("JFM/update-key", "JFM/version.json"):
                continue
            out.writestr(name[4:], z.read(info))
    payload = buf.getvalue()
    return {"version": version, "notes": "Installed from a full copy.", "app_changed": True}, payload


def install(root, data):
    manifest, payload = check(root, data)
    have = current(root).get("version", "0")
    if not _newer(manifest["version"], have):
        raise ValueError("You already have this version (%s) or a newer one." % have)
    stage = os.path.join(root, ".incoming")
    shutil.rmtree(stage, ignore_errors=True)
    os.makedirs(stage)
    with zipfile.ZipFile(io.BytesIO(payload)) as z:
        total = 0
        for info in z.infolist():
            parts = [p for p in info.filename.replace("\\", "/").split("/") if p]
            if not parts or parts[0] not in PARTS or any(p in (".", "..") or ":" in p for p in parts):
                raise ValueError("The update contains something unexpected, so it was not installed.")
            total += info.file_size
            if total > MAX_BYTES * 3:
                raise ValueError("The update is too big when unpacked.")
            if info.is_dir():
                continue
            out = os.path.join(stage, *parts)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with z.open(info) as src, open(out, "wb") as dst:
                shutil.copyfileobj(src, dst)
    # Keep the version being replaced, so it can be put back.
    old = os.path.join(root, ".previous")
    shutil.rmtree(old, ignore_errors=True)
    os.makedirs(old)
    moved = []
    try:
        for name in PARTS:
            src = os.path.join(stage, name)
            if not os.path.exists(src):
                continue
            dst = os.path.join(root, name)
            if os.path.exists(dst):
                os.replace(dst, os.path.join(old, name))
            moved.append(name)
            os.replace(src, dst)
        for f in ("version.json",):
            if os.path.exists(os.path.join(root, f)):
                shutil.copy2(os.path.join(root, f), os.path.join(old, f))
        with open(os.path.join(root, "version.json"), "w", encoding="utf-8") as fh:
            json.dump({"version": manifest["version"], "made": manifest.get("made", ""), "notes": manifest.get("notes", "")}, fh)
    except OSError:
        for name in moved:  # put everything back the way it was
            if os.path.exists(os.path.join(old, name)):
                shutil.rmtree(os.path.join(root, name), ignore_errors=True) if os.path.isdir(os.path.join(root, name)) else None
                os.replace(os.path.join(old, name), os.path.join(root, name))
        raise ValueError("Windows would not let the files be replaced. Close other windows using them and try again.")
    finally:
        shutil.rmtree(stage, ignore_errors=True)
    return manifest


def go_back(root):
    old = os.path.join(root, ".previous")
    if not os.path.exists(os.path.join(old, "version.json")):
        raise ValueError("There is no earlier version to go back to.")
    for name in PARTS + ("version.json",):
        src = os.path.join(old, name)
        if not os.path.exists(src):
            continue
        dst = os.path.join(root, name)
        if os.path.isdir(dst):
            shutil.rmtree(dst)
        elif os.path.exists(dst):
            os.remove(dst)
        os.replace(src, dst)
    shutil.rmtree(old, ignore_errors=True)
    return current(root)
