#!/usr/bin/env python3
# MarehMo.com from the command line: search, browse and read the list, like things, answer whether they work
# with a filter, and send us a message. `mm` alone opens the full-screen mode (numbered menus on Windows).
# One file, nothing to install, Python 3.8 or newer. MIT license (see the end of this file).
# What it keeps on your computer, and only after you say yes: ~/.marehmo (settings, your likes, an offline copy).
import argparse
import gzip
import hashlib
import json
import os
import re
import shutil
import sys
import textwrap
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from html.parser import HTMLParser

VERSION = "1.0.0"
SITE = os.environ.get("MAREHMO_URL", "https://marehmo.com").rstrip("/")
HOME = os.path.join(os.path.expanduser("~"), ".marehmo")
CONFIG = os.path.join(HOME, "config.json")
OFFLINE = os.path.join(HOME, "all.json")
WINDOWS = os.name == "nt"
FILTERS = {"netfree": "Netfree", "techloq": "Techloq", "gentech": "Gentech"}


class Fail(Exception):
    """Something the person should read; no traceback."""


# ---------------------------------------------------------------- settings and what we keep
class Keep:
    """Settings and likes. Nothing is written until the person agrees (first time something is worth keeping)."""

    def __init__(self):
        self.on = os.path.exists(CONFIG)
        self.asked = False
        self.d = {"rtl": True, "color": "auto", "count": None, "liked": [], "said": {}, "waiting": [], "checked": 0}
        if self.on:
            try:
                with open(CONFIG, encoding="utf-8") as f:
                    self.d.update(json.load(f))
            except (OSError, ValueError):
                pass

    def __getitem__(self, k):
        return self.d.get(k)

    def ask(self, why, interactive=True):
        """True when we may write. Asks once per run, only on a terminal."""
        if self.on:
            return True
        if self.asked or not interactive or not sys.stdin.isatty():
            return False
        self.asked = True
        print("\nTo remember " + why + ", this program needs to keep a small file in " + HOME + ".")
        print("It stays on this computer; `mm forget` deletes it.")
        if yes("Keep it?", False):
            self.on = True
            os.makedirs(HOME, exist_ok=True)
            self.save()
            return True
        print("OK, nothing is kept.")
        return False

    def set(self, k, v, why="your settings"):
        self.d[k] = v
        if self.ask(why):
            self.save()

    def save(self):
        if not self.on:
            return
        os.makedirs(HOME, exist_ok=True)
        tmp = CONFIG + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.d, f, ensure_ascii=False, indent=1)
        os.replace(tmp, CONFIG)


KEEP = None


def yes(q, default=False):
    try:
        a = input(q + (" [Y/n] " if default else " [y/N] ")).strip().lower()
    except EOFError:
        return default
    return default if not a else a in ("y", "yes")


# ---------------------------------------------------------------- talking to the site
class Net:
    def __init__(self, site, offline=False):
        self.site = site
        self.offline = offline
        self.copy = None
        self.used_copy = False

    def _open(self, path, data=None, headers=None, timeout=20):
        h = {"User-Agent": "marehmocom/%s (%s; Python %d.%d)" % (VERSION, os_name(), sys.version_info[0], sys.version_info[1]),
             "Accept-Encoding": "gzip", "Accept": "application/json"}
        h.update(headers or {})
        req = urllib.request.Request(self.site + path, data, h)
        try:
            r = urllib.request.urlopen(req, timeout=timeout)
            body, code = r.read(), r.status
            enc = r.headers.get("Content-Encoding", "")
        except urllib.error.HTTPError as e:
            body, code, enc = e.read(), e.code, e.headers.get("Content-Encoding", "")
        if enc == "gzip":
            body = gzip.decompress(body)
        return code, body

    def get(self, path):
        """GET /api/v1/<path>. Falls back to the offline copy when there is no internet."""
        if not self.offline:
            try:
                code, body = self._open("/api/v1" + path)
                try:
                    j = json.loads(body.decode("utf-8"))
                except ValueError:
                    if code == 404:
                        raise Fail("%s has no API turned on (yet). Try again later." % self.site)
                    raise Fail("The site sent something unreadable (%d)." % code)
                if code >= 400:
                    raise Fail(j.get("error") or "The site said no (%d)." % code) if isinstance(j, dict) else Fail("Error %d" % code)
                return j
            except (urllib.error.URLError, OSError) as e:
                if not os.path.exists(OFFLINE):
                    raise Fail("Can't reach %s (%s). `mm sync` keeps a copy for times with no internet." % (self.site, reason(e)))
        return offline_answer(self, path)

    def post(self, path, obj, proof=True):
        """POST to the site with a solved puzzle. Returns the answer as a dict."""
        h = {"Content-Type": "application/json"}
        if proof:
            h["X-Proof"] = self.puzzle()
        code, body = self._open(path, json.dumps(obj).encode("utf-8"), h)
        try:
            j = json.loads(body.decode("utf-8"))
        except ValueError:
            j = {"ok": False, "errors": [body.decode("utf-8", "replace")[:200] or "Error %d" % code]}
        if code == 403 and isinstance(j, dict) and j.get("proof"):
            return self.post(path, obj, proof)  # the puzzle went stale: one more go
        if isinstance(j, dict) and code >= 400 and "ok" not in j:
            j = {"ok": False, "errors": [j.get("error") or "Error %d" % code]}
        return j

    def puzzle(self):
        """The site's puzzle (see /developers/): about 65,000 tries of SHA-256, well under a second."""
        code, body = self._open("/proof")
        p = json.loads(body.decode("utf-8"))
        seed, bits, n = p["seed"], int(p["bits"]), 0
        while True:
            tok = seed + "." + b36(n)
            if int.from_bytes(hashlib.sha256(tok.encode()).digest()[:4], "big") >> (32 - bits) == 0:
                return tok
            n += 1


def reason(e):
    r = getattr(e, "reason", e)
    return re.sub(r"^\[Errno -?\d+\] ", "", str(r)).lower() or "no answer"


def b36(n):
    s = ""
    while True:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
        if n == 0:
            return s


def os_name():
    if WINDOWS:
        return "Windows"
    if sys.platform == "darwin":
        return "Mac"
    return "Linux" if sys.platform.startswith("linux") else sys.platform


# ---------------------------------------------------------------- the offline copy
def load_copy(net):
    if net.copy is None:
        try:
            with open(OFFLINE, encoding="utf-8") as f:
                net.copy = json.load(f)
        except (OSError, ValueError):
            raise Fail("The offline copy is missing or broken. Run `mm sync` when you have internet.")
    net.used_copy = True
    return net.copy


def brief(e):
    keys = ("id", "name", "summary", "url", "categories", "lanes", "heimish", "beta", "added", "likes", "page")
    return dict((k, e.get(k)) for k in keys)


