'use strict';
// Only for a copy of the backend on another computer (started by start.js): gets updates and sends changes back.
// Layout: app (the program), starter (the real site's content at that version), data (this copy's own content, never replaced).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const unzip = require('./unzip');
const HOME = process.env.JFM_COPY || '';
const DATA = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const at = (...p) => path.join(HOME, ...p);
const read = (f, or = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return or; } };
const write = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(f + '.tmp', f); };
const mine = p => path.join(DATA, p);
const same = (a, b) => { const s = d => JSON.stringify({ ...d, rev: 0 }); return !!a && !!b && s(a) === s(b); };
const bad = m => Object.assign(new Error(m), { plain: true });
const version = () => read(at('app', 'version.json'), { version: '0' });
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const state = { busy: false, message: '', error: false, code: '' };
const say = (message, more) => Object.assign(state, { message, error: false }, more);

// Joins the real site's new version with the changes made here. "base" is what both started from.
// Whatever was not touched here follows the real site. Whatever was changed, added or deleted here stays that way.
const J = JSON.stringify;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
// Menu links have no id, so they are told apart by where they go and whether they sit at the bottom.
const idOf = x => typeof x.id === 'string' ? x.id : typeof x.url === 'string' ? x.url + (x.bottom ? ' bottom' : '') : null;
const byId = x => Array.isArray(x) && x.every(i => isObj(i) && idOf(i) !== null);
function join(base, own, fresh) {
  if (J(own) === J(base)) return fresh;
  if (J(fresh) === J(base) || J(fresh) === J(own)) return own;
  if (isObj(own) && isObj(fresh)) {
    const b = isObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(own), ...Object.keys(fresh)])) { const v = join(b[k], own[k], fresh[k]); if (v !== undefined) out[k] = v; }
    return out;
  }
  if (byId(own) && byId(fresh) && (byId(base) || base === undefined)) {
    const map = l => new Map((l || []).map(x => [idOf(x), x])), b = map(base), o = map(own), f = map(fresh);
    const out = own.map(x => join(b.get(idOf(x)), x, f.get(idOf(x)))).filter(Boolean);
    fresh.forEach((x, i) => {
      if (o.has(idOf(x)) || b.has(idOf(x))) return; // already here, or deleted here on purpose
      const before = i ? out.findIndex(y => idOf(y) === idOf(fresh[i - 1])) : -1;
      out.splice(before < 0 ? out.length : before + 1, 0, x);
    });
    return out;
  }
  return own;
}

// Runs when the program starts. After an update it brings in the new content without touching anything changed here.
function arrive() {
  const store = require('./store'), fresh = read(at('starter', 'site.json'));
  const failed = read(mine('update-failed.json'));
  if (failed) { say(failed.message, { error: true }); fs.rmSync(mine('update-failed.json'), { force: true }); }
  if (!fresh || (read(mine('arrived.json')) || {}).version === version().version) return;
  const base = read(mine('base.json')), now = store.load();
  let added = 0, kept = !base;
  if (same(now, fresh)) write(mine('base.json'), fresh);
  else if (same(now, base)) useFresh();
  else if (base) {
    // Older versions could lose menu links on the way. Put them back once; after that, what is deleted here stays deleted.
    const fixed = mine('menu-fixed.json'), from = read(fixed) ? base : { ...base, menu: [] };
    const had = new Set(now.entries.map(e => e.id)), next = { ...join({ ...from, rev: 0 }, { ...now, rev: 0 }, { ...fresh, rev: 0 }), rev: now.rev };
    const r = store.save(next);
    if (r.ok) { write(mine('base.json'), fresh); write(fixed, true); added = next.entries.filter(e => !had.has(e.id)).length; } else kept = true;
  }
  for (const dir of ['readmes', 'about']) for (const f of fs.existsSync(at('starter', dir)) ? fs.readdirSync(at('starter', dir)) : []) {
    const n = read(at('starter', dir, f)), o = read(mine(path.join(dir, f)));
    if (n) write(mine(path.join(dir, f)), o && o.permission ? { ...n, permission: true, ...('licenseText' in n ? { licenseText: '' } : {}) } : n);
  }
  const links = read(at('starter', 'links.json')), old = read(mine('links.json'), {});
  if (links) { for (const [u, l] of Object.entries(old)) if (l.human) links[u] = { ...(links[u] || l), human: l.human }; write(mine('links.json'), { ...old, ...links }); }
  const was = read(mine('arrived.json'));
  write(mine('arrived.json'), { version: version().version });
  if (was && !failed) say(`Updated to version ${version().version}.` + (!changed() ? '' : kept ? ' You changed entries or settings here, so yours were kept and the new ones were not added.' : ` Your own changes were kept.${added ? ` ${added} new ${added === 1 ? 'entry was' : 'entries were'} added next to them.` : ''}`));
}
const changed = () => !same(require('./store').load(), read(mine('base.json')) || read(at('starter', 'site.json')));
// Replaces this copy's entries and settings with the real site's. The old ones go to History.
function useFresh() {
  const store = require('./store'), fresh = read(at('starter', 'site.json'));
  if (!fresh) return { ok: false, errors: ['The content from the real site is missing here.'] };
  const r = store.save({ ...fresh, rev: store.load().rev });
  if (r.ok) write(mine('base.json'), fresh);
  return r;
}

