'use strict';
const fs = require('fs');
const path = require('path');
const defaults = require('./defaults');

const DATA = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA, 'site.json');
const BACKUPS = path.join(DATA, 'backups');
const KEEP = 200;

const FIELD_TYPES = ['choice', 'multi', 'bool', 'matrix', 'tags', 'text', 'number', 'date', 'url', 'entries'];
const HOME_TYPES = ['search', 'categories', 'collection', 'featured', 'newest', 'random', 'starred', 'text', 'teaser', 'invite', 'spotlight', 'popular', 'foryou', 'ideas', 'stream', 'tour'];
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const BAD_IDS = new Set(['constructor', 'prototype']);

const isHttp = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
const isLink = u => typeof u === 'string' && (/^\/(?![/\\])/.test(u) || isHttp(u));

function initial() {
  const c = JSON.parse(JSON.stringify(defaults));
  return { rev: 1, settings: c.settings, visitorDefaults: c.visitorDefaults, strings: {}, menu: c.menu, synonyms: c.synonyms,
    categories: c.categories, fields: c.fields, home: c.home, explore: c.explore, pages: c.pages, entries: JSON.parse(JSON.stringify(require('./seed'))) };
}

// Brings data saved by an older version up to date.
function migrate(d) {
  const home = migrateHome(d), source = migrateSource(d);
  const basics = migrateBasics(d);
  const tips = migrateTips(d);
  return home || source || basics || tips;
}
// Adds “Comes from” once. Turning it off afterwards (an empty choice) is left alone.
function migrateSource(d) {
  if (!d || !d.settings || typeof d.settings !== 'object' || d.settings.sourceField !== undefined || !Array.isArray(d.fields)) return false;
  const f = JSON.parse(JSON.stringify(defaults.fields.find(x => x.id === defaults.settings.sourceField)));
  if (!d.fields.some(x => x && x.id === f.id)) { const i = d.fields.findIndex(x => x && x.id === 'jewish'); d.fields.splice(i < 0 ? d.fields.length : i + 1, 0, f); }
  d.settings.sourceField = f.id;
  return true;
}
// “Geek basics” began as a section of the list and is now a category of its own.
function migrateBasics(d) {
  if (!d || !Array.isArray(d.entries) || !Array.isArray(d.categories)) return false;
  const old = d.entries.filter(e => e && e.lane === 'basics'), stale = isBool(d.visitorDefaults && d.visitorDefaults.showBasics);
  if (!old.length && !stale) return false;
  const c = JSON.parse(JSON.stringify(defaults.categories.find(x => x.id === 'geek-basics')));
  if (old.length && !d.categories.some(x => x && x.id === c.id)) { const i = d.categories.findIndex(x => x && x.id === 'computer'); d.categories.splice(i < 0 ? d.categories.length : i + 1, 0, c); }
  for (const e of old) { e.lane = 'main'; e.cats = [c.id]; }
  if (stale) delete d.visitorDefaults.showBasics;
  return true;
}
// Gives the original details and menu links their explanations. One that was emptied on purpose stays empty.
function migrateTips(d) {
  let any = false;
  const give = (x, from) => { if (x && from && from.tip && x.tip === undefined) { x.tip = from.tip; any = true; } };
  for (const f of d && Array.isArray(d.fields) ? d.fields : []) {
    const was = defaults.fields.find(x => x.id === (f && f.id)); if (!was) continue;
    give(f, was);
    for (const o of Array.isArray(f.options) ? f.options : []) give(o, (was.options || []).find(x => x.id === (o && o.id)));
  }
  for (const m of d && Array.isArray(d.menu) ? d.menu : []) give(m, defaults.menu.find(x => x.url === (m && m.url)));
  return any;
}
const isBool = x => typeof x === 'boolean';
// The old homepage sections move to the Explore page.
function migrateHome(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d.explore) || !Array.isArray(d.home)) return false;
  const c = JSON.parse(JSON.stringify(defaults));
  const stock = new Set(['categories', 'hidden-problems', 'starred', 'newest', 'random']);
  const hero = d.home.find(h => h && h.type === 'search');
  d.explore = c.explore.map(x => (x.type === 'collection' && d.home.find(h => h && h.id === x.id)) || x).concat(d.home.filter(h => h && h.type !== 'search' && !stock.has(h.id)));
  d.home = c.home;
  if (hero && hero.title !== 'Check here before you build it.') d.home[0] = hero;
  if (Array.isArray(d.menu) && !d.menu.some(m => m && m.url === '/explore/')) { d.menu.unshift(c.menu[0]); for (const m of d.menu) if (m.url === '/p/about/') m.bottom = true; }
  return true;
}

