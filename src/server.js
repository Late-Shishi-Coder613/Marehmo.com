'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const store = require('./store');
const render = require('./render');
const defaults = require('./defaults');
const build = require('./build');
const readmes = require('./readme');
const abouts = require('./about');
const reports = require('./reports');
const ideas = require('./ideas');
const likes = require('./likes');
const links = require('./links');
const updater = require('./updater');
const meaning = require('./meaning');
const copy = require('./copy');
const access = require('./access');
const proof = require('./proof');
const stats = require('./stats');
const apiV1 = require('./api');

const PORT = +process.env.PORT || 4613;
const HOST = process.env.HOST || '127.0.0.1';
const PASSWORD = process.env.ADMIN_PASSWORD || '';
// Optional second port with the public site only. This is the one to put on the internet.
// A copy on another computer (JFM_COPY) also shows the public view on its own address, as the real server does: 4614 public, 4613 the backend address.
const PUBLIC_PORT = +process.env.PUBLIC_PORT || (process.env.JFM_COPY && process.env.PUBLIC_PORT === undefined ? 4614 : 0);
const LOOPBACK = ['127.0.0.1', 'localhost', '::1'].includes(HOST);
// Optional: the admin from outside, through Cloudflare Access only. Keep these in .env, never in the repo.
const ADMIN_HOST = (process.env.ADMIN_HOST || '').toLowerCase();
const ACCESS_TEAM = process.env.CF_ACCESS_TEAM || '', ACCESS_AUD = process.env.CF_ACCESS_AUD || '';
const accessOk = ADMIN_HOST && ACCESS_TEAM && ACCESS_AUD ? access.make({ team: ACCESS_TEAM, aud: ACCESS_AUD, getKeys: access.getKeys }) : null;
const ROOT = path.join(__dirname, '..');
const STATIC = { '/style.css': 'public/style.css', '/app.js': 'public/app.js', '/tips.js': 'public/tips.js', '/sw.js': 'public/sw.js', '/img/logo-32.png': 'public/img/logo-32.png', '/img/logo-64.png': 'public/img/logo-64.png', '/img/logo-180.png': 'public/img/logo-180.png', '/img/logo-192.png': 'public/img/logo-192.png', '/img/logo-512.png': 'public/img/logo-512.png', '/img/share.jpg': 'public/img/share.jpg', '/admin/': 'admin/index.html', '/admin/admin.js': 'admin/admin.js', '/admin/admin.css': 'admin/admin.css', '/admin/inline.js': 'admin/inline.js' };
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'" };

// Messages sent without JavaScript: at most NO_PROOF a minute, for everybody together.
const NO_PROOF = 5; let noProof = [];
const noProofBusy = () => { const now = Date.now(); noProof = noProof.filter(t => now - t < 60e3); if (noProof.length >= NO_PROOF) return true; noProof.push(now); return false; };

// Everything a browser keeps when someone turns on "works offline": each page with a short fingerprint,
// so a phone that comes back online fetches only what changed.
let offlineList = null, offlineRev = '';
function offlineFiles() {
  const r = getRoutes();
  const files = {}, hash = b => crypto.createHash('sha1').update(b).digest('base64').slice(0, 12);
  let packed = 0; const add = (p, b) => { files[p] = hash(b); packed += zlib.gzipSync(b).length; };
  for (const p of r.keys()) add(p, page(r, p).body || '');
  for (const p of ['/style.css', '/app.js', '/tips.js', '/img/logo-64.png', '/img/logo-32.png']) add(p, fs.readFileSync(path.join(ROOT, STATIC[p])));
  return { files, mb: Math.max(1, Math.round(packed / 1048576)) };
}
function offline() {
  getRoutes();
  const v = tableRev + '|' + ['/style.css', '/app.js', '/tips.js', '/img/logo-64.png', '/img/logo-32.png'].map(p => fs.statSync(path.join(ROOT, STATIC[p])).mtimeMs).join('/');
  if (offlineRev !== v) { offlineList = JSON.stringify(offlineFiles()); offlineRev = v; }
  return offlineList;
}

let table = null, tableRev = '';
const getRoutes = () => { const d = store.load(), v = [d.rev, readmes.version(), abouts.version(), links.version(), ideas.version()].join('/'); if (tableRev !== v) { table = render.routes(d); tableRev = v; made.clear(); } return table; };
const made = new Map();
const page = (r, p) => { if (!made.has(p)) made.set(p, r.get(p)()); return made.get(p); };

