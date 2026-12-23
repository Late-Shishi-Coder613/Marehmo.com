'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jfm-upd-'));
process.env.RETRY_PAUSES = '1,1'; process.env.OFFLINE_WAIT = '5';
const store = require('../src/store'), readme = require('../src/readme'), about = require('../src/about'), links = require('../src/links'), updater = require('../src/updater');
const realFetch = global.fetch;
test.after(() => { global.fetch = realFetch; fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });

// A pretend internet: url -> answer. An answer is [status, body, headers], an Error, or a function giving one.
let web = {}, calls = [];
const UP = { 'https://github.com/robots.txt': [200, ''] };
global.fetch = async u => {
  u = String(u); calls.push(u);
  let a = web[u]; if (typeof a === 'function') a = a();
  if (a instanceof Error) throw a;
  const [s, b, h = {}] = a || [404, 'no'], r = new Response(b, { status: s, headers: { 'content-type': 'text/html', ...h } });
  Object.defineProperty(r, 'url', { value: h.location || u });
  return r;
};
const dead = code => Object.assign(new TypeError('fetch failed'), { cause: { code } });
const MIT = 'MIT License Permission is hereby granted, free of charge, to any person';
const R = 'https://raw.githubusercontent.com/a/b/HEAD/', G = 'https://api.github.com/repos/a/b/';
const repoWeb = (text, doc) => ({ ...UP, [G + 'readme']: [200, `<div data-path="README.md"><p>${text}</p><a href="docs/x.md">x</a></div>`], [R + 'README.md']: [200, text], [R + 'LICENSE']: [200, MIT], [R + 'docs/x.md']: [200, doc], [G + 'contents/docs/x.md']: [200, `<h1>${doc}</h1>`] });
const setup = entries => {
  const d = store.load(), one = JSON.parse(JSON.stringify(d.entries[0]));
  d.entries = entries.map(e => ({ ...one, body: '', featured: false, values: {}, ...e }));
  d.pages = [];
  fs.writeFileSync(path.join(process.env.DATA_DIR, 'site.json'), JSON.stringify(d));
};

