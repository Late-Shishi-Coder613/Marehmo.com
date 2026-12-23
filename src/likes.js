'use strict';
// Likes, votes and filter answers. Only totals are kept: no names, no codes and no addresses, so there is nothing here about anybody.
const fs = require('fs');
const path = require('path');
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'likes.json');
const PER_MINUTE = 200, MAX = 50000;
let mem = null, recent = 0, since = 0;
const write = () => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(mem)); fs.renameSync(FILE + '.tmp', FILE); };
function load() {
  if (mem) return mem;
  try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; mem = {}; }
  // Older versions kept a scrambled code for every like. Turn those into a total and drop the codes.
  const old = Object.keys(mem).filter(k => Array.isArray(mem[k]));
  if (old.length) { for (const k of old) { if (mem[k].length) mem[k] = mem[k].length; else delete mem[k]; } write(); }
  return mem;
}
// One limit for everybody together, so there is no need to know who is who.
function busy() {
  if (Date.now() - since > 6e4) { recent = 0; since = Date.now(); }
  return ++recent > PER_MINUTE;
}
const BUSY = { ok: false, errors: ['The site is busy. Please try again in a minute.'] };
function add(target, d) {
  const m = load(), n = Math.max(0, Math.min(MAX, (Object.hasOwn(m, target) ? m[target] : 0) + d));
  if (n) m[target] = n; else delete m[target];
}
function vote(target, on) {
  if (busy()) return BUSY;
  add(target, on ? 1 : -1); write();
  return { ok: true, n: counts()[target] || 0 };
}
// “Does it work with your filter?” was and say are y, n or none, so changing an answer moves it.
function answer(entry, filter, say, was) {
  if (busy()) return BUSY;
  const t = `w:${entry}:${filter}:`;
  if (was !== say) { if (was) add(t + was, -1); if (say) add(t + say, 1); write(); }
  const c = counts(); return { ok: true, y: c[t + 'y'] || 0, n: c[t + 'n'] || 0 };
}
// A copy of the site arrives with the real site's totals for the filters.
let base = null;
const brought = () => { if (!base) { try { base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'answers.json'), 'utf8')); } catch { base = {}; } } return base; };
const counts = () => { const o = Object.assign({}, brought()); for (const [k, n] of Object.entries(load())) o[k] = (o[k] || 0) + n; return o; };
const answers = () => Object.fromEntries(Object.entries(counts()).filter(([k]) => k.startsWith('w:')));
module.exports = { vote, answer, answers, counts };
