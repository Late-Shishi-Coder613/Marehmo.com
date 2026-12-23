'use strict';
// "Update everything": checks every link, refreshes About pages, READMEs and their documents, then checks our own pages.
// It runs in the server, one step at a time, and saves its place after every step in data/update.json,
// so closing the browser or restarting the computer only pauses it.
const fs = require('fs');
const path = require('path');
const store = require('./store');
const net = require('./net');
const links = require('./links');
const readmes = require('./readme');
const abouts = require('./about');
const FILE = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'update.json');
const OFFLINE_WAIT = +process.env.OFFLINE_WAIT || 60000;

let state = null, running = null, stop = false, wake = null;
function load() { if (!state) { try { state = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { state = { status: 'never' }; } } return state; }
function save() { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(state)); fs.renameSync(FILE + '.tmp', FILE); }
const halt = () => Object.assign(new Error('Stopped'), { stopped: true });
async function pause(why, until) {
  if (stop) throw halt();
  state.waiting = { why, until }; save();
  await new Promise(r => { const t = setTimeout(r, Math.max(0, until - Date.now())); wake = () => { clearTimeout(t); r(); }; });
  wake = null; state.waiting = null; save();
  if (stop) throw halt();
}

// Every outside link on the site, with where it is used.
function linkUses(doc) {
  const uses = new Map();
  const add = (u, id, name, what) => { if (!/^https?:\/\//i.test(u || '')) return; try { new URL(u); } catch { return; } if (!uses.has(u)) uses.set(u, []); if (!uses.get(u).some(x => x.id === id && x.name === name)) uses.get(u).push({ id, name, what }); };
  const inText = (t, ...a) => { for (const m of String(t || '').matchAll(/\]\((https?:\/\/[^\s)]+)\)/g)) add(m[1], ...a); };
  const urls = doc.fields.filter(f => f.type === 'url');
  for (const e of doc.entries) {
    add(e.url, e.id, e.name, 'Official link');
    for (const f of urls) add(e.values[f.id], e.id, e.name, f.label);
    inText(e.body, e.id, e.name, 'Link in the write-up');
  }
  for (const p of doc.pages) inText(p.body, '', p.title, 'Link on this page');
  for (const m of doc.menu) add(m.url, '', m.label, 'Menu link');
  return uses;
}
function plan(doc) {
  const uses = linkUses(doc), repos = new Map(), tasks = [];
  links.keep([...uses.keys()]);
  for (const [url, u] of uses) tasks.push({ k: 'link', url, id: u[0].id, name: u.map(x => x.name).join(', '), what: u[0].what });
  for (const e of doc.entries) { const r = readmes.repoOf(e); if (r) { if (!repos.has(r.toLowerCase())) repos.set(r.toLowerCase(), { k: 'readme', repo: r, id: e.id, name: e.name }); } else if (abouts.get(e.id)) tasks.push({ k: 'about', id: e.id, name: e.name, site: e.url }); }
  return [...tasks, ...repos.values(), { k: 'pages', name: 'This site’s own pages' }];
}

// Each step answers { level, text } and may set again: true to be tried once more at the end.
// Levels: ok (nothing new), changed (updated), look (worth a look), bad (needs fixing).
const steps = {
  async link(t) {
    const r = await links.look(t.url);
    if (r.transient && !t.again) return { again: true, level: 'bad', text: r.note };
    links.record(t.url, r); // shown from the list of links, where a person can answer
    return { level: { works: 'ok', dead: 'bad' }[links.verdict(links.get(t.url))] || 'look', shaky: r.transient };
  },
  async about(t) {
    const r = await abouts.update(t.id, t.site, '', true);
    if (!r.ok) return { again: r.transient, level: 'look', text: `About page not updated: ${r.errors[0]}` };
    if (r.licenseLost) return { level: 'look', text: 'The site no longer states an open license, so its About page is now hidden.' };
    return r.changed ? { level: 'changed', text: 'About page updated.' } : { level: 'ok' };
  },
  async readme(t) {
    const r = await readmes.update(t.repo, { onLimit: until => pause('GitHub’s hourly limit was reached.', until) });
    if (!r.ok) return { again: r.transient, level: r.gone && readmes.get(t.repo) ? 'bad' : 'look', text: r.errors[0] };
    const n = r.docsChanged, news = [r.isNew ? 'README added.' : r.changed ? 'README updated.' : '', n ? `${n} document${n > 1 ? 's' : ''} updated.` : ''].filter(Boolean).join(' ');
    if (r.licenseLost) return { level: 'look', text: 'Its open license can no longer be found, so the README is now hidden.' };
    if (r.docsFailed) return { again: true, level: 'look', text: `${news} ${r.docsFailed} document${r.docsFailed > 1 ? 's' : ''} could not be fetched; any copies we had were kept.`.trim() };
    if (r.movedTo) return { level: 'look', text: `${news} The project moved to ${r.movedTo}. Update its link.`.trim() };
    return news ? { level: 'changed', text: news } : { level: 'ok' };
  },
  // Draws every page of the site and follows every link between them.
  async pages() {
    const routes = require('./render').routes(store.load()), bad = [], files = new Set(['/style.css', '/app.js', '/tips.js', '/sw.js', ...require('fs').readdirSync(require('path').join(__dirname, '..', 'public', 'img')).map(f => '/img/' + f)]), lost = new Map();
    let n = 0;
    for (const [p, make] of routes) {
      if (++n % 10 === 0) await net.wait(0);
      try {
        const o = make();
        if (o.type.startsWith('text/html')) for (const m of o.body.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) { const to = decodeURI(m[1].replace(/&amp;/g, '&')); if (!routes.has(to) && !files.has(to)) lost.set(to, (lost.get(to) || new Set()).add(p)); }
      } catch (err) { bad.push(`${p} does not open: ${err.message}`); }
    }
    for (const [to, from] of lost) bad.push(`${to} does not exist, but ${[...from][0]}${from.size > 1 ? ` and ${from.size - 1} more` : ''} link${from.size > 1 ? '' : 's'} to it.`);
    return bad.length ? { level: 'bad', text: bad.slice(0, 20).join(' ') } : { level: 'ok' };
  },
};

