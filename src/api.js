'use strict';
// The public API: the whole list as JSON, for the command-line tool (cli/marehmocom.py) and anyone else's.
// Read-only: likes, answers and messages go to the same addresses the site's own pages use (/like, /works, /report),
// with the same puzzle. Everything here is the same information the site's pages show, nothing more.
// Off until the backend switch "apiOn" is on (settings.apiOn), so it can be tested on a private copy first.
const store = require('./store');
const render = require('./render');
const readmes = require('./readme');
const abouts = require('./about');
const links = require('./links');
const likes = require('./likes');
const ideas = require('./ideas');
const { searcher } = require('./search');
const defaults = require('./defaults');
const fs = require('fs');
const path = require('path');

// The command-line tool's version, so it can tell people when a newer one is out.
const CLI = path.join(__dirname, '..', 'cli', 'marehmocom.py');
let cliSeen = { at: 0, v: '' };
const cliVersion = () => { try { const t = fs.statSync(CLI).mtimeMs; if (t !== cliSeen.at) cliSeen = { at: t, v: (/^VERSION = "([0-9.]+)"/m.exec(fs.readFileSync(CLI, 'utf8')) || [])[1] || '' }; } catch { cliSeen = { at: 0, v: '' }; } return cliSeen.v; };
const reasons = (s, k) => String(s[k] === undefined ? defaults.settings[k] : s[k]).split('\n').map(x => x.trim()).filter(Boolean);

const VERSION = 1;
const list = v => Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v];
const optLabel = (f, id) => ((f.options || []).find(o => o.id === id) || {}).label;

// One field's value as words, the way the entry page shows it.
function words(f, v) {
  if (f.type === 'bool') return v === 'yes' ? 'Yes' : v === 'no' ? 'No' : '';
  if (f.options) return list(v).map(x => optLabel(f, x)).filter(Boolean).join(', ');
  return list(v).map(String).join(', ');
}

let cache = { key: '', c: null, idx: null, base: '' };
function ctx() {
  const doc = store.load(), key = [doc.rev, readmes.version(), abouts.version(), links.version(), ideas.version()].join('/');
  if (cache.key !== key) {
    const c = render.context(doc);
    cache = { key, c, idx: null, base: String(doc.settings.siteUrl || '').replace(/\/+$/, '') };
  }
  return cache;
}
const indexOf = k => { if (!k.idx) k.idx = render.index(k.c); return k.idx; };

function lanes(c, e) {
  const out = [];
  if (c.paid(e)) out.push('paid');
  if (e.lane === 'odds') out.push('odds');
  if (c.hid(e)) out.push('source');
  return out;
}

function brief(k, e) {
  const { c } = k, N = likes.counts();
  return { id: e.id, name: e.name, summary: e.summary, url: e.url, categories: e.cats, lanes: lanes(c, e),
    heimish: (e.values || {}).bochur === 'yes', beta: (e.values || {}).beta === 'yes', added: e.added || '', likes: N['e:' + e.id] || 0,
    page: `${k.base}/e/${e.id}/` };
}

function readmeInfo(e) {
  const repo = readmes.repoOf(e), rm = readmes.get(repo);
  if (repo && !e.hideReadme && readmes.allowed(rm)) {
    return { kind: 'readme', title: (rm.docs || []).length ? 'README and docs' : 'README', source: readmes.blobUrl(repo, rm.path), fetched: rm.fetched,
      license: rm.permission ? '' : rm.license || '', permission: !!rm.permission, docs: (rm.docs || []).map(d => ({ slug: d.slug, title: d.title, path: d.path })), _html: rm.html, _repo: repo, _rm: rm };
  }
  const ab = !e.hideAbout ? abouts.get(e.id) : null;
  if (abouts.allowed(ab)) return { kind: 'about', title: 'From their website', source: ab.url, fetched: ab.fetched, license: ab.permission ? '' : ab.license || '', permission: !!ab.permission, docs: [], _html: ab.html };
  return null;
}
const pub = r => r && Object.fromEntries(Object.entries(r).filter(([x]) => x[0] !== '_'));

