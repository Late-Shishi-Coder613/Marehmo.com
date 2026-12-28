'use strict';
// The /developers/ page: how to use the public API (src/api.js). Kept in the code, next to the API, so the two never disagree.
// base: the live address (settings.siteUrl), so every example can be copied as is.
module.exports = base => {
  const b = base || 'https://marehmo.com', a = b + '/api/v1';
  return `Everything on this site is also available as JSON, free, with no key and no sign-up. Use it in your own app, website, bot or script.

## The rules
- **Be gentle.** This site runs on one small computer. Answers may be cached for 5 minutes (1 for likes and ideas), so asking more often gets you nothing new. If you need everything, get [${a}/all](${a}/all) once and work from that.
- **Credit us.** Our own write-ups (the \`write_up\` text) are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): reuse them with a link to the entry's page on MarehMo.com. READMEs and copies of About pages belong to their authors and keep their own license, which comes with each one (\`readme.license\`, or \`readme.permission\` when we were given permission only for this site; then ask the author before copying it anywhere).
- **No tricks.** No fake likes, votes or filter answers, and no messages from a script. Every one of those costs a small puzzle (below) so it can't be done in bulk.
- **Nothing about visitors.** The API holds only what the site's pages show. Likes and answers are plain totals; nobody's name, address or history is in it.

## The addresses
Every address below starts with \`${b}\`. All answers are JSON in UTF-8. Anything not found gives 404 and \`{"error": "…"}\`. Any web page may call these (CORS is open).

- \`GET /api/v1/\`: what's here, the number of entries and the license.
- \`GET /api/v1/entries\`: every entry, short. Add \`?cat=zmanim\` for one category, \`?lane=main\` for what the main lists show (or \`paid\`, \`odds\` for Odds and ends, \`source\`, \`all\`), \`?heimish=1\`, \`?maker=TripleU\`, \`?sort=name|new|likes\`, \`?limit=50&offset=100\`.
- \`GET /api/v1/entries/{id}\`: one entry in full: \`write_up\`, \`details\` (every field, as words and raw), \`filters\` (works with Netfree, Techloq, Gentech: \`works\`, \`partly\`, \`blocked\` or \`unknown\`, and whether we checked it ourselves), \`linked\` (alternatives), \`more_by\`, \`related\`, \`maker\`, \`jtech\` (a JTech Forums topic), \`readme\` (what kind, its source and license, or \`null\`).
- \`GET /api/v1/entries/{id}/readme\`: the README (or About copy) as HTML, when the site shows one.
- \`GET /api/v1/entries/{id}/doc/{slug}\`: one of a README's documents (\`readme.docs\`).
- \`GET /api/v1/search?q=zmanim+on+a+flip+phone\`: the site's own word search, best first, with \`score\`. \`&limit=\` up to 200.
- \`POST /api/v1/ask\` with \`{"q": "…"}\`: the same search helped by AI (finds things by meaning, not only by words). Needs a puzzle.
- \`GET /api/v1/categories\`, \`/api/v1/fields\`: categories with how many entries each has; the fields and their options.
- \`GET /api/v1/ideas\`: the ideas board with votes, status and our reply.
- \`GET /api/v1/pages\`, \`/api/v1/pages/{id}\`: About, the privacy page and the rest, as Markdown.
- \`GET /api/v1/counts\`: all likes, votes and filter answers. \`e:{entry}\` likes, \`i:{idea}\` votes, \`w:{entry}:{filter}:y\` or \`:n\` answers.
- \`GET /api/v1/all\`: everything above in one file, READMEs included (about 1.5 MB with gzip). Best for apps that work offline.

Entry ids are the same as in the site's addresses: \`/e/zmanimgo/\` is \`/api/v1/entries/zmanimgo\`.

\`\`\`
curl -s "${a}/search?q=hebrew+keyboard" | python3 -m json.tool
\`\`\`

## Likes, votes, filter answers and messages
These use the same addresses as the site's own pages, with a puzzle each time: \`GET /proof\` gives \`{"seed": "…", "bits": 16}\`. Find a number \`n\` so that the SHA-256 of \`seed + "." + n written in base 36\` starts with that many zero bits, and send \`seed.n\` in the \`X-Proof\` header. That takes a computer under a second, works once, and only for 10 minutes. Send \`Content-Type: application/json\` and no \`Origin\` header from other websites.

- \`POST /like\` \`{"target": "e:zmanimgo", "on": true}\`: like an entry (\`i:{idea id}\` votes for an idea; \`"on": false\` takes it back).
- \`POST /works\` \`{"entry": "…", "filter": "netfree", "say": "y", "was": ""}\`: whether it works with a filter (\`y\` or \`n\`; \`was\` is your earlier answer, or \`""\`, so a change isn't counted twice).
- \`POST /report\`: a message to us. \`{"kind": "report", "page": "/e/{id}/", "title": "…", "reason": "…", "text": "…"}\` to fix or add to an entry, \`{"kind": "suggest", "idea": "…", "link": "…", "text": "…"}\` to suggest something, \`{"kind": "contact", "text": "…"}\` for anything else. Only ever send what the person typed and chose to send.

\`\`\`
import hashlib, json, urllib.request

def b36(n):
    s = ""
    while True:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
        if n == 0:
            return s

def puzzle():
    p = json.load(urllib.request.urlopen("${b}/proof"))
    n = 0
    while True:
        tok = p["seed"] + "." + b36(n)
        if int.from_bytes(hashlib.sha256(tok.encode()).digest()[:4], "big") >> (32 - p["bits"]) == 0:
            return tok
        n += 1

def like(entry_id, on=True):  # only when your user pressed "like"
    req = urllib.request.Request("${b}/like", json.dumps({"target": "e:" + entry_id, "on": on}).encode(),
                                 {"Content-Type": "application/json", "X-Proof": puzzle()})
    return json.load(urllib.request.urlopen(req))
\`\`\`

## Changes
This is version 1. Anything new is added without breaking it; a change that would break things gets a new address (\`/api/v2/\`), and v1 keeps working for a good while after.

Questions, ideas or a bug in the API: [contact us](/contact/).`;
};
