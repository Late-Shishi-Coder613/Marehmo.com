'use strict';
// Fetches project READMEs from GitHub or GitLab, cleans them, and keeps them in data/readmes/, one file per project.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('./net');
const { esc } = require('./markdown');
const DIR = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'readmes');

const repoOf = e => {
  for (const u of [(e.values || {}).source, e.url]) {
    const m = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#]|$)/i.exec(u || '');
    if (m && !/^\.+$/.test(m[1]) && !/^\.+$/.test(m[2])) return `${m[1]}/${m[2]}`;
    // GitLab projects are kept as "gitlab:group/project" (groups can be nested).
    const g = /^https?:\/\/(?:www\.)?gitlab\.com\/([\w.-]+(?:\/[\w.-]+)+?)(?:\.git)?(?:\/-\/.*|\/?[?#].*|\/?)$/i.exec(u || '');
    if (g && !g[1].split('/').some(x => /^\.+$/.test(x)) && !/^(explore|users|groups|help|dashboard|search|-)\//i.test(g[1])) return `gitlab:${g[1].replace(/\.git$/i, "")}`;
  }
  return '';
};
const isLab = r => /^gitlab:/.test(r || '');
const label = r => String(r || '').replace(/^gitlab:/, '');
const webUrl = r => isLab(r) ? `https://gitlab.com/${label(r)}` : `https://github.com/${r}`;
const blobUrl = (r, p) => `${webUrl(r)}${isLab(r) ? '/-' : ''}/blob/HEAD/${p || ''}`;
const escRe0 = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Matches a link to a file in the project, at any branch; the file's path is the first group.
const blobRe = r => `https://${isLab(r) ? 'gitlab' : 'github'}\\.com/${escRe0(label(r))}${isLab(r) ? '/-' : ''}/blob/[^/"#?]+/`;
const host = r => isLab(r) ? 'GitLab' : 'GitHub';

// Names the license from its own text. Anything not recognised counts as "ask first".
function licenseName(text) {
  const t = String(text || '').replace(/\s+/g, ' ');
  const top = t.slice(0, 700);
  if (/^[\s=]*ZAYIT PUBLIC LICENSE/i.test(t)) return 'Zayit Public License (based on AGPL 3)';
  // Free to share as long as it is not for business. Fine for this site while it earns nothing.
  if (/^\W*PolyForm Noncommercial License 1\.0\.0/i.test(t)) return 'PolyForm Noncommercial 1.0.0';
  // Creative Commons, except the kinds that forbid changes (ours are cleaned up).
  const cc = /^\W*(?:Creative Commons (?:Legal Code )?)?Attribution((?:-NonCommercial|-ShareAlike)*) (\d\.\d)/i.exec(t);
  if (cc) return 'CC BY' + cc[1].replace(/-NonCommercial/i, '-NC').replace(/-ShareAlike/i, '-SA') + ' ' + cc[2];
  // Public domain first: the Unlicense says “commercial or non-commercial”, which is not a limit.
  if (/This is free and unencumbered software released into the public domain/i.test(top)) return 'Unlicense';
  if (/CC0 1\.0/i.test(top)) return 'CC0 1.0';
  if (!t || /personal use|non-?commercial/i.test(top)) return '';
  const v = (top.match(/version (\d(?:\.\d)?)/i) || [])[1];
  if (/GNU AFFERO GENERAL PUBLIC/i.test(top)) return 'AGPL ' + (v || 3);
  if (/GNU LESSER GENERAL PUBLIC/i.test(top)) return 'LGPL ' + (v || '');
  if (/GNU GENERAL PUBLIC/i.test(top)) return 'GPL ' + (v || '');
  if (/Apache License/i.test(top)) return 'Apache 2.0';
  if (/Mozilla Public License/i.test(top)) return 'MPL 2.0';
  if (/Permission is hereby granted, free of charge, to any person/i.test(top)) return 'MIT';
  if (/Permission to use, copy, modify, and\/or distribute this software for any purpose/i.test(top)) return 'ISC';
  if (/Redistribution and use in source and binary forms/i.test(top)) return 'BSD';
  return '';
}

const KEEP = new Set('h1 h2 h3 h4 h5 h6 p ul ol li a code pre blockquote table thead tbody tr th td strong b em i del s br hr kbd sub sup dl dt dd details summary div'.split(' '));
const VOID = new Set(['br', 'hr']);
const DROP = new Set(['script', 'style', 'svg', 'template', 'iframe', 'object', 'math', 'noscript', 'textarea', 'title', 'select']);
const BADGE = /shields\.io|badge|travis-ci|codecov|opencollective|contrib\.rocks|star-history|repobeats|ko-fi|buymeacoffee|visitor|hits\.|trendshift/i;
const decode = s => s.replace(/&(amp|lt|gt|quot|apos|#39|#x[0-9a-f]+|#\d+);/gi, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] || (n[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, n[1].toLowerCase() === 'x' ? parseInt(n.slice(2), 16) : +n.slice(1)) || 32) : '')));
const attrs = s => { const o = {}; for (const m of s.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) o[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? ''); return o; };
// Links to headings often come percent-encoded (#op%C3%A7%C3%B5es) while the heading's id is the word itself.
const undo = s => { try { return decodeURIComponent(s); } catch { return s; } };
const anchor = s => 'readme-' + undo(s).replace(/^user-content-/, '').replace(/[^\p{L}\p{N}_-]/gu, '-');

// Allow-list cleaner: every tag is rebuilt from scratch, so nothing unexpected gets through.
// Pictures become links, because filters block outside images and they may show people.
function clean(html, repo, branchPath, opts = {}) {
  const base = opts.base || blobUrl(repo, branchPath);
  const drop = opts.drop || DROP;
  const abs = u => { try { const x = new URL(u, base); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  const out = [], open = [];
  let skip = '', depth = 0;
  for (const m of String(html).matchAll(/<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</g)) {
    const raw = m[0];
    if (raw.startsWith('<!--')) continue;
    if (!m[2]) { if (!skip) out.push(raw === '<' ? '&lt;' : raw.replace(/>/g, '&gt;')); continue; }
    let tag = m[2].toLowerCase(); const close = !!m[1];
    if (skip) { if (tag === skip) { depth += close ? -1 : 1; if (!depth) skip = ''; } continue; }
    const a = close ? {} : attrs(m[3]);
    if (drop.has(tag) || (!close && opts.junk && opts.junk(a))) { if (!close && !/\/\s*$/.test(m[3]) && !VOID.has(tag) && tag !== 'img' && tag !== 'input') { skip = tag; depth = 1; } continue; }
    if (tag === 'img' && !close) {
      const src = a['data-canonical-src'] || a.src || '';
      if (BADGE.test(src + ' ' + (a.alt || ''))) continue;
      const alt = `[Picture${a.alt ? ': ' + a.alt : ''}]`, u = abs(src);
      out.push(open.some(o => o.tag === 'a') || !u ? esc(alt) : `<a href="${esc(u)}" rel="noopener" class="ext">${esc(alt)}</a>`);
      continue;
    }
    if (tag === 'input' && a.type === 'checkbox') { out.push('checked' in a ? '☑ ' : '☐ '); continue; }
    if (!KEEP.has(tag)) continue;
    if (/^h[1-6]$/.test(tag)) tag = 'h' + Math.min(6, +tag[1] + 2);
    if (VOID.has(tag)) { if (!close) out.push(`<${tag}>`); continue; }
    if (close) {
      const i = open.map(o => o.tag).lastIndexOf(tag);
      if (i < 0) continue;
      while (open.length > i) out.push(`</${open.pop().tag}>`);
      continue;
    }
    if (tag === 'a' && open.some(o => o.tag === 'a')) continue;
    let s = `<${tag}`;
    if (a.id) s += ` id="${esc(anchor(a.id))}"`;
    if (tag === 'a' && a.href) {
      if (a.href[0] === '#') s += ` href="#${esc(anchor(a.href.slice(1)))}"`;
      else { const u = abs(a.href); if (u) s += ` href="${esc(u)}" rel="noopener" class="ext"`; }
    }
    if (/^(rtl|ltr|auto)$/i.test(a.dir || '')) s += ` dir="${a.dir.toLowerCase()}"`;
    else if (/^(p|h\d|li|td|th|blockquote)$/.test(tag)) s += ' dir="auto"';
    else if (tag === 'pre') s += ' dir="ltr"';
    if (tag === 'ol' && /^\d+$/.test(a.start || '')) s += ` start="${a.start}"`;
    out.push(s + '>'); open.push({ tag });
  }
  while (open.length) out.push(`</${open.pop().tag}>`);
  let r = out.join('');
  // Leftover wrappers around removed badges and heading anchors.
  r = r.replace(/<a id="([^"]*)"[^>]*>\s*<\/a>/g, '<span id="$1"></span>');
  for (let i = 0; i < 3; i++) r = r.replace(/<a [^>]*>\s*<\/a>/g, '').replace(/<(p|div|li|ul|h\d)(?: dir="\w+")?>(?:\s|<br>)*<\/\1>/g, '');
  return r.replace(/<table/g, '<div class="scroll"><table').replace(/<\/table>/g, '</table></div>');
}

// No ':' in file names: Windows does not allow it (gitlab:group/proj becomes gitlab--group__proj).
const file = repo => path.join(DIR, repo.toLowerCase().replace(/^gitlab:/, 'gitlab--').replace(/\//g, '__') + '.json');
let mem = new Map(), version = 0;
function get(repo) {
  if (!repo) return null;
  const k = repo.toLowerCase();
  if (!mem.has(k)) { let v = null; try { v = JSON.parse(fs.readFileSync(file(repo), 'utf8')); } catch { /* not fetched yet */ } mem.set(k, v); }
  return mem.get(k);
}
function put(r) {
  fs.mkdirSync(DIR, { recursive: true });
  const f = file(r.repo); fs.writeFileSync(f + '.tmp', JSON.stringify(r, null, 1)); fs.renameSync(f + '.tmp', f);
  mem = new Map(); version++;
  return r;
}
const allowed = r => !!(r && r.html && (r.license || r.permission));

// Documents inside the repo that the README links to (and that they link to), kept as pages on this site.
// Text only: code, folders, downloads and pictures stay links, so nothing big or fast-changing is stored.
const DOC = /\.(md|markdown|mdown|mkd|rst|adoc|asciidoc|org|txt|textile|rdoc|creole|mediawiki|wiki)$/i;
const MD = /\.(md|markdown|mdown|mkd)$/i; // GitLab documents are turned into pages as Markdown, so only those
const LIMITS = { docs: 40, size: 1.5e6, total: 8e6 };
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function docLinks(html, repo) {
  const out = [];
  for (const m of html.matchAll(new RegExp(`href="${blobRe(repo)}([^"#?]+)`, 'gi'))) {
    let p; try { p = decode(decodeURIComponent(m[1])); } catch { continue; }
    if ((isLab(repo) ? MD : DOC).test(p) && !/^(license|licence|copying)(\.|$)/i.test(p.split('/').pop())) out.push(p);
  }
  return out;
}
const slugOf = (p, used) => {
  let s = p.replace(/\.[^./]+$/, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'doc';
  for (let i = 2, b = s; used.has(s); i++) s = `${b}-${i}`;
  used.add(s); return s;
};
const titleOf = (html, p) => ((html.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/) || [])[1] || '').replace(/<[^>]+>/g, '').trim().slice(0, 120) || p.split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');

// GITHUB_TOKEN is optional: without it GitHub allows about 60 requests an hour, with it 5000.
const heads = accept => Object.assign({ Accept: accept, 'User-Agent': 'readme-importer' }, process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {});
class Limit extends Error {}
// One GitHub request. When the hourly allowance is used up it waits if the caller gave a way to wait, and otherwise throws Limit.
async function api(p, onLimit) {
  for (let n = 0; ; n++) {
    const r = await net.get('https://api.github.com' + p, { headers: heads('application/vnd.github.html') });
    const left = r.headers.get('x-ratelimit-remaining'), after = r.headers.get('retry-after');
    if (!(r.status === 429 || (r.status === 403 && (left === '0' || after)))) return r;
    if (!onLimit || n >= 5) throw new Limit('GitHub’s hourly limit was reached. Try again in an hour.');
    const until = after ? Date.now() + after * 1000 : left === '0' ? r.headers.get('x-ratelimit-reset') * 1000 : 0;
    await onLimit(Math.min(Math.max(until || 0, Date.now() + 60000) + 5000, Date.now() + 65 * 60000));
  }
}
// Plain files do not count against the allowance. '' means the file does not exist; any other problem is an error.
async function raw(repo, p) {
  const f = p.split('/').map(encodeURIComponent).join('/');
  const r = await net.get(isLab(repo) ? `${webUrl(repo)}/-/raw/HEAD/${f}` : `https://raw.githubusercontent.com/${repo}/HEAD/${f}`, { headers: { 'User-Agent': 'readme-importer' } });
  if (r.ok) return r.buf.toString('utf8');
  if (r.status === 404 || r.tooBig) return '';
  throw Object.assign(new Error(`${host(repo)} answered with error ${r.status}.`), { transient: true });
}
// GitLab only gives the Markdown itself, so GitHub's own Markdown service turns it into a page, exactly as GitHub shows READMEs.
async function render(text) {
  for (let n = 0; ; n++) {
    let r;
    try { r = await fetch('https://api.github.com/markdown', { method: 'POST', headers: Object.assign(heads('application/vnd.github+json'), { 'Content-Type': 'application/json' }), body: JSON.stringify({ text, mode: 'markdown' }), signal: AbortSignal.timeout(30000) }); }
    catch { if (n < 2) continue; throw Object.assign(new Error('GitHub could not be reached.'), { transient: true }); }
    if (r.ok) return r.text();
    if (r.status === 429 || r.status === 403) throw new Limit('GitHub’s hourly limit was reached. Try again in an hour.');
    if (r.status < 500 || n >= 2) throw Object.assign(new Error(`GitHub answered with error ${r.status}.`), { transient: true });
  }
}
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);

async function fetchDocs(repo, real, readmeHtml, readmePath, oldDocs, onLimit) {
  const docs = [], used = new Set(), seen = new Set([readmePath.toLowerCase()]), before = new Map(oldDocs.map(d => [d.path.toLowerCase(), d]));
  const queue = docLinks(readmeHtml, repo);
  let total = 0, skipped = 0, failed = 0, changed = 0, limited = false;
  while (queue.length) {
    const p = queue.shift(), k = p.toLowerCase(), old = before.get(k);
    if (seen.has(k)) continue;
    seen.add(k);
    if (docs.length >= LIMITS.docs || total >= LIMITS.total) { skipped++; continue; }
    let d = null;
    try {
      const text = await raw(real, p);
      if (!text) { if (old) changed++; continue; } // really gone (or never there)
      const h = hash(text);
      if (old && old.hash === h) d = { ...old };
      else if (limited) throw new Limit();
      else if (isLab(repo)) {
        if (text.length > LIMITS.size) { skipped++; continue; }
        const html = clean(await render(text), repo, p);
        if (!old || old.html !== html) changed++;
        d = { path: p, title: titleOf(html, p), html, hash: h };
      } else {
        const r = await api(`/repos/${real}/contents/${p.split('/').map(encodeURIComponent).join('/')}`, onLimit);
        if (r.status === 404) continue;
        if (r.tooBig || (r.ok && r.buf.length > LIMITS.size)) { skipped++; continue; }
        if (!r.ok) throw new Error();
        const html = clean(r.buf.toString('utf8'), repo, p);
        if (!old || old.html !== html) changed++;
        d = { path: p, title: titleOf(html, p), html, hash: h };
      }
    } catch (err) {
      if (err.stopped) throw err;
      if (err instanceof Limit) limited = true;
      failed++;
      if (!old) continue;
      d = { ...old }; // could not be fetched now: keep the copy we have
    }
    d.slug = slugOf(p, used);
    total += d.html.length;
    docs.push(d);
    queue.push(...docLinks(d.html, repo));
  }
  return { docs, skipped, failed, changed, limited };
}

const LICENSES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING', 'LICENCE', 'License.txt', 'license', 'license.txt', 'license.md', 'LICENSE.rst', 'COPYING.txt'];
// Brings one project up to date. Nothing is saved until every needed part has arrived, so a failure leaves the old copy as it was.
async function update(repo, { onLimit } = {}) {
  const old = get(repo) || {};
  try {
    let real = repo, where = old.path, html = old.html, md = old.html && old.md ? await raw(repo, old.path) : '', changed = false;
    if (isLab(repo) && (!md || md.slice(0, 500000) !== old.md)) {
      const r = await net.get(`https://gitlab.com/api/v4/projects/${encodeURIComponent(label(repo))}`, { headers: { 'User-Agent': 'readme-importer' } });
      const info = r.ok ? JSON.parse(r.buf.toString('utf8')) : {};
      if (r.status === 404 || (r.ok && !info.readme_url)) return { ok: false, gone: true, errors: [old.html ? 'The project or its README is no longer on GitLab. The copy on this site was kept.' : 'This project has no README.'] };
      if (!r.ok) return { ok: false, transient: true, errors: [`GitLab answered with error ${r.status}.`] };
      where = decode(decodeURIComponent(info.readme_url.replace(/^.*?\/-\/blob\/[^/]+\//, '')));
      md = await raw(repo, where);
      if (md.length > LIMITS.size) return { ok: false, errors: ['This README is too large.'] };
      html = clean(await render(md), repo, where);
      if (!html.replace(/<[^>]+>/g, '').trim() && old.html) return { ok: false, errors: ['The README came back empty, so the copy on this site was kept.'] };
      changed = html !== old.html;
    } else if (!md || md.slice(0, 500000) !== old.md) {
      const r = await api(`/repos/${repo}/readme`, onLimit);
      if (r.status === 404) return { ok: false, gone: true, errors: [old.html ? 'The project or its README is no longer on GitHub. The copy on this site was kept.' : 'This project has no README.'] };
      if (r.tooBig) return { ok: false, errors: ['This README is too large.'] };
      if (!r.ok) return { ok: false, transient: true, errors: [`GitHub answered with error ${r.status}.`] };
      const page = r.buf.toString('utf8');
      where = decode((page.match(/data-path="([^"]+)"/) || [])[1] || 'README.md');
      html = clean(page, repo, where);
      if (!html.replace(/<[^>]+>/g, '').trim() && old.html) return { ok: false, errors: ['The README came back empty, so the copy on this site was kept.'] };
      md = await raw(repo, where);
      if (!md) { // a renamed project: GitHub forwards its pages, but not its plain files
        const m = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)/.exec((await net.get(`https://github.com/${repo}`, { body: false, headers: { 'User-Agent': net.BROWSER } })).url);
        if (m && m[1].toLowerCase() !== repo.toLowerCase()) { real = m[1]; md = await raw(real, where); }
      }
      changed = html !== old.html;
    }
    let text = '', name = '';
    for (const f of new Set([old.licenseFile, ...LICENSES].filter(Boolean))) if ((text = await raw(real, f))) { name = f; break; }
    const d = await fetchDocs(repo, real, html, where, old.docs || [], onLimit);
    const permission = !!(get(repo) || {}).permission; // may have been changed in the backend meanwhile
    const license = licenseName(text);
    // This license asks that the author's “Required Notice” lines stay with every copy. Some keep them in a separate file.
    if (/^PolyForm/.test(license) && !permission) {
      const own = (text.match(/^\s*Required Notice:.*$/gim) || []).map(l => l.trim());
      const lines = ((await raw(real, 'NOTICE')) || '').match(/^\s*Required Notice:.*$/gim) || [];
      text = [...new Set(lines.map(l => l.trim()))].filter(l => !own.includes(l)).concat('', text).join('\n').trimStart();
    }
    const readme = put({ repo, path: where, fetched: new Date().toISOString().slice(0, 10), license, licenseFile: name, licenseText: permission ? '' : text.slice(0, 60000), permission, html, md: md.slice(0, 500000), docs: d.docs });
    return { ok: true, readme, changed, isNew: !old.html, docsChanged: d.changed, docsFailed: d.failed, docsSkipped: d.skipped, limited: d.limited, licenseLost: !!old.license && !license && !permission, movedTo: real === repo ? '' : real };
  } catch (err) {
    if (err.stopped) throw err;
    if (err instanceof Limit) return { ok: false, limit: true, errors: [err.message] };
    if (err.transient) return { ok: false, transient: true, errors: [`${host(repo)} could not be reached properly. The copy on this site was kept.`] };
    throw err;
  }
}
// With permission no license copy is needed, and license files often carry the author's real name.
async function permit(repo, yes) { let r = get(repo); if (!r) return { ok: false, errors: ['Fetch the README first.'] }; put(Object.assign({}, r, { permission: !!yes, licenseText: yes ? '' : r.licenseText })); return yes ? { ok: true, readme: get(repo) } : update(repo); }

module.exports = { fileOf: r => file(r), DROP, decode, repoOf, isLab, label, webUrl, blobUrl, blobRe, get, allowed, update, permit, clean, licenseName, anchor, docLinks, version: () => version };
