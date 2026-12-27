'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jfm-test-'));
const store = require('../src/store'), render = require('../src/render'), build = require('../src/build');
const { markdown } = require('../src/markdown');
const clone = o => JSON.parse(JSON.stringify(o));
test.after(() => fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }));

test('starter data is valid and every internal link leads somewhere', () => {
  const d = store.initial();
  assert.deepStrictEqual(store.validate(d), []);
  const r = render.routes(d);
  for (const [p, f] of r) for (const m of f().body.matchAll(/(?:href|src)="(\/[^"]*)"/g)) assert.ok(r.has(m[1]) || ['/style.css', '/app.js', '/tips.js'].includes(m[1]) || (m[1].startsWith('/img/') && fs.existsSync(path.join(__dirname, '../public', m[1]))), `${p} links to missing ${m[1]}`);
});
test('saving keeps a backup, refuses stale edits, and can be undone', () => {
  const a = clone(store.load()), stale = clone(a);
  a.settings.name = 'Changed';
  assert.ok(store.save(a).ok);
  assert.ok(store.save(stale).conflict);
  assert.ok(store.restore(store.history()[0].file).ok);
  assert.strictEqual(store.load().settings.name, 'MarehMo.com');
  assert.ok(!store.restore('../site.json').ok);
});
test('bad data is refused', () => {
  const bad = f => { const d = store.initial(); f(d); return store.validate(d).length; };
  assert.ok(bad(d => { d.entries[0].url = 'javascript:alert(1)'; }));
  assert.ok(bad(d => { d.entries[1].id = d.entries[0].id; }));
  assert.ok(bad(d => { d.entries[0].id = '../x'; }));
  assert.ok(bad(d => { d.menu[0].url = '//evil.example'; }));
  assert.ok(bad(d => { d.settings.accentLight = 'red;}'; }));
  assert.ok(store.validate([]).length && store.validate(null).length);
});
test('write-ups cannot inject HTML', () => {
  const h = markdown('<img src=x onerror=1> [a](javascript:x) [b](https://x.com/"onclick=1) `<b>`');
  assert.ok(!/<img|<b>|href="javascript|"onclick/.test(h));
});
test('drafts stay private, paid is flagged, and a new filter appears', () => {
  const d = store.initial();
  d.fields.push({ id: 'shabbos-mode', label: 'Shabbos mode', type: 'bool', filter: true, page: true });
  d.entries[0].values['shabbos-mode'] = 'yes';
  const r = render.routes(d), i = JSON.parse(r.get('/index.json')().body);
  assert.ok(!r.has('/e/fmhy/') && !i.entries.some(e => e.id === 'fmhy'));
  assert.strictEqual(i.entries.find(e => e.id === 'myzmanim-api').p, 1);
  assert.ok(i.fields.some(f => f.id === 'shabbos-mode') && i.entries[0].v['shabbos-mode'][0] === 'yes');
  assert.ok(!r.get('/browse/')().body.includes('/e/myzmanim-api/'));
});
test('who it comes from: hidden groups stay out of every list but keep their page', () => {
  const d = store.initial(), by = id => d.entries.find(e => e.id === id);
  by('sefaria').values.from = ['mixed']; by('sefaria').featured = true; by('alhatorah').values.alternatives = ['sefaria']; by('kosherjava').values.from = ['lubavitch'];
  d.explore.push({ id: 'mine', type: 'collection', title: 'Mine', entries: ['sefaria', 'kosherjava'] });
  const r = render.routes(d), b = p => r.get(p)().body, shown = p => b(p).replace(/<li[^>]* hidden>.*?<\/li>/g, '');
  for (const p of ['/', '/explore/', '/browse/', '/c/seforim/', '/e/alhatorah/', '/e/otzaria/']) assert.ok(!shown(p).includes('/e/sefaria/'), p);
  assert.ok(b('/e/alhatorah/').includes('class="linked" hidden') && b('/sources/').includes('/e/sefaria/') && b('/e/sefaria/').includes('Not only Orthodox'));
  assert.ok(shown('/browse/').includes('/e/kosherjava/') && shown('/explore/').includes('/e/kosherjava/'));
  const i = JSON.parse(b('/index.json'));
  assert.deepStrictEqual(i.entries.find(e => e.id === 'sefaria').v.from, ['mixed']);
  assert.deepStrictEqual(i.fields.find(f => f.id === i.sourceField).options.map(o => o.hide), [false, true, true]);
});
test('a category that is off stays out of other lists but has its own page', () => {
  const d = store.initial(), z = d.entries.find(e => e.id === 'sevenzip'); z.cats = ['geek-basics', 'computer']; z.featured = true;
  const r = render.routes(d), b = p => r.get(p)().body;
  for (const p of ['/', '/explore/', '/browse/', '/c/computer/']) assert.ok(!b(p).includes('/e/sevenzip/'), p);
  assert.ok(b('/c/geek-basics/').includes('data-id="sevenzip"') && b('/browse/').includes('href="/c/geek-basics/"'));
  assert.ok(JSON.parse(b('/index.json')).cats.find(k => k.id === 'geek-basics').off);
});
test('the old geek basics section becomes a category', () => {
  const d = clone(store.load()); d.categories = d.categories.filter(k => k.id !== 'geek-basics'); d.entries.find(e => e.id === 'sevenzip').lane = 'basics'; d.visitorDefaults.showBasics = false;
  assert.ok(store.save(d).ok);
  const n = store.load(), z = n.entries.find(e => e.id === 'sevenzip');
  assert.ok(z.lane === 'main' && z.cats.join() === 'geek-basics' && n.categories.find(k => k.id === 'geek-basics').off && n.visitorDefaults.showBasics === undefined);
});
test('the button to fix or add something is near the top of every page, once', () => {
  const r = render.routes(store.initial());
  for (const p of ['/e/scrcpy/', '/browse/', '/c/phones/', '/odds/', '/p/about/']) {
    const b = r.get(p)().body, at = b.indexOf('<details class="report" id="report">');
    assert.ok(at > 0 && at === b.lastIndexOf('<details class="report"') && !b.includes('<!--help-->'), p);
    // On top of the sidebar where there is one, beside the title elsewhere. Always before the text, so phones show it early.
    const top = p === '/p/about/' ? '</h1>' : p.startsWith('/e/') ? '<div class="entry-cols">' : '<aside>';
    assert.ok(b.includes(top + '<details class="report" id="report">') && (!p.startsWith('/e/') || at < b.indexOf('class="entry-main"')), p);
  }
  for (const p of ['/', '/explore/', '/settings/']) assert.ok(!r.get(p)().body.includes('id="report"') && r.get(p)().body.includes('class="help" href="/suggest/"'), p);
});
test('older data gets the “comes from” detail once', () => {
  const d = clone(store.load());
  delete d.settings.sourceField; d.fields = d.fields.filter(f => f.id !== 'from');
  assert.ok(store.save(d).ok);
  const n = clone(store.load());
  assert.ok(n.fields.some(f => f.id === 'from') && n.settings.sourceField === 'from');
  n.settings.sourceField = ''; n.fields = n.fields.filter(f => f.id !== 'from');
  assert.ok(store.save(n).ok && !store.load().fields.some(f => f.id === 'from'));
  assert.ok(render.routes(store.load()).get('/browse/')().body.includes('/e/sefaria/'));
});
test('export writes the public site without the backend', () => {
  const out = path.join(process.env.DATA_DIR, 'out');
  build(store.initial(), out);
  assert.ok(fs.existsSync(path.join(out, 'e/kosherjava/index.html')) && !fs.existsSync(path.join(out, 'admin')));
});
const readmes = require('../src/readme'), reports = require('../src/reports');
test('README cleaner keeps content and drops anything dangerous', () => {
  const h = readmes.clean('<h1>Hi</h1><script>x<b>y</b></script><p onclick="a()">a < b <a href="javascript:x">bad</a> <a href="docs/x.md">doc</a> <a href="#user-content-top">t</a><img src="https://img.shields.io/x"><img src="a.png" alt="Shot"><iframe src=x></iframe><ul><li>one</p><svg><a href="https://q.com">z</a></svg><a href=\'https://x.com/"onmouseover=1\'>q</a>', 'o/r', 'README.md');
  assert.ok(!/<script|onclick|javascript:|<iframe|<svg|<img|shields|"onmouseover/.test(h), h);
  assert.ok(h.includes('<h3 dir="auto">Hi</h3>') && h.includes('https://github.com/o/r/blob/HEAD/docs/x.md') && h.includes('[Picture: Shot]') && h.includes('</li></ul></p>') && !h.includes('>z<'), h);
});
test('only open licenses count', () => {
  assert.strictEqual(readmes.licenseName('GNU GENERAL PUBLIC LICENSE\n Version 3, 29 June 2007'), 'GPL 3');
  assert.strictEqual(readmes.licenseName('Personal Use License Version 1.0. Permission is hereby granted, free of charge, to any person'), '');
  assert.strictEqual(readmes.licenseName(''), '');
  assert.strictEqual(readmes.licenseName('# PolyForm Noncommercial License 1.0.0\n\n<https://polyformproject.org/>'), 'PolyForm Noncommercial 1.0.0');
  assert.strictEqual(readmes.licenseName('Attribution-NonCommercial-ShareAlike 4.0 International\n====='), 'CC BY-NC-SA 4.0');
  assert.strictEqual(readmes.licenseName('Attribution-NonCommercial-NoDerivatives 4.0 International\n====='), '');
  assert.strictEqual(readmes.licenseName('Attribution 4.0 International'), 'CC BY 4.0');
  assert.ok(!readmes.allowed({ html: 'x', license: '' }) && readmes.allowed({ html: 'x', license: '', permission: true }));
});
test('messages say which page, button and search they came from', () => {
  assert.ok(reports.add({ page: '/browse/', view: '?q=rufus', title: 'Everything', button: '“Fix or add something”, near the top of the page', text: 'x', from: 'javascript:alert(1)' }).ok);
  const m = reports.list()[0];
  assert.deepStrictEqual([m.page, m.view, m.button, m.from], ['/browse/', '?q=rufus', '“Fix or add something”, near the top of the page', '']);
  assert.ok(reports.add({ kind: 'suggest', idea: 'y', from: '/c/phones/?q=t9', fromTitle: 'Phones' }).ok && reports.list()[0].from === '/c/phones/?q=t9');
  for (const r of reports.list()) reports.change(r.id, 'delete');
});
test('reports are saved, bots and empty ones are not', () => {
  assert.ok(reports.add({ page: '/e/x/', text: 'Wrong price' }).ok);
  assert.ok(!reports.add({ text: ' ' }).ok);
  reports.add({ text: 'spam', website: 'http://spam' });
  assert.strictEqual(reports.list().length, 1);
  assert.ok(reports.change(reports.list()[0].id, 'done').ok && reports.list()[0].done);
});
const likes = require('../src/likes'), ideas = require('../src/ideas');
test('likes are only totals, with nothing about who', () => {
  likes.vote('e:x', true); assert.strictEqual(likes.vote('e:x', true).n, 2); assert.strictEqual(likes.vote('e:x', false).n, 1);
  assert.strictEqual(likes.vote('e:z', false).n, 0, 'never below nothing');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'likes.json'), 'utf8')), { 'e:x': 1 });
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'likes-')); fs.writeFileSync(path.join(dir, 'likes.json'), JSON.stringify({ 'e:a': ['c0de', 'c0df'], 'e:b': [] }));
  const out = require('child_process').execFileSync(process.execPath, ['-e', 'console.log(JSON.stringify(require("./src/likes").counts()))'], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATA_DIR: dir } }).toString();
  assert.strictEqual(out.trim(), '{"e:a":2}'); assert.ok(!fs.readFileSync(path.join(dir, 'likes.json'), 'utf8').includes('c0de'), 'old codes are gone');
});
test('old messages delete themselves', () => {
  const f = path.join(process.env.DATA_DIR, 'reports.json'), before = fs.readFileSync(f, 'utf8'), ago = d => new Date(Date.now() - d * 864e5).toISOString();
  fs.writeFileSync(f, JSON.stringify([{ id: 'a', when: ago(40), done: true, doneAt: ago(31) }, { id: 'b', when: ago(40), done: true, doneAt: ago(2) }, { id: 'c', when: ago(100) }, { id: 'd', when: ago(181) }]));
  assert.deepStrictEqual(reports.list().map(r => r.id).sort(), ['b', 'c']); fs.writeFileSync(f, before);
});
test('the privacy page, and no contact box unless it is switched on', () => {
  const d = store.initial(), get = p => render.routes(d).get(p)().body;
  assert.ok(get('/').split('<footer')[1].includes('/p/privacy/') && get('/p/privacy/').includes('id="privacy-tools"') && get('/contact/').includes('/p/privacy/'));
  assert.ok(!get('/contact/').includes('name="contact"')); d.settings.askContact = true; assert.ok(get('/contact/').includes('name="contact"'));
  const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8'), server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  assert.ok(!/getRandomValues/.test(app) && !/cf-connecting-ip|remoteAddress/.test(server), 'no codes and no addresses');
});
test('suggestions stay private until approved', () => {
  reports.add({ kind: 'suggest', idea: 'SECRET idea' });
  const page = () => render.routes(store.initial()).get('/suggest/')().body;
  assert.ok(!page().includes('SECRET idea'));
  ideas.save({ title: 'SECRET idea <b>', from: 'visitor' });
  assert.ok(page().includes('SECRET idea &lt;b&gt;'));
});
test('data from the older version is moved to the Explore page', () => {
  const d = store.initial(); delete d.explore; d.menu = [{ label: 'About', url: '/p/about/' }];
  d.home = [{ id: 'hero', type: 'search', title: 'Mine' }, { id: 'categories', type: 'categories', title: 'C' }, { id: 'my-own', type: 'text', title: 'Own' }];
  d.rev = store.load().rev; assert.ok(store.save(d).ok);
  const n = store.load();
  assert.ok(n.home[0].title === 'Mine' && !n.home.some(h => h.type === 'categories') && n.explore.some(h => h.id === 'my-own') && n.menu[0].url === '/explore/');
});