def offline_answer(net, path):
    """The same answers as the API, worked out from the offline copy (search is simpler: words only)."""
    c = load_copy(net)
    u = urllib.parse.urlsplit(path)
    q = dict(urllib.parse.parse_qsl(u.query))
    p = u.path.rstrip("/") or "/"
    es = c["entries"]
    by = dict((e["id"], e) for e in es)
    if p == "/":
        return {"api": c.get("api"), "site": c.get("site"), "url": c.get("url"), "entries": len(es), "offline": c.get("made")}
    if p in ("/categories", "/fields", "/ideas"):
        return c[p[1:]]
    if p == "/pages":
        return [{"id": x["id"], "title": x["title"]} for x in c["pages"]]
    if p.startswith("/pages/"):
        for x in c["pages"]:
            if x["id"] == p[7:]:
                return x
        raise Fail("No such page.")
    if p == "/counts":
        return {}
    if p == "/entries":
        out = [e for e in es if not q.get("cat") or q["cat"] in e["categories"]]
        lane = q.get("lane", "all")
        if lane == "main":
            out = [e for e in out if not e["lanes"]]
        elif lane in ("paid", "odds", "source"):
            out = [e for e in out if lane in e["lanes"]]
        if q.get("heimish") == "1":
            out = [e for e in out if e.get("heimish")]
        if q.get("maker"):
            out = [e for e in out if (e.get("maker") or "").lower() == q["maker"].lower()]
        if q.get("sort") == "new":
            out.sort(key=lambda e: (e.get("added") or ""), reverse=True)
        return {"total": len(out), "offset": 0, "results": [brief(e) for e in out]}
    if p == "/search":
        stop = {"a", "an", "the", "on", "in", "of", "for", "to", "my", "with", "and", "or", "is", "it", "that", "can", "how", "what", "which"}
        words = [w if len(w) <= 5 else w[:max(5, len(w) - 3)] for w in re.split(r"\W+", q.get("q", "").lower()) if len(w) > 1 and w not in stop]
        scored = []
        for e in es:
            name, rest = e["name"].lower(), " ".join([e["summary"], e.get("keywords", ""), e.get("write_up", "")]).lower()
            hit = [w for w in words if w in name or w in rest]
            s = sum((5 if w in name else 0) + (1 if w in rest else 0) for w in words)
            if hit and len(hit) * 2 >= len(words) and (len(words) > 3 or len(hit) == len(words)):
                scored.append((s + len(hit) * 3, e))
        scored.sort(key=lambda x: -x[0])
        return {"q": q.get("q"), "total": len(scored), "results": [dict(brief(e), score=s) for s, e in scored[: int(q.get("limit", 20))]]}
    m = re.match(r"^/entries/([a-z0-9-]+)(?:/(readme)|/doc/([a-z0-9-]+))?$", p)
    if m:
        e = by.get(m.group(1))
        if not e:
            raise Fail("No such entry.")
        e = json.loads(json.dumps(e))
        r = e.get("readme")
        if not m.group(2) and not m.group(3):
            if r:
                r.pop("html", None)
                r.pop("doc_html", None)
            return e
        if not r:
            raise Fail("The site shows no README for this one.")
        if m.group(2):
            d = dict(r)
            d.pop("doc_html", None)
            return d
        h = (r.get("doc_html") or {}).get(m.group(3))
        if h is None:
            raise Fail("No such document.")
        doc = [d for d in r["docs"] if d["slug"] == m.group(3)][0]
        return dict(doc, html=h, license=r.get("license"))
    raise Fail("That isn't in the offline copy.")


# ---------------------------------------------------------------- showing text in a terminal
HEB = "\u0590-\u05FF\uFB1D-\uFB4F"
RUN = re.compile("[%s]+(?:[\\s\\-'\"\u05F3\u05F4,.:;!?()]+[%s]+)*" % (HEB, HEB))


def vis(s):
    """Hebrew and Yiddish the right way round in terminals that show everything left to right (setting rtl)."""
    if not KEEP["rtl"] or not re.search("[%s]" % HEB, s):
        return s
    return RUN.sub(lambda m: m.group(0)[::-1].translate(MIRROR), s)


MIRROR = str.maketrans("()[]{}<>", ")(][}{><")


class Paint:
    def __init__(self, on):
        self.on = on

    def __call__(self, code, s):
        return "\033[%sm%s\033[0m" % (code, s) if self.on and s else s

    def bold(self, s):
        return self("1", s)

    def dim(self, s):
        return self("2", s)

    def head(self, s):
        return self("1;36", s)

    def tag(self, s):
        return self("30;43", " " + s + " ")

    def good(self, s):
        return self("32", s)

    def bad(self, s):
        return self("31", s)

    def link(self, s):
        return self("4;36", s)


PAINT = Paint(False)


def width():
    return max(40, min(100, shutil.get_terminal_size((80, 24)).columns) - 1)


def wrap(text, indent="", first=None, w=None):
    w = w or width()
    out = []
    for para in str(text).split("\n"):
        if not para.strip():
            out.append("")
            continue
        out.extend(textwrap.wrap(para, w, initial_indent=first if first is not None else indent, subsequent_indent=indent,
                                 break_long_words=True, break_on_hyphens=False) or [""])
        first = None
    return [vis(x) for x in out]


class HtmlText(HTMLParser):
    """README HTML to plain terminal lines: headings, paragraphs, lists, code, links as [n]."""

    BLOCK = {"p", "div", "section", "article", "header", "footer", "details", "summary", "table", "tr", "dl", "dt", "dd", "figure", "blockquote"}

    def __init__(self):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.blocks = []
        self.cur = []
        self.kind = "p"
        self.lists = []
        self.pre = 0
        self.links = []
        self.href = []
        self.quote = 0
        self.cell = False
        self.skip = 0

    def flush(self):
        t = "".join(self.cur)
        if self.pre:
            self.cur = []
            return
        t = re.sub(r"\s+", " ", t).strip()
        if t:
            self.blocks.append((self.kind, t, len(self.lists), self.quote))
        self.cur = []
        self.kind = "p"

    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag in ("script", "style", "svg"):
            self.skip += 1
        elif tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.flush()
            self.kind = tag
        elif tag in ("ul", "ol"):
            self.flush()
            self.lists.append([tag, 0])
        elif tag == "li":
            self.flush()
            self.kind = "li"
            if self.lists:
                self.lists[-1][1] += 1
                self.cur.append(("%d. " % self.lists[-1][1]) if self.lists[-1][0] == "ol" else "\u2022 ")
        elif tag == "pre":
            self.flush()
            self.pre += 1
        elif tag == "br":
            if self.pre:
                self.cur.append("\n")
            else:
                self.flush()
        elif tag == "blockquote":
            self.flush()
            self.quote += 1
        elif tag in ("td", "th"):
            if self.cell:
                self.cur.append(" | ")
            self.cell = True
        elif tag == "tr":
            self.flush()
            self.cell = False
        elif tag == "img":
            alt = (a.get("alt") or "").strip()
            if alt and not self.skip:
                self.cur.append("[picture: %s]" % alt)
        elif tag == "a":
            self.href.append(a.get("href") or "")
        elif tag == "hr":
            self.flush()
            self.blocks.append(("hr", "", 0, 0))
        elif tag in self.BLOCK:
            self.flush()

    def handle_endtag(self, tag):
        if tag in ("script", "style", "svg"):
            self.skip = max(0, self.skip - 1)
        elif tag == "pre":
            t = "".join(self.cur).strip("\n")
            if t:
                self.blocks.append(("pre", t, len(self.lists), self.quote))
            self.cur = []
            self.pre = max(0, self.pre - 1)
        elif tag in ("ul", "ol"):
            self.flush()
            if self.lists:
                self.lists.pop()
        elif tag == "blockquote":
            self.flush()
            self.quote = max(0, self.quote - 1)
        elif tag == "a" and self.href:
            h = self.href.pop()
            if h.startswith("http") and not self.pre:
                self.links.append(h)
                self.cur.append(" [%d]" % len(self.links))
        elif tag in ("h1", "h2", "h3", "h4", "h5", "h6", "li", "tr") or tag in self.BLOCK:
            self.flush()

    def handle_data(self, d):
        if not self.skip:
            self.cur.append(d)