test('README: unchanged files use no GitHub allowance, and failures never lose what we have', async () => {
  web = repoWeb('one', 'doc1');
  let r = await readme.update('a/b'); assert.ok(r.ok && r.isNew); assert.strictEqual(r.readme.docs.length, 1);
  calls = []; r = await readme.update('a/b'); assert.ok(r.ok && !r.changed && !r.docsChanged); assert.ok(!calls.some(u => u.includes('api.github.com')));
  web = { ...repoWeb('two', 'doc2'), [R + 'docs/x.md']: dead('ECONNRESET') };
  r = await readme.update('a/b'); assert.ok(r.ok && r.changed && r.docsFailed === 1); assert.match(r.readme.docs[0].html, /doc1/);
  web = { ...repoWeb('three', 'doc2'), [R + 'LICENSE']: [503, ''] };
  r = await readme.update('a/b'); assert.ok(!r.ok && r.transient); assert.strictEqual(readme.get('a/b').license, 'MIT'); assert.match(readme.get('a/b').html, /two/);
  web = UP; r = await readme.update('a/b'); assert.ok(r.gone); assert.ok(readme.allowed(readme.get('a/b')));
  let n = 0; web = { ...repoWeb('four', 'doc2'), [R + 'README.md']: () => (n++ ? [200, 'four'] : [500, '']) };
  r = await readme.update('a/b'); assert.ok(r.ok && r.changed); assert.match(r.readme.docs[0].html, /doc2/);
});
test('README: the hourly limit waits when it can, and otherwise says so', async () => {
  let used = true; const limited = [403, '', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1' }];
  web = { ...repoWeb('five', 'doc2') }; const ok = web[G + 'readme']; web[G + 'readme'] = () => (used ? limited : ok);
  assert.ok((await readme.update('a/b')).limit); assert.match(readme.get('a/b').html, /four/);
  let waits = 0; const r = await readme.update('a/b', { onLimit: async until => { assert.ok(until > Date.now()); waits++; used = false; } });
  assert.ok(r.ok && waits === 1); assert.match(r.readme.html, /five/);
});
test('links: gone, blocked, moved and unreachable are told apart', async () => {
  let n = 0;
  web = { 'https://ok.com/': [200, ''], 'https://no.com/': [403, ''], 'https://mv.com/': [200, '', { location: 'https://other.com/' }], 'https://dns.com/': dead('ENOTFOUND'), 'https://sick.com/': [502, ''], 'https://flaky.com/': () => (n++ < 2 ? dead('ECONNRESET') : [200, '']) };
  const s = async u => (await links.look(u)).state;
  assert.deepStrictEqual([await s('https://ok.com/'), await s('https://no.com/'), await s('https://mv.com/'), await s('https://dns.com/'), await s('https://sick.com/'), await s('https://flaky.com/'), await s('https://lost.com/')], ['ok', 'blocked', 'moved', 'broken', 'down', 'ok', 'broken']);
});
test('links: pages that answer politely but are really gone are caught', async () => {
  const page = (t, b = '') => [200, `<title>${t}</title><body>${b || 'Welcome to the real thing. '.repeat(40)}</body>`];
  const shell = page('App', '<div id="app"></div><script>go()</script>');
  web = { 'https://x.com/a': page('Oops! Page not found | X'), 'https://x.com/b': page('X', '<h1>404</h1><p>' + 'Try our other pages. '.repeat(50)), 'https://x.com/c': page('הדף לא נמצא'), 'https://x.com/d': page('x.com', 'This domain is for sale'), 'https://x.com/e': page('Just a moment...'),
    'https://x.com/f': [...page('X home'), { location: 'https://x.com/' }], 'https://x.com/real': page('Guide to 404 area codes and lost files'), 'https://x.com/g': page('Fine page'), 'https://spa.com/z': shell, 'https://wp.com/7/': page('Real'), 'https://x.com/file.zip': [200, 'page not found', { 'content-type': 'application/zip' }] };
  const inner = global.fetch; global.fetch = u => {
    if (/spa\.com\/no-such-page/.test(u)) web[u] = shell; // any address gets the same page
    if (/wp\.com\/no-such-page/.test(u)) web[u] = [...page('Real'), { location: 'https://wp.com/7/' }]; // forwards back to the real page
    return inner(u);
  };
  const got = {}; for (const u of Object.keys(web)) got[u.replace(/https:\/\/|\.com/g, '')] = (await links.look(u)).state;
  global.fetch = inner;
  assert.deepStrictEqual(got, { 'x/a': 'broken', 'x/b': 'broken', 'x/c': 'broken', 'x/d': 'broken', 'x/e': 'blocked', 'x/f': 'unsure', 'x/real': 'ok', 'x/g': 'ok', 'spa/z': 'unsure', 'wp/7/': 'ok', 'x/file.zip': 'ok' });
  links.record('https://x.com/g', await links.look('https://x.com/g')); web['https://x.com/g'] = page('Casino bonus');
  links.record('https://x.com/g', await links.look('https://x.com/g')); links.record('https://x.com/g', await links.look('https://x.com/g'));
  assert.strictEqual(links.verdict(links.get('https://x.com/g')), 'check');
  links.answer('https://x.com/g', false, 'sold'); assert.strictEqual(links.verdict(links.get('https://x.com/g')), 'dead');
  links.answer('https://x.com/g', true); links.record('https://x.com/g', await links.look('https://x.com/g')); assert.strictEqual(links.verdict(links.get('https://x.com/g')), 'works');
});
test('About page: a sudden error page does not replace the real one', async () => {
  web = { 'https://s.com/about': [200, `<main><p>${'We make things. '.repeat(40)}</p></main> creativecommons.org/licenses/by/4.0`] };
  assert.ok((await about.update('s', 'https://s.com/', 'https://s.com/about')).ok);
  web = { 'https://s.com/about': [200, `<main><p>${'Are you human? '.repeat(7)}</p></main>`] };
  assert.ok(!(await about.update('s', 'https://s.com/', '', true)).ok); assert.match(about.get('s').html, /We make things/);
});
test('the whole update: finishes, waits for the internet, retries, and keeps entries untouched', async () => {
  setup([{ id: 'good', name: 'Good', url: 'https://good.com/' }, { id: 'gone', name: 'Gone', url: 'https://gone.com/' }, { id: 'proj', name: 'Proj', url: 'https://github.com/a/b' }, { id: 's', name: 'S', url: 'https://s.com/' }]);
  const before = fs.readFileSync(path.join(process.env.DATA_DIR, 'site.json'), 'utf8');
  let n = 0; const back = a => () => (++n < 9 ? dead('ENOTFOUND') : a);
  web = { ...repoWeb('six', 'doc3'), 'https://github.com/robots.txt': back([200, '']), 'https://good.com/': back([200, '']), 'https://github.com/a/b': [200, ''], 'https://s.com/': [200, ''], 'https://s.com/about': [200, 'x'] };
  assert.ok(updater.start().ok); assert.ok(updater.start().already);
  await updater.idle();
  const v = updater.view();
  assert.strictEqual(v.status, 'done', v.error); assert.strictEqual(v.done, v.total);
  assert.ok(!v.results.some(r => r.name === 'Good')); assert.strictEqual(links.get('https://good.com/').state, 'ok');
  assert.match(v.results.find(r => r.k === 'pages').text, /\/p\/about\/ does not exist, but/);
  assert.deepStrictEqual(updater.linkList().map(l => [l.uses[0].name, l.verdict]), [['Good', 'works'], ['Gone', 'dead'], ['Proj', 'works'], ['S', 'works']]); assert.strictEqual(v.results.find(r => r.name === 'Proj').level, 'changed');
  assert.strictEqual(fs.readFileSync(path.join(process.env.DATA_DIR, 'site.json'), 'utf8'), before);
});
test('a person can answer: works, dead, new address, take it off the site', async () => {
  const of = n => updater.linkList().find(l => l.uses[0].name === n), say = d => updater.answerLink(d);
  assert.ok((await say({ url: 'https://gone.com/', what: 'works', note: 'fine here' })).ok); assert.strictEqual(of('Gone').verdict, 'works'); assert.strictEqual(of('Gone').human.note, 'fine here');
  links.record('https://gone.com/', { state: 'down', note: 'x' }); assert.strictEqual(of('Gone').verdict, 'check'); // the checker saw something new
  assert.ok((await say({ url: 'https://gone.com/', what: 'address', to: 'javascript:1' })).errors);
  assert.ok((await say({ url: 'https://gone.com/', what: 'address', to: 'https://nope.com/' })).unsure); assert.strictEqual(of('Gone').url, 'https://gone.com/');
  web['https://new.com/'] = [200, '<title>New</title>'];
  assert.ok((await say({ url: 'https://gone.com/', what: 'address', to: 'https://new.com/' })).ok); assert.strictEqual(of('Gone').url, 'https://new.com/'); assert.strictEqual(of('Gone').verdict, 'works');
  assert.ok((await say({ url: 'https://good.com/', what: 'hide' })).ok); assert.strictEqual(store.load().entries.find(e => e.id === 'good').status, 'draft');
});
test('the whole update: can be stopped, and carries on after a restart', async () => {
  updater.start(); updater.cancel(); await updater.idle();
  const v = updater.view(); assert.strictEqual(v.status, 'stopped'); assert.ok(v.done < v.total);
  const f = path.join(process.env.DATA_DIR, 'update.json'), s = JSON.parse(fs.readFileSync(f, 'utf8'));
  s.status = 'running'; fs.writeFileSync(f, JSON.stringify(s));
  const id = require.resolve('../src/updater'); delete require.cache[id];
  const fresh = require('../src/updater'); fresh.resume(); await fresh.idle();
  assert.strictEqual(fresh.view().status, 'done'); assert.strictEqual(fresh.view().done, fresh.view().total);
});
