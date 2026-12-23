'use strict';
// For websites with no README: their own About page, fetched, cleaned and kept in data/about/<entry id>.json.
// Like READMEs it is shown only with an open license (Creative Commons and similar) or the owner's permission.
const fs = require('fs');
const path = require('path');
const net = require('./net');
const readme = require('./readme');
const DIR = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'about');
const DROP = new Set([...readme.DROP, 'nav', 'header', 'footer', 'aside', 'form', 'button', 'head', 'dialog', 'menu']);
// Popups, cookie and consent notices, language pickers and anything hidden are left out.
const JUNK = /modal|popup|pop-up|overlay|cookie|consent|gdpr|banner|skip|sr-only|visually-hidden|screen-reader|lang(uage)?[-_]?(select|switch|picker|menu)|dropdown|breadcrumb|share|social|newsletter|subscribe|sidebar|toolbar|navbar|menu|search|download-?(notice|start)|youtube|video/i;
const junk = a => 'hidden' in a || a['aria-hidden'] === 'true' || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style || '') || JUNK.test(`${a.class || ''} ${a.id || ''} ${a.role || ''}`);
const ABOUT = /\babout\b|about[-_ ]?us|who[-_ ]we[-_ ]are|אודות|מי אנחנו/i;

const file = id => path.join(DIR, id.replace(/[^a-z0-9-]/gi, '_') + '.json');
let mem = new Map(), version = 0;
function get(id) {
  if (!id) return null;
  if (!mem.has(id)) { let v = null; try { v = JSON.parse(fs.readFileSync(file(id), 'utf8')); } catch { /* none yet */ } mem.set(id, v); }
  return mem.get(id);
}
function put(id, r) {
  fs.mkdirSync(DIR, { recursive: true });
  const f = file(id); fs.writeFileSync(f + '.tmp', JSON.stringify(r, null, 1)); fs.renameSync(f + '.tmp', f);
  mem = new Map(); version++;
  return r;
}
const allowed = r => !!(r && r.html && (r.license || r.permission));

async function download(url) {
  const res = await net.get(url, { max: 3e6, headers: { 'User-Agent': net.BROWSER, Accept: 'text/html,*/*;q=0.8', 'Accept-Language': 'en,he;q=0.8' } });
  if (res.tooBig) throw new Error('That page is too large.');
  if (!res.ok) throw new Error(`The site answered with error ${res.status}.`);
  if (!/html/i.test(res.headers.get('content-type') || '')) throw new Error('That address is not a web page.');
  return { html: net.textOf(res), url: res.url || url };
}

// Finds the About page from the site's home page. Returns '' when there is none.
function findAbout(html, base) {
  let best = '', score = 0;
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = (m[1].match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!href || /^(#|mailto:|javascript:)/i.test(href)) continue;
    let u; try { u = new URL(readme.decode(href), base); } catch { continue; }
    if (u.hostname.replace(/^www\./, '') !== new URL(base).hostname.replace(/^www\./, '')) continue;
    const text = m[2].replace(/<[^>]+>/g, ' ').trim();
    const s = (ABOUT.test(text) ? 2 : 0) + (ABOUT.test(u.pathname) ? 2 : 0) - (u.search ? 1 : 0);
    if (s > score) { score = s; best = u.href.replace(/#.*$/, ''); }
  }
  return best;
}

// Names an open content license stated on the page, or ''. "No changes" licenses are not counted.
function licenseOf(html) {
  for (const m of html.matchAll(/creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)/gi)) {
    if (m[1].toLowerCase() === 'publicdomain') return 'CC0 / public domain';
    const kind = m[2].toLowerCase();
    if (!kind.includes('nd')) return 'CC ' + kind.toUpperCase();
  }
  if (/GNU Free Documentation License/i.test(html)) return 'GNU FDL';
  return '';
}

function main(html) {
  const pick = re => (html.match(re) || [])[1];
  return pick(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || pick(/<article\b[^>]*>([\s\S]*)<\/article>/i) || pick(/<body\b[^>]*>([\s\S]*)<\/body>/i) || html;
}

// careful: used by the big update. A page that suddenly shrank is probably an error or "are you human" page, so the old copy stays.
async function update(id, siteUrl, aboutUrl, careful) {
  const old = get(id) || {};
  try {
    let url = aboutUrl || old.url || '';
    if (!url) {
      const home = await download(siteUrl);
      url = findAbout(home.html, home.url);
      if (!url) return { ok: false, errors: ['No About page was found on the site. Paste its address if it has one.'] };
    }
    const page = await download(url);
    const html = readme.clean(main(page.html), '', '', { base: page.url, drop: DROP, junk });
    // Cutting cleaned HTML could stop in the middle of a tag and break the entry page, so a page this long is not kept at all.
    if (html.length > 400000) return { ok: false, errors: ['That About page is too long to copy. Link to it instead.'] };
    const size = h => String(h || '').replace(/<[^>]+>/g, '').trim().length;
    if (careful && old.html && size(html) < size(old.html) / 3) return { ok: false, errors: ['The About page suddenly became much shorter, which is often an error page. The copy on this site was kept.'] };
    if (html.replace(/<[^>]+>/g, '').trim().length < 80) return { ok: false, errors: ['That page has almost no text, so it was not kept.'] };
    const title = ((page.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 150);
    const license = licenseOf(page.html), permission = !!(get(id) || {}).permission;
    return { ok: true, changed: html !== old.html, licenseLost: !!old.license && !license && !permission, about: put(id, { url: page.url, title: readme.decode(title), fetched: new Date().toISOString().slice(0, 10), license, permission, html }) };
  } catch (err) {
    return { ok: false, transient: !!err.transient, errors: [err.message] };
  }
}
function permit(id, yes) { const r = get(id); if (!r) return { ok: false, errors: ['Fetch the About page first.'] }; return { ok: true, about: put(id, Object.assign({}, r, { permission: !!yes })) }; }
function forget(id) { try { fs.unlinkSync(file(id)); } catch { /* already gone */ } mem = new Map(); version++; return { ok: true }; }

module.exports = { get, allowed, update, permit, forget, findAbout, licenseOf, version: () => version };