function full(k, e) {
  const { c } = k, doc = c.doc, N = likes.counts(), v = e.values || {};
  const details = c.fields.filter(f => f.page && !['matrix', 'entries'].includes(f.type)).map(f => ({ id: f.id, label: f.label, value: words(f, v[f.id]), raw: v[f.id] === undefined ? null : v[f.id] })).filter(x => x.value);
  // Which web filters it works with: what we know ourselves, or what enough visitors said.
  const ff = c.fields.find(f => f.id === doc.settings.webFilterField), r = render.rule(doc.settings);
  let filters = null;
  if (ff && render.filtered(e)) filters = (ff.options || []).map(o => { const own = (v[ff.id] || {})[o.id] || {}, y = N[`w:${e.id}:${o.id}:y`] || 0, n = N[`w:${e.id}:${o.id}:n`] || 0; return { id: o.id, name: o.label, status: own.s && own.s !== 'untested' ? own.s : render.verdict(y, n, r) || 'unknown', ours: !!(own.s && own.s !== 'untested'), yes: y, no: n, date: own.d || '', note: own.n || '' }; });
  // Alternatives both ways, "More by" and "More in this category", as on the entry page.
  const plain = render.plain(c, c.entries);
  const linked = c.fields.filter(f => f.page && f.type === 'entries').map(f => { const own = list(v[f.id]).filter(id => c.byId.has(id)); return { id: f.id, label: f.label, entries: own.concat(plain.filter(x => x.id !== e.id && !own.includes(x.id) && list(x.values[f.id]).includes(e.id)).map(x => x.id)) }; }).filter(x => x.entries.length);
  const maker = render.makerOf(e, doc), mk = maker.toLowerCase();
  const byMaker = mk ? plain.filter(x => x.id !== e.id && render.makerOf(x, doc).toLowerCase() === mk).map(x => x.id) : [];
  const used = new Set([e.id].concat(...linked.map(x => x.entries), byMaker));
  const related = render.plain(c, c.entries, e.cats[0]).filter(x => !used.has(x.id) && x.cats[0] === e.cats[0]).slice(0, 6).map(x => x.id);
  const jt = isJtech(e.url) ? '' : /^https:\/\//.test(v.jtech || '') ? v.jtech : '';
  return Object.assign(brief(k, e), { keywords: e.keywords || '', write_up: e.body || '', details, filters, works_offline: !render.filtered(e),
    checked: links.worked(e) || '', maker, jtech: jt, linked, more_by: byMaker, related, readme: pub(readmeInfo(e)) });
}
function isJtech(u) { try { const x = new URL(u); return /(^|\.)jtechforums\.org$/.test(x.hostname); } catch { return false; } }

const CATS = k => k.c.cats.map(x => ({ id: x.id, name: x.name, desc: x.desc || '', off: !!x.off, count: k.c.entries.filter(e => e.cats.includes(x.id)).length }));
const FIELDS = k => k.c.fields.map(f => ({ id: f.id, label: f.label, type: f.type, help: f.help || '', options: (f.options || []).map(o => ({ id: o.id, label: o.label })) }));
const IDEAS = () => { const N = likes.counts(); return ideas.list().map(i => ({ id: i.id, type: i.type, title: i.title, text: i.text || '', status: i.status, reply: i.reply || '', entry: i.entry || '', created: i.created || '', votes: N['i:' + i.id] || 0 })); };
const PAGES = k => k.c.doc.pages.map(p => ({ id: p.id, title: p.title, page: `${k.base}/p/${p.id}/` }));