def html_lines(html, base=""):
    p = HtmlText()
    p.feed(html or "")
    p.flush()
    out, w = [], width()
    for kind, t, depth, quote in p.blocks:
        pad = "  " * depth + "\u2502 " * quote
        if kind.startswith("h"):
            if kind == "hr":
                out += [PAINT.dim("\u2500" * min(40, w)), ""]
                continue
            out += [PAINT.head(x) for x in wrap(t, pad)] + [""]
        elif kind == "pre":
            out += [PAINT.dim("    " + vis(x)) for x in t.split("\n")] + [""]
        elif kind == "li":
            out += wrap(t, pad + "  ", pad)
        else:
            out += wrap(t, pad) + [""]
    if p.links:
        out += [PAINT.dim("Links:")] + [PAINT.dim("[%d] " % (i + 1)) + x for i, x in enumerate(p.links)]
    return squeeze(out)


def md_lines(md):
    """Our own write-ups are short Markdown: headings, lists, links, bold."""
    out, links = [], []

    def inline(s):
        def a(m):
            links.append(m.group(2))
            return "%s [%d]" % (m.group(1), len(links))
        s = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", a, s)
        return re.sub(r"\*\*([^*]+)\*\*", lambda m: PAINT.bold(m.group(1)), s).replace("`", "")
    para = []

    def flush():
        if para:
            out.extend(wrap(inline(" ".join(para))) + [""])
            del para[:]
    for line in (md or "").split("\n"):
        s = line.strip()
        if not s:
            flush()
        elif s.startswith("#"):
            flush()
            out += [PAINT.head(x) for x in wrap(s.lstrip("# "))] + [""]
        elif re.match(r"^([-*]|\d+\.) ", s):
            flush()
            mark = s.split(" ", 1)[0]
            out += wrap(inline(s.split(" ", 1)[1]), "  ", ("\u2022 " if mark in "-*" else mark + " "))
        else:
            para.append(s)
    flush()
    if links:
        out += [PAINT.dim("[%d] " % (i + 1)) + x for i, x in enumerate(links)]
    return squeeze(out)


def squeeze(lines):
    out = []
    for x in lines:
        if x == "" and (not out or out[-1] == ""):
            continue
        out.append(x)
    while out and out[-1] == "":
        out.pop()
    return out


def tags(e):
    t = []
    if "paid" in (e.get("lanes") or []):
        t.append("paid")
    if "odds" in (e.get("lanes") or []):
        t.append("odds and ends")
    if e.get("beta"):
        t.append("beta")
    if e.get("heimish"):
        t.append("heimish")
    return t


def row(e, n=None):
    head = (PAINT.dim("%2d. " % n) if n is not None else "") + PAINT.bold(vis(e["name"])) + PAINT.dim("  " + e["id"])
    t = "  ".join(PAINT.tag(x) for x in tags(e))
    likes = PAINT.dim("  \u2665 %d" % e["likes"]) if e.get("likes") else ""
    return [head + ("  " + t if t else "") + likes] + wrap(e.get("summary", ""), "    ")


def entry_lines(e, net):
    out = [PAINT.bold(vis(e["name"])) + "  " + "  ".join(PAINT.tag(x) for x in tags(e))]
    out += wrap(e["summary"]) + [PAINT.link(e["url"]), ""]
    if e.get("write_up"):
        out += md_lines(e["write_up"]) + [PAINT.dim("(Written by this site; CC BY 4.0, credit MarehMo.com.)"), ""]
    if e.get("details"):
        out.append(PAINT.head("Details"))
        w = max(len(d["label"]) for d in e["details"]) + 2
        for d in e["details"]:
            out += wrap(d["value"], " " * (w + 2), "  " + d["label"].ljust(w))
        out.append("  " + "Added".ljust(w) + (e.get("added") or ""))
        if e.get("checked"):
            out.append("  " + "Link last worked".ljust(w) + e["checked"])
        out.append("")
    if e.get("filters"):
        out.append(PAINT.head("Works with filters?"))
        for f in e["filters"]:
            st = f["status"]
            col = PAINT.good if st == "works" else PAINT.bad if st == "blocked" else PAINT.dim
            word = {"works": "works", "blocked": "blocked", "partly": "sometimes", "unknown": "not known yet"}.get(st, st)
            extra = " (we checked)" if f.get("ours") else (" (%d yes, %d no)" % (f["yes"], f["no"]) if f["yes"] or f["no"] else "")
            out.append("  %-9s %s%s" % (f["name"], col(word), PAINT.dim(extra)))
        out += [PAINT.dim("  Tell us: mm works %s netfree yes|no" % e["id"]), ""]
    elif e.get("works_offline"):
        out += [PAINT.dim("Never goes online, so web filters make no difference."), ""]
    for l in e.get("linked") or []:
        out.append(PAINT.head(l["label"]) + PAINT.dim("  " + ", ".join(l["entries"])))
    if e.get("more_by"):
        out.append(PAINT.head("More by " + e["maker"]) + PAINT.dim("  " + ", ".join(e["more_by"])))
    if e.get("related"):
        out.append(PAINT.head("More in this category") + PAINT.dim("  " + ", ".join(e["related"])))
    if e.get("jtech"):
        out += ["", "JTech Forums topic: " + PAINT.link(e["jtech"])]
    r = e.get("readme")
    if r:
        lic = ("License: " + r["license"]) if r.get("license") else "Used with the author's permission"
        out += ["", PAINT.dim("%s: mm readme %s   (%s; %s)" % (r["title"], e["id"], lic, r["source"]))]
    out += ["", PAINT.dim("On the site: " + e["page"])]
    return out


def page_out(lines):
    """Print, through a pager when it is longer than the screen and we are on a terminal."""
    text = "\n".join(lines)
    if sys.stdout.isatty() and len(lines) > shutil.get_terminal_size((80, 24)).lines - 2 and not WINDOWS:
        pager = os.environ.get("PAGER", "less -R")
        try:
            import subprocess
            p = subprocess.Popen(pager, shell=True, stdin=subprocess.PIPE)
            p.communicate(text.encode("utf-8", "replace"))
            return
        except OSError:
            pass
    print(text)


def say(*a):
    print(*a)


# ---------------------------------------------------------------- counting (only with a yes)
COUNTS = []


def count(net, what, title=""):
    """With the person's yes only: tells our own stats which command was used (never search words), with a new random id."""
    if KEEP["count"] is not True or net.offline:
        return
    body = json.dumps({"p": "/cli/" + what, "t": (title or what) + " \u00b7 marehmocom " + VERSION + " \u00b7 " + os_name(), "l": (os.environ.get("LANG", "") or "")[:5].replace("_", "-")}).encode()

    def go():
        try:
            net._open("/count", body, {"Content-Type": "text/plain"}, timeout=3)
        except Exception:  # never matters
            pass
    t = threading.Thread(target=go, daemon=True)
    t.start()
    COUNTS.append(t)


def ask_count():
    if KEEP["count"] is None and KEEP.on and sys.stdin.isatty():
        say("\nOne question, asked once: may this program tell us which commands get used (like \u201csearch\u201d or which entry")
        say("you opened)? Never what you search for, nothing about you, and no ID that links one use to the next.")
        KEEP.set("count", yes("Send these counts?", False))


