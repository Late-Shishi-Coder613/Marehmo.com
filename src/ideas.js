'use strict';
// The public ideas board. Visitors' suggestions reach it only after someone approves them in the backend.
const fs = require('fs');
const path = require('path');
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'ideas.json');
const STATUS = ['open', 'planned', 'done', 'declined'];
const START = [
  ['hebrew', 'A full עברית version of the site', 'Every page and menu in עברית, right to left.'],
  ['offline', 'A version that works offline and updates itself', 'Install it once, use it with no internet, and it catches up when you are connected.'],
  ['keypad', 'A version for keypad phones', 'The whole site works with just the arrow keys and OK, in a keypad phone’s browser.'],
  ['starter-packs', 'Starter packs for a fresh computer', 'One list per need, like learning, programming or the basics, to install in one go.'],
  ['rss', 'An RSS feed of new and updated entries', 'Follow what’s new without an account or an email list.'],
  ['portable', 'A “works without installing” filter', 'Find portable programs you can run from a USB stick.'],
  ['old-windows', 'A filter for old Windows', 'Show what still runs on Windows 7 or older.'],
  ['compare', 'Compare two programs side by side', 'Pick two and see their details next to each other.'],
  ['guides', 'Step-by-step guides', 'For example, setting up a kosher phone from scratch, start to finish.'],
  ['yiddish', 'A Yiddish version of the site', 'Every page and menu in Yiddish.'],
  ['print', 'Print a list to take offline', 'A clean printout of a category, for a computer with no internet.'],
  ['usb', 'The whole site on a USB stick', 'One download that carries the site to a computer with no internet.']
].map(([id, title, text]) => ({ id, type: 'feature', title, text, status: 'open', reply: '', entry: '', from: 'site', created: '2026-12-17' }));
const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
let mem = null, version = 0;
function list() {
  if (!mem) { try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; mem = START; } }
  return mem;
}
function write(l) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(l, null, 1)); fs.renameSync(FILE + '.tmp', FILE); mem = l; version++; }
function save(b) {
  const title = s(b.title, 150);
  if (!title) return { ok: false, errors: ['An idea needs a title.'] };
  const l = list().slice(), i = l.findIndex(x => x.id === b.id);
  const old = i < 0 ? { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: new Date().toISOString().slice(0, 10), from: b.from === 'visitor' ? 'visitor' : 'site' } : l[i];
  const next = { ...old, type: b.type === 'entry' ? 'entry' : 'feature', title, text: s(b.text, 2000), status: STATUS.includes(b.status) ? b.status : 'open', reply: s(b.reply, 1000), entry: s(b.entry, 80) };
  if (i < 0) l.push(next); else l[i] = next;
  write(l);
  return { ok: true, id: next.id };
}
function remove(id) { write(list().filter(x => x.id !== id)); return { ok: true }; }
module.exports = { list, save, remove, version: () => version, STATUS };