async function step(t) {
  // A step that took the whole server down twice is skipped rather than tried forever.
  if ((t.starts || 0) >= 3) return { level: 'bad', text: 'This step kept failing, so it was skipped.' };
  t.starts = (t.starts || 0) + 1; save();
  for (;;) {
    let r;
    try { r = await steps[t.k](t); }
    catch (err) { if (err.stopped) throw err; console.error(err); return { level: 'bad', text: `Something went wrong here: ${err.message}` }; }
    // Never blame a site for our own connection: if nothing answers, wait and do this step again.
    const failed = r.again || r.level === 'bad' || r.shaky;
    if (!failed || t.k === 'pages' || await net.online()) return r;
    while (!(await net.online())) await pause('There is no internet connection. It carries on by itself when it is back.', Date.now() + OFFLINE_WAIT);
  }
}
async function work() {
  try {
    while (state.i < state.tasks.length) {
      if (stop) throw halt();
      const t = state.tasks[state.i], r = await step(t);
      t.starts = 0;
      if (r.again && !t.again) state.tasks.splice(state.tasks.length - 1, 0, { ...t, again: true }); // once more, just before the last step
      else state.results.push({ k: t.k, id: t.id, name: t.name, url: r.url, to: r.to, level: r.level, text: r.text });
      state.i++;
      save();
    }
    state.status = 'done';
  } catch (err) {
    state.status = err.stopped ? 'stopped' : 'failed';
    if (!err.stopped) { console.error(err); state.error = err.message; }
  }
  state.finished = new Date().toISOString(); state.waiting = null;
  try { save(); } catch (err) { console.error(err); state.status = 'failed'; state.error = 'The results could not be saved: ' + err.message; }
}
function run() { stop = false; running = work().finally(() => { running = null; }); return running; }

function start() {
  if (running) return { ok: true, already: true };
  load();
  state = { status: 'running', started: new Date().toISOString(), i: 0, tasks: plan(store.load()), results: [], waiting: null };
  save(); run();
  return { ok: true };
}
function cancel() { if (running) { stop = true; if (wake) wake(); } return { ok: true }; }
// Called when the server starts: carries on with a run that was cut off.
function resume() { if (!running && load().status === 'running') { state.waiting = null; run(); } }
function view() {
  const s = load();
  if (!s.tasks) return { status: s.status };
  const t = s.tasks[s.i];
  return { status: s.status, stopping: !!running && stop, error: s.error, started: s.started, finished: s.finished, waiting: s.waiting, done: s.i, total: s.tasks.length, now: t && s.status === 'running' ? { k: t.k, name: t.name, again: t.again } : null,
    results: s.results.filter(r => r.k !== 'link') };
}
// Every outside link with where it is used, what the checker saw and what a person said.
function linkList() {
  return [...linkUses(store.load())].map(([url, uses]) => { const l = links.get(url) || {}; return { url, uses, verdict: links.verdict(links.get(url)), state: l.state, note: l.note, to: l.to, title: l.seen, checked: l.checked, since: l.since, human: l.human }; });
}
// Saves what a person found: works, dead, a new address (put in everywhere the old one was), or take the entry off the site.
async function answerLink({ url, what, note, to, sure }) {
  const bad = (...errors) => ({ ok: false, errors });
  const doc = JSON.parse(JSON.stringify(store.load())), use = linkUses(doc).get(url);
  if (!use) return bad('That link is no longer used on the site.');
  if (what === 'works' || what === 'dead') { links.answer(url, what === 'works', note); return { ok: true }; }
  if (what === 'undo') { links.unanswer(url); return { ok: true }; }
  if (what === 'hide') {
    for (const e of doc.entries) if (e.url === url) e.status = 'draft';
    const r = store.save(doc); if (r.ok) links.answer(url, false, note);
    return r;
  }
  if (what !== 'address') return bad('Not understood.');
  to = String(to || '').trim();
  try { if (!/^https?:$/.test(new URL(to).protocol)) throw 0; } catch { return bad('The new address must start with http:// or https://'); }
  if (to === url) return bad('That is the same address as before.');
  const seen = await links.look(to);
  if (!sure && seen.state !== 'ok') return { ok: false, unsure: true, errors: [seen.note] };
  const now = JSON.parse(JSON.stringify(store.load())), swap = t => String(t || '').split(`](${url})`).join(`](${to})`); // read again: the check took a moment
  for (const e of now.entries) {
    if (e.url === url) e.url = to;
    for (const f of now.fields) if (f.type === 'url' && e.values[f.id] === url) e.values[f.id] = to;
    e.body = swap(e.body);
  }
  for (const p of now.pages) p.body = swap(p.body);
  for (const m of now.menu) if (m.url === url) m.url = to;
  const r = store.save(now);
  if (r.ok) { links.record(to, seen); if (sure || String(note || '').trim()) links.answer(to, true, note); }
  return r;
}
module.exports = { start, cancel, resume, view, linkUses, linkList, answerLink, idle: () => running || Promise.resolve() };
