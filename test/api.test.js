'use strict';
// The public API (src/api.js): off on the live site until switched on, the same answers as the site's own pages.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), zlib = require('zlib');
const { spawn } = require('child_process');

test('the public API', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-')), asked = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { asked.push(JSON.parse(b).q); res.writeHead(200); res.end('{"hits":[["scrcpy",0.95],["fmhy",0.94]]}'); }); });
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const child = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], { env: { ...process.env, PORT: '4891', PUBLIC_PORT: '4892', HOST: '127.0.0.1', DATA_DIR: dir, ADMIN_PASSWORD: 'pw', AI_URL: 'http://127.0.0.1:' + fake.address().port, SMTP_PASSWORD: '' }, stdio: 'ignore' });
  const auth = { Authorization: 'Basic ' + Buffer.from('a:pw').toString('base64') };
  const pub = p => fetch('http://127.0.0.1:4892/api/v1' + p), back = (p, o = {}) => fetch('http://127.0.0.1:4891' + p, { ...o, headers: { ...auth, ...o.headers } });
  const solved = async () => require('../src/proof').solve((await (await fetch('http://127.0.0.1:4892/proof')).json()).seed);
  try {
    for (let i = 0; i < 100; i++) { try { await fetch('http://127.0.0.1:4892/'); break; } catch { await new Promise(r => setTimeout(r, 50)); } }
    assert.strictEqual((await pub('/')).status, 404, 'off on the public site until switched on');
    assert.strictEqual((await fetch('http://127.0.0.1:4892/developers/')).status, 404, 'and so is its page');
    assert.strictEqual((await back('/developers/')).status, 200, 'which the backend address shows anyway');
    assert.ok(!(await (await fetch('http://127.0.0.1:4892/sitemap.xml')).text()).includes('developers'));
    assert.strictEqual((await back('/api/v1/')).status, 200, 'the backend address always answers');
    const doc = (await (await back('/admin/api/site')).json()).doc;
    doc.settings.apiOn = true;
    assert.ok((await (await back('/admin/api/site', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) })).json()).ok);

    let r = await pub('/');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('access-control-allow-origin'), '*');
    assert.match(r.headers.get('cache-control'), /public, max-age=\d+/);
    const home = await r.json();
    assert.strictEqual(home.api, 1);

    // Only published entries, as on the site; drafts never appear.
    const shown = doc.entries.filter(e => e.status === 'published'), hidden = doc.entries.filter(e => e.status !== 'published');
    const all = await (await pub('/entries')).json();
    assert.strictEqual(all.total, shown.length);
    assert.ok(hidden.length && hidden.every(e => !all.results.some(x => x.id === e.id)));
    assert.strictEqual((await pub('/entries/' + hidden[0].id)).status, 404);
    const two = await (await pub('/entries?limit=2&offset=1')).json();
    assert.deepStrictEqual(two.results.map(x => x.id), all.results.slice(1, 3).map(x => x.id));
    const paid = await (await pub('/entries?lane=paid')).json();
    assert.ok(paid.total > 0 && paid.results.every(x => x.lanes.includes('paid')));
    assert.ok((await (await pub('/entries?lane=main')).json()).results.every(x => !x.lanes.length));

    const e = await (await pub('/entries/' + shown[0].id)).json();
    for (const k of ['id', 'name', 'summary', 'url', 'categories', 'write_up', 'details', 'page', 'readme', 'linked', 'more_by', 'related']) assert.ok(k in e, 'entry has ' + k);
    assert.ok(!Object.keys(e.readme || {}).some(k => k.startsWith('_')), 'nothing internal leaks');

    // The search finds what the site's own search finds, in the same order.
    process.env.DATA_DIR = dir; const index = JSON.parse(require('../src/render').routes(require('../src/store').load()).get('/index.json')().body);
    const site = require('./search-score')(index, [['zmanim', 'x']])[0].top;
    const s = await (await pub('/search?q=zmanim')).json();
    assert.deepStrictEqual(s.results.slice(0, 5).map(x => x.id), site);
    assert.strictEqual((await pub('/search')).status, 400);

    // Ideas: never who put one up.
    const ideas = await (await pub('/ideas')).json();
    assert.ok(ideas.length && ideas.every(i => !('from' in i) && typeof i.votes === 'number'));
    assert.ok((await (await pub('/pages/about')).json()).body.length > 50);
    assert.strictEqual((await pub('/pages/nope')).status, 404);
    assert.strictEqual((await pub('/nope')).status, 404);
    assert.strictEqual((await pub('/entries/')).status, 200, 'a slash at the end is fine');
    assert.match(await (await fetch('http://127.0.0.1:4892/developers/')).text(), /api\/v1\/search/, 'the developers page is up while the API is on');
    assert.strictEqual((await fetch('http://127.0.0.1:4892/api/v1/', { method: 'DELETE' })).status, 405);

    // The full download, smaller when the asker takes gzip.
    r = await new Promise(ok => http.get('http://127.0.0.1:4892/api/v1/all', { headers: { 'Accept-Encoding': 'gzip' } }, res => { const b = []; res.on('data', d => b.push(d)); res.on('end', () => ok({ h: res.headers, b: Buffer.concat(b) })); }));
    assert.strictEqual(r.h['content-encoding'], 'gzip');
    const everything = JSON.parse(zlib.gunzipSync(r.b));
    assert.strictEqual(everything.entries.length, shown.length);
    assert.ok(everything.categories.length && everything.pages.length);

    // AI search: needs a solved puzzle, and only adds to the word search.
    const ask = async (q, h = {}) => fetch('http://127.0.0.1:4892/api/v1/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ q }) });
    assert.strictEqual((await ask('screen mirroring for my phone')).status, 403, 'no puzzle, no answer');
    r = await ask('screen mirroring for my phone', { 'X-Proof': await solved() });
    const a = await r.json();
    assert.strictEqual(r.status, 200);
    assert.ok(a.ai && a.results.some(x => x.id === 'scrcpy'));
    assert.ok(!a.results.some(x => x.id === 'fmhy'), 'a draft the AI names stays out');
    assert.strictEqual(r.headers.get('cache-control'), 'no-store');

    // Switched off again: gone.
    doc.settings.apiOn = false; doc.rev = (await (await back('/admin/api/site')).json()).doc.rev;
    await back('/admin/api/site', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) });
    assert.strictEqual((await pub('/')).status, 404);
    assert.ok([404, 405].includes((await ask('x', { 'X-Proof': await solved() })).status));
  } finally { child.kill(); fake.closeAllConnections(); fake.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