function check(buf) {
  let files;
  try { files = unzip(buf); } catch { throw bad('That is not an update file, or it was damaged on the way. Ask for it again.'); }
  const m = files.get('manifest.json'), sig = files.get('signature');
  if (!m || !sig) throw bad('That is not an update file.');
  const key = fs.readFileSync(at('update-key'), 'utf8').trim();
  const good = Buffer.from(crypto.createHmac('sha256', key).update(m).digest('hex')), got = Buffer.from(sig.toString().trim());
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) throw bad('This update was not made with your key, so it was not installed.');
  const manifest = JSON.parse(m), zip = files.get('backend.zip');
  if (!zip || !manifest.backend_sha256) throw bad('This update is only for the offline copy, not for the backend.');
  if (crypto.createHash('sha256').update(zip).digest('hex') !== manifest.backend_sha256) throw bad('The update was damaged on the way. Ask for it again.');
  if (!newer(manifest.version, version().version)) throw bad(`You already have this version (${version().version}) or a newer one.`);
  const parts = unzip(zip);
  for (const n of parts.keys()) if (!/^(app|starter)\//.test(n) || n.split('/').some(x => !x || x === '.' || x === '..' || /[:\\]/.test(x))) throw bad('The update contains something unexpected, so it was not installed.');
  if (!parts.has('app/src/server.js') || !parts.has('starter/site.json')) throw bad('The update is not complete. Ask for it again.');
  return { manifest, parts };
}
// Puts the new version next to the current one. start.js swaps them once this program has closed.
function stage(buf) {
  const { manifest, parts } = check(buf);
  for (const d of ['app.new', 'starter.new']) fs.rmSync(at(d), { recursive: true, force: true, maxRetries: 5 });
  for (const [n, data] of parts) { const f = at(n.replace(/^(app|starter)\//, '$1.new/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); }
  fs.writeFileSync(at('app.new', 'complete'), '');
  say(`Installing version ${manifest.version}. The backend restarts by itself…`, { busy: true });
}
const restart = code => setTimeout(() => process.exit(code), 1200);

function background(fn) {
  if (state.busy) return { ok: false, errors: ['Something is still running. Wait for it to finish.'] };
  say('Starting…', { busy: true, code: '' });
  Promise.resolve().then(fn).catch(err => { if (!err.plain) console.error(err); say(err.plain ? err.message : 'Something went wrong: ' + err.message, { busy: false, error: true, code: '' }); });
  return { ok: true };
}
// Everything changed here, with what it started from, so it can be merged into the real site.
function bundle() {
  const links = read(mine('links.json'), {});
  return Buffer.from(JSON.stringify({ kind: 'jfm-changes', made: new Date().toISOString(), version: version().version, site: require('./store').load(), base: read(mine('base.json')) || read(at('starter', 'site.json')),
    links: Object.fromEntries(Object.entries(links).filter(([, l]) => l.human)), ideas: read(mine('ideas.json')), reports: read(mine('reports.json')) }));
}
function act(d) {
  if (d.what === 'get') {
    const code = String(d.code || '').trim().toLowerCase();
    if (!/^[a-z0-9]{6}$/.test(code)) return { ok: false, errors: ['A JustBeamIt code has 6 letters and numbers.'] };
    return background(async () => { stage(await require('./beam').receive(code, m => say(m))); restart(75); });
  }
  if (d.what === 'file') return background(() => { say('Checking the file…'); stage(Buffer.from(String(d.data || ''), 'base64')); restart(75); });
  if (d.what === 'send') return background(async () => {
    await require('./beam').send('jfm-changes.json', bundle(), code => say('Pass on this code. Keep the backend running until it is collected (up to 10 minutes).', { code }));
    say('Your changes were collected. Thank you.', { busy: false, code: '' });
  });
  if (d.what === 'fresh') return state.busy ? { ok: false, errors: ['Wait for the update to finish.'] } : useFresh();
  if (d.what === 'back') {
    if (state.busy || !fs.existsSync(at('app.old'))) return { ok: false, errors: ['There is no earlier version to go back to.'] };
    say('Going back to the earlier version…', { busy: true }); restart(76);
    return { ok: true };
  }
  return { ok: false, errors: ['Not understood.'] };
}
const view = () => ({ ...state, version: version(), changed: changed(), canGoBack: fs.existsSync(at('app.old')) });
module.exports = { on: !!HOME, arrive, act, view, bundle, check, join };
