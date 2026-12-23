'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'jfm-copy-'));
process.env.JFM_COPY = HOME; process.env.DATA_DIR = path.join(HOME, 'data');
const copy = require('../src/copy'), store = require('../src/store');
const clone = o => JSON.parse(JSON.stringify(o));
const put = (f, o) => { fs.mkdirSync(path.dirname(path.join(HOME, f)), { recursive: true }); fs.writeFileSync(path.join(HOME, f), JSON.stringify(o)); };
const get = (d, id) => d.entries.find(e => e.id === id);
test.after(() => fs.rmSync(HOME, { recursive: true, force: true }));

test('an update adds new entries next to changes made in the copy', () => {
  // An old copy that has no “comes from” detail yet, with changes of its own.
  const base = store.initial(); delete base.settings.sourceField; base.fields = base.fields.filter(f => f.id !== 'from');
  for (const e of base.entries) delete e.values.from;
  const own = clone(base); own.rev = 12;
  get(own, 'otzaria').summary = 'My own line'; own.settings.tagline = 'Mine'; own.entries = own.entries.filter(e => e.id !== 'scrcpy');
  own.entries.push({ ...clone(own.entries[0]), id: 'my-thing', name: 'My thing' });
  const fresh = store.initial(); fresh.rev = 5;
  fresh.entries.push({ ...clone(fresh.entries[0]), id: 'brand-new', name: 'Brand new' });
  get(fresh, 'zayit').summary = 'Corrected'; get(fresh, 'otzaria').keywords = 'new words'; fresh.settings.footer = 'New footer';
  put('data/site.json', own); put('data/base.json', base); put('data/arrived.json', { version: '1' });
  put('starter/site.json', fresh); put('app/version.json', { version: '2' });
  copy.arrive();
  const d = store.load();
  assert.deepStrictEqual(store.validate(d), []);
  assert.ok(get(d, 'brand-new') && get(d, 'my-thing') && !get(d, 'scrcpy'));
  assert.strictEqual(get(d, 'otzaria').summary, 'My own line');
  assert.strictEqual(get(d, 'otzaria').keywords, 'new words');
  assert.strictEqual(get(d, 'zayit').summary, 'Corrected');
  assert.deepStrictEqual(get(d, 'sefaria').values.from, ['mixed']);
  assert.ok(d.fields.filter(f => f.id === 'from').length === 1 && d.settings.tagline === 'Mine' && d.settings.footer === 'New footer');
  assert.ok(copy.view().changed && /1 new entry was added/.test(copy.view().message), copy.view().message);
  assert.strictEqual(store.history().length > 0, true);
});
test('the next update starts from the right place, and an untouched copy just follows', () => {
  const fresh = JSON.parse(fs.readFileSync(path.join(HOME, 'starter/site.json')));
  fresh.entries = fresh.entries.filter(e => e.id !== 'brand-new' && e.id !== 'zayit');
  put('starter/site.json', fresh); put('app/version.json', { version: '3' });
  copy.arrive();
  const d = store.load();
  assert.ok(!get(d, 'brand-new') && !get(d, 'zayit') && get(d, 'my-thing') && !get(d, 'scrcpy') && get(d, 'otzaria').summary === 'My own line');
  assert.ok(copy.act({ what: 'fresh' }).ok && !copy.view().changed);
});

test('new menu links reach a copy, lost ones come back once, and deleted ones stay deleted', () => {
  const base = { menu: [{ label: 'A', url: '/a/' }, { label: 'B', url: '/b/' }] }, own = { menu: [{ label: 'Mine', url: '/a/' }] };
  const fresh = { menu: [{ label: 'A', url: '/a/' }, { label: 'B', url: '/b/' }, { label: 'A', url: '/a/', bottom: true }] };
  assert.deepStrictEqual(copy.join(base, own, fresh).menu.map(m => m.label + (m.bottom ? '-' : '')), ['Mine', 'A-']);
  assert.deepStrictEqual(copy.join({ menu: [] }, own, fresh).menu.map(m => m.label + (m.bottom ? '-' : '')), ['Mine', 'B', 'A-']);
});