const digest = s => crypto.createHash('sha256').update(s).digest();
function allowed(req) {
  if (!PASSWORD) return true;
  const raw = Buffer.from((req.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString();
  return crypto.timingSafeEqual(digest(raw.slice(raw.indexOf(':') + 1)), digest(PASSWORD));
}
// Only this computer's own names reach the backend (stops DNS rebinding), plus the admin address when it is set.
const hostName = req => String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
const goodHost = req => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '') || (!!ADMIN_HOST && hostName(req) === ADMIN_HOST);
// Anything that came through Cloudflare (it always adds cf-ray) or names the admin address is "from outside".
const outside = req => !!req.headers['cf-ray'] || (!!ADMIN_HOST && hostName(req) === ADMIN_HOST);
// Wrong passwords from outside: after 10 in 15 minutes, outside logins stop for 15 minutes. Never affects this computer.
let misses = [], lockedUntil = 0;
const locked = () => Date.now() < lockedUntil;
const missed = () => { const now = Date.now(); misses = misses.filter(t => now - t < 9e5).concat(now); if (misses.length >= 10) { lockedUntil = now + 9e5; misses = []; } };

const body = (req, max = 20e6) => new Promise((ok, bad) => {
  const parts = []; let n = 0;
  req.on('data', d => { n += d.length; if (n > max) { bad(new Error('Too large')); req.destroy(); } else parts.push(d); });
  req.on('end', () => ok(Buffer.concat(parts).toString('utf8')));
  req.on('error', bad);
});

async function api(req, p, send) {
  const json = (code, o) => send(code, 'application/json; charset=utf-8', JSON.stringify(o));
  if (req.method === 'GET') {
    if (p === '/admin/api/site') return json(200, { copy: copy.on, answers: likes.answers(), doc: store.load(), strings: defaults.strings, statuses: defaults.statuses, reasons: { reportReasons: defaults.settings.reportReasons, suggestReasons: defaults.settings.suggestReasons }, icons: render.ICONS });
    if (copy.on && p === '/admin/api/copy') return json(200, copy.view());
    if (copy.on && p === '/admin/api/copy/changes') return send(200, 'application/json', copy.bundle(), { 'Content-Disposition': 'attachment; filename="jfm-changes.json"' });
    if (p === '/admin/api/update') return json(200, updater.view());
    if (p === '/admin/api/links') return json(200, updater.linkList());
    if (p === '/admin/api/history') return json(200, store.history());
    if (p === '/admin/api/reports') return json(200, reports.list());
    if (p === '/admin/api/ideas') return json(200, { ideas: ideas.list(), counts: likes.counts() });
    if (p === '/admin/api/readme') {
      const repo = readmes.repoOf({ url: new URL(req.url, 'http://x').searchParams.get('url') }), r = readmes.get(repo);
      return json(200, r ? { repo, fetched: r.fetched, license: r.license, licenseFile: r.licenseFile, permission: r.permission, md: r.md, path: r.path, shown: readmes.allowed(r) } : { repo });
    }
    if (p === '/admin/api/about') {
      const r = abouts.get(new URL(req.url, 'http://x').searchParams.get('id') || '');
      return json(200, r ? { url: r.url, title: r.title, fetched: r.fetched, license: r.license, permission: r.permission, shown: abouts.allowed(r), size: r.html.replace(/<[^>]+>/g, '').length } : {});
    }
    return json(404, { errors: ['Not found'] });
  }
  if (req.method !== 'POST') return json(405, { errors: ['Not allowed'] });
  const origin = req.headers.origin;
  if ((origin && origin.replace(/^https?:\/\//, '') !== req.headers.host) || !/^application\/json/.test(req.headers['content-type'] || '')) return json(403, { errors: ['Request refused'] });
  let data;
  try { data = JSON.parse(await body(req)); } catch { return json(400, { errors: ['That was not readable.'] }); }
  if (p === '/admin/api/site') { const r = store.save(data); return json(r.ok ? 200 : r.conflict ? 409 : 400, r); }
  if (copy.on && p === '/admin/api/copy') return json(200, copy.act(data));
  if (p === '/admin/api/links') return json(200, await updater.answerLink(data));
  if (p === '/admin/api/update') return json(200, data.stop ? updater.cancel() : updater.start());
  if (p === '/admin/api/restore') { const r = store.restore(String(data.file)); return json(r.ok ? 200 : 400, r); }
  if (p === '/admin/api/readme') {
    const repo = readmes.repoOf({ url: String(data.url) });
    if (!repo) return json(400, { ok: false, errors: ['That is not a GitHub or GitLab project link.'] });
    const r = 'permission' in data ? await readmes.permit(repo, data.permission) : await readmes.update(repo);
    return json(200, r.ok ? { ok: true, shown: readmes.allowed(r.readme), license: r.readme.license } : r);
  }
  if (p === '/admin/api/about') {
    const id = String(data.id || ''), e = store.load().entries.find(x => x.id === id);
    if (!e) return json(400, { ok: false, errors: ['Save the entry first.'] });
    if (data.forget) return json(200, abouts.forget(id));
    if ('permission' in data) return json(200, abouts.permit(id, data.permission));
    const url = String(data.url || '').trim();
    if (url && !/^https?:\/\//i.test(url)) return json(400, { ok: false, errors: ['The address must start with http:// or https://'] });
    const r = await abouts.update(id, e.url, url);
    return json(200, r.ok ? { ok: true } : r);
  }
  if (p === '/admin/api/ideas') return json(200, data.remove ? ideas.remove(String(data.remove)) : ideas.save(data));
  if (p === '/admin/api/reports') return json(200, reports.change(String(data.id), String(data.what)));
  if (p === '/admin/api/build') return json(200, { ok: true, ...build(store.load()) });
  return json(404, { errors: ['Not found'] });
}

// The API answers only while the backend switch is on, and on the backend address always (for trying it first).
const apiOn = isPublic => isPublic ? apiV1.on() : true;
const handler = isPublic => async (req, res) => {
  const send = (code, type, b, extra) => { res.writeHead(code, { ...HEADERS, ...(isPublic ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }), 'Content-Type': type, ...extra }); res.end(req.method === 'HEAD' ? undefined : b); };
  const apiOk = () => apiOn(isPublic);
  try {
    if (!isPublic && !goodHost(req)) return send(403, 'text/plain', 'Open this at http://localhost:' + PORT);
    if (!isPublic && outside(req)) {
      if (!accessOk || hostName(req) !== ADMIN_HOST || !(await accessOk(req.headers['cf-access-jwt-assertion']))) return send(403, 'text/plain', 'Not allowed');
      if (locked()) return send(429, 'text/plain', 'Too many wrong passwords. Try again in 15 minutes.');
      if (!PASSWORD || !allowed(req)) { if (req.headers.authorization) missed(); return send(401, 'text/plain', 'Password needed', { 'WWW-Authenticate': 'Basic realm="admin"' }); }
    }
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(400, 'text/plain', 'Bad address'); }
    if (isPublic && p === '/robots.txt') { const base = (store.load().settings.siteUrl || '').replace(/\/+$/, ''); return send(200, 'text/plain', 'User-agent: *\nAllow: /\n' + (base ? `\nSitemap: ${base}/sitemap.xml\n` : '')); }
    if (isPublic && /^\/admin(\/|$)/.test(p)) { const nf = page(getRoutes(), '/404.html'); return send(404, nf.type, nf.body); }
    if (p === '/admin') return send(302, 'text/plain', '', { Location: '/admin/' });
    if (p.startsWith('/admin/')) {
      // The same limit on wrong passwords for every way in: the Host header alone can't prove a request is local.
      if (locked()) return send(429, 'text/plain', 'Too many wrong passwords. Try again in 15 minutes.');
      if (!allowed(req)) { if (req.headers.authorization) missed(); return send(401, 'text/plain', 'Password needed', { 'WWW-Authenticate': 'Basic realm="admin"' }); }
      if (p.startsWith('/admin/api/')) return await api(req, p, send);
    }
    const origin = req.headers.origin, type = req.headers['content-type'] || '';
    if (req.method === 'POST' && origin && origin !== 'null' && origin.replace(/^https?:\/\//, '') !== req.headers.host) return send(403, 'text/plain', 'Request refused');
    // IndexNow (Bing and others): proves the address is ours. The key is public by design, it is not a password.
    { const k = store.load().settings.indexNowKey; if (isPublic && k && p === `/${k}.txt`) return send(200, 'text/plain; charset=utf-8', k); }
    // Counting visits (src/stats.js): always the same empty answer, so a browser can't tell whether it was counted.
    if (p === '/count' && req.method === 'POST') {
      if (isPublic && stats.on) { let raw = ''; try { raw = await body(req, 3000); } catch { raw = ''; } let host = ''; try { host = new URL(store.load().settings.siteUrl).hostname; } catch { /* no siteUrl: no count */ } if (host) stats.take(raw, req.headers, host); }
      return send(204, 'text/plain', '');
    }
    if (p === '/offline.json') return send(200, 'application/json; charset=utf-8', offline());
    if (p === '/proof') return send(200, 'application/json; charset=utf-8', JSON.stringify(proof.seed()));
    // Likes, answers, messages and AI search need a solved puzzle (see proof.js). A message sent without JavaScript
    // has none, so those share a small limit of their own.
    if (req.method === 'POST' && (['/like', '/works', '/report'].includes(p) || (p === '/find' && meaning.on) || (p === '/api/v1/ask' && apiOk())) && !proof.check(req.headers['x-proof'])) {
      const plainForm = p === '/report' && !type.startsWith('application/json');
      if (!plainForm) return send(403, 'application/json; charset=utf-8', JSON.stringify({ ok: false, proof: true, errors: ['Please try again.'] }));
      if (noProofBusy()) return send(429, 'text/plain; charset=utf-8', 'Too many messages right now. Please try again in a few minutes.');
    }
    // The public API (src/api.js): JSON for the command-line tool and anyone else's, while the backend switch is on.
    if (p.startsWith('/api/') && apiOk()) {
      const json = (code, o, secs) => {
        let b = JSON.stringify(o); const h = { 'Cache-Control': secs ? `public, max-age=${secs}` : 'no-store', 'Access-Control-Allow-Origin': '*', Vary: 'Accept-Encoding' };
        if (b.length > 20000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { b = zlib.gzipSync(b); h['Content-Encoding'] = 'gzip'; }
        return send(code, 'application/json; charset=utf-8', b, h);
      };
      if (p === '/api/v1/ask' && req.method === 'POST') {
        let b; try { b = JSON.parse(await body(req, 2000)); } catch { b = null; }
        const q = String((b || {}).q || '').trim().slice(0, 200);
        if (!q) return json(400, { error: 'Send {"q": "what you need"}.' });
        const hits = meaning.on && apiV1.wantsAi(q) ? await meaning.find(q) : null;
        const results = apiV1.search(q, hits || []);
        return json(200, { q, ai: !!(hits && hits.length), total: results.length, results: results.slice(0, 20) });
      }
      if (req.method === 'OPTIONS') return send(204, 'text/plain', '', { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Proof', 'Access-Control-Max-Age': '86400' });
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Only GET here (and POST to /api/v1/ask).' });
      const r = p.startsWith('/api/v1') ? apiV1.get(p.slice(7).replace(/(.)\/+$/, '$1'), new URL(req.url, 'http://x').searchParams) : null;
      return r ? json(r[0], r[1], r[2]) : json(404, { error: 'No such address. See /api/v1/ for the list.' }, 60);
    }
    if (p === '/counts.json') return send(200, 'application/json; charset=utf-8', JSON.stringify(likes.counts()));
    if (p === '/like' && req.method === 'POST' && type.startsWith('application/json')) {
      let b; try { b = JSON.parse(await body(req, 1000)); } catch { b = null; }
      const [k, id] = String((b || {}).target).split(':');
      const real = k === 'e' ? store.load().entries.some(e => e.id === id && e.status === 'published') : k === 'i' && ideas.list().some(i => i.id === id);
      const r = real ? likes.vote(`${k}:${id}`, !!b.on) : { ok: false, errors: ['That no longer exists.'] };
      return send(r.ok ? 200 : 400, 'application/json; charset=utf-8', JSON.stringify(r));
    }
    if (p === '/works' && req.method === 'POST' && type.startsWith('application/json')) {
      let b; try { b = JSON.parse(await body(req, 1000)); } catch { b = null; }
      const { entry, filter, say, was = '' } = b || {}, doc = store.load(), f = doc.fields.find(x => x.id === doc.settings.webFilterField), e = doc.entries.find(x => x.id === entry && x.status === 'published');
      const r = e && render.filtered(e) && f && (f.options || []).some(o => o.id === filter) && ['y', 'n', ''].includes(say) && ['y', 'n', ''].includes(was) ? likes.answer(entry, filter, say, was) : { ok: false, errors: ['That no longer exists.'] };
      return send(r.ok ? 200 : 400, 'application/json; charset=utf-8', JSON.stringify(r));
    }
    if (p === '/find' && req.method === 'POST' && meaning.on && type.startsWith('application/json')) {
      let b; try { b = JSON.parse(await body(req, 2000)); } catch { b = null; }
      const q = String((b || {}).q || '').trim().slice(0, 200), hits = q ? await meaning.find(q) : null;
      return send(hits ? 200 : q ? 503 : 400, 'application/json; charset=utf-8', JSON.stringify(hits ? { hits } : {}));
    }
    if (p === '/report' && req.method === 'POST') {
      if (+req.headers['content-length'] > 30000) return send(413, 'text/plain', 'Too long');
      const raw = await body(req, 30000), asJson = type.startsWith('application/json');
      let b; try { b = asJson ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw)); } catch { b = null; }
      if (b && typeof b === 'object' && !store.load().settings.askContact && b.kind !== 'way') delete b.contact;
      if (b && typeof b === 'object' && b.kind === 'way' && b.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.contact).trim())) return asJson ? send(400, 'application/json; charset=utf-8', JSON.stringify({ ok: false, errors: [defaults.strings.wayBadEmail] })) : send(400, 'text/plain; charset=utf-8', defaults.strings.wayBadEmail);
      const r = b && typeof b === 'object' ? reports.add(b) : { ok: false, errors: ['That was not readable.'] };
      if (asJson) return send(r.ok ? 200 : 400, 'application/json; charset=utf-8', JSON.stringify(r));
      return send(r.ok ? 200 : 400, 'text/plain; charset=utf-8', r.ok ? (b.kind === 'suggest' ? defaults.strings.suggestThanks : b.kind === 'contact' ? defaults.strings.contactThanks : b.kind === 'way' ? defaults.strings.wayThanks : defaults.strings.reportThanks) : r.errors.join(' '));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Not allowed');
    if (Object.hasOwn(STATIC, p)) return send(200, TYPES[path.extname(STATIC[p])], fs.readFileSync(path.join(ROOT, STATIC[p])), p.startsWith('/img/') ? { 'Cache-Control': 'public, max-age=86400' } : undefined);
    const r = getRoutes();
    // On the backend address every page gets an Edit button (admin/inline.js). The public site never does.
    // License files are often the same GPL or MIT text word for word, so search engines are asked to leave them out (they stay on the site).
    if (r.has(p)) { const o = page(r, p); return send(200, o.type, !isPublic && /html/.test(o.type) ? String(o.body).replace('</body>', '<script src="/admin/inline.js" defer></script></body>') : o.body, p.startsWith('/licenses/') ? { 'X-Robots-Tag': 'noindex' } : undefined); }
    if (p === '/developers/' && !isPublic) return send(200, 'text/html; charset=utf-8', render.developers(store.load()).replace('</body>', '<script src="/admin/inline.js" defer></script></body>'));
    if (r.has(p + '/')) return send(302, 'text/plain', '', { Location: encodeURI(p) + '/' });
    const nf = page(r, '/404.html');
    send(404, nf.type, nf.body);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(500, 'application/json', JSON.stringify({ errors: ['Something went wrong' + (isPublic ? '.' : ': ' + err.message)] }));
  }
};

if (ADMIN_HOST && !(accessOk && PASSWORD)) { console.error('ADMIN_HOST needs CF_ACCESS_TEAM, CF_ACCESS_AUD and ADMIN_PASSWORD too.'); process.exit(1); }
if (!LOOPBACK && !PASSWORD) { console.error('Set ADMIN_PASSWORD before opening the site to other devices (HOST is ' + HOST + ').'); process.exit(1); }
const tidy = () => { try { reports.tidy(); } catch (e) { console.error(e); } };
tidy(); setInterval(tidy, 36e5 * 12).unref();
if (copy.on) copy.arrive();
if (PUBLIC_PORT) http.createServer(handler(true)).on('error', e => { if (copy.on && e.code === 'EADDRINUSE') console.log(`Port ${PUBLIC_PORT} is in use, so the public view is off. Everything else works.`); else throw e; }).listen(PUBLIC_PORT, HOST, () => console.log(`Public site, no backend: port ${PUBLIC_PORT}`));
http.createServer(handler(false)).listen(PORT, HOST, () => console.log(`Site:    http://localhost:${PORT}/\nBackend: http://localhost:${PORT}/admin/`));
updater.resume();
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));