# ---------------------------------------------------------------- update check (once a day, only if kept)
def update_check(net, quiet):
    if quiet or not KEEP.on or time.time() - (KEEP["checked"] or 0) < 86400 or net.offline:
        return
    try:
        info = net.get("/")
    except Fail:
        return
    KEEP.d["checked"] = int(time.time())
    KEEP.save()
    cli = info.get("cli") or {}
    if cli.get("version") and newer(cli["version"], VERSION):
        sys.stderr.write(PAINT.tag("new") + " marehmocom %s is out (you have %s): %s\n" % (cli["version"], VERSION, cli.get("download", net.site + "/cli/")))


def newer(a, b):
    v = lambda s: tuple(int(x) for x in re.findall(r"\d+", s)[:3])
    return v(a) > v(b)


# ---------------------------------------------------------------- doing things: likes, answers, messages
def send_waiting(net):
    """Likes and messages from when there was no internet go now."""
    w = KEEP["waiting"] or []
    if not w or net.offline:
        return
    left = []
    for x in w:
        try:
            r = net.post(x["to"], x["body"])
            if not r.get("ok"):
                say(PAINT.dim("Not sent (%s): %s" % (", ".join(r.get("errors") or []), x["to"])))
        except (urllib.error.URLError, OSError):
            left.append(x)
    KEEP.d["waiting"] = left
    KEEP.save()
    if len(left) < len(w):
        say(PAINT.dim("Sent %d thing(s) saved from when there was no internet." % (len(w) - len(left))))


def post(net, to, body, what):
    try:
        r = net.post(to, body)
    except (urllib.error.URLError, OSError) as e:
        if KEEP.ask("what to send when the internet is back"):
            KEEP.d["waiting"] = (KEEP["waiting"] or []) + [{"to": to, "body": body}]
            KEEP.save()
            say("No internet (%s). Saved; it goes next time you use mm with internet." % reason(e))
            return True
        raise Fail("No internet (%s). Not sent." % reason(e))
    if not r.get("ok"):
        raise Fail(" ".join(r.get("errors") or ["The site said no."]))
    return r


def like(net, target, on):
    liked = set(KEEP["liked"] or [])
    if on and target in liked:
        say("You already liked that. (mm %s %s --undo takes it back.)" % ("vote" if target[0] == "i" else "like", target[2:]))
        return
    if not on and target not in liked and KEEP.on:
        raise Fail("You haven't liked that from this computer, so there's nothing to take back.")
    r = post(net, "/like", {"target": target, "on": on}, "like")
    if on:
        liked.add(target)
    else:
        liked.discard(target)
    KEEP.set("liked", sorted(liked), "what you liked, so you can take it back")
    if isinstance(r, dict):
        say(("Thanks! " if on else "Taken back. ") + PAINT.dim("(%d now)" % r.get("n", 0)))


def works(net, entry, filt, answer):
    said = dict(KEEP["said"] or {})
    k = entry + ":" + filt
    was = said.get(k, "")
    post(net, "/works", {"entry": entry, "filter": filt, "say": answer, "was": was}, "works")
    if answer:
        said[k] = answer
    else:
        said.pop(k, None)
    KEEP.set("said", said, "your answers, so changing one isn't counted twice")
    say("Thanks, that helps everyone with %s." % FILTERS.get(filt, filt))


def read_text(prompt, multi=True):
    say(prompt + (PAINT.dim("  (finish with an empty line)") if multi and sys.stdin.isatty() else ""))
    lines = []
    while True:
        try:
            l = input("> " if sys.stdin.isatty() else "")
        except EOFError:
            break
        if not l and (lines or not multi):
            break
        if not l and not lines:
            continue
        lines.append(l)
        if not multi:
            break
    return "\n".join(lines).strip()


def pick_reason(reasons, given=None):
    if given:
        return given
    if not reasons or not sys.stdin.isatty():
        return ""
    for i, r in enumerate(reasons, 1):
        say("  %d. %s" % (i, r))
    try:
        a = input("Which one? (number, or Enter to skip) ").strip()
    except EOFError:
        return ""
    return reasons[int(a) - 1] if a.isdigit() and 0 < int(a) <= len(reasons) else ""


def message(net, kind, entry=None, text=None, idea=None, link=None, why=None):
    info = net.get("/") if not net.offline else {}
    forms = info.get("forms") or {}
    body = {"kind": kind, "button": "the command-line tool (marehmocom %s)" % VERSION}
    if kind == "report":
        e = net.get("/entries/" + entry)
        body.update(page="/e/%s/" % e["id"], title=e["name"], reason=pick_reason(forms.get("report"), why))
        body["text"] = text or read_text("What should we fix or add to %s?" % e["name"])
    elif kind == "suggest":
        body["reason"] = pick_reason(forms.get("suggest"), why)
        body["idea"] = (idea or read_text("Your idea, in a few words:", False))[:150]
        body["link"] = link or ("" if idea else read_text("A link, if there is one (Enter to skip):", False))
        body["text"] = text if text is not None else ("" if idea else read_text("Anything else? (Enter to skip)"))
        body.update(page="/suggest/", title="Suggest")
    else:
        body.update(page="/contact/", title="Contact")
        body["text"] = text or read_text("Your message:")
    if not (body.get("text") or body.get("idea")):
        raise Fail("Nothing to send.")
    if sys.stdin.isatty() and not yes("Send it?", True):
        raise Fail("Not sent.")
    post(net, "/report", body, "message")
    mail = info.get("email")
    say("Sent. Thank you!" + (PAINT.dim("  (Messages here are anonymous, so we can't answer them. To get an answer, email %s)" % mail) if mail else ""))


# ---------------------------------------------------------------- the commands
def ids_of(net, words):
    """An entry id, or the best match for a name."""
    w = " ".join(words).strip()
    if not w:
        raise Fail("Which one? Give its id (as in mm search) or its name.")
    if re.match(r"^[a-z0-9-]+$", w):
        try:
            return net.get("/entries/" + w)
        except Fail:
            pass
    r = net.get("/search?" + urllib.parse.urlencode({"q": w, "limit": 5}))
    same = [x for x in r["results"] if x["name"].lower() == w.lower()]
    if same or r["total"] == 1:
        return net.get("/entries/" + (same or r["results"])[0]["id"])
    if not r["results"]:
        raise Fail("Nothing called \u201c%s\u201d. Try: mm search %s" % (w, w))
    raise Fail("Which one?\n" + "\n".join("  %-24s %s" % (x["id"], x["name"]) for x in r["results"]) + "\nThen: mm %s <id>" % (sys.argv[1] if len(sys.argv) > 1 else "show"))


def out_json(o):
    print(json.dumps(o, ensure_ascii=False, indent=1))


def results(net, r, a, what):
    if a.json:
        return out_json(r)
    if not r["results"]:
        say("Nothing found." + (" (Offline copy: a simpler search than the site's.)" if net.used_copy and what != "list" else ""))
        return
    lines = []
    for i, e in enumerate(r["results"], 1):
        lines += row(e, i)
    lines.append(PAINT.dim("%d found%s. Read one: mm show <id>" % (r["total"], "" if r["total"] <= len(r["results"]) else ", %d shown" % len(r["results"]))))
    if net.used_copy:
        lines.append(PAINT.dim("(From the offline copy%s.)" % (": a simpler search than the site's" if what != "list" else "")))
    page_out(lines)