test('a page can have a button under each heading', () => {
  const d = JSON.parse(JSON.stringify(store.load())); d.pages.push({ id: 'ask-test', title: 'T', askEach: true, body: 'Intro\n\n## One "thing"\nText\n\n## Two\nMore' });
  const h = render.routes(d).get('/p/ask-test/')().body;
  assert.strictEqual((h.match(/class="ask-each"/g) || []).length, 2);
  assert.ok(h.includes('href="/p/ask-test/one-thing/"') && h.includes('href="/p/ask-test/two/"') && h.indexOf('ask-each') > h.indexOf('Two') === false);
  const w = render.routes(d).get('/p/ask-test/one-thing/')().body;
  assert.strictEqual((w.match(/<form[^>]*class="feedback/g) || []).length, 1, 'only its own form');
  assert.ok(w.includes('name="contact"') && !h.includes('name="contact"'), 'a box to reach them, on this page only');
  assert.ok(w.includes('type="email" name="contact"'), 'email only');
  assert.ok(w.includes('One &quot;thing&quot;') && w.includes('>Text</p>') && !w.includes('More') && w.includes('name="kind" value="way"') && w.includes('name="title" value="One &quot;thing&quot;"'), 'its own page knows which part it is about');
  const p = render.routes(d).get('/p/find-a-way/'); assert.ok(p && /Help us find a way/.test(p().body));
});

test('search answers ordinary questions', { skip: !fs.existsSync(path.join(__dirname, '../data/site.json')) }, () => {
  const index = JSON.parse(render.routes(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/site.json')))).get('/index.json')().body), ask = require('./search-score');
  const r = ask(index, require('./questions.json').concat(require('./questions2.json'), require('./questions4.json')));
  assert.ok(r.filter(x => x.at >= 0 && x.at < 5).length >= 112, 'in the first five: ' + r.filter(x => x.at >= 0 && x.at < 5).length);
  for (const [q, id] of [['tfilon', 'tfilon'], ['tfilion', 'tfilon'], ['scrcpy', 'scrcpy'], ['zmanim api', 'hebcal-api'], ['hebrewbooks', 'hebrewbooks'], ['audicity', 'audacity'], ['rclone', 'rclone'], ['7zip', 'sevenzip'], ['יסוד', 'onyourway-yesod']]) assert.ok(ask(index, [[q, id]])[0].at >= 0 && ask(index, [[q, id]])[0].at < 3, q);
  assert.strictEqual(ask(index, [['xqzvwk', '-']])[0].n, 0);
  const few = ask(index, [['block apps on android', 'abloq']])[0], lock = ask(index, [['block apps on android', 'applock']])[0];
  assert.ok(few.at >= 0 && few.at < 2 && lock.at >= 0 && lock.at < 2 && few.n <= 8, 'things that only run on Android are not about blocking (the locking and filtering tools for Android may be): ' + few.n);
});

test('the AI search only ever adds to the normal search', async () => {
  const http = require('http'), { spawn } = require('child_process');
  let mode = 'ok'; const asked = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { asked.push(JSON.parse(b).q); if (mode === 'slow') return; res.writeHead(mode === 'ok' ? 200 : 500); res.end(mode === 'ok' ? '{"hits":[["scrcpy",0.9]]}' : 'broken'); }); });
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-')), servers = [];
  const start = async (port, env) => { const c = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], { env: { ...process.env, PORT: port, PUBLIC_PORT: '', HOST: '127.0.0.1', DATA_DIR: dir, AI_URL: '', ...env }, stdio: 'ignore' }); servers.push(c); for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${port}/index.json`); return; } catch { await new Promise(r => setTimeout(r, 50)); } } throw new Error('did not start'); };
  const solved = async port => require('../src/proof').solve((await (await fetch(`http://127.0.0.1:${port}/proof`)).json()).seed);
  const post = async (port, q, h) => fetch(`http://127.0.0.1:${port}/find`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Proof': await solved(port), ...h }, body: JSON.stringify({ q }) });
  try {
    await Promise.all([start(4871, { AI_URL: 'http://127.0.0.1:' + fake.address().port }), start(4872)]);
    assert.strictEqual((await post(4872, 'hello')).status, 405, 'a copy without AI says so');
    let r = await post(4871, 'x'.repeat(500)); assert.deepStrictEqual((await r.json()).hits, [['scrcpy', 0.9]]); assert.strictEqual(asked[0].length, 200);
    assert.strictEqual((await post(4871, '')).status, 400);
    assert.strictEqual((await post(4871, 'a', { Origin: 'https://else.example' })).status, 403);
    mode = 'broken'; assert.strictEqual((await post(4871, 'a')).status, 503);
    const n = asked.length; assert.strictEqual((await post(4871, 'a')).status, 503); assert.strictEqual(asked.length, n, 'leaves a broken AI alone for a moment');
    await new Promise(r => setTimeout(r, 3100));
    mode = 'slow'; const tok = await solved(4871), t = Date.now(); // the stopwatch starts after the puzzle, which is slower when other tests run at once
    assert.strictEqual((await fetch('http://127.0.0.1:4871/find', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Proof': tok }, body: JSON.stringify({ q: 'a' }) })).status, 503); assert.ok(Date.now() - t < 3000, 'gives up quickly');
    assert.strictEqual((await fetch('http://127.0.0.1:4871/browse/')).status, 200);
  } finally { servers.forEach(c => c.kill()); fake.closeAllConnections(); fake.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('contact page, About at the top and feedback is welcome everywhere', () => {
  const r = render.routes(store.initial()), get = p => r.get(p)().body, home = get('/'), c = get('/contact/'), love = 'we mean any feedback';
  assert.ok(!c.includes('<select') && !c.includes('name="idea"') && c.includes('value="contact"') && c.includes('name="text"'));
  assert.ok(!c.includes(love), 'the contact page says it once, in its own words');
  for (const b of [home, get('/suggest/'), get('/p/about/')]) assert.ok(/any feedback/.test(b));
  assert.ok(get('/e/kosherjava/').includes(love));
  assert.ok(home.split('</nav>')[0].includes('/p/about/') && home.split('<footer')[1].includes('/p/about/') && home.split('<footer')[1].includes('class="contact" href="/contact/"'));
  const a = get('/p/about/'); assert.ok(a.indexOf('This is your website') < a.indexOf('How entries work'));
  assert.ok(!reports.add({ kind: 'contact', text: ' ' }).ok && reports.add({ kind: 'contact', text: 'hello', from: '/browse/' }).ok);
  assert.strictEqual(reports.list()[0].kind, 'contact');
});

test('the languages a visitor picks can be found in the index', () => {
  const d = store.initial(), get = () => JSON.parse(render.routes(d).get('/index.json')().body);
  assert.strictEqual(get().languageField, 'languages');
  delete d.settings.languageField; const i = get(), f = i.fields.find(x => x.id === i.languageField);
  assert.ok(f.options.some(o => o.id === 'english') && i.entries.some(e => e.v.languages.includes('hebrew')), 'older data still works');
});

test('the home page shows what the site can do, also without JavaScript', () => {
  const d = store.initial(), home = () => render.routes(d).get('/')().body, tour = d.home.find(h => h.type === 'tour');
  assert.strictEqual((home().match(/class="part"/g) || []).length, 3);
  for (const m of home().matchAll(/href="#([^"]+)"/g)) assert.ok(home().includes(`id="${m[1]}"`), 'nowhere to go: ' + m[1]);
  for (const x of tour.parts.find(x => x.show === 'filters').picks) { const f = d.fields.find(y => y.id === x.field); assert.ok(f && (f.type === 'bool' || f.options.some(o => o.id === x.option)), 'no such filter: ' + x.field); }
  assert.ok(!home().includes('cat-geek') && !home().includes('/c/geek-basics/'), 'a category that is off stays off the home page');
  tour.parts[0].title = '<script>'; assert.ok(!home().includes('<h2><script>'));
  tour.parts = []; assert.ok(!home().includes('class="cue"') && home().includes('class="hero"'));
});

test('something in another language says which language it is in', () => {
  const d = store.initial(), e = d.entries.find(x => (x.values.languages || []).join() === 'hebrew' && x.status === 'published');
  const tag = /<bdi class="chip chip-lang">([^<]*)<\/bdi>/, at = () => render.routes(d).get(`/e/${e.id}/`)().body.split('<div class="entry-cols">')[0];
  assert.strictEqual((at().match(tag) || [])[1], '\u05e2\u05d1\u05e8\u05d9\u05ea');
  e.values.languages = ['hebrew', 'english']; assert.ok(!tag.test(at()), 'no tag when it is also in English');
  e.values.languages = ['english']; d.settings.lang = 'he'; assert.ok(tag.test(at()), 'on a Hebrew site, English is the other language');
});
test('the dice is on every page and the example searches search', () => {
  const r = render.routes(store.initial());
  for (const p of ['/', '/explore/', '/browse/', '/settings/', '/p/about/']) assert.strictEqual((r.get(p)().body.match(/data-surprise/g) || []).length, 1, p);
  assert.strictEqual((r.get('/')().body.match(/<button name="q" value="[^"]+"/g) || []).length, 4);
});

test('alternatives show both ways', () => {
  const d = store.initial(), [a, b] = ['jtech-forums', 'mitmachim-top'].map(id => d.entries.find(e => e.id === id));
  a.values.alternatives = []; b.values.alternatives = ['jtech-forums'];
  const linked = id => (render.routes(d).get(`/e/${id}/`)().body.split('<section class="linked"')[1] || '').split('</section>')[0];
  assert.ok(linked('mitmachim-top').includes('data-id="jtech-forums"') && linked('jtech-forums').includes('data-id="mitmachim-top"'));
  b.lane = 'odds'; assert.ok(!linked('jtech-forums').includes('mitmachim-top'), 'something hidden by default is not added by itself');
});

test('filter answers: one each, enough of them, and only where a filter matters', () => {
  const r = { min: 5, agree: 80 }, v = (y, n) => render.verdict(y, n, r);
  assert.deepStrictEqual([v(4, 0), v(5, 0), v(4, 1), v(3, 2), v(1, 4), v(0, 5), v(0, 0)], ['', 'works', 'works', 'partly', 'blocked', 'blocked', '']);
  const say = (was, now) => likes.answer('x', 'netfree', now, was);
  assert.deepStrictEqual(say('', 'y'), { ok: true, y: 1, n: 0 }); assert.deepStrictEqual(say('y', 'y'), { ok: true, y: 1, n: 0 }, 'the same answer again changes nothing');
  assert.deepStrictEqual(say('y', 'n'), { ok: true, y: 0, n: 1 }, 'changing your mind moves the answer'); assert.deepStrictEqual(say('n', ''), { ok: true, y: 0, n: 0 });
  const d = store.initial(), e = d.entries.find(x => x.id === 'sefaria'), k = d.entries.find(x => x.id === 'sevenzip'), page = x => render.routes(d).get(`/e/${x.id}/`)().body;
  assert.ok(page(e).includes('data-fv="sefaria"') && page(e).includes('Not known yet')); assert.ok(!page(k).includes('class="fv"') && !page(k).includes('work with your filter'));
  for (let i = 0; i < 6; i++) likes.answer('sefaria', 'netfree', i ? 'y' : 'n', '');
  assert.ok(/st-works" role="status">Works</.test(page(e)), '5 of 6 is enough');
  e.values.webfilters = { netfree: { s: 'blocked' } }; assert.ok(/st-blocked" role="status">Doesn/.test(page(e)), 'what we set ourselves counts over it');
  k.filtering = 'yes'; assert.ok(page(k).includes('class="fv"'));
});

test('a JTech Forums topic gets a button, and without one the page asks', () => {
  const d = store.initial(), e = d.entries.find(x => x.id === 'sefaria'), page = x => render.routes(d).get(`/e/${x.id}/`)().body;
  assert.ok(page(e).includes('data-topic') && !page(e).includes('data-forum'));
  e.values.jtech = 'https://forums.jtechforums.org/t/a-topic/12'; assert.ok(page(e).includes('href="https://forums.jtechforums.org/t/a-topic/12"') && !page(e).includes('data-topic'));
  e.values.jtech = 'http://forums.jtechforums.org/t/a/1'; assert.ok(page(e).includes('data-forum'), 'http links work too');
  e.values.jtech = 'javascript:alert(1)'; assert.ok(!page(e).includes('data-forum'));
  const j = page(d.entries.find(x => x.id === 'jtech-forums')); assert.ok(!j.includes('data-topic') && !j.includes('data-forum'));
  d.fields.find(f => f.id === 'jtech').hidden = true; assert.ok(!page(e).includes('data-topic'));
});

test('the admin from outside needs a real Cloudflare Access login and the password', async () => {
  const crypto = require('crypto'), access = require('../src/access');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' }; let fetched = 0;
  const ok = access.make({ team: 'team', aud: 'aud1', getKeys: async u => { fetched++; assert.strictEqual(u, 'https://team.cloudflareaccess.com/cdn-cgi/access/certs'); return { keys: [jwk] }; } });
  const sign = (body, head = { alg: 'RS256', kid: 'k1' }, key = privateKey) => { const s = Buffer.from(JSON.stringify(head)).toString('base64url') + '.' + Buffer.from(JSON.stringify(body)).toString('base64url'); return s + '.' + crypto.sign('RSA-SHA256', Buffer.from(s), key).toString('base64url'); };
  const now = Math.floor(Date.now() / 1000), good = { iss: 'https://team.cloudflareaccess.com', aud: ['aud1'], exp: now + 600 };
  assert.ok(await ok(sign(good)));
  assert.ok(!(await ok(sign({ ...good, aud: ['other'] }))), 'another app');
  assert.ok(!(await ok(sign({ ...good, iss: 'https://evil.cloudflareaccess.com' }))), 'another team');
  assert.ok(!(await ok(sign({ ...good, exp: now - 1 }))), 'expired');
  assert.ok(!(await ok(sign(good, { alg: 'none', kid: 'k1' }))), 'no signature type');
  assert.ok(!(await ok(sign(good, undefined, crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey))), 'signed by someone else');
  assert.ok(!(await ok('')) && !(await ok('a.b.c')) && !(await ok(sign(good) + '.x')));
  assert.strictEqual(fetched, 1, 'keys are kept, not fetched every time');

  const http = require('http'), { spawn } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adm-')), port = 4873;
  const c = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], { env: { ...process.env, PORT: port, PUBLIC_PORT: '', HOST: '127.0.0.1', DATA_DIR: dir, AI_URL: '', ADMIN_PASSWORD: 'pw', ADMIN_HOST: 'secret.example.com', CF_ACCESS_TEAM: 'team', CF_ACCESS_AUD: 'aud1' }, stdio: 'ignore' });
  const get = (p, headers) => new Promise((ok, bad) => http.get({ host: '127.0.0.1', port, path: p, headers }, r => { r.resume(); ok(r.statusCode); }).on('error', bad));
  const pw = { Authorization: 'Basic ' + Buffer.from('a:pw').toString('base64') };
  try {
    for (let i = 0; i < 100; i++) { try { await get('/index.json'); break; } catch { await new Promise(r => setTimeout(r, 50)); } }
    assert.strictEqual(await get('/admin/', pw), 200, 'this computer still works with the password');
    assert.strictEqual(await get('/admin/', { ...pw, 'cf-ray': '1' }), 403, 'through Cloudflare on another name');
    assert.strictEqual(await get('/admin/', { ...pw, Host: 'secret.example.com' }), 403, 'no Access login');
    assert.strictEqual(await get('/', { ...pw, Host: 'secret.example.com', 'cf-access-jwt-assertion': 'a.b.c' }), 403, 'a fake Access login, on any page');
    assert.strictEqual(await get('/admin/', { Host: 'other.example.com' }), 403, 'other names');
  } finally { c.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  const bad = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], { env: { ...process.env, PORT: 4874, PUBLIC_PORT: '', HOST: '127.0.0.1', DATA_DIR: dir, ADMIN_HOST: 'secret.example.com' }, stdio: 'ignore' });
  assert.strictEqual(await new Promise(r => bad.on('exit', r)), 1, 'refuses to start with the admin address but no Access settings');
});

test('likes, answers, messages and AI search need a solved puzzle', async () => {
  const proof = require('../src/proof'), s = proof.seed().seed, tok = proof.solve(s);
  assert.ok(proof.check(tok), 'a solved puzzle works');
  assert.ok(!proof.check(tok), 'but only once');
  assert.ok(!proof.check(s + '.zz'), 'a wrong answer does not');
  const old = proof.seed(Date.now() - 11 * 60e3).seed; assert.ok(!proof.check(proof.solve(old)), 'nor an old one');
  const [t, , n] = tok.split('.'); assert.ok(!proof.check(`${t}.0000000000000000.${n}`), 'nor a made-up seed');
});

test('a Beta tag next to the name, only when switched on', () => {
  const d = JSON.parse(JSON.stringify(store.load()));
  d.settings.siteBeta = false; assert.ok(!render.routes(d).get('/browse/')().body.includes('beta-tag'));
  d.settings.siteBeta = true; assert.ok(/class="brand"[^>]*><img class="logo"[^>]*>[^<]*<span class="beta-tag"[^>]*>Beta<\/span><\/a>/.test(render.routes(d).get('/browse/')().body));
});

test('a list of every page for the offline copy, and the script that serves it', async () => {
  const { spawn } = require('child_process'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'off-')), port = 4877;
  const c = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], { env: { ...process.env, PORT: port, PUBLIC_PORT: '', HOST: '127.0.0.1', DATA_DIR: dir, AI_URL: '' }, stdio: 'ignore' });
  try {
    let m; for (let i = 0; i < 100 && !m; i++) { try { m = await (await fetch(`http://127.0.0.1:${port}/offline.json`)).json(); } catch { await new Promise(r => setTimeout(r, 50)); } }
    for (const p of ['/', '/browse/', '/index.json', '/app.js', '/style.css', '/404.html', '/p/about/']) assert.ok(m.files[p], p);
    assert.ok(m.mb >= 1 && m.mb < 50, 'says roughly how big it is');
    assert.ok(!Object.keys(m.files).some(p => p.startsWith('/admin')), 'never the backend');
    const again = await (await fetch(`http://127.0.0.1:${port}/offline.json`)).json(); assert.deepStrictEqual(again, m, 'the same while nothing changed');
    const sw = await fetch(`http://127.0.0.1:${port}/sw.js`); assert.strictEqual(sw.status, 200); assert.ok(/javascript/.test(sw.headers.get('content-type')));
  } finally { c.kill(); }
});

test('notes brought back from an offline copy skip the visitor limit, visitors do not', () => {
  const reports = require('../src/reports');
  for (let i = 0; i < 30; i++) assert.ok(reports.add({ page: '/e/x/', text: 'note ' + i }, { own: true }).ok, 'note ' + i);
  let refused = 0; for (let i = 0; i < 25; i++) if (!reports.add({ page: '/e/x/', text: 'visitor ' + i }).ok) refused++;
  assert.ok(refused >= 5, 'visitors still have a limit');
});

test('a button page for a heading at the very start of the page too', () => {
  const d = JSON.parse(JSON.stringify(store.load())); d.pages.push({ id: 'ask-first', title: 'T', askEach: true, body: '## First\nA\n\n## Second\nB' });
  const r = render.routes(d);
  assert.ok(r.has('/p/ask-first/first/') && r.has('/p/ask-first/second/'));
  assert.strictEqual((r.get('/p/ask-first/')().body.match(/class="ask-each"/g) || []).length, 2);
});

test('a sitemap and canonical links on the live address, only once it is set', () => {
  const d = JSON.parse(JSON.stringify(store.load()));
  d.settings.siteUrl = ''; assert.ok(!/<url>/.test(render.routes(d).get('/sitemap.xml')().body)); assert.ok(!render.routes(d).get('/browse/')().body.includes('rel="canonical"'));
  d.settings.siteUrl = 'https://example.org/'; const r = render.routes(d), sm = r.get('/sitemap.xml')().body;
  assert.ok(sm.includes('<loc>https://example.org/</loc>') && sm.includes('<loc>https://example.org/browse/</loc>'));
  assert.ok(!/settings\/|contact\/|index\.json|\.txt</.test(sm), 'leaves out pages not worth listing');
  assert.ok(r.get('/browse/')().body.includes('<link rel="canonical" href="https://example.org/browse/">'));
});

test('message emails: off without a password; nothing a visitor types can add mail headers', () => {
  const mail = require('../src/mail');
  assert.strictEqual(mail.on(), !!process.env.SMTP_PASSWORD);
  const m = mail.compose({ id: 'x1', when: '2026-12-23T10:00:00Z', kind: 'way', page: '/p/find-a-way/accounts/', title: 'Accounts\r\nBcc: evil@example.org', text: 'שלום\n.\nhi', contact: 'a@b.co\r\nBcc: evil@example.org' }, 'https://example.org');
  const head = m.split('\r\n\r\n')[0];
  assert.ok(!/^Bcc:/mi.test(head), 'no injected header');
  assert.ok(head.includes('From: MarehMo.com <bot@marehmo.com>') && head.includes('To: <admin@marehmo.com>'));
  assert.ok(!head.includes('Reply-To'), 'a bad email is not used to reply to');
  const body = Buffer.from(m.split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8');
  assert.ok(body.includes('Type: Has a way') && body.includes('שלום') && body.includes('https://example.org/p/find-a-way/accounts/'));
  assert.ok(mail.compose({ id: 'x2', when: 'w', kind: 'suggest', idea: 'x', contact: 'ok@b.co' }).includes('Reply-To: <ok@b.co>'));
});

test('READMEs from GitLab too: project addresses, file links and links to its own documents', () => {
  const rm = require('../src/readme');
  assert.strictEqual(rm.repoOf({ url: 'https://gitlab.com/Group/Sub/Proj/-/blob/main/README.md' }), 'gitlab:Group/Sub/Proj');
  assert.strictEqual(rm.repoOf({ url: 'https://gitlab.com/explore/projects' }), '');
  assert.strictEqual(rm.repoOf({ url: 'https://github.com/a/b' }), 'a/b');
  assert.strictEqual(rm.blobUrl('gitlab:g/p', 'docs/x.md'), 'https://gitlab.com/g/p/-/blob/HEAD/docs/x.md');
  assert.deepStrictEqual(rm.docLinks('<a href="https://gitlab.com/g/p/-/blob/main/docs/x.md">x</a><a href="https://gitlab.com/g/p/-/blob/main/a.rst">y</a>', 'gitlab:g/p'), ['docs/x.md']);
  const html = rm.clean('<a href="docs/x.md">x</a>', 'gitlab:g/p', 'README.md');
  assert.ok(html.includes('href="https://gitlab.com/g/p/-/blob/HEAD/docs/x.md"'));
});

test('“More by” lists other entries from the same maker: the code link, or the backend’s “Made by” box', () => {
  const d = JSON.parse(JSON.stringify(store.load()));
  const [a, b, x] = d.entries.filter(e => !e.lane || e.lane === 'main').slice(0, 3);
  a.values.source = 'https://gitlab.com/SomeMaker/one'; b.values.source = 'https://github.com/somemaker/two'; x.values.maker = 'SomeMaker'; x.values.source = '';
  const page = render.routes(d).get(`/e/${a.id}/`)().body;
  assert.ok(page.includes('<h2>More by SomeMaker</h2>'));
  const sec = page.split('by-maker')[1].split('</section>')[0];
  assert.ok(sec.includes(`/e/${b.id}/`) && sec.includes(`/e/${x.id}/`) && !sec.includes(`/e/${a.id}/`));
  d.settings.makerNames = 'nobody = X\nSOMEMAKER = Some Maker';
  const named = render.routes(d).get(`/e/${a.id}/`)().body;
  assert.ok(named.includes('<h2>More by Some Maker</h2>') && named.split('by-maker')[1].split('</section>')[0].includes(`/e/${x.id}/`), 'Maker names renames an account everywhere');
  delete d.settings.makerNames;
  delete x.values.maker; b.values.source = ''; a.values.source = 'https://github.com/alone/one';
  assert.ok(!render.routes(d).get(`/e/${a.id}/`)().body.includes('by-maker'), 'nothing to show, no section');
});

test('README copies are saved under names that work on Windows too', () => {
  const rm = require('../src/readme'), name = p => require('path').basename(rm.fileOf(p));
  assert.strictEqual(name('gitlab:Group/Sub/Proj'), 'gitlab--group__sub__proj.json');
  assert.strictEqual(name('Owner/Repo'), 'owner__repo.json');
  assert.ok(!/[:\\*?"<>|]/.test(name('gitlab:a/b')));
});

test('the Unlicense counts as a license, even though it mentions “non-commercial”', () => {
  const rm = require('../src/readme');
  assert.strictEqual(rm.licenseName('This is free and unencumbered software released into the public domain.\n\nAnyone is free to copy, modify, publish, use, compile, sell, or distribute this software, either in source code form or as a compiled binary, for any purpose, commercial or non-commercial, and by any means.'), 'Unlicense');
  assert.strictEqual(rm.licenseName('Free for personal use only. Non-commercial.'), '');
});

test('README links to a heading in another alphabet still find it', () => {
  const rm = require('../src/readme');
  const h = rm.clean('<h2 id="user-content-opções">Opções</h2><a href="#op%C3%A7%C3%B5es">x</a><a href="#bad%zz">y</a>', 'a/b', 'README.md');
  const id = (h.match(/id="([^"]+)"/) || [])[1];
  assert.ok(id && h.includes(`href="#${id}"`), h);
});
test('counting visits: a new random id every time, no search words, IP only from the Cloudflare header', () => {
  const stats = require('../src/stats');
  const a = stats.event({ p: '/e/x/', t: 'X', r: 'https://www.google.com/', w: 390, h: 844, l: 'en-GB' }, 'marehmo.com'), b = stats.event({ p: '/e/x/' }, 'marehmo.com');
  assert.strictEqual(a.type, 'pageview'); assert.strictEqual(a.pathname, '/e/x/'); assert.strictEqual(a.referrer, 'https://www.google.com/');
  assert.ok(a.anonymous_id && a.anonymous_id !== b.anonymous_id);
  assert.strictEqual(stats.event({ p: '/browse/?q=secret' }, 'marehmo.com'), null);
  assert.strictEqual(stats.event({ p: 'https://evil/' }, 'marehmo.com'), null);
  assert.strictEqual(stats.event({ p: '/', r: 'https://marehmo.com/e/y/' }, 'marehmo.com').referrer, '');
  assert.strictEqual(stats.event({ p: '/', r: 'javascript:x' }, 'marehmo.com').referrer, '');
  const o = stats.event({ p: '/e/x/', o: 'https://github.com/a/b', x: 'Open' }, 'marehmo.com');
  assert.strictEqual(o.type, 'outbound'); assert.deepStrictEqual(JSON.parse(o.properties), { url: 'https://github.com/a/b', text: 'Open' });
  assert.strictEqual(stats.event({ p: '/', o: 'javascript:alert(1)' }, 'marehmo.com'), null);
  const h = stats.headers({ 'user-agent': 'UA', 'x-count-ip': '203.0.113.9', cookie: 'c', 'cf-connecting-ip': '1.1.1.1' });
  assert.strictEqual(h['X-Real-IP'], '203.0.113.9'); assert.strictEqual(h['user-agent'], 'UA'); assert.ok(!h.cookie && !h['cf-connecting-ip']);
  assert.ok(!stats.headers({ 'x-count-ip': 'not an ip' })['X-Real-IP']);
  assert.ok(!stats.on, 'off unless STATS_URL and STATS_SITE are set');
});
