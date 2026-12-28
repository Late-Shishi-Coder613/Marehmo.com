'use strict';
// The command-line tool (cli/marehmocom.py) against a real server on a private test copy. Skipped without python3.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, spawnSync } = require('child_process');

const PY = spawnSync('python3', ['--version']).status === 0;
const CLI = path.join(__dirname, '../cli/marehmocom.py');

test('the command-line tool and its pip package have the same version', () => {
  const v = f => (/^(?:VERSION = |version = )"([0-9.]+)"/m.exec(fs.readFileSync(path.join(__dirname, '../cli', f), 'utf8')) || [])[1];
  assert.ok(v('marehmocom.py') && v('marehmocom.py') === v('pyproject.toml'));
});

test('the command-line tool',{ skip: !PY && 'no python3' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-')), home = path.join(dir, 'home'), data = path.join(dir, 'data');
  fs.mkdirSync(home); fs.mkdirSync(data);
  const child = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], { env: { ...process.env, PORT: '4893', PUBLIC_PORT: '4894', HOST: '127.0.0.1', DATA_DIR: data, ADMIN_PASSWORD: 'pw', AI_URL: '', SMTP_PASSWORD: '' }, stdio: 'ignore' });
  const env = { ...process.env, HOME: home, USERPROFILE: home, MAREHMO_URL: 'http://127.0.0.1:4894', PAGER: 'cat', NO_COLOR: '1' };
  const mm = (...a) => new Promise(ok => { const p = spawn('python3', ['-I', CLI, ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let o = '', e = ''; p.stdout.on('data', d => { o += d; }); p.stderr.on('data', d => { e += d; }); p.on('close', code => ok({ code, out: o, err: e })); });
  const json = async (...a) => { const r = await mm('--json', ...a); assert.strictEqual(r.code, 0, r.err); return JSON.parse(r.out); };
  const auth = { Authorization: 'Basic ' + Buffer.from('a:pw').toString('base64') };
  try {
    for (let i = 0; i < 100; i++) { try { await fetch('http://127.0.0.1:4894/'); break; } catch { await new Promise(r => setTimeout(r, 50)); } }
    let r = await mm('search', 'zmanim');
    assert.strictEqual(r.code, 1, 'the API is off on the public site');
    assert.match(r.err, /no API turned on/);
    const doc = (await (await fetch('http://127.0.0.1:4893/admin/api/site', { headers: auth })).json()).doc;
    doc.settings.apiOn = true;
    await fetch('http://127.0.0.1:4893/admin/api/site', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(doc) });

    // Searching and reading: the same as the API.
    const api = await (await fetch('http://127.0.0.1:4894/api/v1/search?q=zmanim&limit=5')).json();
    assert.deepStrictEqual((await json('search', 'zmanim', '-n', '5')).results.map(x => x.id), api.results.map(x => x.id));
    r = await mm('search', 'zmanim', '-n', '3');
    assert.strictEqual(r.code, 0, r.err);
    assert.ok(r.out.includes(api.results[0].id) && /found/.test(r.out));
    const id = api.results[0].id;
    r = await mm('show', id);
    assert.ok(r.code === 0 && r.out.includes('Details') && r.out.includes('/e/' + id + '/'), r.err);
    assert.strictEqual((await json('show', id)).id, id);
    assert.strictEqual((await mm('show', 'qqqzzzxxvv')).code, 1);
    const withReadme = (await json('list', '--all')).results.map(x => x.id);
    let rid = null;
    for (const x of withReadme) { const e = await (await fetch('http://127.0.0.1:4894/api/v1/entries/' + x)).json(); if (e.readme) { rid = x; break; } }
    if (rid) { r = await mm('readme', rid); assert.ok(r.code === 0 && /License|permission/.test(r.out), r.err); }
    r = await json('list', '--cat', doc.categories[0].id);
    assert.ok(r.results.every(x => x.categories.includes(doc.categories[0].id)));
    assert.ok((await mm('cats')).out.includes(doc.categories[0].id));
    assert.ok((await mm('ideas')).out.includes('mm vote'));
    assert.ok((await mm('page', 'about')).out.length > 100);
    assert.match((await mm('version')).out, /marehmocom \d+\.\d+\.\d+/);

    // Nothing is kept until someone says yes (here: no terminal, so never asked).
    r = await mm('like', id);
    assert.strictEqual(r.code, 0, r.err);
    assert.ok(!fs.existsSync(path.join(home, '.marehmo')), 'no file without a yes');
    let counts = await (await fetch('http://127.0.0.1:4894/api/v1/counts')).json();
    assert.strictEqual(counts['e:' + id], 1);
    await mm('like', id, '--undo');
    counts = await (await fetch('http://127.0.0.1:4894/api/v1/counts')).json();
    assert.ok(!counts['e:' + id]);

    // With a yes (the file exists): likes are remembered, so a second like does nothing.
    fs.mkdirSync(path.join(home, '.marehmo'));
    fs.writeFileSync(path.join(home, '.marehmo', 'config.json'), '{}');
    await mm('like', id); await mm('like', id);
    counts = await (await fetch('http://127.0.0.1:4894/api/v1/counts')).json();
    assert.strictEqual(counts['e:' + id], 1, 'liked once');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(home, '.marehmo', 'config.json'))).liked, ['e:' + id]);

    // Messages arrive as the site's own do.
    r = await mm('fix', id, '--text', 'a test from the cli', '--reason', 'Something is missing');
    assert.strictEqual(r.code, 0, r.err);
    await mm('suggest', 'A test idea', '--link', 'https://example.com');
    const msgs = await (await fetch('http://127.0.0.1:4893/admin/api/reports', { headers: auth })).json();
    const list = Array.isArray(msgs) ? msgs : msgs.reports || [];
    assert.ok(list.some(m => m.kind === 'report' && m.page === `/e/${id}/` && m.text === 'a test from the cli' && m.reason === 'Something is missing'));
    assert.ok(list.some(m => m.kind === 'suggest' && m.idea === 'A test idea' && m.link === 'https://example.com'));
    assert.ok(list.every(m => !m.contact));

    // The offline copy: everything still readable with no server.
    r = await mm('sync');
    assert.strictEqual(r.code, 0, r.err);
    env.MAREHMO_URL = 'http://127.0.0.1:4899';
    r = await mm('show', id);
    assert.ok(r.code === 0 && r.out.includes('Details'), r.err);
    assert.ok((await json('search', 'zmanim')).results.length > 0);
    r = await mm('like', api.results[1].id);
    assert.match(r.out, /Saved/);
    env.MAREHMO_URL = 'http://127.0.0.1:4894';
    await mm('cats');
    counts = await (await fetch('http://127.0.0.1:4894/api/v1/counts')).json();
    assert.strictEqual(counts['e:' + api.results[1].id], 1, 'sent once back online');

    r = await mm('forget');
    assert.ok(!fs.existsSync(path.join(home, '.marehmo')), 'forget deletes it all');
  } finally { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
});