def c_search(net, a):
    q = " ".join(a.words).strip()
    if not q:
        raise Fail("Search for what? mm search zmanim on a flip phone")
    if a.ai:
        return c_ask(net, a)
    count(net, "search")
    results(net, net.get("/search?" + urllib.parse.urlencode({"q": q, "limit": a.limit})), a, "search")


def c_ask(net, a):
    q = " ".join(a.words).strip()
    if not q:
        raise Fail("Ask what? mm ask \"something to read seforim on a kosher phone\"")
    if net.offline:
        raise Fail("The AI search needs internet. mm search works offline.")
    count(net, "ask")
    try:
        r = net.post("/api/v1/ask", {"q": q})
    except (urllib.error.URLError, OSError):
        say(PAINT.dim("No internet: using the offline copy's simple word search."))
        return results(net, offline_answer(net, "/search?" + urllib.parse.urlencode({"q": q, "limit": a.limit})), a, "search")
    if "results" not in r:
        raise Fail(" ".join(r.get("errors") or ["The AI search isn't working right now; try mm search."]))
    r["results"] = r["results"][: a.limit]
    results(net, r, a, "ask")


def c_show(net, a):
    e = ids_of(net, a.words)
    count(net, "show/" + e["id"], e["name"])
    if a.open:
        webbrowser.open(e["url"] if a.open == "site" else e["page"])
    if a.json:
        return out_json(e)
    page_out(entry_lines(e, net))


def c_readme(net, a):
    e = ids_of(net, a.words[:1])
    count(net, "readme/" + e["id"], e["name"])
    doc = a.words[1] if len(a.words) > 1 else None
    r = net.get("/entries/%s/doc/%s" % (e["id"], doc) if doc else "/entries/%s/readme" % e["id"])
    if a.json:
        return out_json(r)
    lic = ("License: " + r["license"]) if r.get("license") else "Used with the author's permission; please don't copy it elsewhere"
    lines = [PAINT.dim("%s of %s, from %s. %s." % (r.get("title") or "README", e["name"], r["source"], lic)), ""] + html_lines(r["html"])
    if not doc and r.get("docs"):
        lines += ["", PAINT.head("Documents")] + ["  %s  %s" % (d["slug"], PAINT.dim(d["title"])) for d in r["docs"]]
        lines.append(PAINT.dim("Read one: mm readme %s <document>" % e["id"]))
    page_out(lines)


def c_list(net, a):
    q = {"sort": a.sort, "lane": "all" if a.all else a.lane}
    if a.cat:
        q["cat"] = a.cat
    if a.heimish:
        q["heimish"] = "1"
    if a.maker:
        q["maker"] = a.maker
    count(net, "list" + ("/" + a.cat if a.cat else ""))
    r = net.get("/entries?" + urllib.parse.urlencode(q))
    r["results"] = r["results"][: a.limit] if a.limit else r["results"]
    results(net, r, a, "list")


def c_cats(net, a):
    count(net, "categories")
    cats = net.get("/categories")
    if a.json:
        return out_json(cats)
    w = max(len(c["id"]) for c in cats) + 2
    lines = []
    for c in cats:
        lines.append(PAINT.bold(c["id"].ljust(w)) + vis(c["name"]) + PAINT.dim("  (%d)" % c["count"]))
        if c.get("desc"):
            lines += [PAINT.dim(x) for x in wrap(c["desc"], " " * w)]
    lines.append(PAINT.dim("List one: mm list --cat <id>"))
    page_out(lines)


def c_ideas(net, a):
    count(net, "ideas")
    ideas = net.get("/ideas")
    if a.json:
        return out_json(ideas)
    liked = set(KEEP["liked"] or [])
    lines = []
    for i in sorted(ideas, key=lambda x: (x["status"] != "open", -x["votes"])):
        mark = PAINT.good(" \u2713 you voted") if "i:" + i["id"] in liked else ""
        st = "" if i["status"] == "open" else PAINT.tag(i["status"]) + " "
        lines.append(st + PAINT.bold(vis(i["title"])) + PAINT.dim("  %s  \u25B2 %d" % (i["id"], i["votes"])) + mark)
        lines += wrap(i.get("text", ""), "    ")
        if i.get("reply"):
            lines += [PAINT.dim(x) for x in wrap("Our answer: " + i["reply"], "    ")]
    lines.append(PAINT.dim("Vote: mm vote <id>   Suggest something new: mm suggest"))
    page_out(lines)


def c_like(net, a):
    e = ids_of(net, a.words)
    count(net, "like")
    like(net, "e:" + e["id"], not a.undo)


def c_vote(net, a):
    ideas = net.get("/ideas")
    i = [x for x in ideas if x["id"] == a.idea]
    if not i:
        raise Fail("No idea with that id. See mm ideas")
    count(net, "vote")
    like(net, "i:" + a.idea, not a.undo)


def c_works(net, a):
    e = ids_of(net, [a.entry])
    if not e.get("filters"):
        raise Fail("%s never goes online (or isn't asked about), so filters make no difference to it." % e["name"])
    f = a.filter.lower()
    if f not in [x["id"] for x in e["filters"]]:
        raise Fail("Which filter? " + ", ".join(x["id"] for x in e["filters"]))
    ans = {"yes": "y", "y": "y", "works": "y", "no": "n", "n": "n", "blocked": "n", "undo": "", "clear": ""}.get(a.answer.lower())
    if ans is None:
        raise Fail("Answer yes, no or undo.")
    count(net, "works")
    works(net, e["id"], f, ans)


def c_fix(net, a):
    count(net, "fix")
    message(net, "report", entry=" ".join(a.words), text=a.text, why=a.reason)


def c_suggest(net, a):
    count(net, "suggest")
    message(net, "suggest", idea=a.idea, link=a.link, text=a.text, why=a.reason)


def c_contact(net, a):
    count(net, "contact")
    message(net, "contact", text=a.text)


def c_page(net, a):
    if not a.id:
        pages = net.get("/pages")
        if a.json:
            return out_json(pages)
        for p in pages:
            say(PAINT.bold(p["id"].ljust(12)) + p["title"])
        return say(PAINT.dim("Read one: mm page <id>"))
    count(net, "page/" + a.id)
    p = net.get("/pages/" + a.id)
    if a.json:
        return out_json(p)
    page_out([PAINT.head(p["title"]), ""] + md_lines(p["body"]))


def c_sync(net, a):
    if net.offline:
        raise Fail("Syncing needs internet.")
    if not KEEP.ask("a copy of the whole list for times with no internet (about 5 MB)"):
        raise Fail("Without keeping a file there's nowhere to put the copy.")
    say("Getting everything (about 1.5 MB)...")
    t = time.time()
    code, body = net._open("/api/v1/all", timeout=120)
    if code != 200:
        raise Fail("The site said %d." % code)
    d = json.loads(body.decode("utf-8"))
    tmp = OFFLINE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False)
    os.replace(tmp, OFFLINE)
    count(net, "sync")
    say("Done: %d entries in %.1fs. Works with no internet now (or any time: mm --offline ...)." % (len(d["entries"]), time.time() - t))