// Entries in a list, filtered the way the site's lists are: by default no paid, odds-and-ends or hidden-source ones.
function pick(k, q) {
  let es = k.c.entries.slice();
  if (q.get('cat')) es = es.filter(e => e.cats.includes(q.get('cat')));
  const lane = q.get('lane') || 'all';
  if (lane === 'main') es = es.filter(e => !lanes(k.c, e).length);
  else if (['paid', 'odds', 'source'].includes(lane)) es = es.filter(e => lanes(k.c, e).includes(lane));
  if (q.get('heimish') === '1') es = es.filter(e => (e.values || {}).bochur === 'yes');
  if (q.get('maker')) { const m = q.get('maker').toLowerCase(); es = es.filter(e => render.makerOf(e, k.c.doc).toLowerCase() === m); }
  const sort = q.get('sort') || 'name';
  if (sort === 'new') es.sort((a, b) => String(b.added || '').localeCompare(String(a.added || '')) || a.name.localeCompare(b.name));
  else if (sort === 'likes') { const N = likes.counts(); es.sort((a, b) => (N['e:' + b.id] || 0) - (N['e:' + a.id] || 0) || a.name.localeCompare(b.name)); }
  else es.sort((a, b) => a.name.localeCompare(b.name));
  return es;
}
const num = (v, d, max) => { const n = v === null || v === undefined || v === '' ? NaN : Math.floor(+v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d; };

// Word search, the site's own. ai: [[entry id, score], …] from the AI search, blended the way the site does it.
function search(q, ai) {
  const k = ctx(), idx = indexOf(k), s = searcher(idx, k.key + '|' + likes.counts().length);
  return s.ask(q, ai).map(([id, score]) => Object.assign(brief(k, k.c.byId.get(id)), { score: Math.round(score * 1000) / 1000 })).filter(Boolean);
}
const wantsAi = q => { const k = ctx(); return searcher(indexOf(k), k.key).wantsAi(q); };

// Everything at once, for working offline: every entry in full, with the README or About copy the site may show.
// Kept until something changes, as it takes a moment to make.
let all = { key: '', o: null };
function everything() {
  const k = ctx(), key = k.key + '|' + JSON.stringify(likes.counts()).length + '|' + Math.floor(Date.now() / 60e3);
  if (all.key === key) return all.o;
  all = { key, o: made(k) };
  return all.o;
}
function made(k) {
  return { api: VERSION, site: k.c.doc.settings.name, url: k.base, made: new Date().toISOString(), categories: CATS(k), fields: FIELDS(k), ideas: IDEAS(), pages: k.c.doc.pages.map(p => ({ id: p.id, title: p.title, body: p.body })),
    entries: k.c.entries.slice().sort((a, b) => a.name.localeCompare(b.name)).map(e => { const o = full(k, e), r = readmeInfo(e); if (o.readme) { o.readme.html = r._html; o.readme.doc_html = Object.fromEntries((r._rm && r._rm.docs || []).map(d => [d.slug, d.html])); } return o; }) };
}

// p: the path after /api/v1. Returns [status, object, seconds it may be cached] or null when there is no such address.
function get(p, q) {
  const k = ctx(), e404 = what => [404, { error: `No such ${what}.` }, 60];
  if (p === '' || p === '/') return [200, { api: VERSION, site: k.c.doc.settings.name, url: k.base, entries: k.c.entries.length, docs: `${k.base}/developers/`,
    license: 'Our own write-ups: CC BY 4.0, credit MarehMo.com. READMEs and About copies keep their own license, given with each one.',
    email: k.c.doc.settings.reportEmail || '', forms: { report: reasons(k.c.doc.settings, 'reportReasons'), suggest: reasons(k.c.doc.settings, 'suggestReasons') },
    cli: cliVersion() ? { version: cliVersion(), download: `${k.base}/cli/marehmocom.py`, page: `${k.base}/cli/` } : null,
    endpoints: ['/api/v1/categories', '/api/v1/fields', '/api/v1/entries', '/api/v1/entries/{id}', '/api/v1/entries/{id}/readme', '/api/v1/entries/{id}/doc/{slug}', '/api/v1/search?q=', '/api/v1/ideas', '/api/v1/pages', '/api/v1/pages/{id}', '/api/v1/counts', '/api/v1/all'] }, 300];
  if (p === '/categories') return [200, CATS(k), 300];
  if (p === '/fields') return [200, FIELDS(k), 300];
  if (p === '/ideas') return [200, IDEAS(), 60];
  if (p === '/pages') return [200, PAGES(k), 300];
  if (p === '/counts') return [200, likes.counts(), 60];
  if (p === '/all') return [200, everything(), 300];
  if (p === '/search') {
    const s = String(q.get('q') || '').trim().slice(0, 200);
    if (!s) return [400, { error: 'Add ?q= with what to look for.' }, 60];
    const hits = search(s), limit = num(q.get('limit'), 20, 200);
    return [200, { q: s, total: hits.length, results: hits.slice(0, limit) }, 300];
  }
  if (p === '/entries') {
    const es = pick(k, q), limit = num(q.get('limit'), 500, 500), offset = num(q.get('offset'), 0, 1e6);
    return [200, { total: es.length, offset, results: es.slice(offset, offset + limit).map(e => brief(k, e)) }, 300];
  }
  let m = /^\/pages\/([a-z0-9-]+)$/.exec(p);
  if (m) { const pg = k.c.doc.pages.find(x => x.id === m[1]); return pg ? [200, { id: pg.id, title: pg.title, body: pg.body, page: `${k.base}/p/${pg.id}/` }, 300] : e404('page'); }
  m = /^\/entries\/([a-z0-9-]+)(?:\/(readme)|\/doc\/([a-z0-9-]+))?$/.exec(p);
  if (m) {
    const e = k.c.byId.get(m[1]);
    if (!e) return e404('entry');
    if (!m[2] && !m[3]) return [200, full(k, e), 300];
    const r = readmeInfo(e);
    if (!r) return [404, { error: 'The site shows no README for this one (none, or its license does not let us copy it).' }, 300];
    if (m[2]) return [200, Object.assign(pub(r), { html: r._html }), 300];
    const d = (r._rm && r._rm.docs || []).find(x => x.slug === m[3]);
    return d ? [200, { slug: d.slug, title: d.title, path: d.path, source: readmes.blobUrl(r._repo, d.path), license: r.license, html: d.html }, 300] : e404('document');
  }
  return null;
}

const on = () => !!store.load().settings.apiOn;

module.exports = { get, on, search, wantsAi, everything, VERSION };
