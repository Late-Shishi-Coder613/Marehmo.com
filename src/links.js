'use strict';
// Remembers whether each outside link still works, in data/links.json. Entries themselves are never changed or hidden.
const fs = require('fs');
const path = require('path');
const net = require('./net');
const { decode } = require('./readme');
const FILE = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'links.json');
let mem = null, version = 0;
const all = () => { if (!mem) { try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { mem = {}; } } return mem; };
const get = url => (Object.hasOwn(all(), url) ? all()[url] : null);
function save() { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(mem, null, 1)); fs.renameSync(FILE + '.tmp', FILE); version++; }
const today = () => new Date().toISOString().slice(0, 10);
const bare = h => h.replace(/^www\./, '');

// What the checker can decide alone: ok (works) and broken (gone). Everything else is for a person to open:
// moved (ends on another site), blocked (turns robots away), down (no proper answer), unsure (opens, but looks wrong).
const GONE = /\b(page|file|site|content|post|topic|article|document|item|url|address)\b[^.!?]{0,40}\b(not (be )?found|(does ?n.?t|does not|no longer) exists?|no longer available|(has been|was) (removed|deleted))|^\W*(error\W*)?404\b|\b404\b.{0,20}(not found|error|page)|^\W*not found\W*$|(דף|עמוד|אתר|קובץ).{0,30}(לא נמצא|לא קיי?ם|אינו קיי?ם|הוסר)|שגיאה 404/i;
const SOLD = /\b(domain|website)\b.{0,40}\b(for sale|parked|has expired)\b|buy this domain/i;
const SELLERS = /(^|\.)(hugedomains|sedo|afternic|dan|parkingcrew|sedoparking|bodis)\.com$/i;
const ROBOT = /just a moment|are you (a )?human|verify (that )?you are|attention required|access denied|captcha|robot check|(site|page|access) (is |has been )?blocked/i;
const plain = h => h.replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos);/gi, m => decode(m)).replace(/\s+/g, ' ').trim();
const part = (h, tag) => plain((h.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i')) || [])[1] || '').slice(0, 200);
const words = t => new Set(String(t).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
const deep = u => u.pathname.replace(/\/(index|default)\.\w+$/i, '/').replace(/\/+$/, '') !== '';
const ask = url => net.get(url, { max: 5e5, partial: true, headers: { 'User-Agent': net.BROWSER, Accept: 'text/html,*/*;q=0.8', 'Accept-Language': 'en,he;q=0.8' } });

async function look(url) {
  let r;
  try { r = await ask(url); }
  catch (err) {
    if (err.code === 'ENOTFOUND') return { state: 'broken', note: 'The address no longer exists.', transient: true };
    if (/CERT|SELF_SIGNED|ALTNAME|UNABLE_TO_VERIFY/.test(err.code)) return { state: 'down', note: 'Its security certificate has a problem, so browsers may show a warning.', transient: true };
    return { state: 'down', note: err.message, transient: true };
  }
  if (r.status === 404 || r.status === 410) return { state: 'broken', note: `The page is gone (error ${r.status}).` };
  if (!r.ok) return { state: 'blocked', note: `The site answers, but turns away automatic checks (error ${r.status}).` };
  const from = new URL(url), to = new URL(r.url);
  if (SELLERS.test(to.hostname) && !SELLERS.test(from.hostname)) return { state: 'broken', note: 'The address is now for sale.', to: r.url };
  const isPage = /html/i.test(r.headers.get('content-type') || ''), html = isPage ? net.textOf(r) : '';
  const seen = part(html, 'title'), text = plain(html), heads = [seen, part(html, 'h1'), text.length < 500 ? text : ''];
  const out = (state, note, more) => ({ state, note, seen, ...more });
  // A polite "not found" page is still a dead link, even when the server reports that all is well.
  if (heads.some(t => GONE.test(t))) return out('broken', 'The site answers, but the page itself says it was not found.');
  if (heads.some(t => SOLD.test(t))) return out('broken', 'The page says the address is for sale or expired.');
  if (heads.some(t => ROBOT.test(t))) return out('blocked', 'The site showed a “are you human” or blocked page instead of the real one.');
  if (bare(to.hostname) !== bare(from.hostname)) return out('moved', 'It now leads to another site.', { to: r.url });
  if (deep(from) && !deep(to)) return out('unsure', 'It sends you to the site’s front page, so the page it was meant for may be gone.', { to: r.url });
  const before = (get(url) || {}).title;
  if (before && seen && words(before).size && ![...words(before)].some(w => words(seen).has(w))) return out('unsure', `The page has a completely different title now. Before: “${before}”. Now: “${seen}”.`);
  // Some sites answer "all is well" to any address. Ask for a made-up one and see whether it gets the same page.
  if (isPage && deep(to) && !/(^|\.)github\.com$/.test(to.hostname)) {
    const fake = new URL(to); fake.search = ''; fake.hash = ''; fake.pathname = fake.pathname.replace(/[^/]+\/?$/, 'no-such-page-' + Math.random().toString(36).slice(2, 8));
    const f = await ask(fake.href).catch(() => null);
    if (f && f.ok && new URL(f.url).hostname === to.hostname && new URL(f.url).pathname !== to.pathname) { // (forwarded back to the real page is fine)
      const h = net.textOf(f), t = plain(h);
      if (part(h, 'title') === seen && Math.abs(t.length - text.length) <= Math.max(20, text.length * 0.02)) return out('unsure', 'The site shows this same page for any address, even a made-up one, so a robot cannot tell whether it is the right page.');
    }
  }
  return out('ok', '');
}
function record(url, r) {
  const old = get(url) || {}, bad = r.state === 'broken' || r.state === 'down';
  all()[url] = { state: r.state, note: r.note, to: r.to, seen: r.seen, title: r.state === 'ok' && r.seen ? r.seen : old.title, checked: today(), worked: r.state === 'ok' ? today() : old.worked, since: bad ? old.since || today() : undefined, human: old.human };
  save();
  return all()[url];
}
// A person's answer. It counts until the checker sees something different, or half a year has passed.
function answer(url, works, note) {
  const l = all()[url] || (all()[url] = { state: 'new', note: '' });
  l.human = { works: !!works, note: String(note || '').trim().slice(0, 500), date: today(), state: l.state, to: l.to, seen: l.state === 'unsure' ? l.seen : undefined };
  if (works) { l.worked = today(); if (l.seen) l.title = l.seen; }
  save();
  return l;
}
function unanswer(url) { const l = get(url); if (l) { delete l.human; save(); } }
// The final word on a link: works, dead, check (a person should look) or new (not checked yet).
function verdict(l) {
  if (!l) return 'new';
  const h = l.human, fresh = h && Date.now() - new Date(h.date) < 182 * 864e5;
  if (h && fresh && h.state === l.state && h.to === l.to && (l.state !== 'unsure' || h.seen === l.seen)) return h.works ? 'works' : 'dead';
  if (l.state === 'ok') return h && !h.works ? 'check' : 'works';
  return { broken: 'dead', new: 'new' }[l.state] || 'check';
}
// Forget links no longer used anywhere.
function keep(urls) { const s = new Set(urls); for (const u of Object.keys(all())) if (!s.has(u)) delete mem[u]; save(); }
// The last day the link is known to have worked: by hand or by a check.
const worked = e => [e.checked || '', (get(e.url) || {}).worked || ''].sort().pop();
module.exports = { all, get, look, record, answer, unanswer, verdict, keep, worked, version: () => version };