def c_settings(net, a):
    if a.name:
        val = (a.value or "").lower()
        if a.name == "rtl":
            if val not in ("on", "off"):
                raise Fail("mm settings rtl on|off")
            KEEP.set("rtl", val == "on")
        elif a.name == "color":
            if val not in ("on", "off", "auto"):
                raise Fail("mm settings color on|off|auto")
            KEEP.set("color", val)
        elif a.name == "count":
            if val not in ("on", "off"):
                raise Fail("mm settings count on|off")
            KEEP.set("count", val == "on", "whether to send counts")
        else:
            raise Fail("Settings: rtl, color, count")
    on = lambda v: "on" if v else "off"
    say(PAINT.head("Settings") + PAINT.dim("  (change one: mm settings <name> <value>)"))
    say("  rtl     %-5s Hebrew and Yiddish turned around for terminals that show it backwards. " % on(KEEP["rtl"]) + "Test: " + vis("היימיש געמאכט"))
    say("  color   %-5s on, off or auto" % KEEP["color"])
    say("  count   %-5s tell us which commands get used (never search words)" % ("ask" if KEEP["count"] is None else on(KEEP["count"])))
    say(PAINT.dim("  Kept in: %s" % (HOME if KEEP.on else "nothing kept on this computer")))
    if os.path.exists(OFFLINE):
        say(PAINT.dim("  Offline copy from: %s" % time.strftime("%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(OFFLINE)))))


def c_forget(net, a):
    if not os.path.exists(HOME):
        return say("Nothing is kept on this computer.")
    if sys.stdin.isatty() and not yes("Delete %s (settings, likes, offline copy)?" % HOME, False):
        return say("Kept.")
    shutil.rmtree(HOME, ignore_errors=True)
    KEEP.on = False
    say("Deleted. Nothing of this program is left on this computer, apart from the program itself.")


def c_open(net, a):
    e = ids_of(net, a.words)
    count(net, "open/" + e["id"], e["name"])
    u = e["page"] if a.page else e["url"]
    say("Opening " + u)
    webbrowser.open(u)


def c_version(net, a):
    say("marehmocom %s (Python %s, %s). Site: %s" % (VERSION, sys.version.split()[0], os_name(), net.site))


def c_tui(net, a):
    count(net, "tui")
    Browse(net).run(force_menus=a.menus)


# ---------------------------------------------------------------- full-screen mode (curses) and numbered menus
class MenuUI:
    """Numbered menus for any console (Windows, or when curses isn't there)."""

    def choose(self, title, items, keys=None):
        """items: list of (label, value). keys: extra letter actions {key: label}. Returns value, a key, or None (back)."""
        while True:
            say("\n" + PAINT.head(vis(title)))
            for i, (label, _) in enumerate(items, 1):
                say(PAINT.dim("%3d. " % i) + vis(label))
            extra = "  ".join("%s=%s" % (k, v) for k, v in (keys or {}).items())
            try:
                a = input(PAINT.dim("Number%s, Enter to go back: " % (", " + extra if extra else ""))).strip().lower()
            except EOFError:
                return None
            if not a:
                return None
            if a.isdigit() and 0 < int(a) <= len(items):
                return items[int(a) - 1][1]
            if keys and a in keys:
                return a
            say(PAINT.bad("Not one of those."))

    def show(self, title, lines, keys):
        say("")
        page_out(lines)
        return self.choose(title, [], keys)

    def ask(self, prompt):
        try:
            return input(prompt + " ").strip()
        except EOFError:
            return ""

    def note(self, msg):
        say(PAINT.dim(msg))

    def outside(self, f, *a):
        return f(*a)


class CursesUI:
    def __init__(self, scr, curses):
        self.s, self.c = scr, curses
        curses.curs_set(0)
        curses.use_default_colors()
        try:
            curses.init_pair(1, curses.COLOR_CYAN, -1)
            curses.init_pair(2, curses.COLOR_BLACK, curses.COLOR_YELLOW)
        except curses.error:
            pass
        self.msg = ""

    def _frame(self, title, help_):
        s, c = self.s, self.c
        s.erase()
        h, w = s.getmaxyx()
        s.addnstr(0, 0, (" MarehMo.com \u00b7 " + vis(title)).ljust(w), w - 1, c.A_REVERSE | c.A_BOLD)
        s.addnstr(h - 1, 0, (self.msg or help_)[: w - 1], w - 1, c.A_DIM)
        self.msg = ""
        return h, w

    def choose(self, title, items, keys=None):
        sel, top = 0, 0
        help_ = "\u2191\u2193 move  Enter open  q back" + "".join("  %s %s" % (k, v) for k, v in (keys or {}).items())
        while True:
            h, w = self._frame(title, help_)
            rows = h - 3
            if sel < top:
                top = sel
            if sel >= top + rows:
                top = sel - rows + 1
            for i, (label, _) in enumerate(items[top: top + rows]):
                n = top + i
                attr = self.c.A_REVERSE if n == sel else 0
                self.s.addnstr(2 + i, 1, plain(vis(label)).ljust(w - 2)[: w - 2], w - 2, attr)
            if not items:
                self.s.addnstr(2, 1, "(nothing here)", w - 2, self.c.A_DIM)
            k = self.s.getch()
            if k in (self.c.KEY_UP, ord("k")) and sel > 0:
                sel -= 1
            elif k in (self.c.KEY_DOWN, ord("j")) and sel < len(items) - 1:
                sel += 1
            elif k == self.c.KEY_PPAGE:
                sel = max(0, sel - rows)
            elif k == self.c.KEY_NPAGE:
                sel = min(len(items) - 1, sel + rows)
            elif k in (self.c.KEY_HOME, ord("g")):
                sel = 0
            elif k in (self.c.KEY_END, ord("G")):
                sel = max(0, len(items) - 1)
            elif k in (10, 13, self.c.KEY_ENTER, self.c.KEY_RIGHT) and items:
                return items[sel][1]
            elif k in (ord("q"), 27, self.c.KEY_LEFT, self.c.KEY_BACKSPACE, 127):
                return None
            elif k == self.c.KEY_RESIZE:
                pass
            elif keys and 0 <= k < 256 and chr(k) in keys:
                return chr(k)

    def show(self, title, lines, keys):
        top = 0
        lines = [plain(x) for x in lines]
        help_ = "\u2191\u2193 scroll  q back" + "".join("  %s %s" % (k, v) for k, v in keys.items())
        while True:
            h, w = self._frame(title, help_)
            rows = h - 3
            for i, l in enumerate(lines[top: top + rows]):
                self.s.addnstr(2 + i, 1, l, w - 2)
            k = self.s.getch()
            if k in (self.c.KEY_DOWN, ord("j")):
                top = min(top + 1, max(0, len(lines) - rows))
            elif k in (self.c.KEY_UP, ord("k")):
                top = max(0, top - 1)
            elif k in (self.c.KEY_NPAGE, ord(" ")):
                top = min(top + rows, max(0, len(lines) - rows))
            elif k == self.c.KEY_PPAGE:
                top = max(0, top - rows)
            elif k in (ord("q"), 27, self.c.KEY_LEFT, self.c.KEY_BACKSPACE, 127):
                return None
            elif 0 <= k < 256 and chr(k) in keys:
                return chr(k)

    def ask(self, prompt):
        h, w = self.s.getmaxyx()
        self.s.move(h - 1, 0)
        self.s.clrtoeol()
        self.s.addnstr(h - 1, 0, prompt + " ", w - 1, self.c.A_BOLD)
        self.c.echo()
        self.c.curs_set(1)
        try:
            b = self.s.getstr(h - 1, min(len(prompt) + 1, w - 2), 200)
        finally:
            self.c.noecho()
            self.c.curs_set(0)
        return b.decode("utf-8", "replace").strip()

    def note(self, msg):
        self.msg = msg

    def outside(self, f, *a):
        """Runs something that talks on the plain terminal (a message to type, a yes/no), then comes back."""
        self.c.def_prog_mode()
        self.c.endwin()
        try:
            return f(*a)
        finally:
            try:
                input(PAINT.dim("\n(Enter to go back) "))
            except EOFError:
                pass
            self.c.reset_prog_mode()
            self.s.refresh()


ANSI = re.compile(r"\033\[[0-9;]*m")


def plain(s):
    return ANSI.sub("", s)


class Browse:
    """What both the full-screen mode and the numbered menus do. Written once."""

    def __init__(self, net):
        self.net = net

    def run(self, force_menus=False):
        curses = None
        if not WINDOWS and not force_menus:
            try:
                import curses
            except ImportError:
                curses = None
        if curses and sys.stdin.isatty() and sys.stdout.isatty():
            global PAINT
            keep, PAINT = PAINT, Paint(False)
            try:
                curses.wrapper(lambda scr: self.main(CursesUI(scr, curses)))
            finally:
                PAINT = keep
        else:
            say(PAINT.head("MarehMo.com") + PAINT.dim("  software and websites for bochurim"))
            self.main(MenuUI())

    def safe(self, ui, f, *a):
        try:
            return f(*a)
        except Fail as e:
            ui.note(str(e))
        except (urllib.error.URLError, OSError) as e:
            ui.note("No internet: " + reason(e))

    def main(self, ui):
        home = [("Search", "search"), ("Ask (AI search, finds by meaning)", "ask"), ("Categories", "cats"), ("Newest", "new"),
                ("Most liked", "likes"), ("Heimish gemacht", "heimish"), ("Paid", "paid"), ("Odds and ends", "odds"),
                ("Ideas board", "ideas"), ("Suggest something", "suggest"), ("Contact us", "contact"), ("About, privacy and rules", "pages"),
                ("Settings", "settings"), ("Quit", "quit")]
        while True:
            c = ui.choose("Software and websites for bochurim", home)
            if c in (None, "quit"):
                return
            self.safe(ui, getattr(self, "do_" + c), ui)

    def listing(self, ui, title, path):
        r = self.net.get(path)
        while True:
            items = [("%s%s \u2014 %s" % (e["name"], "".join(" [%s]" % t for t in tags(e)), e["summary"]), e["id"]) for e in r["results"]]
            c = ui.choose("%s (%d)" % (title, r["total"]), items)
            if c is None:
                return
            self.safe(ui, self.entry, ui, c)

    def do_search(self, ui, ai=False):
        q = ui.ask("Ask:" if ai else "Search:")
        if not q:
            return
        if ai:
            r = self.net.post("/api/v1/ask", {"q": q})
            if "results" not in r:
                raise Fail(" ".join(r.get("errors") or ["The AI search isn't working right now."]))
            r["total"] = len(r["results"])
            count(self.net, "ask")
        else:
            r = self.net.get("/search?" + urllib.parse.urlencode({"q": q, "limit": 50}))
            count(self.net, "search")
        while True:
            items = [("%s \u2014 %s" % (e["name"], e["summary"]), e["id"]) for e in r["results"]]
            c = ui.choose("\u201c%s\u201d: %d found" % (q, r["total"]), items)
            if c is None:
                return
            self.safe(ui, self.entry, ui, c)

    def do_ask(self, ui):
        self.do_search(ui, True)

    def do_cats(self, ui):
        cats = self.net.get("/categories")
        while True:
            c = ui.choose("Categories", [("%s (%d)" % (k["name"], k["count"]), k["id"]) for k in cats])
            if c is None:
                return
            name = [k["name"] for k in cats if k["id"] == c][0]
            count(self.net, "list/" + c)
            self.safe(ui, self.listing, ui, name, "/entries?" + urllib.parse.urlencode({"cat": c, "lane": "all"}))

    def do_new(self, ui):
        self.listing(ui, "Newest", "/entries?sort=new&limit=40&lane=main")

    def do_likes(self, ui):
        self.listing(ui, "Most liked", "/entries?sort=likes&limit=40")

    def do_heimish(self, ui):
        self.listing(ui, "Heimish gemacht", "/entries?heimish=1")

    def do_paid(self, ui):
        self.listing(ui, "Paid", "/entries?lane=paid")

    def do_odds(self, ui):
        self.listing(ui, "Odds and ends", "/entries?lane=odds")

    def entry(self, ui, eid):
        e = self.net.get("/entries/" + eid)
        count(self.net, "show/" + eid, e["name"])
        keys = {"o": "open", "l": "like", "w": "filter?", "f": "fix"}
        if e.get("readme"):
            keys["r"] = "readme"
        if e.get("linked") or e.get("more_by") or e.get("related"):
            keys["m"] = "more"
        while True:
            k = ui.show(e["name"], entry_lines(e, self.net), keys)
            if k is None:
                return
            if k == "o":
                webbrowser.open(e["url"])
                ui.note("Opened " + e["url"])
            elif k == "l":
                self.safe(ui, ui.outside, like, self.net, "e:" + eid, "e:" + eid not in set(KEEP["liked"] or []))
            elif k == "r":
                r = self.net.get("/entries/%s/readme" % eid)
                ui.show("README: " + e["name"], [r["source"], ""] + html_lines(r["html"]), {})
            elif k == "w":
                if not e.get("filters"):
                    ui.note("Never goes online: filters make no difference.")
                    continue
                f = ui.choose("Which filter do you have?", [(x["name"], x["id"]) for x in e["filters"]])
                if f:
                    a = ui.choose("Does %s work with %s?" % (e["name"], FILTERS.get(f, f)), [("Yes, it works", "y"), ("No, it's blocked", "n")])
                    if a:
                        self.safe(ui, ui.outside, works, self.net, eid, f, a)
            elif k == "f":
                self.safe(ui, ui.outside, message, self.net, "report", eid)
            elif k == "m":
                ids = [x for l in e.get("linked") or [] for x in l["entries"]] + (e.get("more_by") or []) + (e.get("related") or [])
                c = ui.choose("More like " + e["name"], [(x, x) for x in dict.fromkeys(ids)])
                if c:
                    self.safe(ui, self.entry, ui, c)

    def do_ideas(self, ui):
        while True:
            ideas = self.net.get("/ideas")
            liked = set(KEEP["liked"] or [])
            items = [("%s%s  \u25B2%d%s" % ("[%s] " % i["status"] if i["status"] != "open" else "", i["title"], i["votes"], "  \u2713" if "i:" + i["id"] in liked else ""), i["id"]) for i in ideas]
            c = ui.choose("Ideas board: Enter votes (again to take it back)", items)
            if c is None:
                return
            self.safe(ui, ui.outside, like, self.net, "i:" + c, "i:" + c not in liked)

    def do_suggest(self, ui):
        ui.outside(self.safe, ui, message, self.net, "suggest")

    def do_contact(self, ui):
        ui.outside(self.safe, ui, message, self.net, "contact")

    def do_pages(self, ui):
        pages = self.net.get("/pages")
        while True:
            c = ui.choose("Pages", [(p["title"], p["id"]) for p in pages])
            if c is None:
                return
            p = self.net.get("/pages/" + c)
            ui.show(p["title"], md_lines(p["body"]), {})

    def do_settings(self, ui):
        while True:
            on = lambda v: "on" if v else "off"
            c = ui.choose("Settings", [("Turn Hebrew around: %s  (test: %s)" % (on(KEEP["rtl"]), "היימיש"), "rtl"),
                                       ("Send counts of what gets used: %s" % ("not asked" if KEEP["count"] is None else on(KEEP["count"])), "count"),
                                       ("Keep a copy for no internet (sync now)", "sync")])
            if c is None:
                return
            if c == "rtl":
                ui.outside(KEEP.set, "rtl", not KEEP["rtl"])
            elif c == "count":
                ui.outside(KEEP.set, "count", not KEEP["count"], "whether to send counts")
            elif c == "sync":
                ui.outside(self.safe, ui, c_sync, self.net, None)


# ---------------------------------------------------------------- start
def parser():
    p = argparse.ArgumentParser(prog="mm", description="MarehMo.com from the command line: software and websites for bochurim. "
                                "Run with nothing after it for the full-screen mode.",
                                epilog="Examples:  mm search hebrew keyboard   mm show zmanimgo   mm readme tt9   mm list --cat phones   "
                                "mm like zmanimgo   mm works chinook netfree yes   mm suggest   mm sync")
    p.add_argument("--json", action="store_true", help="print JSON (for scripts)")
    p.add_argument("--offline", action="store_true", help="use the offline copy only (see sync)")
    p.add_argument("--site", default=SITE, help=argparse.SUPPRESS)
    p.add_argument("--no-color", action="store_true", help="no colors")
    p.add_argument("--version", action="store_true", help="which version this is")
    sub = p.add_subparsers(dest="cmd", metavar="command")

    def cmd(name, f, help_, aliases=()):
        s = sub.add_parser(name, help=help_, aliases=list(aliases), description=help_)
        s.set_defaults(f=f)
        return s
    s = cmd("search", c_search, "search by words (same search as the site)", ["s"])
    s.add_argument("words", nargs="*")
    s.add_argument("--ai", action="store_true", help="AI search (finds by meaning)")
    s.add_argument("-n", "--limit", type=int, default=20)
    s = cmd("ask", c_ask, "AI search: describe what you need")
    s.add_argument("words", nargs="*")
    s.add_argument("-n", "--limit", type=int, default=20)
    s = cmd("show", c_show, "everything about one entry", ["info"])
    s.add_argument("words", nargs="*", metavar="id")
    s.add_argument("--open", nargs="?", const="site", choices=["site", "page"], help="also open its website (or its page on MarehMo.com)")
    s = cmd("readme", c_readme, "read an entry's README (or one of its documents)")
    s.add_argument("words", nargs="+", metavar="id [document]")
    s = cmd("list", c_list, "list entries", ["ls"])
    s.add_argument("--cat", help="one category (see mm cats)")
    s.add_argument("--lane", default="main", choices=["main", "paid", "odds", "source", "all"], help="main (default), paid, odds and ends...")
    s.add_argument("--all", action="store_true", help="everything, paid and odds and ends too")
    s.add_argument("--heimish", action="store_true", help="only heimish gemacht")
    s.add_argument("--maker")
    s.add_argument("--sort", default="name", choices=["name", "new", "likes"])
    s.add_argument("-n", "--limit", type=int, default=0)
    cmd("cats", c_cats, "the categories", ["categories"])
    s = cmd("open", c_open, "open an entry's website in your browser")
    s.add_argument("words", nargs="+", metavar="id")
    s.add_argument("--page", action="store_true", help="its page on MarehMo.com instead")
    cmd("ideas", c_ideas, "the ideas board")
    s = cmd("vote", c_vote, "vote for an idea")
    s.add_argument("idea")
    s.add_argument("--undo", action="store_true", help="take your vote back")
    s = cmd("like", c_like, "like an entry")
    s.add_argument("words", nargs="+", metavar="id")
    s.add_argument("--undo", action="store_true", help="take your like back")
    s = cmd("works", c_works, "tell us whether something works with your filter")
    s.add_argument("entry")
    s.add_argument("filter", help="netfree, techloq or gentech")
    s.add_argument("answer", help="yes, no or undo")
    for name, f, h in (("fix", c_fix, "tell us something to fix or add to an entry"), ("suggest", c_suggest, "suggest a program, website or idea"), ("contact", c_contact, "write to us")):
        s = cmd(name, f, h)
        if name == "fix":
            s.add_argument("words", nargs="+", metavar="id")
        if name == "suggest":
            s.add_argument("idea", nargs="?")
            s.add_argument("--link", default="")
        s.add_argument("--text")
        if name != "contact":
            s.add_argument("--reason")
    s = cmd("page", c_page, "About, privacy, rules...")
    s.add_argument("id", nargs="?")
    cmd("sync", c_sync, "keep a copy of everything, for no internet")
    s = cmd("settings", c_settings, "show or change settings")
    s.add_argument("name", nargs="?", choices=["rtl", "color", "count"])
    s.add_argument("value", nargs="?")
    cmd("forget", c_forget, "delete everything this program keeps on this computer")
    s = cmd("tui", c_tui, "the full-screen mode (the default)", ["menu"])
    s.add_argument("--menus", action="store_true", help="numbered menus instead")
    cmd("version", c_version, "which version this is")
    return p


def setup_console():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    if WINDOWS:
        try:  # colors in the Windows 10+ console
            import ctypes
            k = ctypes.windll.kernel32
            h = k.GetStdHandle(-11)
            m = ctypes.c_uint32()
            if k.GetConsoleMode(h, ctypes.byref(m)):
                k.SetConsoleMode(h, m.value | 4)
                return True
            return False
        except Exception:
            return False
    return True


def main(argv=None):
    global KEEP, PAINT
    can_color = setup_console()
    a = parser().parse_args(argv)
    KEEP = Keep()
    color = KEEP["color"]
    PAINT = Paint(not a.no_color and not a.json and "NO_COLOR" not in os.environ and can_color and
                  (color == "on" or (color != "off" and sys.stdout.isatty())))
    net = Net(a.site.rstrip("/"), a.offline)
    if a.version:
        return c_version(net, a)
    try:
        if not a.cmd:
            if not sys.stdin.isatty():
                parser().print_help()
                return 0
            a.cmd, a.f, a.menus = "tui", c_tui, False
        quiet = a.json or a.cmd in ("forget", "version")
        if not quiet:
            send_waiting(net)
        a.f(net, a)
        if not quiet:
            ask_count()
            update_check(net, quiet)
    except Fail as e:
        sys.stderr.write(PAINT.bad(str(e)) + "\n")
        return 1
    except KeyboardInterrupt:
        return 130
    except (urllib.error.URLError, OSError) as e:
        sys.stderr.write(PAINT.bad("No internet: %s" % reason(e)) + "\n")
        return 1
    finally:
        for t in COUNTS:
            t.join(1.5)
    return 0


if __name__ == "__main__":
    sys.exit(main())

# MIT License
#
# Copyright (c) 2026 MarehMo.com
#
# Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
# documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
# rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
# persons to whom the Software is furnished to do so, subject to the following conditions:
#
# The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
# Software.
#
# THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
# WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
# COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
# OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
