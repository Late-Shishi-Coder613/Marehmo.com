'use strict';
// Messages from visitors. Besides what they type, only the page, the button and the search they were on are kept.
const fs = require('fs');
const path = require('path');
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'reports.json');
const MAX = 2000, PER_MINUTE = 20;
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
const write = l => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(l, null, 1)); fs.renameSync(FILE + '.tmp', FILE); };
const DONE_DAYS = 30, ANY_DAYS = 180, days = t => (Date.now() - new Date(t).getTime()) / 864e5;
// Messages are deleted 30 days after they are marked as done, and after 180 days whatever happens.
function tidy() { const l = read(), keep = l.filter(r => !(days(r.when) > ANY_DAYS || (r.done && days(r.doneAt || r.when) > DONE_DAYS))); if (keep.length !== l.length) write(keep); return keep; }
const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
let recent = [];
// own: notes you bring in yourself (from an offline copy), which skip the per-minute limit meant for visitors.
function add(b, { own = false } = {}) {
  if (s(b.website, 10)) return { ok: true }; // hidden box that only bots fill in
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), when: new Date().toISOString(), kind: ['suggest', 'contact', 'way'].includes(b.kind) ? b.kind : 'report', page: s(b.page, 300), title: s(b.title, 200), button: s(b.button, 150), view: /^\?/.test(b.view || '') ? s(b.view, 400) : '', from: /^\/(?![\/\\])/.test(b.from || '') ? s(b.from, 700) : '', fromTitle: s(b.fromTitle, 200), reason: s(b.reason, 100), idea: s(b.idea, 150), link: s(b.link, 500), text: s(b.text, 3000), contact: s(b.contact, 200), done: false };
  if (!(r.kind === 'suggest' ? r.idea : r.text)) return { ok: false, errors: ['Please write something first.'] };
  recent = recent.filter(t => Date.now() - t < 6e4);
  const l = read();
  if ((!own && recent.length >= PER_MINUTE) || l.filter(x => !x.done).length >= MAX) return { ok: false, errors: ['Too many messages right now. Please try again in a few minutes.'] };
  if (!own) recent.push(Date.now());
  l.push(r); write(l);
  if (!own) { let site = ''; try { site = (require('./store').load().settings.siteUrl || '').replace(/\/+$/, ''); } catch (e) {} require('./mail').send(r, site); }
  return { ok: true };
}
function change(id, what) {
  const l = read(), i = l.findIndex(x => x.id === id);
  if (i < 0) return { ok: false, errors: ['That message no longer exists.'] };
  if (what === 'delete') l.splice(i, 1); else { l[i].done = what === 'done'; if (l[i].done) l[i].doneAt = new Date().toISOString(); else delete l[i].doneAt; }
  write(l); return { ok: true };
}
module.exports = { tidy, list: () => tidy().reverse(), add, change };