// Returns a list of problems in plain words. An empty list means the document can be saved.
function validate(d) {
  const errs = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['The file is not a site backup.'];
  for (const k of ['settings', 'visitorDefaults', 'strings']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) errs.push(`“${k}” is missing.`);
  for (const k of ['menu', 'categories', 'fields', 'home', 'explore', 'pages', 'entries']) {
    if (!Array.isArray(d[k])) errs.push(`“${k}” is missing.`);
    else if (d[k].some(x => !x || typeof x !== 'object')) errs.push(`“${k}” contains an empty item.`);
  }
  if (errs.length) return errs;

  const ids = (list, what) => {
    const seen = new Set();
    for (const x of list) {
      const label = x.name || x.label || x.title || x.id || 'unnamed';
      if (typeof x.id !== 'string' || !ID.test(x.id) || BAD_IDS.has(x.id)) errs.push(`${what} “${label}”: the web address name can only use a-z, 0-9 and dashes.`);
      else if (seen.has(x.id)) errs.push(`${what} “${label}”: another one already uses “${x.id}”.`);
      seen.add(x.id);
    }
  };
  ids(d.categories, 'Category'); ids(d.fields, 'Field'); ids(d.home, 'Homepage section'); ids(d.explore, 'Explore section'); ids(d.pages, 'Page'); ids(d.entries, 'Entry');

  for (const c of d.categories) if (!String(c.name || '').trim()) errs.push('A category has no name.');
  for (const p of d.pages) if (!String(p.title || '').trim()) errs.push('A page has no title.');
  for (const f of d.fields) {
    if (!String(f.label || '').trim()) errs.push(`Field “${f.id}” has no name.`);
    if (!FIELD_TYPES.includes(f.type)) errs.push(`Field “${f.label}” has an unknown type.`);
    if (['choice', 'multi', 'matrix'].includes(f.type)) {
      if (!Array.isArray(f.options)) errs.push(`Field “${f.label}” needs a list of options.`);
      else ids(f.options, `Option in “${f.label}”`);
    }
  }
  for (const h of d.home.concat(d.explore)) if (!HOME_TYPES.includes(h.type)) errs.push(`Section “${h.title}” has an unknown type.`);
  for (const m of d.menu) if (!String(m.label || '').trim() || !isLink(m.url)) errs.push(`Menu item “${m.label || 'unnamed'}” needs a name and a link starting with / or https://.`);

  const urlFields = d.fields.filter(f => f.type === 'url');
  for (const e of d.entries) {
    const n = e.name || e.id;
    if (!String(e.name || '').trim()) errs.push(`Entry “${e.id}” has no name.`);
    if (!Array.isArray(e.cats)) errs.push(`Entry “${n}” has no category list.`);
    if (!e.values || typeof e.values !== 'object') errs.push(`Entry “${n}” has no details list.`);
    else for (const f of urlFields) if (e.values[f.id] && !isHttp(e.values[f.id])) errs.push(`Entry “${n}”: “${f.label}” must start with https:// or http://.`);
    if (e.status === 'published' && !isHttp(e.url)) errs.push(`Entry “${n}” needs a link starting with https:// or http:// before it can be published.`);
    if (e.url && !isHttp(e.url) && e.status !== 'published') errs.push(`Entry “${n}”: the link must start with https:// or http://.`);
  }
  if (d.settings.reportEmail && !/^[^\s@?&]+@[^\s@?&]+$/.test(d.settings.reportEmail)) errs.push('The report email address does not look right.');
  if (d.settings.helpColor && !/^#[0-9a-f]{6}$/i.test(d.settings.helpColor)) errs.push('Colors must look like #0b6472.');
  if (d.settings.homeColors && (String(d.settings.homeColors).match(/#[0-9a-f]{6}\b/gi) || []).length < 2) errs.push('The home page needs at least two colors, like #0b6472, #17547c.');
  for (const k of ['accentLight', 'accentDark']) if (!/^#[0-9a-f]{6}$/i.test(d.settings[k] || '')) errs.push('Colors must look like #0b6472.');
  if (!String(d.settings.name || '').trim()) errs.push('The site needs a name.');
  return errs;
}

function write(doc) {
  fs.mkdirSync(DATA, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 1));
  fs.renameSync(tmp, FILE);
}

let cache = null;
function load() {
  if (cache) return cache;
  if (!fs.existsSync(FILE)) write(initial());
  cache = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const before = JSON.parse(JSON.stringify(cache));
  if (migrate(cache)) { backup(before); cache.rev++; write(cache); }
  return cache;
}

function backup(doc) {
  fs.mkdirSync(BACKUPS, { recursive: true });
  fs.writeFileSync(path.join(BACKUPS, `${new Date().toISOString().replace(/[:.]/g, '-')}_r${doc.rev}.json`), JSON.stringify(doc));
  const all = fs.readdirSync(BACKUPS).filter(f => f.endsWith('.json')).sort();
  for (const f of all.slice(0, Math.max(0, all.length - KEEP))) fs.unlinkSync(path.join(BACKUPS, f));
}

const whole = u => { const t = String(u).trim(); return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(t) ? 'https://' + t : t; };
function save(doc) {
  if (doc && Array.isArray(doc.entries) && Array.isArray(doc.fields)) for (const f of doc.fields) if (f && f.type === 'url') for (const e of doc.entries) if (e && e.values && e.values[f.id]) e.values[f.id] = whole(e.values[f.id]);
  migrate(doc);
  const errors = validate(doc);
  if (errors.length) return { ok: false, errors };
  const cur = load();
  if (doc.rev !== cur.rev) return { ok: false, conflict: true, errors: ['The site was changed in another tab. Reload this page before saving.'] };
  backup(cur);
  const next = Object.assign({}, doc, { rev: cur.rev + 1 });
  write(next);
  cache = next;
  return { ok: true, rev: next.rev };
}

function history() {
  if (!fs.existsSync(BACKUPS)) return [];
  return fs.readdirSync(BACKUPS).filter(f => f.endsWith('.json')).sort().reverse().map(file => {
    const m = file.match(/^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z_r(\d+)/);
    return { file, when: m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z` : '', rev: m ? +m[6] : 0 };
  });
}

function restore(file) {
  if (!history().some(h => h.file === file)) return { ok: false, errors: ['That version no longer exists.'] };
  const old = JSON.parse(fs.readFileSync(path.join(BACKUPS, file), 'utf8'));
  return save(Object.assign(old, { rev: load().rev }));
}

module.exports = { load, save, validate, history, restore, initial, isHttp, isLink };
