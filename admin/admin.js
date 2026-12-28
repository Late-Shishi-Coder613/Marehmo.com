(async function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') n[k] = v;
      else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v);
    }
    n.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
    return n;
  };
  const api = async (p, data) => {
    const r = await fetch('/admin/api/' + p, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return r.json();
  };
  // Opened in the Edit panel beside a page of the site (admin/inline.js): no menu, and the page is told about changes and saves.
  const EMBED = new URLSearchParams(location.search).has('embed') && window.parent !== window;
  const tell = m => { if (EMBED) window.parent.postMessage(Object.assign({ marehmo: m.what }, m), location.origin); };
  if (EMBED) document.body.classList.add('embed');
  let doc, saved, META, LINKS = {};
  async function loadLinks() { const l = await api('links'); LINKS = Object.fromEntries(l.map(x => [x.url, x])); return l; }
  async function load() { META = await api('site'); await loadLinks(); doc = META.doc; for (const k of ['reportReasons', 'suggestReasons']) if (doc.settings[k] === undefined) doc.settings[k] = META.reasons[k]; saved = JSON.stringify(doc); }
  await load();

  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const slug = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  const unique = (base, list, word) => { base = base || word; let id = base, n = 2; while (list.some(x => x.id === id) || id === 'constructor' || id === 'prototype') id = base + '-' + n++; return id; };
  const isDirty = () => JSON.stringify(doc) !== saved;

  /* ---- Save bar ---- */
  const bar = $('#savebar');
  function dirty() { bar.classList.remove('err'); bar.hidden = !isDirty(); $('#save-text').textContent = 'You have unsaved changes.'; tell({ what: 'dirty', on: isDirty() }); }
  const problem = errors => { bar.hidden = false; bar.classList.add('err'); $('#save-text').replaceChildren('Not saved:', el('ul', {}, errors.map(e => el('li', {}, e)))); };
  async function save() {
    const sent = JSON.stringify(doc);
    let r; try { r = await api('site', doc); } catch { r = { errors: ['The backend is not answering. Check that it is still running.'] }; }
    if (!r.ok) return problem(r.errors);
    doc.rev = r.rev; saved = JSON.stringify(Object.assign(JSON.parse(sent), { rev: r.rev })); dirty(); tabs(); tell({ what: 'saved' });
  }
  $('#save').onclick = save;
  $('#discard').onclick = () => { if (confirm('Throw away everything since your last save?')) { doc = JSON.parse(saved); dirty(); go(); } };
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (isDirty()) save(); } });
  addEventListener('beforeunload', e => { if (isDirty()) e.preventDefault(); });

  /* ---- Form pieces ---- */
  const wrap = (label, help, input) => el('label', { class: 'f' }, el('span', {}, label, help && el('small', {}, help)), input);
  const text = (o, k, label, help, x = {}) => { const i = el('input', Object.assign({ type: 'text', dir: 'auto', value: o[k] ?? '' }, x.attrs)); i.oninput = () => { o[k] = x.number ? +i.value : i.value; x.then && x.then(i); dirty(); }; return wrap(label, help, i); };
  const area = (o, k, label, help, cls = '') => { const i = el('textarea', { class: cls, dir: 'auto', value: o[k] ?? '' }); i.oninput = () => { o[k] = i.value; dirty(); }; return wrap(label, help, i); };
  const select = (o, k, label, opts, help, then) => { const i = el('select', {}, opts.map(([v, l]) => el('option', { value: v, selected: String(o[k] ?? '') === v }, l))); i.onchange = () => { o[k] = i.value; dirty(); then && then(); }; return wrap(label, help, i); };
  const check = (o, k, label, help, then) => { const i = el('input', { type: 'checkbox', checked: !!o[k] }); i.onchange = () => { o[k] = i.checked; dirty(); then && then(); }; return el('label', { class: 'check' }, i, el('span', {}, label, help && el('small', {}, help))); };
  const many = (get, set, opts) => el('div', { class: 'checks' }, opts.map(([v, l]) => { const i = el('input', { type: 'checkbox', checked: get().includes(v) }); i.onchange = () => { const a = get().filter(x => x !== v); if (i.checked) a.push(v); set(a); dirty(); }; return el('label', {}, i, el('span', {}, l)); }));
  const btn = (label, fn, cls = 'btn ghost') => el('button', { type: 'button', class: cls, onclick: fn }, label);
  const box = (title, ...kids) => el('section', { class: 'box' }, title && el('h2', {}, title), kids);
  const show = (...kids) => { $('#main').replaceChildren(...kids.flat().filter(Boolean)); };
  const heading = (t, p) => [el('h1', {}, t), el('p', {}, p)];
  function movers(list, i, redraw, onDelete) {
    const move = d => { const [x] = list.splice(i, 1); list.splice(i + d, 0, x); dirty(); redraw(); };
    const n = list[i].name || list[i].label || list[i].title || 'item';
    return [el('button', { type: 'button', class: 'mini', 'aria-label': `Move ${n} up`, disabled: i === 0, onclick: () => move(-1) }, '↑'),
      el('button', { type: 'button', class: 'mini', 'aria-label': `Move ${n} down`, disabled: i === list.length - 1, onclick: () => move(1) }, '↓'),
      el('button', { type: 'button', class: 'mini del', 'aria-label': `Delete ${n}`, onclick: () => { if (onDelete()) { list.splice(i, 1); dirty(); redraw(); } } }, 'Delete')];
  }

  /* ---- Entries ---- */
  const normUrl = u => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const normName = n => String(n || '').toLowerCase().replace(/[^a-z0-9\u05d0-\u05ea]/g, '');
  let ef = { q: '', cat: '', state: '' };
  function entries() {
    const holder = el('div', { class: 'rows' });
    const count = el('p', { class: 'muted' });
    const draw = () => {
      const q = ef.q.toLowerCase();
      const es = doc.entries.filter(e => (!q || (e.name + ' ' + e.summary + ' ' + e.keywords + ' ' + e.url).toLowerCase().includes(q)) && (!ef.cat || e.cats.includes(ef.cat)) &&
        (!ef.state || (ef.state === 'draft' && e.status !== 'published') || (ef.state === 'odds' && e.lane === 'odds') || (ef.state === 'featured' && e.featured) || (ef.state === 'broken' && (LINKS[e.url] || {}).verdict === 'dead') || (ef.state === 'unchecked' && (Date.now() - new Date([e.checked || '', /works/.test((LINKS[e.url] || {}).verdict) ? LINKS[e.url].checked || '' : ''].sort().pop() || 0)) > 180 * 864e5))).sort((a, b) => a.name.localeCompare(b.name));
      count.textContent = `${es.length} of ${doc.entries.length} entries`;
      holder.replaceChildren(...es.map(e => el('div', { class: 'row' }, el('button', { type: 'button', class: 'name', onclick: () => { location.hash = 'entries/' + e.id; } }, el('strong', {}, e.name || '(no name)'), el('small', {}, e.summary)), e.status !== 'published' && el('span', { class: 'chip chip-paid' }, 'Draft'), e.lane === 'odds' && el('span', { class: 'chip' }, 'Odds and ends'), e.featured && el('span', { class: 'chip chip-yes' }, 'Featured'))));
    };
    const q = el('input', { type: 'search', placeholder: 'Find an entry', 'aria-label': 'Find an entry', value: ef.q, oninput: () => { ef.q = q.value; draw(); } });
    const sel = (k, label, opts) => { const s = el('select', { 'aria-label': label, onchange: () => { ef[k] = s.value; draw(); } }, opts.map(([v, l]) => el('option', { value: v, selected: ef[k] === v }, l))); return s; };
    draw();
    show(el('div', { class: 'head' }, el('h1', {}, 'Entries'), btn('Update everything', () => { location.hash = 'update'; }), btn('Add an entry', () => {
      const id = unique('new-entry', doc.entries, 'entry');
      doc.entries.push({ id, name: '', url: '', cats: [], summary: '', body: '', keywords: '', status: 'draft', lane: 'main', featured: false, added: today(), checked: today(), values: {} });
      dirty(); location.hash = 'entries/' + id;
    }, 'btn')), el('div', { class: 'tools' }, q, sel('cat', 'Category', [['', 'All categories']].concat(doc.categories.map(c => [c.id, c.name]))), sel('state', 'Show', [['', 'Everything'], ['draft', 'Drafts'], ['featured', 'Featured'], ['odds', 'Odds and ends'], ['unchecked', 'Link not checked in 6 months'], ['broken', 'Link not working']])), count, holder);
  }

  function fieldInput(f, v, e) {
    const proxy = { get x() { return v[f.id] ?? ''; }, set x(n) { if (n === '') delete v[f.id]; else v[f.id] = n; } };
    const name = f.label + (f.hidden ? ' (hidden on the site)' : '');
    const listOf = () => Array.isArray(v[f.id]) ? v[f.id] : v[f.id] ? [v[f.id]] : [];
    const setList = a => { if (a.length) v[f.id] = a; else delete v[f.id]; };
    if (f.type === 'bool') return select(proxy, 'x', name, [['', 'Not known'], ['yes', 'Yes'], ['no', 'No']], f.help);
    if (f.type === 'choice') return select(proxy, 'x', name, [['', 'Not set']].concat(f.options.map(o => [o.id, o.label])), f.help);
    if (f.type === 'multi') return el('div', { class: 'f' }, el('span', {}, name, f.help && el('small', {}, f.help)), many(listOf, setList, f.options.map(o => [o.id, o.label])));
    if (f.type === 'tags') { const i = el('input', { type: 'text', value: listOf().join(', ') }); i.oninput = () => { setList([...new Set(i.value.split(',').map(s => s.trim()).filter(Boolean))]); dirty(); }; return wrap(name, f.help || 'Separate with commas', i); }
    if (f.type === 'entries') return picker(name, f.help, listOf, setList, e && e.id);
    if (f.type === 'matrix') {
      const web = f.id === doc.settings.webFilterField, said = o => { const g = x => (META.answers || {})[`w:${e.id}:${o.id}:${x}`] || 0; return web && e && g('y') + g('n') ? ` (${g('y')} yes, ${g('n')} no)` : ''; };
      const row = o => {
        const cur = () => (v[f.id] || {})[o.id] || {};
        const put = p => { const m = Object.assign({}, v[f.id]), r = Object.assign({}, cur(), p); if (r.s) m[o.id] = r; else delete m[o.id]; if (Object.keys(m).length) v[f.id] = m; else delete v[f.id]; dirty(); };
        const s = el('select', { 'aria-label': o.label + ' status' }, [['', web ? 'Automatic' : 'Untested'], ['works', 'Works'], ['partly', 'Sometimes works'], ['blocked', 'Doesn’t work']].map(([a, b]) => el('option', { value: a, selected: (cur().s || '') === a }, b)));
        const d = el('input', { type: 'text', placeholder: 'Date tested', 'aria-label': o.label + ' date tested', value: cur().d || '', oninput: () => put({ d: d.value }) });
        const n = el('input', { type: 'text', placeholder: 'Note', 'aria-label': o.label + ' note', value: cur().n || '', oninput: () => put({ n: n.value }) });
        s.onchange = () => { if (s.value && !d.value) d.value = today(); put({ s: s.value, d: d.value, n: n.value }); };
        return el('div', { class: 'tri' }, el('span', {}, o.label + said(o)), s, d, n);
      };
      return el('div', { class: 'f' }, web && e && select(e, 'filtering', 'Can a web filter make a difference to it?', [['', 'Work it out from the details'], ['yes', 'Yes, ask people'], ['no', 'No, leave the filter part out']], 'If it never goes online, any filter lets it through and the page doesn’t ask.'), el('span', {}, name, el('small', {}, web ? 'Leave these on “Automatic”, which goes by what visitors say, unless you are sure yourself. What you pick here counts over their answers.' : f.help || '')), f.options.map(row));
    }
    return text(proxy, 'x', name, f.help, { attrs: f.type === 'number' ? { type: 'number', step: 'any' } : f.type === 'date' ? { type: 'date' } : f.type === 'url' ? { type: 'url', placeholder: 'https://', dir: 'ltr' } : {} });
  }
  function picker(label, help, get, set, self) {
    const holder = el('div');
    const draw = () => {
      const ids = get();
      const s = el('select', { 'aria-label': 'Add to ' + label }, el('option', { value: '' }, 'Add an entry…'), doc.entries.filter(e => e.id !== self && !ids.includes(e.id)).sort((a, b) => a.name.localeCompare(b.name)).map(e => el('option', { value: e.id }, e.name)));
      s.onchange = () => { if (s.value) { set(ids.concat(s.value)); dirty(); draw(); } };
      const shift = (i, d) => { const a = ids.slice(); const [x] = a.splice(i, 1); if (d !== null) a.splice(i + d, 0, x); set(a); dirty(); draw(); };
      holder.replaceChildren(el('div', { class: 'rows' }, ids.map((id, i) => { const n = (doc.entries.find(e => e.id === id) || { name: id + ' (missing)' }).name; return el('div', { class: 'row' }, el('span', { class: 'name' }, n), el('button', { type: 'button', class: 'mini', 'aria-label': `Move ${n} up`, disabled: !i, onclick: () => shift(i, -1) }, '↑'), el('button', { type: 'button', class: 'mini del', 'aria-label': `Remove ${n}`, onclick: () => shift(i, null) }, 'Remove')); })), s);
    };
    draw();
    return el('div', { class: 'f' }, el('span', {}, label, help && el('small', {}, help)), holder);
  }

  const gh = u => /^https?:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+/i.test(u || '');
  const repoUrl = e => [e.values.source, e.url].find(gh) || '';
  function readmeBox(e) {
    const holder = box('The project’s own README');
    const msg = el('p', { role: 'status' });
    const say = t => { msg.textContent = t; };
    async function draw() {
      const url = repoUrl(e);
      if (!url) { holder.replaceChildren(el('h2', {}, 'The project’s own README'), el('p', { class: 'muted' }, 'None found. Put a GitHub link in “Official link” or “Source code” to use one. Until then, visitors see the write-up below.')); return; }
      const r = await api('readme?url=' + encodeURIComponent(url));
      const get = btn(r.fetched ? 'Get the latest version' : 'Get the README', async () => { get.disabled = true; say('Fetching…'); const x = await api('readme', { url }); say(x.ok ? 'Done.' : x.errors.join(' ')); if (x.ok) draw(); get.disabled = false; });
      const perm = el('input', { type: 'checkbox', checked: !!r.permission, onchange: async () => { const x = await api('readme', { url, permission: perm.checked }); if (x.ok) draw(); else say(x.errors.join(' ')); } });
      const state = !r.fetched ? 'Not fetched yet.' : !r.shown ? 'Fetched, but not shown: no open license was found, so copying it needs the author’s permission. Visitors get a link to it instead.' : `Fetched on ${r.fetched}. ${r.permission ? 'Used with permission.' : 'License: ' + r.license + '.'}`;
      holder.replaceChildren(el('h2', {}, 'The project’s own README'), el('p', {}, state),
        check({ get x() { return !e.hideReadme; }, set x(v) { if (v) delete e.hideReadme; else e.hideReadme = true; } }, 'x', 'Show it on the page', 'It appears under your write-up.'),
        r.fetched && el('label', { class: 'check' }, perm, el('span', {}, 'I have permission to use it', el('small', {}, 'Tick this only if it is your project or the author agreed. Applies straight away.'))),
        el('p', { class: 'actions' }, get, r.shown && r.md && btn('Copy into the write-up to edit', () => {
          if (!confirm('Add the README’s text to the end of your write-up and stop showing the original?')) return;
          e.body = (e.body.trim() + `\n\n${r.md.trim()}\n\nAdapted from [the project’s README](${/^gitlab:/.test(r.repo) ? `https://gitlab.com/${r.repo.slice(7)}/-` : `https://github.com/${r.repo}`}/blob/HEAD/${r.path})${r.license ? ', license ' + r.license : ''}.`).trim();
          e.hideReadme = true; dirty(); entry(e.id);
        })), msg);
    }
    draw();
    return holder;
  }

  // Websites with no README: their own About page, fetched from the site.
  function aboutBox(e) {
    const holder = box('About page from their website');
    const msg = el('p', { role: 'status' });
    const say = t => { msg.textContent = t; };
    async function draw() {
      if (repoUrl(e)) { holder.replaceChildren(); holder.hidden = true; return; }
      holder.hidden = false;
      const r = await api('about?id=' + encodeURIComponent(e.id));
      const addr = el('input', { type: 'url', value: r.url || '', placeholder: 'Leave empty to look for it on the site' });
      const get = btn(r.fetched ? 'Get it again' : 'Find and get it', async () => { get.disabled = true; say('Fetching…'); const x = await api('about', { id: e.id, url: addr.value }); say(x.ok ? 'Done.' : x.errors.join(' ')); if (x.ok) draw(); get.disabled = false; });
      const perm = el('input', { type: 'checkbox', checked: !!r.permission, onchange: async () => { const x = await api('about', { id: e.id, permission: perm.checked }); if (x.ok) draw(); else say(x.errors.join(' ')); } });
      const state = !r.fetched ? 'Not fetched yet. Websites often have an About page; it can be shown where a README would go.'
        : !r.shown ? `Fetched on ${r.fetched} (${r.size} letters), but not shown: the site gives no open license, so it needs the owner’s permission.`
        : `Fetched on ${r.fetched}. ${r.permission ? 'Used with permission.' : 'License: ' + r.license + '.'}`;
      holder.replaceChildren(el('h2', {}, 'About page from their website'), el('p', {}, state),
        el('label', { class: 'f' }, el('span', {}, 'Address of the About page'), addr),
        check({ get x() { return !e.hideAbout; }, set x(v) { if (v) delete e.hideAbout; else e.hideAbout = true; } }, 'x', 'Show it on the page', 'It appears under your write-up, where a README would be.'),
        r.fetched && el('label', { class: 'check' }, perm, el('span', {}, 'I have permission to use it', el('small', {}, 'Tick this only if the site’s owner agreed. Applies straight away.'))),
        el('p', { class: 'actions' }, get, r.fetched && el('a', { href: '/e/' + e.id + '/#about', target: '_blank' }, 'See it on the page'), r.fetched && btn('Remove it', async () => { if (!confirm('Remove the copied About page?')) return; await api('about', { id: e.id, forget: true }); draw(); })), msg);
    }
    draw();
    return holder;
  }

  function entry(id) {
    const e = doc.entries.find(x => x.id === id);
    if (!e) return entries();
    const fresh = !JSON.parse(saved).entries.some(x => x.id === id);
    const dup = el('p', { class: 'warn', hidden: true });
    const dupes = () => {
      const u = normUrl(e.url), n = normName(e.name);
      const hit = doc.entries.filter(x => x !== e && ((u && normUrl(x.url) === u) || (n.length > 2 && normName(x.name) === n)));
      dup.hidden = !hit.length; dup.textContent = hit.length ? 'This may already be listed as: ' + hit.map(x => x.name).join(', ') : '';
    };
    const addr = text(e, 'id', 'Web address name', 'The end of this entry’s page address. Changing it breaks old links to the page.', { attrs: { dir: 'ltr' } });
    $('input', addr).onchange = ev => {
      const next = ev.target.value; e.id = next;
      for (const x of doc.entries) for (const f of doc.fields.filter(f => f.type === 'entries')) if (Array.isArray(x.values[f.id])) x.values[f.id] = x.values[f.id].map(y => y === id ? next : y);
      for (const h of doc.home.concat(doc.explore)) { if (Array.isArray(h.entries)) h.entries = h.entries.map(y => y === id ? next : y); }
      id = next; history.replaceState(null, '', '#entries/' + next); dirty();
    };
    let auto = fresh;
    const name = text(e, 'name', 'Name', '', { then: () => {
      dupes();
      if (auto) { const n = unique(slug(e.name), doc.entries.filter(x => x !== e), 'entry'); e.id = id = n; $('input', addr).value = n; history.replaceState(null, '', '#entries/' + n); }
    } });
    $('input', addr).addEventListener('input', () => { auto = false; });
    const url = text(e, 'url', 'Official link', '', { attrs: { type: 'url', placeholder: 'https://', dir: 'ltr' }, then: dupes });
    show(el('p', {}, el('a', { href: '#entries' }, '← All entries')),
      el('div', { class: 'head' }, el('h1', {}, e.name || 'New entry'), el('span', { class: 'actions' }, e.status === 'published' && !fresh && el('a', { class: 'btn ghost', href: `/e/${e.id}/`, target: '_blank' }, 'View page'), btn('Delete', () => { if (confirm(`Delete “${e.name || 'this entry'}”? You can get it back from History after saving.`)) { doc.entries.splice(doc.entries.indexOf(e), 1); dirty(); location.hash = 'entries'; } }))),
      box('The basics', name, url, dup, text(e, 'summary', 'One-line summary', 'Shown in every list. Say what it does for the person.'), el('div', { class: 'f' }, el('span', {}, 'Categories', el('small', {}, 'The first one you tick is the main one.')), many(() => e.cats, a => { e.cats = a; }, doc.categories.map(c => [c.id, c.name]))),
        text(e, 'keywords', 'Search words', 'Other spellings and words people may type. Not shown on the site.'), area(e, 'asks', 'Problems it solves', 'One per line, the way somebody would ask, like “send a file to somebody with a filter”. Search uses these. Not shown on the site.')),
      box('Where it shows', el('div', { class: 'two' }, select(e, 'status', 'Status', [['published', 'Published'], ['draft', 'Draft (only you see it)']]), select(e, 'lane', 'Section', [['main', 'Main list'], ['odds', 'Odds and ends (less useful)']])), check(e, 'featured', 'Featured', 'Can appear in “Featured” homepage sections.')),
      box('Details', doc.fields.map(f => fieldInput(f, e.values, e))),
      readmeBox(e),
      aboutBox(e),
      box('Full page', area(e, 'body', 'Write-up', 'Use ## for a heading, - for a list, **bold**, [text](https://link) and ``` around code.', 'tall mono')),
      box('Housekeeping', el('div', { class: 'two' }, text(e, 'added', 'Added on', '', { attrs: { type: 'date' } }), text(e, 'checked', 'Link last checked', '', { attrs: { type: 'date' } })), addr));
    dupes();
  }

  /* ---- Simple lists with an editor ---- */
  function listScreen(o) {
    const list = doc[o.key];
    const redraw = () => listScreen(o);
    show(el('div', { class: 'head' }, el('h1', {}, o.title), btn(o.addLabel, () => { const x = o.make(); list.push(x); dirty(); location.hash = `${o.tab}/${x.id}`; }, 'btn')), el('p', { class: 'muted' }, o.help),
      el('div', { class: 'rows' }, list.map((x, i) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'name', onclick: () => { location.hash = `${o.tab}/${x.id}`; } }, el('strong', {}, x.name || x.label || x.title || '(no name)'), el('small', {}, o.sub(x))), x.hidden && el('span', { class: 'chip' }, 'Hidden'), movers(list, i, redraw, () => confirm(o.warn(x)))))));
  }
  // A brand-new item takes its web address from the name you type. After the first save it stays put.
  const follow = (o, key, tab, word) => { const fresh = !JSON.parse(saved)[key].some(x => x.id === o.id); return { then: i => { if (!fresh) return; o.id = unique(slug(i.value), doc[key].filter(x => x !== o), word); history.replaceState(null, '', `#${tab}/${o.id}`); } }; };
  const back = (tab, label) => el('p', {}, el('a', { href: '#' + tab }, '← ' + label));
  const plural = (n, w) => `${n} ${n === 1 ? w : w === 'entry' ? 'entries' : w + 's'}`;

  function categories(id) {
    const c = id && doc.categories.find(x => x.id === id);
    if (!c) return listScreen({ key: 'categories', tab: 'categories', title: 'Categories', addLabel: 'Add a category', help: 'The order here is the order on the site.', make: () => ({ id: unique('category', doc.categories, 'category'), name: 'New category', desc: '', icon: 'box' }),
      sub: x => plural(doc.entries.filter(e => e.cats.includes(x.id)).length, 'entry'), warn: x => `Delete “${x.name}”? ${plural(doc.entries.filter(e => e.cats.includes(x.id)).length, 'entry')} will lose this category, but no entries are deleted.` });
    const icons = el('div', { class: 'checks' }, Object.keys(META.icons).map(k => { const r = el('input', { type: 'radio', name: 'icon', checked: c.icon === k, onchange: () => { c.icon = k; dirty(); } }); const s = document.createElement('span'); s.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${META.icons[k]}</svg>`; return el('label', {}, r, s, k); }));
    show(back('categories', 'All categories'), el('h1', {}, c.name), box('', text(c, 'name', 'Name', '', follow(c, 'categories', 'categories', 'category')), text(c, 'desc', 'Short description', 'Also shown when the mouse rests on the category.'), el('div', { class: 'f' }, el('span', {}, 'Icon'), icons), check(c, 'hidden', 'Hide this category', 'Its entries still show everywhere else.'), check(c, 'off', 'Off until a visitor turns it on', 'It stays in the category list with its own page, but its entries are left out of all other lists. Searches still say how many were hidden.'), el('p', { class: 'muted small' }, `Page address: /c/${c.id}/`)));
  }

  const TYPES = [['choice', 'Choose one'], ['multi', 'Choose several'], ['bool', 'Yes / No'], ['tags', 'Free tags'], ['text', 'Short text'], ['url', 'Link'], ['number', 'Number'], ['date', 'Date'], ['matrix', 'Works with… (status per item)'], ['entries', 'Links to other entries']];
  const inUse = f => doc.entries.filter(e => e.values[f.id] !== undefined).length;
  function fields(id) {
    const f = id && doc.fields.find(x => x.id === id);
    if (!f) return listScreen({ key: 'fields', tab: 'fields', title: 'Details and filters', addLabel: 'Add a detail', help: 'Every detail here appears when you edit an entry. Turn on “Use as a filter” and visitors can show only, or exclude, anything by it.', make: () => ({ id: unique('detail', doc.fields, 'detail'), label: 'New detail', type: 'bool', filter: true, card: false, page: true }),
      sub: x => [(TYPES.find(t => t[0] === x.type) || [])[1], x.filter && 'filter', x.card && 'in lists', x.page && 'on entry pages', 'used by ' + plural(inUse(x), 'entry')].filter(Boolean).join(' · '), warn: x => `Delete “${x.label}”? ${plural(inUse(x), 'entry')} use it.` });
    const redraw = () => fields(f.id);
    const hasOpts = ['choice', 'multi', 'matrix'].includes(f.type);
    const uses = o => doc.entries.filter(e => { const v = e.values[f.id]; return f.type === 'matrix' ? v && v[o.id] : Array.isArray(v) ? v.includes(o.id) : v === o.id; }).length;
    const add = el('input', { type: 'text', placeholder: 'New option', 'aria-label': 'New option' });
    const addOpt = () => { const l = add.value.trim(); if (!l) return; f.options.push({ id: unique(slug(l), f.options, 'option'), label: l }); dirty(); redraw(); $('[aria-label="New option"]').focus(); };
    add.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addOpt(); } };
    const flag = (o, k, l) => el('label', {}, el('input', { type: 'checkbox', checked: !!o[k], onchange: e => { if (e.target.checked) o[k] = true; else delete o[k]; dirty(); } }), l);
    const used = inUse(f);
    show(back('fields', 'All details'), el('h1', {}, f.label),
      box('', text(f, 'label', 'Name', 'For example “היימיש געמאכט”.', inUse(f) ? {} : follow(f, 'fields', 'fields', 'detail')),
        used ? el('p', { class: 'muted' }, `Type: ${TYPES.find(t => t[0] === f.type)[1]}. It can’t be changed while ${plural(used, 'entry')} use it.`) : select(f, 'type', 'Type', TYPES, '', () => { if (['choice', 'multi', 'matrix'].includes(f.type)) f.options = f.options || []; redraw(); }),
        text(f, 'help', 'Help text', 'Optional. Visitors see this under the filter.'), text(f, 'tip', 'Explanation on hover', 'Optional. Shown when the mouse rests on this detail. Say what it means in plain words.')),
      box('Where it shows', check(f, 'filter', 'Use as a filter', 'Visitors can pick only, not, or any.'), check(f, 'card', 'Show in lists', 'A small label on each entry. Yes/No details only show when the answer is yes.'), check(f, 'page', 'Show on entry pages'), check(f, 'hidden', 'Hide completely', 'Keeps the information but removes it from the site.')),
      hasOpts && box('Options', el('div', { class: 'rows opts' }, f.options.map((o, i) => el('div', { class: 'row' }, el('input', { type: 'text', dir: 'auto', 'aria-label': 'Option name', value: o.label, oninput: e => { o.label = e.target.value; dirty(); } }), el('input', { type: 'text', dir: 'auto', placeholder: 'Explanation on hover', 'aria-label': 'Explanation on hover', value: o.tip || '', oninput: e => { o.tip = e.target.value; dirty(); } }), f.type !== 'matrix' && flag(o, 'paid', 'Counts as paid'), f.id === doc.settings.deviceField && flag(o, 'universal', 'Fits every device'), f.id === doc.settings.sourceField && flag(o, 'hide', 'Hidden until a visitor allows it'), el('span', { class: 'num small' }, String(uses(o))), movers(f.options, i, redraw, () => !uses(o) || confirm(`${plural(uses(o), 'entry')} use “${o.label}”. Delete it anyway?`))))), el('div', { class: 'tools' }, add, btn('Add option', addOpt))));
  }

  const HOME = [['search', 'Catchphrase and search box'], ['teaser', 'Example searches'], ['invite', 'Inviting people to take part'], ['spotlight', 'One big random pick'], ['popular', 'Most liked'], ['foryou', 'Based on what the visitor liked'], ['collection', 'Hand-picked entries'], ['categories', 'Category list'], ['featured', 'Featured entries'], ['newest', 'Newest entries'], ['random', 'Random entries'], ['ideas', 'Top ideas to vote on'], ['stream', 'Endless list with “show me more”'], ['starred', 'What the visitor liked'], ['tour', 'What the site can do, one screen each'], ['text', 'Text']];
  const NUMBERED = ['featured', 'newest', 'random', 'popular', 'foryou', 'ideas', 'stream'];
  const PARTS = [['search', 'The search, with example questions'], ['filters', 'The filters, with a number that drops'], ['explore', 'The category list'], ['settings', 'A few settings to try'], ['text', 'Words only']];
  function partsOf(h, redraw) {
    if (!Array.isArray(h.parts)) h.parts = [];
    const opts = [['', 'Choose a filter']].concat(...doc.fields.filter(f => f.filter && ['bool', 'choice', 'multi'].includes(f.type)).map(f => f.type === 'bool' ? [[f.id + ':yes', f.label]] : f.options.map(o => [f.id + ':' + o.id, `${f.label}: ${o.label}`])));
    const picks = x => { if (!Array.isArray(x.picks)) x.picks = []; return el('div', {}, el('p', { class: 'muted' }, 'These switch on one after the other while somebody scrolls.'), x.picks.map((p, i) => { const v = { k: p.field ? p.field + ':' + p.option : '' }; return el('div', { class: 'box' }, select(v, 'k', 'Filter', opts, '', () => { [p.field, p.option] = v.k.split(':'); dirty(); }), check(p, 'not', 'Use it as “not these”'), movers(x.picks, i, redraw, () => true)); }), btn('Add a filter', () => { x.picks.push({ field: '', option: '' }); dirty(); redraw(); })); };
    return el('div', {}, el('p', { class: 'muted' }, 'Each part fills the screen and shows something the site can do.'), h.parts.map((x, i) => el('div', { class: 'box' }, select(x, 'show', 'What it shows', PARTS, '', redraw), text(x, 'title', 'Title'), area(x, 'text', 'Text', ''), x.show === 'search' && area(x, 'questions', 'Example questions', 'One on each line. Three is plenty.'), x.show === 'filters' && picks(x), movers(h.parts, i, redraw, () => true))),
      el('p', {}, btn('Add a part', () => { h.parts.push({ show: 'text', title: 'New part', text: '' }); dirty(); redraw(); })));
  }
  const sectionEditor = (key, title, help) => function screen(id) {
    const list = doc[key], h = id && list.find(x => x.id === id);
    if (!h) return listScreen({ key, tab: key, title, addLabel: 'Add a section', help, make: () => ({ id: unique('section', doc.home.concat(doc.explore), 'section'), type: 'collection', title: 'New section', text: '', entries: [], limit: 6 }), sub: x => (HOME.find(t => t[0] === x.type) || [])[1], warn: x => `Delete the section “${x.title}”?` });
    show(back(key, 'All sections'), el('h1', {}, h.title), box('', select(h, 'type', 'What it shows', HOME, '', () => screen(h.id)), text(h, 'title', h.type === 'search' ? 'Catchphrase' : 'Title'), area(h, 'text', h.type === 'text' ? 'Text' : h.type === 'invite' ? 'Button text' : 'Line under the title', h.type === 'text' ? 'Same formatting as entry pages.' : 'Optional.'),
      NUMBERED.includes(h.type) && text(h, 'limit', 'How many', '', { number: true, attrs: { type: 'number', min: 1, max: 100, value: h.limit || 6 } }),
      h.type === 'popular' && el('p', { class: 'muted' }, 'Until visitors have liked three things, this shows your featured entries under the title “Worth a look” instead.'),
      h.type === 'collection' && picker('Entries', 'Shown in this order. Paid and “Odds and ends” entries you pick here always show. Ones hidden because of who made them only show to visitors who allow them.', () => h.entries || [], a => { h.entries = a; }), h.type === 'invite' && area(h, 'intro', 'Text under the title', ''), h.type === 'invite' && area(h, 'items', 'What people can do', 'One on each line, like this: Title | Explanation'), h.type === 'teaser' && area(h, 'terms', 'Example searches', 'One on each line. Four of them show at a time, and clicking one searches for it.'), h.type === 'tour' && partsOf(h, () => screen(h.id)), check(h, 'hidden', 'Hide this section')));
  };
  const home = sectionEditor('home', 'Homepage', 'Keep this short. Everything else belongs on Explore.');
  const explore = sectionEditor('explore', 'Explore page', 'The place to wander around. Visitors can hide sections they do not want.');

  /* ---- Ideas board ---- */
  const STATUS = [['open', 'Open for votes'], ['planned', 'Planned'], ['done', 'Done'], ['declined', 'Not doing']];
  let writing = null; // the message an idea is being written from
  async function ideasTab(id) {
    const { ideas, counts } = await api('ideas');
    if (!location.hash.startsWith('#ideas')) return;
    const votes = i => counts['i:' + i.id] || 0;
    const edit = i => {
      const src = i ? null : writing; writing = null;
      const d = Object.assign({ type: 'feature', title: '', text: '', status: 'open', reply: '', entry: '' }, i), msg = el('p', { role: 'status' });
      // These are saved on their own, so they do not touch the main Save bar.
      const inp = (k, label, help, tag = 'input') => { const x = el(tag, { value: d[k], dir: 'auto' }); if (tag === 'input') x.type = 'text'; x.oninput = () => { d[k] = x.value; }; return wrap(label, help, x); };
      const sel = (k, label, opts) => { const x = el('select', {}, opts.map(([v, l]) => el('option', { value: v, selected: d[k] === v }, l))); x.onchange = () => { d[k] = x.value; }; return wrap(label, '', x); };
      show(back('ideas', 'All ideas'), el('h1', {}, i ? i.title : 'New idea'), src && box('What they wrote', el('p', { class: 'muted small' }, 'Only you see this. Write the idea below in your own words, without names or anything else about them.'), el('p', { dir: 'auto' }, el('strong', {}, src.idea)), src.text && el('p', { dir: 'auto', class: 'pre' }, src.text), src.link && el('p', { dir: 'ltr' }, src.link)), box('', inp('title', 'Idea'), inp('text', 'Explanation', 'Optional', 'textarea'), el('div', { class: 'two' }, sel('type', 'Kind', [['feature', 'Something for the site'], ['entry', 'Something to list']]), sel('status', 'Status', STATUS)), inp('reply', 'Your reply', 'Shown under the idea. If you decline one, say why.', 'textarea'), sel('entry', 'Entry that answers it', [['', 'None']].concat(doc.entries.filter(e => e.status === 'published').map(e => [e.id, e.name]).sort((a, b) => a[1].localeCompare(b[1])))),
        el('p', { class: 'actions' }, btn('Save idea', async () => { const r = await api('ideas', d); if (r.ok) { if (src) await api('reports', { id: src.id, what: 'done' }); location.hash = 'ideas'; } else msg.textContent = r.errors.join(' '); }, 'btn'), i && btn('Delete', async () => { if (confirm('Delete this idea and its votes from the board?')) { await api('ideas', { remove: i.id }); location.hash = 'ideas'; } })), msg));
    };
    if (id === 'new') return edit();
    const one = ideas.find(i => i.id === id); if (one) return edit(one);
    show(el('div', { class: 'head' }, el('h1', {}, 'Ideas board'), btn('Add an idea', () => { location.hash = 'ideas/new'; }, 'btn')), el('p', { class: 'muted' }, 'What the public can see and vote on. New suggestions wait under “Messages from visitors” until you put them here.'),
      el('div', { class: 'rows' }, ideas.slice().sort((a, b) => votes(b) - votes(a)).map(i => el('div', { class: 'row' }, el('span', { class: 'num' }, String(votes(i))), el('button', { type: 'button', class: 'name', onclick: () => { location.hash = 'ideas/' + i.id; } }, el('strong', {}, i.title), el('small', {}, i.text)), el('span', { class: 'chip idea-' + i.status }, STATUS.find(s => s[0] === i.status)[1])))));
  }
  function pages(id) {
    const p = id && doc.pages.find(x => x.id === id);
    if (!p) return listScreen({ key: 'pages', tab: 'pages', title: 'Pages', addLabel: 'Add a page', help: 'Extra pages such as About. Add a page to the menu to make it easy to find.', make: () => ({ id: unique('page', doc.pages, 'page'), title: 'New page', body: '' }), sub: x => `/p/${x.id}/`, warn: x => `Delete the page “${x.title}”?` });
    const a = text(p, 'id', 'Web address name', '', { attrs: { dir: 'ltr' } }); $('input', a).onchange = () => history.replaceState(null, '', '#pages/' + p.id);
    show(back('pages', 'All pages'), el('h1', {}, p.title), box('', text(p, 'title', 'Title'), area(p, 'body', 'Text', 'Use ## for a heading, - for a list, **bold** and [text](https://link).', 'tall mono'), check(p, 'askEach', 'A button under each heading', 'Visitors can answer one part, and their message tells you which part it was about.'), a));
  }
  function menu() {
    show(heading('Menu', 'Links at the top or bottom of every page. Suggest and Settings are always at the top. To show a link in both places, add it twice.'), el('div', { class: 'rows opts' }, doc.menu.map((m, i) => el('div', { class: 'row' }, el('input', { type: 'text', dir: 'auto', 'aria-label': 'Name', value: m.label, oninput: e => { m.label = e.target.value; dirty(); } }), el('input', { type: 'text', 'aria-label': 'Link', value: m.url, oninput: e => { m.url = e.target.value; dirty(); } }), el('input', { type: 'text', dir: 'auto', placeholder: 'Explanation on hover', 'aria-label': 'Explanation on hover', value: m.tip || '', oninput: e => { m.tip = e.target.value; dirty(); } }), el('label', {}, el('input', { type: 'checkbox', checked: !!m.bottom, onchange: e => { if (e.target.checked) m.bottom = true; else delete m.bottom; dirty(); } }), 'At the bottom'), movers(doc.menu, i, menu, () => true)))),
      el('div', { class: 'tools' }, btn('Add a link', () => { doc.menu.push({ label: 'New link', url: '/browse/' }); dirty(); menu(); })));
  }

  /* ---- Look, wording, defaults ---- */
  function look() {
    const s = doc.settings;
    const of = t => [['', 'None']].concat(doc.fields.filter(f => f.type === t).map(f => [f.id, f.label]));
    show(heading('Name and look', 'Save to see the change on the site.'),
      box('Name', text(s, 'name', 'Site name'), text(s, 'tagline', 'Tagline', 'Shown in browser tabs and search engines.'), text(s, 'footer', 'Footer text'), text(s, 'siteUrl', 'Address of the live site', 'Like https://marehmo.com. Used for search engines and for the picture shown when someone shares a link.'), check(s, 'siteBeta', 'Show a Beta tag next to the name', 'A small yellow tag in the top corner of every page. Turn it off when the site is out of testing.'), check(s, 'apiOn', 'Public API on', 'Answers at /api/v1/ on the live site, for the command-line tool and other programs. Off: only this backend address answers there.')),
      box('Colors and shape', el('div', { class: 'two' }, text(s, 'accentLight', 'Main color, light mode', '', { attrs: { type: 'color' } }), text(s, 'accentDark', 'Main color, dark mode', '', { attrs: { type: 'color' } }), text(s, 'helpColor', '“Suggest” and “Fix or add” buttons', '', { attrs: { type: 'color', value: s.helpColor || '#f5b83d' } }), text(s, 'homeColors', 'Home page background', 'The colors it goes through from top to bottom, with commas between them. Dark ones keep the text readable.', { attrs: { dir: 'ltr' } }), text(s, 'radius', 'Corner roundness', '0 is square, 24 is very round', { number: true, attrs: { type: 'number', min: 0, max: 24 } }), select(s, 'font', 'Font', [['system', 'Clean'], ['serif', 'Book style'], ['mono', 'Typewriter']]))),
      box('Maker names', area(s, 'makerNames', 'Names to show for makers', 'One per line: the account name from the GitHub or GitLab link, then =, then the name to show. For example “TripleU613 = TripleU”. Used in “More by …” on entry pages. An entry’s own “Made by” box can use either name.')),
      box('Language', el('div', { class: 'two' }, text(s, 'lang', 'Language code', 'en, he or yi'), select(s, 'dir', 'Direction', [['ltr', 'Left to right'], ['rtl', 'Right to left']]))),
      box('What visitor settings connect to', el('div', { class: 'two' }, select(s, 'deviceField', '“Your devices” uses', of('multi')), select(s, 'languageField', '“Your languages” uses', of('multi')), select(s, 'webFilterField', '“Your web filter” uses', of('matrix')), select(s, 'sourceField', '“Who it comes from” uses', of('multi')))),
      box('Advanced', area(s, 'customCss', 'Custom CSS', 'Added after the normal styles. Leave empty if unsure.', 'mono')));
  }
  function visitor() {
    const d = doc.visitorDefaults, from = doc.fields.find(f => f.id === doc.settings.sourceField && f.options);
    show(heading('Visitor defaults', 'What a new visitor gets. Anyone can change these for themselves in Settings.'), box('', check(d, 'showPaid', 'Show paid tools'), check(d, 'showOdds', 'Show “Odds and ends”'), check(d, 'smart', 'Search by meaning (AI)'), check(d, 'newTab', 'Open outside links in a new tab')),
      from && box('Who it comes from', el('p', { class: 'muted' }, 'Ticked ones show for everyone. The rest stay hidden until a visitor allows them. Add or rename these under “Details and filters”, and mark entries in the entry editor.'), from.options.map(o => el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !o.hide, onchange: e => { if (e.target.checked) delete o.hide; else o.hide = true; dirty(); } }), el('span', {}, o.label)))),
      box('', el('div', { class: 'two' }, select(d, 'theme', 'Colors', [['system', 'Same as their device'], ['light', 'Light'], ['dark', 'Dark']]), select(d, 'view', 'Layout', [['list', 'List'], ['grid', 'Cards']]), select(d, 'density', 'Spacing', [['comfortable', 'Comfortable'], ['compact', 'Compact']]), select(d, 'size', 'Text size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['huge', 'Very large']]), select(d, 'sort', 'Order', [['name', 'Name'], ['new', 'Newest first'], ['checked', 'Recently checked']]))));
  }
  function wording() {
    show(heading('Wording', 'Change the labels, messages and hover explanations used around the site. Leave a box empty to use the original.'), box('', Object.entries(META.strings).map(([k, v]) => { const i = el('input', { type: 'text', dir: 'auto', placeholder: v, value: doc.strings[k] || '' }); i.oninput = () => { if (i.value) doc.strings[k] = i.value; else delete doc.strings[k]; dirty(); }; return wrap(v, '', i); })));
  }
  function words() { show(heading('Search words', 'Words that mean the same thing. One group per line, separated by commas. Searching for one finds the others.'), box('', area(doc, 'synonyms', 'Groups', '', 'tall'))); }

  /* ---- History and files ---- */
  let open = 0;
  const countOpen = async () => { open = (await api('reports')).filter(r => !r.done).length; tabs(); };
  async function reports() {
    const list = await api('reports');
    open = list.filter(r => !r.done).length; tabs();
    if (location.hash !== '#reports') return;
    const act = (r, what) => async () => { if (what === 'delete' && !confirm('Delete this message for good?')) return; await api('reports', { id: r.id, what }); reports(); };
    const whereFrom = r => {
      const own = r.kind === 'report' || r.kind === 'way', at = own ? r.page + (r.view || '') : r.from, name = own ? r.title : r.fromTitle;
      let asked = ''; try { asked = new URL(at || '/', 'http://x').searchParams.get('q') || ''; } catch { /* no search */ }
      const line = (k, v) => el('div', {}, el('dt', {}, k), el('dd', {}, v));
      return el('dl', { class: 'where' }, line('Page', /^\/(?![/\\])/.test(at || '') ? el('a', { href: at, target: '_blank' }, `${name || at} (${at.split('?')[0]})`) : 'Not known. They opened the page with the form directly, or have JavaScript off.'), r.button && line('Button', r.button), asked && line('Searched for', asked));
    };
    const one = r => { const id = (/^\/e\/([a-z0-9-]+)\/$/.exec(r.page) || [])[1]; return el('section', { class: 'box' }, el('h2', {}, r.kind === 'contact' ? 'Message' : r.kind === 'suggest' ? 'Suggestion' : r.kind === 'way' ? 'Has a way: ' + r.title : 'About: ' + (r.title || r.page)), el('p', { class: 'muted small' }, [r.reason, new Date(r.when).toLocaleString(), r.contact && 'Reach them at: ' + r.contact].filter(Boolean).join(' · ')), whereFrom(r), r.idea && el('p', { dir: 'auto' }, el('strong', {}, r.idea)), /^https?:\/\//i.test(r.link || '') ? el('p', {}, el('a', { href: r.link, target: '_blank', rel: 'noopener noreferrer' }, r.link)) : r.link && el('p', {}, r.link), r.text && el('p', { dir: 'auto', class: 'pre' }, r.text),
      el('p', { class: 'actions' }, r.kind === 'suggest' && !r.done && btn('Write it up as an idea', () => { writing = r; location.hash = 'ideas/new'; }, 'btn'), r.kind === 'suggest' && !r.done && btn('Start an entry from this', () => { const n = unique(slug(r.idea), doc.entries, 'entry'); doc.entries.push({ id: n, name: r.idea, url: /^https?:\/\//i.test(r.link || '') ? r.link : '', cats: [], summary: '', body: r.text || '', keywords: '', status: 'draft', lane: 'main', featured: false, added: today(), checked: today(), values: {} }); dirty(); location.hash = 'entries/' + n; }), id && doc.entries.some(e => e.id === id) && el('a', { class: 'btn', href: '#entries/' + id }, 'Fix this entry'), btn(r.done ? 'Reopen' : 'Mark as done', act(r, r.done ? 'open' : 'done')), btn('Delete', act(r, 'delete')))); };
    const done = list.filter(r => r.done);
    show(heading('Messages from visitors', 'Fixes and additions come from the “Fix or add something” button on each page, new ideas from the Suggest page, and anything else from the Contact page. Messages are deleted by themselves 30 days after you mark them as done, and after 180 days at the latest.'), META.copy && el('p', { class: 'warn' }, 'This is a copy. Real visitors’ messages are only on the real backend and never come here; you only see what was sent from this copy’s own pages.'), open ? list.filter(r => !r.done).map(one) : el('p', {}, 'Nothing new.'), done.length ? el('details', {}, el('summary', {}, `Done (${done.length})`), done.map(one)) : null,
      box('Does it work with your filter?', el('p', { class: 'muted' }, 'Visitors press yes or no on each page, and the site works out the answer.'), el('div', { class: 'two' }, text(doc.settings, 'filterMin', 'How many answers it takes', 'Below this it says there are not enough yet.', { number: true, attrs: { type: 'number', min: 1, max: 1000, value: doc.settings.filterMin || 5 } }), text(doc.settings, 'filterAgree', 'How many percent have to agree', 'That many yes is “Works”, that many no is “Doesn’t work”. In between is “Sometimes works”.', { number: true, attrs: { type: 'number', min: 51, max: 100, value: doc.settings.filterAgree || 80 } }))),
      box('The forms', area(doc.settings, 'suggestReasons', 'Choices on the Suggest page', 'One per line.'), area(doc.settings, 'reportReasons', 'Choices for “Fix or add something”', 'One per line.'), check(doc.settings, 'askContact', 'Ask people how to reach them', 'Off means you never hold anybody’s contact details, but you can’t write back.'), text(doc.settings, 'reportEmail', 'Public email address', 'Optional. Shown on the privacy page, and on copies that can’t send messages. Use one that does not identify you.', { attrs: { type: 'email', dir: 'ltr' } })));
  }

  async function versions() {
    const list = await api('history');
    if (location.hash !== '#history') return;
    show(heading('History', 'Each save keeps the version before it. The last 200 are kept, and going back can itself be undone.'), list.length ? el('div', { class: 'rows' }, list.map(h => el('div', { class: 'row' }, el('span', { class: 'name' }, el('strong', {}, new Date(h.when).toLocaleString()), el('small', {}, 'Version ' + h.rev)), btn('Go back to this', async () => {
      if (isDirty()) return alert('Save or discard your changes first.');
      if (!confirm('Replace the current site with this version?')) return;
      const r = await api('restore', { file: h.file }); if (!r.ok) return problem(r.errors); await load(); dirty(); tabs(); versions();
    })))) : el('p', {}, 'Nothing yet. Older versions appear here after your first save.'));
  }
  function files() {
    const out = el('p', { role: 'status' });
    const f = el('input', { type: 'file', accept: '.json', hidden: true, onchange: async () => { if (!f.files[0]) return; try { const d = JSON.parse(await f.files[0].text()); if (!d || !Array.isArray(d.entries)) throw 0; d.rev = doc.rev; doc = d; dirty(); out.textContent = `Loaded ${d.entries.length} entries. Nothing changes on the site until you press Save.`; } catch { out.textContent = 'That is not a site backup.'; } f.value = ''; } });
    show(heading('Export and backup', 'The finished site can run on any free web host. The backend stays on this computer.'),
      box('Public site', el('p', {}, 'Writes the saved site as plain files into the “dist” folder. It does not put anything online.'), btn('Export the site', async () => { if (isDirty()) { out.textContent = 'Save first, so the export includes your changes.'; return; } const r = await api('build', {}); out.textContent = r.ok ? `Done. ${r.files} files are in ${r.folder}` : r.errors.join(' '); }, 'btn')),
      box('Backup file', el('p', {}, 'Everything in one file: entries, categories, filters and look.'), el('p', { class: 'actions' }, btn('Download a backup', () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(doc, null, 1)], { type: 'application/json' })), download: `site-backup-${today()}.json` }); a.click(); }), btn('Load a backup', () => f.click()), f)), out);
  }

  /* ---- Update everything ---- */
  let watching = 0;
  function updateTab() {
    const me = ++watching, live = () => me === watching && location.hash === '#update';
    const runBox = box(''), sum = el('div', { class: 'tally' }), todo = el('div', {}), full = el('div', {}), news = el('div', {});
    const KIND = { link: 'Checking link', about: 'Updating About page', readme: 'Updating README', pages: 'Checking' };
    const WORD = { works: 'Works', dead: 'Not working', check: 'Needs a person', new: 'Not checked yet' };
    const when = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    let links = [], drawn = '', lastDone = -1, show1 = 'all', find = '', openCard = '';
    const ext = (u, t, cls) => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', dir: 'ltr', class: cls }, t || u);
    const usedBy = l => l.uses.map((u, i) => [i ? ', ' : '', u.id ? el('a', { href: '#entries/' + u.id }, u.name) : u.name, ` (${u.what.toLowerCase()})`]);
    const badge = l => el('span', { class: 'verdict v-' + l.verdict }, WORD[l.verdict]);

    // What a person fills in for one link.
    function answerForm(l) {
      const msg = el('p', { role: 'status', class: 'muted' }), note = el('input', { type: 'text', dir: 'auto', value: (l.human || {}).note || '', placeholder: 'For example: needs a login' });
      const addr = el('input', { type: 'url', dir: 'ltr', value: l.to || '', placeholder: 'https://' });
      const form = el('form', { class: 'newaddr', hidden: true }, wrap('New address', 'It is put in everywhere the old one was used.', addr), el('button', { class: 'btn' }, 'Check and save it'));
      const send = async (data) => {
        if (/address|hide/.test(data.what) && isDirty()) { msg.textContent = 'Save or discard your other changes first (bar at the bottom).'; return; }
        const buttons = [...card.querySelectorAll('button')]; buttons.forEach(b => { b.disabled = true; }); msg.textContent = data.what === 'address' ? 'Checking the new address…' : 'Saving…';
        let r; try { r = await api('links', { url: l.url, note: note.value, ...data }); } catch { r = { ok: false, errors: ['The backend is not answering. Try again.'] }; }
        buttons.forEach(b => { b.disabled = false; });
        if (r.unsure && confirm(`${r.errors[0]}\n\nSave this address anyway?`)) return send({ ...data, sure: true });
        if (!r.ok) { msg.textContent = r.errors.join(' '); return; }
        if (/address|hide/.test(data.what)) { await load(); dirty(); }
        openCard = ''; typed = false; await refresh();
      };
      form.onsubmit = ev => { ev.preventDefault(); send({ what: 'address', to: addr.value }); };
      const entry = l.uses.find(u => u.id && doc.entries.some(e => e.id === u.id && e.url === l.url && e.status === 'published'));
      const card = el('div', { class: 'answer' },
        wrap('Note (optional)', 'Only seen here in the backend.', note),
        el('p', { class: 'actions' }, btn('It works', () => send({ what: 'works' }), 'btn yes'), btn('It’s dead', () => send({ what: 'dead' }), 'btn no'),
          btn('The address changed', () => { form.hidden = !form.hidden; if (!form.hidden) addr.focus(); }),
          entry && btn('Take the entry off the site', () => { if (confirm(`Turn “${entry.name}” into a draft? Visitors will not see it until you publish it again.`)) send({ what: 'hide' }); }),
          l.human && btn('Forget my answer', () => send({ what: 'undo' }))), form, msg);
      return card;
    }
    const card = l => el('li', { class: 'link-card' }, el('div', { class: 'link-top' }, el('div', {}, el('strong', {}, usedBy(l)), el('p', { class: 'why' }, l.note || 'Marked as not working by a person.', l.since && l.since !== l.checked ? ` Not working since ${l.since}.` : ''),
      l.title && el('p', { class: 'muted' }, 'Title of the page it found: “', l.title, '”'), el('p', { class: 'addr' }, ext(l.url)), l.to && el('p', { class: 'addr' }, 'Leads to: ', ext(l.to)), l.human && el('p', { class: 'muted' }, `A person said it ${l.human.works ? 'works' : 'is dead'} on ${l.human.date}.${l.human.note ? ' Note: ' + l.human.note : ''}`)), ext(l.url, 'Open the link', 'btn')), answerForm(l));

    function drawLinks() {
      const of = v => links.filter(l => l.verdict === v), need = of('check'), dead = of('dead'), settled = dead.filter(l => l.human && !l.human.works), fresh = dead.filter(l => !settled.includes(l));
      sum.replaceChildren(...['works', 'dead', 'check', 'new'].filter(v => v !== 'new' || of(v).length).map(v => el('button', { type: 'button', class: 'v-' + v, onclick: () => { show1 = v; drawLinks(); full.scrollIntoView(); } }, el('b', {}, String(of(v).length)), WORD[v])));
      const list = (title, help, ls) => ls.length ? box(`${title} (${ls.length})`, el('p', { class: 'muted' }, help), el('ul', { class: 'found' }, ls.map(card))) : null;
      todo.replaceChildren(...[list('Please check these yourself', 'The checker could not be sure. Open each link, see whether it is the right page, then press what you found.', need),
        list('Not working', 'Put in the new address if there is one, or take the entry off the site. If the link does work for you, say so.', fresh),
        !need.length && !fresh.length && links.some(l => l.checked) && box('', el('p', {}, 'Nothing is waiting for you. Every checked link has an answer.'))].filter(Boolean));
      const rows = el('div', { class: 'rows' }), count = el('p', { class: 'muted' });
      const drawRows = () => {
        const q = find.toLowerCase(), ls = links.filter(l => (show1 === 'all' || l.verdict === show1) && (!q || (l.url + ' ' + l.uses.map(u => u.name).join(' ')).toLowerCase().includes(q)));
        count.textContent = `${ls.length} of ${links.length} links`;
        rows.replaceChildren(...ls.map(l => el('div', { class: 'linkrow' }, el('div', { class: 'row' }, badge(l), el('div', { class: 'name' }, el('span', {}, usedBy(l)), el('small', {}, ext(l.url)), el('small', {}, [l.note, l.human ? `A person said it ${l.human.works ? 'works' : 'is dead'} on ${l.human.date}${l.human.note ? ': ' + l.human.note : ''}.` : '', l.checked ? `Checked ${l.checked}.` : ''].filter(Boolean).join(' '))),
          btn(openCard === l.url ? 'Close' : 'Change', () => { openCard = openCard === l.url ? '' : l.url; drawRows(); })), openCard === l.url && answerForm(l))));
      };
      const q = el('input', { type: 'search', placeholder: 'Find a link', 'aria-label': 'Find a link', value: find, oninput: () => { find = q.value; drawRows(); } });
      const sel = el('select', { 'aria-label': 'Show', onchange: () => { show1 = sel.value; drawRows(); } }, [['all', 'All links'], ...Object.entries(WORD)].map(([v, t]) => el('option', { value: v, selected: v === show1 }, t)));
      drawRows();
      full.replaceChildren(box('Every link', el('div', { class: 'tools' }, q, sel), count, rows));
    }
    async function refresh() { links = await loadLinks(); if (live()) drawLinks(); }
    let typed = false;
    $('#main').oninput = ev => { if (ev.target.closest('.answer')) typed = true; };
    const busy = () => typed || !!openCard || !!document.activeElement.closest('.answer');

    const go1 = data => async () => { try { await api('update', data); } catch { /* the next look shows what is going on */ } look(false); };
    function drawRun(s) {
      const on = s.status === 'running';
      const line = s.stopping ? 'Stopping after this step…'
        : on && s.waiting ? `Paused at ${s.done} of ${s.total}. ${s.waiting.why} Next try: ${new Date(s.waiting.until).toLocaleTimeString([], { timeStyle: 'short' })}.`
        : on ? `${s.done} of ${s.total}. ${s.now ? `${KIND[s.now.k]}: ${s.now.name}${s.now.again ? ' (second try)' : ''}` : ''}`
        : s.status === 'done' ? `Finished ${when(s.finished)}.`
        : s.status === 'stopped' ? `Stopped ${when(s.finished)} at ${s.done} of ${s.total}. What was already updated is kept.`
        : s.status === 'failed' ? `It stopped because of a problem: ${s.error}` : 'Not run yet.';
      runBox.replaceChildren(...[el('p', { role: 'status' }, line), on && el('progress', { max: s.total, value: s.done, 'aria-label': 'Progress' }), el('p', { class: 'actions' }, on ? btn('Stop', go1({ stop: true })) : btn(s.status === 'never' ? 'Update everything' : 'Update everything again', go1({}), 'btn')),
        on && el('p', { class: 'muted' }, 'You can close this page or keep working. It runs on the server and picks up where it was after a restart.')].filter(Boolean));
      const rs = s.results || [], item = r => el('li', {}, r.id ? el('a', { href: '#entries/' + r.id }, r.name) : el('strong', {}, r.name), el('span', {}, r.text || (r.k === 'pages' ? 'Every page opens and every link between them works.' : 'Already up to date.')));
      const list = (title, help, ls) => ls.length ? box(`${title} (${ls.length})`, help && el('p', { class: 'muted' }, help), el('ul', { class: 'found' }, ls.map(item))) : null;
      const same = rs.filter(r => r.level === 'ok');
      news.replaceChildren(...[list('Problems with READMEs, About pages or this site', 'Nothing was removed. The copies we had are kept.', rs.filter(r => r.level === 'bad' || r.level === 'look')), list('Updated', 'New versions now on the site.', rs.filter(r => r.level === 'changed')),
        same.length && el('details', { class: 'box' }, el('summary', {}, `Already up to date (${same.length})`), el('ul', { class: 'found' }, same.map(item)))].filter(Boolean));
    }
    async function look(again = true) {
      let s = null; try { s = await api('update'); } catch { /* server restarting */ }
      if (!live()) return;
      if (s) {
        const j = JSON.stringify(s);
        if (j !== drawn) { drawn = j; drawRun(s); }
        // New results come in while it runs, but never redraw under someone who is filling in an answer.
        if (s.done !== lastDone && !busy()) { lastDone = s.done; await refresh().catch(() => { lastDone = -1; }); }
      } else { drawn = ''; runBox.replaceChildren(el('p', { role: 'status' }, 'The backend is not answering. Trying again…')); }
      if (again && live()) setTimeout(look, !s || s.status === 'running' ? 1500 : 5000);
    }
    show(heading('Update everything', 'Checks that every link still works, gets the latest READMEs, documents and About pages, then checks every page of this site. Your own writing is never changed.'), runBox, sum, todo, news, full);
    look();
  }

  /* ---- Updates for a copy on another computer ---- */
  function copyTab() {
    const me = ++watching, live = () => me === watching && location.hash === '#copy';
    const status = el('p', { role: 'status' }), code = el('p', { class: 'beamcode' }), ver = el('p', { class: 'muted' }), mine = el('div', {}), back = el('p', { class: 'actions' });
    let begun = '', drawn = '';
    const act = async data => {
      if (isDirty()) { status.textContent = 'Save or discard your changes first (bar at the bottom).'; return null; }
      let r; try { r = await api('copy', data); } catch { r = { ok: false, errors: ['The backend is not answering.'] }; }
      if (!r.ok) status.textContent = r.errors.join(' ');
      return r.ok;
    };
    const c = el('input', { type: 'text', maxlength: 6, autocomplete: 'off', spellcheck: 'false', dir: 'ltr', 'aria-label': 'JustBeamIt code', required: true });
    const form = el('form', { class: 'codeform', onsubmit: ev => { ev.preventDefault(); act({ what: 'get', code: c.value }); } }, c, el('button', { class: 'btn' }, 'Get update'));
    const f = el('input', { type: 'file', accept: '.zip', hidden: true, onchange: () => { const x = f.files[0]; if (!x) return; const r = new FileReader(); r.onload = () => { act({ what: 'file', data: String(r.result).split(',')[1] }); f.value = ''; }; r.readAsDataURL(x); } });
    show(heading('Updates for this copy', 'This backend is a copy for trying things out. Nothing you do here changes the real site.'), ver, box('', status, code),
      box('Get an update', el('p', {}, 'Type the 6-letter JustBeamIt code you were given. The same code works here or in the offline copy, but only once.'), form, el('p', { class: 'muted' }, 'Downloaded the file yourself from justbeamit.com? ', btn('Choose the file', () => f.click())), f),
      mine,
      box('Send your changes to the real site', el('p', {}, 'Sends your entries, settings and answers about links, so they can be added to the real site.'), el('p', { class: 'actions' }, btn('Get a code to send them', () => act({ what: 'send' }), 'btn'), el('a', { class: 'btn ghost', href: '/admin/api/copy/changes', download: 'jfm-changes.json' }, 'Save them as a file'))),
      box('Something wrong?', back));
    async function look() {
      let s = null; try { s = await api('copy'); } catch { /* restarting */ }
      if (!live()) return;
      if (!s) { status.textContent = 'Restarting. This takes a few seconds…'; drawn = ''; }
      else if (begun && s.version.version !== begun) return location.reload();
      else if (JSON.stringify(s) !== drawn) {
        drawn = JSON.stringify(s); begun = s.version.version;
        ver.textContent = `Version ${s.version.version}. ${s.version.notes || ''}`;
        status.textContent = s.message || 'Ready.'; status.className = s.error ? 'warn' : ''; code.textContent = s.code; code.hidden = !s.code;
        $('#main').querySelectorAll('.box button').forEach(b => { b.disabled = s.busy; });
        mine.replaceChildren(box('Your experiments', el('p', {}, s.changed ? 'You changed entries or settings here. Updates keep your changes and bring in everything else that is new.' : 'Entries and settings here are the same as the real site’s, so updates bring in new ones by themselves.'),
          s.changed && el('p', { class: 'actions' }, btn('Start over with the real site’s entries', async () => { if (confirm('Replace your entries and settings with the real site’s? Yours stay under History.') && await act({ what: 'fresh' })) location.reload(); }))));
        back.replaceChildren(s.canGoBack ? btn('Go back to the previous version', () => { if (confirm('Go back to the program as it was before the last update? Your entries stay as they are.')) act({ what: 'back' }); }) : 'After your first update you can go back to the previous version here.');
      }
      setTimeout(look, 1000);
    }
    look();
  }

  const TABS = [['entries', 'Entries', id => id ? entry(id) : entries()], ['categories', 'Categories', categories], ['fields', 'Details and filters', fields], null, ['home', 'Homepage', home], ['explore', 'Explore page', explore], ['pages', 'Pages', pages], ['menu', 'Menu', menu], ['look', 'Name and look', look], ['wording', 'Wording', wording], null, ['visitor', 'Visitor defaults', visitor], ['words', 'Search words', words], null, ['reports', 'Messages from visitors', reports], ['ideas', 'Ideas board', ideasTab], ['update', 'Update everything', updateTab], ['history', 'History', versions], ['files', 'Export and backup', files]];
  if (META.copy) TABS.splice(0, 0, ['copy', 'Updates for this copy', copyTab], null);
  // One click puts the yellow Beta tag next to the site name on, or takes it off. With no other changes waiting, it saves at once.
  function betaButton() {
    const on = !!doc.settings.siteBeta;
    return el('button', { type: 'button', class: 'btn ghost beta-switch', 'aria-pressed': String(on), onclick: async () => {
      const others = isDirty(); doc.settings.siteBeta = !on;
      if (others) { dirty(); tabs(); } else await save();
      if (location.hash.slice(1).split('/')[0] === 'look') go();
    } }, on ? 'Beta tag: on. Turn off' : 'Beta tag: off. Turn on');
  }
  function tabs() {
    const cur = location.hash.slice(1).split('/')[0] || 'entries';
    $('#tabs').replaceChildren(el('span', { class: 'brand' }, doc.settings.name), betaButton(), ...TABS.map(t => t ? el('a', { href: '#' + t[0], 'aria-current': t[0] === cur ? 'page' : null }, t[1], t[0] === 'reports' && open ? ` (${open})` : '') : el('div', { class: 'sep' })), el('div', { class: 'sep' }), el('a', { href: '/', target: '_blank' }, 'Open the site'));
  }
  function go() { const [t, ...r] = location.hash.slice(1).split('/'); const tab = TABS.find(x => x && x[0] === t) || TABS.find(x => x && x[0] === 'entries'); tabs(); tab[2](r.join('/')); scrollTo(0, 0); }
  addEventListener('hashchange', go);
  // What each button in the backend does, shown when the mouse rests on it.
  const TAB_TIP = { copy: 'Get changes from the real site with a code.', entries: 'Every program and website on the list. Add, change or remove them here.', categories: 'The groups entries are sorted into.', fields: 'The facts shown about each entry, and what visitors can filter by.', home: 'What visitors see first.', explore: 'The sections on the Explore page.', pages: 'Pages you write yourself, like About.', menu: 'The links at the top and bottom of every page.', look: 'The site name, colors and general choices.', wording: 'Every label, message and hover explanation visitors see.', visitor: 'How the site is set for somebody who has not changed anything.', words: 'Words that should find each other in a search.', reports: 'What visitors sent you, and which page and button it came from.', ideas: 'Ideas visitors can vote on.', update: 'Checks links and gets the latest READMEs.', history: 'Earlier versions of your changes, so you can go back.', files: 'Save a backup, or make a copy of the site as plain files.' };
  const TIP = { 'Save': 'Puts all your changes on the site.', 'Discard': 'Throws away everything you changed since you last saved.', 'Open the site': 'Opens the site the way visitors see it, in a new tab.',
    'Add an entry': 'Starts a new program or website.', 'Add a category': 'Starts a new group for entries.', 'Add a detail': 'Adds a new fact you can fill in for every entry, and use as a filter.', 'Add a section': 'Adds another part to this page.', 'Add a link': 'Adds another link to the menu.', 'Add option': 'Adds this to the choices for this detail.', 'Add an idea': 'Puts an idea of your own on the board.', 'Save idea': 'Saves this idea.',
    '↑': 'Moves this up.', '↓': 'Moves this down.', 'Delete': 'Deletes this.', 'Remove it': 'Takes this off.',
    'Get the README': 'Gets the project’s own README and puts it under your write-up.', 'Get the latest version': 'Checks whether the README changed and gets the new one.', 'Find and get it': 'Looks for the website’s own About page and puts it under your write-up.', 'Get it again': 'Gets a fresh copy of the About page.', 'Copy into the write-up to edit': 'Copies it into your own text, where you can change it.',
    'Write it up as an idea': 'Shows you their message next to an empty idea, so you can write it in your own words. Saving it marks the message as done.', 'Start an entry from this': 'Makes a draft entry from what they wrote. Visitors do not see it until you publish it.', 'Fix this entry': 'Opens the entry this message is about.', 'Mark as done': 'Moves this to the Done list. Nothing is deleted.', 'Reopen': 'Puts this back with the new messages.',
    'Update everything': 'Checks every link and gets the latest READMEs. It keeps going if you close this page.', 'Update everything again': 'Checks every link and gets the latest READMEs. It keeps going if you close this page.', 'Save them as a file': 'Puts your changes in a file you can send any way you like.', 'See it on the page': 'Opens the entry’s page on the site.', 'Stop': 'Stops the update. What was already done stays.', 'It works': 'You opened the link yourself and it is fine.', 'It’s dead': 'You opened the link yourself and it no longer works.', 'The address changed': 'Type the new address.', 'Take the entry off the site': 'Hides the entry from visitors. You can publish it again later.', 'Forget my answer': 'Goes back to what the automatic check found.', 'Change': 'Opens the choices for this link.', 'Close': 'Closes this.',
    'Go back to this': 'Puts the site back to how it was then.', 'Go back to the previous version': 'Puts the program back to how it was before the last update. Your entries stay as they are.', 'Start over with the real site’s entries': 'Replaces your entries and settings with the real site’s. Yours stay under History.', 'Get a code to send them': 'Sends your changes to the real site with a JustBeamIt code.', 'Choose the file': 'Pick an update file you already have.',
    'Download a backup': 'Saves everything you typed into one file.', 'Load a backup': 'Replaces what is here with a backup file.', 'Export the site': 'Writes the saved site as plain files into the “dist” folder. Nothing is put online.' };
  window.JFM_TIPS && window.JFM_TIPS(n => {
    const t = n.textContent.trim(), tab = n.closest('#tabs') && (n.getAttribute('href') || '').slice(1);
    return (tab && TAB_TIP[tab]) || (/^(A|BUTTON)$/.test(n.tagName) && Object.hasOwn(TIP, t) && TIP[t]) || '';
  });
  go();
  countOpen();
})();
