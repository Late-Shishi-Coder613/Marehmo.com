(function () {
  'use strict';
  var KEY = 'jfm:settings';
  var defaults = window.JFM_DEFAULTS || {};
  var store = read();
  var page = document.body.getAttribute('data-page');
  var D = null, S = {}, byId = {}, N = {};

  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function get(k) { return store[k] !== undefined ? store[k] : defaults[k]; }
  function arr(k) { return Array.isArray(store[k]) ? store[k] : []; }
  // Likes, answers, messages and AI search carry a solved puzzle (see src/proof.js on the server). A person never notices;
  // someone sending thousands has to spend real computer time on each one. It says nothing about who anyone is.
  var SHA_K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  // The first 32 bits of SHA-256, for a short plain-ASCII text (under 56 letters, so one block).
  function sha0(t) {
    var w = [], i, n = t.length, a, b;
    for (i = 0; i < 16; i++) w[i] = 0;
    for (i = 0; i < n; i++) w[i >> 2] |= t.charCodeAt(i) << (24 - (i % 4) * 8);
    w[n >> 2] |= 0x80 << (24 - (n % 4) * 8); w[15] = n * 8;
    for (i = 16; i < 64; i++) {
      a = w[i - 15]; b = w[i - 2];
      w[i] = (w[i - 16] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + w[i - 7] + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10))) | 0;
    }
    var A = 0x6a09e667, B = 0xbb67ae85, C = 0x3c6ef372, H4 = 0xa54ff53a, E = 0x510e527f, F = 0x9b05688c, G = 0x1f83d9ab, H = 0x5be0cd19, t1, t2;
    for (i = 0; i < 64; i++) {
      t1 = (H + (((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7))) + ((E & F) ^ (~E & G)) + SHA_K[i] + w[i]) | 0;
      t2 = ((((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10))) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      H = G; G = F; F = E; E = (H4 + t1) | 0; H4 = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    return (A + 0x6a09e667) >>> 0;
  }
  var proofs = [], mining = null;
  // Solves one puzzle in small steps, so the page never freezes, and keeps the answer for the next send.
  function mine() {
    if (mining) return mining;
    mining = fetch('/proof').then(function (r) { return r.json(); }).then(function (o) {
      return new Promise(function (done) {
        var pre = o.seed + '.', shift = 32 - o.bits, n = 0;
        (function run() {
          var end = Date.now() + 25;
          while (Date.now() < end) for (var j = 0; j < 300; j++, n++) if (sha0(pre + n.toString(36)) >>> shift === 0) return done(pre + n.toString(36));
          setTimeout(run, 0);
        })();
      });
    }).then(function (tok) { proofs.push({ v: tok, t: Date.now() }); mining = null; }, function (e) { mining = null; throw e; });
    return mining;
  }
  function proof() {
    proofs = proofs.filter(function (p) { return Date.now() - p.t < 8 * 60e3; });
    return proofs.length ? Promise.resolve(proofs.shift().v) : mine().then(proof);
  }
  function warm() { if (!proofs.length && !mining && window.fetch && window.Promise && location.protocol !== 'file:') mine()['catch'](function () { /* tried again when needed */ }); }
  function post(url, data, again) {
    var body = JSON.stringify(data);
    if (OFF.on && navigator.onLine === false && url !== '/find') return hold(url, data);
    // The copy for a computer with no internet has its own small server, which needs no puzzle.
    if (window.JFM_INDEX) return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body });
    return proof().then(function (tok) {
      warm();
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Proof': tok }, body: body });
    }, function (err) { if (OFF.on && url !== '/find' && !(err && err.status)) return hold(url, data); throw err; }).then(function (r) {
      if (r.status !== 403 || again) return r;
      return r.clone().json().then(function (o) { return o && o.proof ? post(url, data, true) : r; }, function () { return r; });
    });
  }
  document.addEventListener('focusin', function (ev) { if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) warm(); });

  // ---- Works offline (only for someone who turns it on) ----
  // The browser keeps a copy of every page (the service worker in sw.js serves it when there is no internet),
  // and refreshes only what changed each time it is back online. Likes, answers and messages made offline wait
  // on the device and are sent when the internet comes back. Turning it off deletes all of it.
  var OFF = { on: false, can: !!(window.caches && navigator.serviceWorker && window.Promise && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') && !/^\/admin/.test(location.pathname)) };
  var OFF_CACHE = 'marehmo-offline', OFF_QUEUE = 'jfm:waiting';
  function queue() { try { return JSON.parse(localStorage.getItem(OFF_QUEUE)) || []; } catch (e) { return []; } }
  function setQueue(l) { try { if (l.length) localStorage.setItem(OFF_QUEUE, JSON.stringify(l)); else localStorage.removeItem(OFF_QUEUE); } catch (e) { /* storage is off */ } }
  function hold(url, data) { var l = queue(); l.push({ url: url, data: data }); setQueue(l.slice(-100)); return Promise.reject({ queued: true }); }
  var flushing = false;
  // Sends what was held while offline. Only one tab does it at a time (navigator.locks where there is one).
  function flush() {
    if (!OFF.on || navigator.onLine === false || !queue().length) return;
    if (navigator.locks && navigator.locks.request) navigator.locks.request('jfm-waiting', { ifAvailable: true }, function (lock) { return lock ? sendHeld() : null; });
    else if (!flushing) { flushing = true; sendHeld().then(function () { flushing = false; }); }
  }
  function sendHeld() {
    return new Promise(function (finish) {
      (function next() {
        if (!queue().length || navigator.onLine === false) return finish();
        proof().then(function (tok) {
          var l = queue(); if (!l.length) return finish();
          var it = l[0];
          setQueue(l.slice(1)); // taken off first, so a second tab or the next page can't send it again
          function back() { setQueue([it].concat(queue())); finish(); }
          // keepalive: the message still goes out if the visitor opens another page meanwhile.
          fetch(it.url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Proof': tok }, body: JSON.stringify(it.data) }).then(function (r) {
            if (r.ok) return next();
            it.tries = (it.tries || 0) + 1;
            // The server keeps refusing this one (it no longer exists, say): after three tries, let it go.
            if (r.status >= 400 && r.status < 500 && r.status !== 429 && it.tries >= 3) return next();
            back(); // busy or broken right now: keep it for the next time
          }, back);
        }, finish);
      })();
    });
  }
  // Brings the copy on this device up to date. Only pages that changed are downloaded again.
  function offSync(progress) {
    return Promise.all([fetch('/offline.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }), caches.open(OFF_CACHE)]).then(function (got) {
      var m = got[0], c = got[1];
      return c.match('/offline.json').then(function (r) { return r ? r.json() : { files: {} }; }).then(function (old) {
        var want = Object.keys(m.files).filter(function (p) { return old.files[p] !== m.files[p]; }), gone = Object.keys(old.files).filter(function (p) { return !(p in m.files); });
        var done = 0, total = want.length, i = 0;
        function worker() {
          if (i >= want.length) return Promise.resolve();
          var p = want[i++];
          return fetch(p, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(p); return c.put(p, r); }).then(function () { done++; if (progress) progress(done, total); return worker(); });
        }
        return Promise.all([worker(), worker(), worker(), worker()]).then(function () {
          return Promise.all(gone.map(function (p) { return c['delete'](p); }));
        }).then(function () { return c.put('/offline.json', new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/json' } })); });
      });
    });
  }
  function offOn(progress) {
    return navigator.serviceWorker.register('/sw.js').then(function () { OFF.on = true; return offSync(progress); });
  }
  function offOff() {
    OFF.on = false; setQueue([]);
    return navigator.serviceWorker.getRegistrations().then(function (l) { return Promise.all(l.map(function (r) { return r.unregister(); })); })
      .then(function () { return caches['delete'](OFF_CACHE); });
  }
  var offReady = !OFF.can ? Promise.resolve(false) : navigator.serviceWorker.getRegistration('/').then(function (r) { OFF.on = !!r; return OFF.on; }, function () { return false; });
  offReady.then(function (on) {
    if (!on) return;
    if (navigator.onLine !== false) { offSync()['catch'](function () { /* next time */ }); flush(); }
  });
  window.addEventListener('online', function () { if (OFF.on) { offSync()['catch'](function () { /* next time */ }); flush(); } });
  // The switch, used both in the bar at the top and on the Settings page.
  function offSwitch(after) {
    var box = el('input', { type: 'checkbox', 'class': 'switch', role: 'switch' }), out = el('span', { 'class': 'off-status', role: 'status' });
    box.checked = OFF.on; offReady.then(function (on) { box.checked = on; });
    box.addEventListener('change', function () {
      box.disabled = true;
      if (box.checked) {
        out.textContent = S.offlineSaving.replace('{n}', '0').replace('{t}', '…');
        offOn(function (n, t) { out.textContent = S.offlineSaving.replace('{n}', n).replace('{t}', t); })
          .then(function () { out.textContent = S.offlineDone; box.disabled = false; if (after) after(true); })
          ['catch'](function () { offOff(); box.checked = false; box.disabled = false; out.textContent = S.offlineFailed; });
      } else offOff().then(function () { out.textContent = S.offlineRemoved; box.disabled = false; if (after) after(false); });
    });
    return [el('label', { 'class': 'off-switch' }, [box, el('span', { text: S.offlineLabel })]), out];
  }
  var sizeOnce = null;
  function offSize() { if (!sizeOnce) sizeOnce = fetch('/offline.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (m) { return m.mb || 3; }); return sizeOnce; }
  function offHelp() { var t = el('span', { text: S.offlineHelp.replace('{mb}', '3') + ' ' }); offSize().then(function (mb) { t.textContent = S.offlineHelp.replace('{mb}', mb) + ' '; }, function () { /* keep the guess */ }); return t; }
  // The offline bar shows only on the home page, and only when someone arrives from outside the site (a link, a search
  // engine or the address typed in), not on a refresh or when coming back from another page here. Nothing is stored for that:
  // the browser passes the previous page inside this site only (Referrer-Policy: same-origin). Pressing × is remembered on the
  // device without asking, because the visitor asked for it (PECR's exemption for a choice the visitor made); "Forget everything" clears it.
  var BAR_NO = 'marehmo:offline-bar-closed';
  function barClosed() { try { return !!localStorage.getItem(BAR_NO); } catch (e) { return false; } }
  function freshVisit() {
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (nav && (nav.type === 'reload' || nav.type === 'back_forward')) return false;
    try { return !document.referrer || new URL(document.referrer).host !== location.host; } catch (e) { return true; }
  }
  function offBar() {
    if (!OFF.can || OFF.on || get('offlineBarNo') || barClosed() || page !== 'home' || !freshVisit() || $('#offline-bar')) return;
    offSize().then(function (mb) {
      if (OFF.on) return;
      var bar = el('div', { id: 'offline-bar', role: 'region', 'aria-label': S.offlineLabel });
      function shut() { if (bar.parentNode) bar.parentNode.removeChild(bar); }
      bar.appendChild(el('div', { 'class': 'wrap' }, [el('span', { text: S.offlineAsk.replace('{mb}', mb) })].concat(offSwitch(function (on) { if (on) setTimeout(shut, 4000); }), [
        el('a', { href: '/p/about/#using-it-without-internet', text: S.offlineMore }),
        el('button', { type: 'button', 'class': 'linkish off-close', 'aria-label': S.offlineNo, title: S.offlineNo, text: '×', onclick: function () { try { localStorage.setItem(BAR_NO, '1'); } catch (e) { /* storage is off */ } shut(); } })])));
      var top = $('header.top'); document.body.insertBefore(bar, top || document.body.firstChild);
    })['catch'](function () { /* no offline list here: an exported copy */ });
  }
  // Nothing is kept on the device until the visitor says yes. Until then, and after a no, choices last only while the page is open.
  var NO = 'jfm:no';
  delete store.who; // a code older versions made up for each browser
  function save() { if (!store.keep) return; try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* private mode */ } }
  function set(k, v, quiet) { if (store.keep) store = read(); store[k] = v; save(); look(); if (!quiet && !store.keep) askKeep(); }
  function refused() { try { return !!sessionStorage.getItem(NO); } catch (e) { return false; } }
  function keep(yes) {
    store.keep = !!yes;
    try { if (yes) { sessionStorage.removeItem(NO); save(); } else { localStorage.removeItem(KEY); sessionStorage.setItem(NO, '1'); } } catch (e) { /* storage is off */ }
    var b = $('#keep'); if (b) b.parentNode.removeChild(b);
    privacyStart(); if (page === 'settings' && D) settingsStart();
  }
  function forget() { try { localStorage.removeItem(KEY); localStorage.removeItem(BAR_NO); localStorage.removeItem(NO_COUNT); sessionStorage.removeItem(NO); } catch (e) { /* storage is off */ } store = {}; look(); if (D) dress(document); privacyStart(); if (OFF.on) offOff().then(privacyStart, privacyStart); }
  // Counting visits (see "Counting visits" on the privacy page): the page, or the outside link opened, with no search
  // words and nothing that says who. Not on copies of the site, not after "Don't count my visits", and not when the
  // browser asks sites not to track (Global Privacy Control or Do Not Track).
  var NO_COUNT = 'marehmo:no-count';
  function countRefused() { try { return !!localStorage.getItem(NO_COUNT); } catch (e) { return false; } }
  function browserSaysNo() { return !!navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1'; }
  function counted() { return !window.JFM_INDEX && location.protocol !== 'file:' && !countRefused() && !browserSaysNo(); }
  function count(o) {
    if (!counted() || !navigator.sendBeacon) return;
    o.p = location.pathname; o.t = document.title; o.r = document.referrer || '';
    o.w = window.screen ? screen.width : 0; o.h = window.screen ? screen.height : 0; o.l = navigator.language || '';
    try { navigator.sendBeacon('/count', new Blob([JSON.stringify(o)], { type: 'text/plain' })); } catch (e) { /* not counted, that's all */ }
  }
  function countOutside(ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('a[href]');
    if (!a || !/^https?:$/.test(a.protocol) || a.hostname === location.hostname || (ev.type === 'auxclick' && ev.button !== 1)) return;
    count({ o: a.href, x: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) });
  }
  function setCounting(yes) { try { if (yes) localStorage.removeItem(NO_COUNT); else localStorage.setItem(NO_COUNT, '1'); } catch (e) { /* storage is off */ } privacyStart(); }
  count({});
  document.addEventListener('click', countOutside, true);
  document.addEventListener('auxclick', countOutside, true);
  // Header: flip light and dark, and pick languages, without going to Settings. Runs once the site's data has arrived.
  function headerTools() {
    var flip = $('[data-flip]'), lb = $('[data-langs]'), lf = field(D.languageField);
    function dark() { var t = get('theme'); return t === 'dark' || (t !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
    if (flip) { flip.hidden = false; flip.addEventListener('click', function () { set('theme', dark() ? 'light' : 'dark'); }); }
    if (!lb || !lf) return;
    lb.hidden = false;
    var menu = null, changed = false;
    function close() {
      if (!menu) return; menu.remove(); menu = null; lb.setAttribute('aria-expanded', 'false');
      if (changed) { changed = false; if ($('#list')) location.reload(); else applySources(); }
    }
    lb.addEventListener('click', function (ev) {
      ev.stopPropagation(); if (menu) return close();
      menu = el('div', { 'class': 'lang-menu', role: 'group', 'aria-label': S.langsMenu }, [el('strong', { text: S.langsMenu })].concat(lf.options.filter(function (o) { return !o.universal; }).map(function (o) {
        var c = el('input', { type: 'checkbox', onchange: function () { var a = arr('languages').filter(function (x) { return x !== o.id; }); if (c.checked) a.push(o.id); set('languages', a); changed = true; } });
        c.checked = arr('languages').indexOf(o.id) >= 0;
        return el('label', {}, [c, el('span', { text: o.label, dir: 'auto' })]);
      }), [el('p', { 'class': 'muted small', text: S.langsAll })]));
      lb.parentNode.appendChild(menu); lb.setAttribute('aria-expanded', 'true'); $('input', menu).focus();
    });
    document.addEventListener('click', function (ev) { if (menu && !menu.contains(ev.target) && ev.target !== lb) close(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && menu) { close(); lb.focus(); } });
  }
  function askKeep() {
    if ($('#keep') || refused() || !S.keepAsk) return;
    document.body.appendChild(el('div', { id: 'keep', role: 'region', 'aria-label': S.keepTitle }, [el('div', {}, [el('strong', { text: S.keepTitle }), el('p', {}, [S.keepAsk + ' ', el('a', { href: to('/p/privacy/'), text: S.privacyLink })])]),
      el('p', { 'class': 'actions' }, [el('button', { type: 'button', 'class': 'btn', text: S.keepYes, onclick: function () { keep(true); } }), el('button', { type: 'button', 'class': 'btn', text: S.keepNo, onclick: function () { keep(false); } })])]));
  }
  // The buttons at the top of the privacy page.
  function privacyStart() {
    var box = $('#privacy-tools'); if (!box || !S.keepAsk) return;
    var NAMES = { stars: S.heldLikes, votes: S.heldVotes, answers: S.heldAnswers, saved: S.heldSearches, seen: S.heldSeen, forumAsked: S.heldAsked }, held = Object.keys(store).filter(function (k) { var v = store[k]; return k !== 'keep' && v != null && !(typeof v === 'object' && !Object.keys(v).length); }), other = held.filter(function (k) { return !NAMES[k]; }).length;
    var l = held.filter(function (k) { return NAMES[k]; }).map(function (k) { return NAMES[k] + ': ' + (typeof store[k] === 'number' ? store[k] : Object.keys(store[k]).length); }); if (other) l.push(S.heldSettings + ': ' + other);
    if (!store.keep) l = [];
    if (barClosed()) l.push(S.heldBarClosed);
    if (countRefused()) l.push(S.heldNoCount);
    if (OFF.on) { l.push(S.heldOffline); if (queue().length) l.push(S.heldWaiting + ': ' + queue().length); }
    box.hidden = false; box.textContent = '';
    box.appendChild(el('h2', { text: S.deviceTitle }));
    box.appendChild(el('p', { role: 'status', text: l.length ? S.deviceHolds : store.keep ? S.deviceYes : S.deviceNo }));
    if (l.length) box.appendChild(el('ul', {}, l.map(function (t) { return el('li', { text: t }); })));
    box.appendChild(el('p', { 'class': 'actions' }, [
      store.keep || OFF.on || barClosed() || countRefused() ? el('button', { type: 'button', 'class': 'btn', text: S.forgetAll, 'data-tip': S.tipForget, onclick: forget }) : null,
      store.keep ? null : el('button', { type: 'button', 'class': 'btn', text: S.keepYes, onclick: function () { keep(true); } }),
      store.keep && l.length ? el('button', { type: 'button', 'class': 'btn ghost', text: S.saveMine, 'data-tip': S.tipSaveFile, onclick: saveFile }) : null]));
    if (!S.countTitle || window.JFM_INDEX) return;
    box.appendChild(el('h2', { text: S.countTitle }));
    box.appendChild(el('p', { role: 'status', text: browserSaysNo() ? S.countBrowserNo : countRefused() ? S.countNo : S.countYes }));
    if (!browserSaysNo()) box.appendChild(el('p', { 'class': 'actions' }, [countRefused()
      ? el('button', { type: 'button', 'class': 'btn ghost', text: S.countStart, onclick: function () { setCounting(true); } })
      : el('button', { type: 'button', 'class': 'btn', text: S.countStop, 'data-tip': S.tipCountStop, onclick: function () { setCounting(false); } })]));
  }
  function saveFile() { var o = Object.assign({}, store), a; delete o.keep; a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })), download: 'settings.json' }); a.click(); }
  function look() { ['theme', 'density', 'size', 'view'].forEach(function (k) { document.documentElement.setAttribute('data-' + k, get(k)); }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  // Phones: the top bar slides away while scrolling down and comes back on any scroll up.
  // It stays while someone is typing in it or has its languages menu open.
  function hideTopOnPhones() {
    var top = document.querySelector('.top'), phone = window.matchMedia && matchMedia('(max-width:40em)'), last = window.scrollY, due = false;
    if (!top || !phone) return;
    function check() {
      due = false;
      var y = window.scrollY, d = y - last, busy = top.contains(document.activeElement) || !!top.querySelector('.lang-menu:not([hidden])');
      if (!phone.matches || y < 120 || busy) top.classList.remove('top-away');
      else if (d > 8) top.classList.add('top-away');
      else if (d < -6) top.classList.remove('top-away');
      if (Math.abs(d) > 6 || y < 120) last = y;
    }
    window.addEventListener('scroll', function () { if (due) return; due = true; (window.requestAnimationFrame || setTimeout)(check); }, { passive: true });
    top.addEventListener('focusin', function () { top.classList.remove('top-away'); });
  }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'text') n.textContent = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
      else if (props[k] === true) n.setAttribute(k, '');
      else if (props[k] !== false && props[k] != null) n.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function field(id) { return D.fields.filter(function (f) { return f.id === id; })[0]; }

  /* ---------- Search ---------- */
  function norm(s) { return String(s || '').replace(/(^|[^\u05d0-\u05ea])[\u05d1\u05dc\u05d5]?\u05e2\u05d1\u05e8\u05d9\u05ea(?![\u05d0-\u05ea])/g, '$1hebrew').normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').toLowerCase().replace(/[’'"׳״]/g, '').replace(/[^a-z0-9\u0400-\u04ff\u05d0-\u05ea+#]+/g, ' ').trim(); }
  function words(s) { var n = norm(s); return n ? n.split(' ') : []; }
  // Edit distance where swapping two neighbouring letters counts as one mistake.
  function near(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    var pp = [], p = [], c, i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      c = [i]; var low = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a[i - 1] === b[j - 1] ? 0 : 1;
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
        if (c[j] < low) low = c[j];
      }
      if (low > max) return false;
      pp = p; p = c;
    }
    return p[b.length] <= max;
  }
  function wordScore(t, list, fuzzy) {
    var best = 0;
    for (var i = 0; i < list.length; i++) {
      var w = list[i], s = 0;
      if (w === t) return 1;
      if (w.indexOf(t) === 0) s = 0.8;
      else if (t.length > 2 && w.indexOf(t) > 0) s = 0.45;
      else if (fuzzy && t.length > 3 && near(t, w, t.length > 7 ? 2 : 1)) s = 0.35;
      if (s > best) best = s;
    }
    return best;
  }
  // The plain form of an English word, so that “sharing” finds “share” and “phones” finds “phone”.
  function stem(w) {
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
    w = w.replace(/ies$/, 'y').replace(/(sh|ch|x|ss)es$/, '$1').replace(/([^su])s$/, '$1');
    if (w.length > 5) w = w.replace(/ing$/, '').replace(/ed$/, '');
    return w.replace(/([^aeiou])\1$/, '$1').replace(/e$/, '');
  }
  // Words that are in every question and say nothing about what someone needs.
  var EMPTY = {};
  'a an the this that these those there theres here it its i im ive id me my mine myself we us our you your he his she her they them their is isnt am are was were be been being do does doesnt dont did didnt done can cant cannot could couldnt would wouldnt will wont should shall may might must have has had having get gets getting got need needs needed want wants wanted like how hows what whats when whens where wheres which who why whether if of for from to into onto on in at by with about as and or but not no so than then too very just also any some something someone somebody anything everything thing things stuff way ways help please best good better easy easily use uses used using make makes making made let lets one ones up out off over after before while every all more most other another same own new app apps application program programs software website websites site tool tools problem find finding looking look try trying know keep keeps'.split(' ').forEach(function (w) { EMPTY[w] = 1; });
  function prepare() {
    D.entries.forEach(function (e) {
      byId[e.id] = e;
      e.W = [[words(e.n), 10, 1], [words(e.k), 7, 1], [words(e.q), 6, 0], [words(e.l), 4, 1], [words(e.s), 5, 1], [words(e.b), 1.5, 0]].map(function (f) { return f.concat([f[0].map(stem)]); });
      e.Q = String(e.q || '').split('\n').concat(e.s).map(function (x) { return words(x).map(stem); });
    });
    D.syn = D.synonyms.map(function (g) { return g.map(norm); });
    // “Android” or “Windows” says what it should run on, not what it should do.
    D.place = {}; var df = D.fields.filter(function (f) { return f.id === D.deviceField; })[0];
    if (df) df.options.forEach(function (o) { words(o.label).forEach(function (w) { if (w !== 'any') D.place[stem(w)] = 1; }); });
  }
  // How well one word fits one entry, from 0 to 10.
  function fit(e, a, many) {
    var s = Infinity;
    a.w.forEach(function (t) {
      var b = 0, r = stem(t);
      e.W.forEach(function (f, i) { b = Math.max(b, (many && !i ? 7 : f[1]) * Math.max(wordScore(t, f[0], f[2] && a.m === 1), f[3].indexOf(r) >= 0 ? 0.9 : 0)); });
      s = Math.min(s, b);
    });
    return s * a.m;
  }
  // Works out how well every entry answers a question. Rare words count for more, and not every word has to be there.
  function query(q) {
    var all = words(q), ws = all.filter(function (t) { return !EMPTY[t]; }), Q, n = D.entries.length, best = 0, sum = 0;
    if (!ws.length) ws = all;
    // Weak words such as “website” only break ties.
    var weak = all.filter(function (t) { return ws.indexOf(t) < 0 && t.length > 2 && /^(app|web|site|prog|soft|tool)/.test(t); }).slice(0, 3);
    ws = ws.filter(function (t, i) { return ws.indexOf(t) === i; }).slice(0, 12);
    Q = ws.map(function (t) {
      var alt = [{ w: [t], m: 1 }], r = stem(t);
      D.syn.forEach(function (g) { if (g.some(function (o) { return o === t || stem(o) === r; })) g.forEach(function (o) { if (o !== t) alt.push({ w: o.split(' '), m: 0.7 }); }); });
      return alt;
    });
    Q.hit = {}; Q.full = 0; Q.asked = all.length > ws.length;
    if (!Q.length) return Q;
    var fits = D.entries.map(function (e) { return Q.map(function (alt) { return alt.reduce(function (m, a) { return Math.max(m, fit(e, a, ws.length > 1)); }, 0); }); });
    var weight = ws.map(function (t, i) { var df = fits.filter(function (f) { return f[i] >= 2; }).length; return df ? Math.log(1 + n / df) : 1.5; });
    weight.forEach(function (w) { sum += w; });
    var about = ws.map(function (t) { return D.place[stem(t)] ? 0 : 1; }), top = 0;
    if (!about.some(Boolean)) about = about.map(function () { return 1; });
    var sts = Q.map(function (alt) { return alt.filter(function (a) { return a.w.length === 1; }).map(function (a) { return stem(a.w[0]); }); });
    D.entries.forEach(function (e, x) {
      var total = 0, cover = 0, line = 0, real = 0, realSum = 0;
      fits[x].forEach(function (f, i) { if (f > 0) { total += f * weight[i]; cover += weight[i]; } if (about[i]) { real += f * weight[i]; realSum += weight[i]; } });
      if (!cover) return;
      real /= realSum;
      cover /= sum; total /= sum;
      if (ws.length + weak.length > 1) e.Q.forEach(function (l) { // several of the words together in one problem it solves
        var got = 0, c = 0;
        sts.forEach(function (o, i) { if (o.some(function (r) { return l.indexOf(r) >= 0; })) { got += weight[i]; c++; } });
        if (c) weak.forEach(function (t) { if (l.indexOf(stem(t)) >= 0) { got += 0.5; c++; } });
        if (c > 1) line = Math.max(line, Math.min(1, got / sum));
      });
      var each = cover > 0.999;
      if (!each && cover < 0.34) return;
      var v = (total + 10 * line) * (each ? 1 : cover);
      weak.forEach(function (t) { v += 0.2 * fit(e, { w: [t], m: 1 }); });
      Q.hit[e.id] = { v: v, all: each, real: real }; best = Math.max(best, v); top = Math.max(top, real);
    });
    // Drop what only mentions the main word in passing, when other things are really about it.
    if (all.length > 1) Object.keys(Q.hit).forEach(function (k) { if (Q.hit[k].real < top * 0.4) delete Q.hit[k]; });
    Object.keys(Q.hit).forEach(function (k) { if (Q.hit[k].all) Q.full++; });
    // Near misses only stay when they are about as good as the best answer.
    var part = Object.keys(Q.hit).filter(function (k) { return !Q.hit[k].all; }).sort(function (a, b) { return Q.hit[b].v - Q.hit[a].v; });
    part.forEach(function (k, i) { if (i >= 12 || Q.hit[k].v < best * 0.33) delete Q.hit[k]; });
    return Q;
  }
  function score(e, Q) { var m = Q.hit && Q.hit[e.id]; return m && m.v || 0; }
  // Short searches whose words were all found, like a name, gain nothing from the AI.
  function wantsAi(q, Q) { return norm(q).length > 2 && !(Q.length < 3 && Q.full && !Q.asked); }
  // Joins what the AI found by meaning with what was found by words. Both lists count equally.
  function blend(Q, hits) {
    Q.ai = 0;
    var found = Object.keys(Q.hit);
    if (!hits || !hits.length || hits[0][1] < (found.length ? 0.82 : 0.83)) return Q; // below this it is guessing
    found.sort(function (a, b) { return Q.hit[b].v - Q.hit[a].v; });
    var out = {};
    function add(id, place) { if (!byId[id]) return; if (!out[id]) out[id] = { v: 0, all: !!(Q.hit[id] && Q.hit[id].all) }; out[id].v += 1 / (5 + place); }
    found.forEach(function (id, i) { add(id, i); });
    hits.forEach(function (h, i) { if (Q.hit[h[0]] || (i < 10 && h[1] >= hits[0][1] - (Q.full ? 0.01 : 0.03))) add(h[0], i); });
    Q.hit = out; Q.ai = hits[0][1];
    return Q;
  }

  /* ---------- Filter rules ---------- */
  function emptyState() { return { q: '', sort: '', cat: { only: [], not: [] }, f: {}, paid: false, odds: false, off: false, src: false, lang: false, all: false }; }
  function parse(qs) {
    var p = new URLSearchParams(qs), st = emptyState();
    function tri(v) { var o = { only: [], not: [] }; v.split('~').forEach(function (x) { if (x[0] === '-') o.not.push(x.slice(1)); else if (x) o.only.push(x); }); return o; }
    st.q = p.get('q') || ''; st.sort = p.get('sort') || '';
    if (p.get('cat')) st.cat = tri(p.get('cat'));
    ['paid', 'odds', 'off', 'src', 'lang', 'all'].forEach(function (k) { st[k] = p.get(k) === '1'; });
    D.fields.forEach(function (f) {
      var v = p.get('f.' + f.id);
      if (!v) return;
      if (f.type === 'matrix') { var m = {}; v.split('~').forEach(function (x) { var i = x.lastIndexOf(':'); if (i > 0 && /^(works|ok)$/.test(x.slice(i + 1))) m[x.slice(0, i)] = x.slice(i + 1); }); st.f[f.id] = m; }
      else st.f[f.id] = tri(v);
    });
    return st;
  }
  function serial(st) {
    var p = new URLSearchParams();
    function tri(o) { return o.only.concat(o.not.map(function (x) { return '-' + x; })).join('~'); }
    if (st.q) p.set('q', st.q);
    if (tri(st.cat)) p.set('cat', tri(st.cat));
    D.fields.forEach(function (f) {
      var v = st.f[f.id]; if (!v) return;
      var s = f.type === 'matrix' ? Object.keys(v).map(function (k) { return k + ':' + v[k]; }).join('~') : tri(v);
      if (s) p.set('f.' + f.id, s);
    });
    if (st.sort) p.set('sort', st.sort);
    ['paid', 'odds', 'off', 'src', 'lang', 'all'].forEach(function (k) { if (st[k]) p.set(k, '1'); });
    return p.toString();
  }
  // Whether something works with a filter: what we know ourselves, or else what enough visitors say. Things no filter can touch always work.
  function works(e, fid, k) {
    if (fid === D.webFilterField && e.nf) return 'works';
    var own = (e.v[fid] || {})[k]; if (own && own !== 'untested') return own;
    if (fid !== D.webFilterField) return '';
    var y = N['w:' + e.id + ':' + k + ':y'] || 0, n = N['w:' + e.id + ':' + k + ':n'] || 0, t = y + n, r = D.rule;
    return t < r.min ? '' : y * 100 >= t * r.agree ? 'works' : n * 100 >= t * r.agree ? 'blocked' : 'partly';
  }
  function triPass(o, vals) {
    var hit = function (x) { return vals.indexOf(x) >= 0; };
    return (!o.only.length || o.only.some(hit)) && !o.not.some(hit);
  }
  function universal(f, vals) { return f.options.some(function (o) { return o.universal && vals.indexOf(o.id) >= 0; }); }
  function passes(e, st, skip) {
    if (skip !== 'cat' && !triPass(st.cat, e.c)) return false;
    return D.fields.every(function (f) {
      var o = st.f[f.id];
      if (!o || skip === f.id) return true;
      var v = e.v[f.id];
      if (f.type === 'matrix') return Object.keys(o).every(function (k) { var s = works(e, f.id, k); return o[k] === 'works' ? s === 'works' : s !== 'blocked'; });
      var vals = f.type === 'tags' ? v.map(function (x) { return x.toLowerCase(); }) : v;
      if (o.only.length && f.options && universal(f, vals)) return !o.not.some(function (x) { return vals.indexOf(x) >= 0; });
      return triPass(o, vals);
    });
  }
  // Some categories stay out of the general lists until the visitor turns them on. Opening or picking the category shows them.
  function turnedOff(e, scope, picked) {
    var on = get('catsOn') || {}, mine = D.cats.filter(function (c) { return c.off && e.c.indexOf(c.id) >= 0; });
    return mine.length > 0 && !mine.some(function (c) { return on[c.id] || c.id === scope || (picked && picked.indexOf(c.id) >= 0); });
  }
  function offNames() { return D.cats.filter(function (c) { return c.off && !(get('catsOn') || {})[c.id]; }).map(function (c) { return c.label; }).join(', '); }
  // Who something comes from: each visitor decides which of these to see.
  function sourceOn(o) { var m = get('from') || {}; return m[o.id] === undefined ? !o.hide : !!m[o.id]; }
  function hiddenSource(e) { var f = field(D.sourceField); return !!f && f.options.some(function (o) { return o.hide && e.v[f.id].indexOf(o.id) >= 0; }); }
  function allowed(e) { var f = field(D.sourceField); return !f || f.options.every(function (o) { return e.v[f.id].indexOf(o.id) < 0 || sourceOn(o); }); }
  // Pages arrive with the usual choice already made. This applies the visitor's own choice to the ready-made lists.
  function applySources() {
    $$('#main li[data-id]').forEach(function (li) { var e = byId[li.getAttribute('data-id')]; if (e && !li.closest('#list')) li.hidden = !allowed(e) || !personal(e); });
    $$('.sec-collection,.sec-newest').forEach(function (s) { s.hidden = !$$('li', s).some(function (li) { return !li.hidden; }); });
    $$('.linked').forEach(function (s) { s.hidden = !$$('li', s).some(function (li) { return !li.hidden; }); });
  }
  function speaks(e) {
    var lf = field(D.languageField), mine = arr('languages'), v = lf ? e.v[lf.id] : [];
    if (!mine.length || !v.length || universal(lf, v)) return true;
    return v.some(function (x) { return mine.indexOf(x) >= 0; }) && !(get('languagesOnly') && v.some(function (x) { return mine.indexOf(x) < 0; }));
  }
  // Things the visitor chose to hide in Settings. Languages are counted separately in lists, so people can see why something is missing.
  function personal(e, scope) { return speaks(e) && suits(e, scope); }
  function suits(e, scope) {
    var hid = arr('hiddenCats'), dev = arr('devices'), df = field(D.deviceField), wf = get('webFilter');
    if (!scope && hid.length && e.c.length && e.c.every(function (c) { return hid.indexOf(c) >= 0; })) return false;
    if (dev.length && df) { var v = e.v[df.id]; if (v.length && !universal(df, v) && !v.some(function (x) { return dev.indexOf(x) >= 0; })) return false; }
    if (get('hideBlocked') && wf && field(D.webFilterField) && works(e, D.webFilterField, wf) === 'blocked') return false;
    return true;
  }

  /* ---------- Cards and stars ---------- */
  function cardNode(e) { var t = document.createElement('template'); t.innerHTML = window.JFM_INDEX ? e.h.replace(/href="\/([^"]*\/)"/g, 'href="' + document.body.getAttribute('data-root') + '$1index.html"') : e.h; return t.content.firstChild; }
  function dress(root) {
    var stars = arr('stars');
    $$('[data-star]', root).forEach(function (b) {
      var id = b.getAttribute('data-star'), on = stars.indexOf(id) >= 0, n = N['e:' + id] || 0;
      b.hidden = false; b.setAttribute('aria-pressed', on);
      if (b.hasAttribute('data-star-text')) b.textContent = (on ? S.starred : S.star) + (n ? ' · ' + n : '');
      else $('.cnt', b).textContent = n || '';
    });
    var votes = arr('votes');
    $$('[data-vote]', root).forEach(function (b) { b.setAttribute('aria-pressed', votes.indexOf(b.getAttribute('data-vote')) >= 0); $('.cnt', b).textContent = N['i:' + b.getAttribute('data-vote')] || 0; });
    var wf = get('webFilter'), f = field(D.webFilterField), opt = f && f.options.filter(function (o) { return o.id === wf; })[0];
    $$('.card', root).forEach(function (c) {
      var e = byId[c.getAttribute('data-id')], s = $('.fstat', c);
      if (!e || !s) return;
      var st = opt && !e.nf && works(e, f.id, wf);
      s.className = 'fstat' + (st ? ' chip st-' + st : '');
      s.textContent = st ? opt.label + ': ' + S[st] : '';
    });
    $$('.fv li', root).forEach(function (li) {
      var id = li.parentNode.getAttribute('data-fv'), e = byId[id], k = li.getAttribute('data-opt'), out = $('.fv-st', li); if (!e || !f) return;
      var st = works(e, f.id, k), mine = (get('answers') || {})[id + ':' + k] || '';
      li.classList.toggle('mine', !!wf && k === wf);
      $('.yn', li).hidden = location.protocol === 'file:'; // an answer given there would never reach anybody
      $$('[data-say]', li).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-say') === mine ? 'true' : 'false'); });
      out.className = 'fv-st st-' + (st || 'untested');
      out.textContent = st ? S[st] : S.fewAnswers;
    });
    $$('.matrix tr', root).forEach(function (r) { r.classList.toggle('mine', !!wf && r.getAttribute('data-opt') === wf); });
    if (get('newTab')) $$('a[data-ext],a.ext', root).forEach(function (a) { a.target = '_blank'; });
  }
  function tally(key, id, kind) {
    var l = arr(key).slice(), i = l.indexOf(id), on = i < 0, t = kind + ':' + id;
    if (on) l.push(id); else l.splice(i, 1);
    set(key, l);
    N[t] = Math.max(0, (N[t] || 0) + (on ? 1 : -1));
    dress(document);
    if (location.protocol === 'file:') return;
    post('/like', { target: t, on: on })
      .then(function (r) { return r.json(); }).then(function (r) { if (r.ok) { N[t] = r.n; dress(document); } }).catch(function () { /* still saved on this device */ });
  }
  // On a phone there is no hovering, so the same thing is said in a question before JTech Forums opens. At most 3 times, if we may remember it.
  function leaving(a, ev) {
    if (!window.matchMedia('(any-hover:none)').matches || (get('forumAsked') || 0) >= 3) return;
    ev.preventDefault(); set('forumAsked', (get('forumAsked') || 0) + 1, true);
    var box = el('dialog', { id: 'leave', 'aria-labelledby': 'leave-title' });
    if (!box.showModal) { if (window.confirm(S.forumLeaveText)) location.href = a.href; return; }
    function shut() { box.close(); }
    box.appendChild(el('h2', { id: 'leave-title', text: S.forumLeave })); box.appendChild(el('p', { text: S.forumLeaveText }));
    box.appendChild(el('p', { 'class': 'actions' }, [el('a', { 'class': 'btn', href: a.href, rel: 'noopener', target: a.target || null, text: S.forumGo, onclick: shut }), el('button', { type: 'button', 'class': 'btn ghost', text: S.forumStay, onclick: shut })]));
    box.addEventListener('close', function () { box.parentNode.removeChild(box); });
    document.body.appendChild(box); box.showModal();
  }
  function say(b) {
    var li = b.closest('li'), id = li.parentNode.getAttribute('data-fv'), k = li.getAttribute('data-opt'), key = id + ':' + k, all = Object.assign({}, get('answers')), was = all[key] || '', now = b.getAttribute('data-say') === was ? '' : b.getAttribute('data-say'), t = 'w:' + key + ':';
    function mark(v) { all = Object.assign({}, get('answers')); if (v) all[key] = v; else delete all[key]; set('answers', all); }
    function step(x, d) { if (x) N[t + x] = Math.max(0, (N[t + x] || 0) + d); }
    mark(now); step(was, -1); step(now, 1); dress(document);
    post('/works', { entry: id, filter: k, say: now, was: was })
      .then(function (r) { return r.json(); }).then(function (r) { if (!r.ok) throw r; N[t + 'y'] = r.y; N[t + 'n'] = r.n; dress(document); })
      .catch(function (r) { if (r && r.queued) { $('.fv-st', li).textContent = S.offlineHeld; return; } mark(was); step(now, -1); step(was, 1); dress(document); $('.fv-st', li).textContent = r && r.errors ? r.errors[0] : S.notSaved; });
  }
  document.addEventListener('click', function (ev) {
    if (!D || !ev.target.closest) return;
    var yn = ev.target.closest('[data-say]'); if (yn) return say(yn);
    var out = ev.target.closest('[data-forum]'); if (out) return leaving(out, ev);
    var b = ev.target.closest('[data-star]'), v = ev.target.closest('[data-vote]');
    if (b) { tally('stars', b.getAttribute('data-star'), 'e'); if (page === 'explore') starredSection(); }
    if (v) tally('votes', v.getAttribute('data-vote'), 'i');
    if (ev.target.closest('[data-surprise]')) { ev.preventDefault(); var e = draw1(D.entries.filter(visible).filter(function (x) { return x.id !== current(); })); if (e) location.href = to('/e/' + e.id + '/'); }
  });
  function to(p) { return window.JFM_INDEX ? document.body.getAttribute('data-root') + p.slice(1) + 'index.html' : p; }
  function current() { var a = $('[data-entry]'); return a ? a.getAttribute('data-entry') : ''; }

  /* ---------- Home and Explore ---------- */
  function visible(e) { return (!e.p || get('showPaid')) && (!e.o || get('showOdds')) && !turnedOff(e) && allowed(e) && personal(e); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Things this visitor has not opened yet come first, so there is always something new.
  function fresh(l) { var seen = arr('seen'); l = shuffle(l); return l.filter(function (e) { return seen.indexOf(e.id) < 0; }).concat(l.filter(function (e) { return seen.indexOf(e.id) >= 0; })); }
  function draw1(l) { return fresh(l)[0]; }
  function fill(ul, list) { ul.textContent = ''; list.forEach(function (e) { ul.appendChild(cardNode(e)); }); dress(ul); }
  function starredSection() {
    var ul = $('[data-starred]'); if (!ul) return;
    fill(ul, arr('stars').map(function (id) { return byId[id]; }).filter(Boolean).reverse());
    ul.closest('.home-sec').hidden = !ul.children.length || arr('hiddenHome').indexOf(ul.closest('.home-sec').getAttribute('data-home')) >= 0;
  }
  function homeStart() {
    var shown = {}, hidden = arr('hiddenHome'), all = D.entries.filter(visible);
    function mark(l) { l.forEach(function (e) { shown[e.id] = 1; }); return l; }
    $$('[data-cat]').forEach(function (li) {
      var id = li.getAttribute('data-cat');
      var k = D.cats.filter(function (c) { return c.id === id; })[0], num = $('.num', li);
      li.hidden = arr('hiddenCats').indexOf(id) >= 0;
      if (num) num.textContent = D.entries.filter(function (e) { return e.c.indexOf(id) >= 0 && (!e.p || get('showPaid')) && (!e.o || get('showOdds')) && !turnedOff(e, id) && allowed(e) && personal(e, id); }).length;
    });
    $$('[data-popular]').forEach(function (sec) {
      var liked = all.filter(function (e) { return N['e:' + e.id]; }).sort(function (a, b) { return N['e:' + b.id] - N['e:' + a.id]; }), n = +sec.getAttribute('data-popular');
      // With fewer than three liked things, show our own picks under an honest title instead.
      var picks = shuffle(all.filter(function (e) { return D.featured.indexOf(e.id) >= 0 && liked.indexOf(e) < 0; }));
      var enough = liked.length >= 3;
      if (!enough) $('h2', sec).textContent = S.worthALook;
      fill($('ul', sec), mark((enough ? liked : liked.concat(picks)).slice(0, n)));
    });
    $$('[data-foryou]').forEach(function (sec) {
      var mine = arr('stars').map(function (id) { return byId[id]; }).filter(Boolean);
      if (!mine.length) return;
      var tags = {}; mine.forEach(function (e) { e.c.concat((e.l || '').toLowerCase().split(' ')).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
      var got = all.filter(function (e) { return mine.indexOf(e) < 0 && !shown[e.id]; }).map(function (e) { return [e, e.c.reduce(function (n, t) { return n + (tags[t] || 0) * 3; }, 0) + (e.l || '').toLowerCase().split(' ').reduce(function (n, t) { return n + (tags[t] ? 0.2 : 0); }, 0) + Math.random()]; })
        .filter(function (x) { return x[1] > 3; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, +sec.getAttribute('data-foryou')).map(function (x) { return x[0]; });
      if (!got.length) return;
      sec.hidden = false; fill($('ul', sec), mark(got));
    });
    $$('[data-random]').forEach(function (ul) {
      var n = +ul.getAttribute('data-random'), queue = [];
      function roll() { if (queue.length < n) queue = fresh(all); fill(ul, mark(queue.splice(0, n))); }
      roll();
    });
    $$('[data-stream]').forEach(function (ul) {
      var n = +ul.getAttribute('data-stream'), b = $('[data-more]', ul.closest('.home-sec')), miss = $('.missing', ul.closest('.home-sec'));
      $$('.sec-newest .card').forEach(function (c) { shown[c.getAttribute('data-id')] = 1; });
      var queue = fresh(all.filter(function (e) { return !shown[e.id]; }));
      fill(ul, queue.splice(0, n));
      function end() { b.hidden = !queue.length; if (!queue.length) miss.firstChild.textContent = S.seenAll + ' '; }
      b.addEventListener('click', function () { var first = null; queue.splice(0, n).forEach(function (e) { var c = cardNode(e); first = first || c; ul.appendChild(c); }); dress(ul); end(); if (first) $('a', first).focus({ preventScroll: true }); });
      end();
    });
    starredSection();
    $$('[data-home]').forEach(function (s) { if (hidden.indexOf(s.getAttribute('data-home')) >= 0) s.hidden = true; });
    dress(document);
  }

  // The parts of the home page that show what the site can do. Every panel is the real thing, so clicking and typing in it works.
  // How far somebody scrolled is how much they see. Once a visitor uses a panel, scrolling leaves it alone.
  function tourStart() {
    var root = document.documentElement, calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches) || !window.requestAnimationFrame;
    var sticks = !!(window.CSS && CSS.supports && CSS.supports('position', 'sticky')), LONG = { search: 2.6, filters: 2.1, explore: 1.5, settings: 1.3, text: 0.8 };
    function cap(x) { return Math.max(0, Math.min(1, x)); }
    function soft(x) { x = cap(x); return x * x * (3 - 2 * x); }
    function reveal(n, x) { x = Math.round(soft(x) * 100) / 100; if (n.seen === x) return; n.seen = x; n.style.opacity = x === 1 ? '' : x; n.style.transform = x === 1 ? '' : 'translateY(' + ((1 - x) * 2.2).toFixed(2) + 'rem)'; }
    var refresh = [];
    var parts = $$('.part').map(function (part) {
      var m = { el: part, pin: $('.part-pin', part), long: LONG[part.getAttribute('data-part')] || 1, mine: false, words: [], draw: function () {} }, panel = $('.panel', part), go = $('[data-go]', part);
      // The words light up one after the other.
      if (!calm) $$('.part-words h2,.part-words p', part).forEach(function (h) { var t = h.textContent.split(' '); h.textContent = ''; t.forEach(function (w, i) { if (i) h.appendChild(document.createTextNode(' ')); var s = el('span', { text: w }); h.appendChild(s); m.words.push(s); }); });
      var kind = part.getAttribute('data-part');
      if (kind === 'search') searchPanel(m, panel, go);
      if (kind === 'filters') filterPanel(m, panel, go);
      if (kind === 'explore') m.draw = function (p) { var l = $$('li', panel).filter(function (x) { return !x.hidden; }); l.forEach(function (li, i) { reveal(li, (p * 1.25 - i / l.length) * 5 + 1); }); };
      if (kind === 'settings') { settingsPanel(panel); m.draw = function (p) { $$('.choice', panel).forEach(function (c, i) { reveal(c, p * 5 - i * 1.1 + 0.8); }); }; }
      return m;
    });

    function searchPanel(m, panel, go) {
      var form = $('.askbox', panel), box = $('input', form), found = $('[data-found]', panel), qs = JSON.parse(form.getAttribute('data-questions')), last = null;
      function fits(q) { var Q = query(q); return D.entries.filter(function (e) { return visible(e) && score(e, Q); }).sort(function (a, b) { return score(b, Q) - score(a, Q); }); }
      function look(q, whole) {
        if (q === last) return; last = q;
        // Half a question can mean anything, so until it is all there only show what belongs to the whole one.
        var end = whole && whole !== q ? fits(whole) : null, top = norm(q).length < 3 ? [] : fits(q).filter(function (e) { return !end || end.indexOf(e) >= 0; }).slice(0, 3);
        found.textContent = '';
        if (top.length) found.appendChild(el('ol', {}, top.map(function (e) { return el('li', {}, [el('a', { href: to('/e/' + e.id + '/') }, [el('strong', { text: e.n, dir: 'auto' }), langTag(e), el('span', { text: e.s, dir: 'auto' })])]); })));
        go.href = to('/browse/') + (q ? '?q=' + encodeURIComponent(q) : ''); go.textContent = q ? S.tourResults : S.tourAll;
      }
      box.addEventListener('input', function () { m.mine = true; look(box.value.trim()); });
      box.addEventListener('focus', function () { m.mine = true; });
      m.full = function () { if (!m.mine) box.value = qs[0] || ''; look(box.value.trim()); };
      refresh.push(function () { last = null; look(box.value.trim()); });
      m.draw = function (p) {
        if (!qs.length) return;
        var at = Math.min(qs.length - 1, Math.floor(p * qs.length)), u = p * qs.length - at, q = qs[at], n = Math.round(q.length * (u < 0.6 ? u / 0.6 : u > 0.9 && at < qs.length - 1 ? (1 - u) / 0.1 : 1)), t = q.slice(0, n);
        if (box.value !== t) box.value = t;
        // It searches after every whole word, like it does when you type.
        look(n === q.length ? q : t.slice(0, t.lastIndexOf(' ') + 1).trim(), q);
        reveal(found, u > 0.9 && at < qs.length - 1 ? (1 - u) / 0.1 : 0.25 + u * 2);
      };
    }

    function filterPanel(m, panel, go) {
      var wrap = $('[data-picks]', panel), left = $('[data-left]', panel), picks = [], st = emptyState(), shown = 0, run = 0, steps = [];
      try { picks = JSON.parse(wrap.getAttribute('data-picks')).filter(function (p) { var f = field(p.field); return f && f.type !== 'matrix' && (f.type === 'bool' || f.options.some(function (o) { return o.id === p.option; })); }); } catch (e) { /* none */ }
      function name(p) { var f = field(p.field); return f.type === 'bool' ? f.label : f.options.filter(function (o) { return o.id === p.option; })[0].label; }
      function state(p) { var o = st.f[p.field]; return !o ? '' : o.only.indexOf(p.option) >= 0 ? 'only' : o.not.indexOf(p.option) >= 0 ? 'not' : ''; }
      function put(p, s) { var o = st.f[p.field] || (st.f[p.field] = { only: [], not: [] }); ['only', 'not'].forEach(function (k) { o[k] = o[k].filter(function (x) { return x !== p.option; }); }); if (s) o[s].push(p.option); }
      function total() { return D.entries.filter(function (e) { return visible(e) && passes(e, st); }).length; }
      function say(n) { if (shown !== n) { shown = n; left.textContent = n; } }
      function paint() {
        buttons.forEach(function (b, i) { var s = state(picks[i]); if (b.getAttribute('data-state') === s) return; b.setAttribute('data-state', s); b.setAttribute('aria-pressed', s === 'not' ? 'mixed' : s ? 'true' : 'false'); b.setAttribute('aria-label', name(picks[i]) + (s === 'only' ? ': only these' : s === 'not' ? ': not these' : '')); b.firstChild.textContent = s === 'only' ? '✓' : s === 'not' ? '–' : ''; });
        var q = serial(st); go.href = to('/browse/') + (q ? '?' + q : ''); go.textContent = q ? S.tourSee : S.tourAll;
      }
      function count() {
        var from = shown, goal = total(), t0 = Date.now(), me = ++run;
        if (calm) return say(goal);
        (function f() { if (me !== run) return; var t = soft((Date.now() - t0) / 400); say(Math.round(from + (goal - from) * t)); if (t < 1) requestAnimationFrame(f); })();
      }
      function fill(i, x) { buttons[i].style.setProperty('--fill', Math.round(cap(x) * 1000) / 10 + '%'); }
      var buttons = picks.map(function (p, i) { return el('button', { type: 'button', 'class': 'fopt', 'data-state': '-', 'data-tip': S.tipFilter, onclick: function () { if (!m.mine) { m.mine = true; } var s = state(p); put(p, !s ? 'only' : s === 'only' ? 'not' : ''); fill(i, state(p) ? 1 : 0); paint(); count(); } }, [el('span', { 'class': 'box', 'aria-hidden': 'true' }), el('span', { 'class': 'lab', text: name(p) })]); });
      wrap.textContent = ''; buttons.forEach(function (b) { wrap.appendChild(b); });
      function upTo(n) { picks.forEach(function (p, i) { put(p, i < n ? (p.not ? 'not' : 'only') : ''); }); }
      function learn() { var keep = picks.map(state); steps = []; for (var i = 0; i <= picks.length; i++) { upTo(i); steps.push(total()); } picks.forEach(function (p, i) { put(p, keep[i]); }); }
      learn(); paint(); say(steps[0]);
      refresh.push(function () { learn(); if (m.mine || !m.on) say(total()); else m.last = null; });
      m.draw = function (p) {
        if (!picks.length) return;
        var x = cap(p * 1.12) * picks.length, i = Math.min(picks.length - 1, Math.floor(x)), u = x - i;
        run++; picks.forEach(function (_, k) { fill(k, x - k); }); upTo(x >= picks.length ? picks.length : i + (u >= 0.5 ? 1 : 0)); paint();
        say(Math.round(steps[i] + (steps[i + 1] - steps[i]) * soft(u)));
      };
    }

    function settingsPanel(panel) {
      var box = $('[data-tryout]', panel), lf = field(D.languageField); box.textContent = '';
      function choice(title, opts, on, pick, many) {
        var bs = opts.map(function (o) { return el('button', { type: 'button', text: o[1], onclick: function () { pick(o[0]); sync(); if (many) { refresh.forEach(function (f) { f(); }); follow(); } } }); });
        function sync() { bs.forEach(function (b, i) { b.setAttribute('aria-pressed', on(opts[i][0]) ? 'true' : 'false'); }); }
        sync(); box.appendChild(el('div', { 'class': 'choice', role: 'group', 'aria-label': title }, [el('p', { text: title }), el('div', {}, bs)]));
      }
      function same(k) { return function (v) { return get(k) === v; }; }
      function save(k) { return function (v) { set(k, v); measure(); }; }
      choice(S.tourColors, [['system', 'Same as my device'], ['light', 'Light'], ['dark', 'Dark']], same('theme'), save('theme'));
      choice(S.tourSize, [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['huge', 'Very large']], same('size'), save('size'));
      if (lf) choice(S.tourLanguages, lf.options.filter(function (o) { return !o.universal; }).map(function (o) { return [o.id, o.label]; }), function (v) { return arr('languages').indexOf(v) >= 0; }, function (v) { var a = arr('languages'), had = a.indexOf(v) >= 0; a = a.filter(function (x) { return x !== v; }); if (!had) a.push(v); set('languages', a); }, true);
    }

    // The background passes through its colors from the top of the page to the bottom.
    var sky = (D.sky || []).map(function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); });
    function color(x) { x = cap(x) * (sky.length - 1); var i = Math.min(sky.length - 2, Math.floor(x)), u = x - i; return 'rgb(' + sky[i].map(function (v, k) { return Math.round(v + (sky[i + 1][k] - v) * u); }).join(',') + ')'; }
    var painted = -1;
    function paintSky() {
      if (sky.length < 2) return;
      var P = Math.round(cap(window.pageYOffset / Math.max(1, root.scrollHeight - window.innerHeight)) * 250) / 250, s = document.body.style;
      if (P === painted) return; painted = P;
      s.setProperty('--a', color(P)); s.setProperty('--b', color(P + 0.2)); s.setProperty('--c', color(P - 0.16)); s.setProperty('--x', Math.round(88 - 76 * P) + '%'); s.setProperty('--y', Math.round(12 + 60 * P) + '%');
    }
    // A part stays on the screen while it plays, but only where all of it fits.
    function measure() {
      var h = window.innerHeight;
      parts.forEach(function (m) {
        m.el.classList.remove('stays'); m.el.style.minHeight = '';
        m.on = !calm && sticks && !m.el.hidden && m.pin.scrollHeight <= h + 1 && m.pin.getBoundingClientRect().height <= h + 1; m.last = null;
        if (m.on) { m.el.classList.add('stays'); m.el.style.minHeight = Math.round(h * (1 + m.long)) + 'px'; }
        else { m.words.forEach(function (w) { w.style.opacity = ''; }); $$('[style]', m.el).forEach(function (n) { if (n.seen !== undefined) reveal(n, 1); }); if (m.full) m.full(); m.pin.style.opacity = ''; }
      });
      follow();
    }
    function follow() {
      var h = window.innerHeight; paintSky();
      parts.forEach(function (m) {
        if (!m.on) return;
        var r = m.el.getBoundingClientRect(), off = r.top > h || r.bottom < 0;
        if (off) { if (!m.mine && m.last === null) m.draw(r.top > 0 ? 0 : 1); if (m.mine && !m.el.contains(document.activeElement)) m.mine = false; m.last = r.top > 0 ? 0 : 1; return; }
        var t = -r.top / h, p = cap(t / (r.height / h - 1));
        m.words.forEach(function (w, i) { var o = Math.round((0.16 + 0.84 * soft((t + 0.55 - i / m.words.length * 0.55) * 4)) * 100) / 100; if (w.o !== o) { w.o = o; w.style.opacity = o === 1 ? '' : o; } });
        var out = Math.round(soft((r.bottom / h - 0.35) / 0.5) * 100) / 100; if (m.out !== out) { m.out = out; m.pin.style.opacity = out === 1 ? '' : out; }
        if (!m.mine && m.last !== p) { m.last = p; m.draw(p); }
      });
    }
    var due, wide = window.innerWidth;
    window.addEventListener('scroll', function () { if (due) return; due = true; (window.requestAnimationFrame || setTimeout)(function () { due = false; follow(); }); }, { passive: true });
    window.addEventListener('resize', function () { if (window.innerWidth !== wide) { wide = window.innerWidth; measure(); } }); // a phone's address bar sliding away is not a resize
    measure();
  }
  // Says which language something is in when that is not the language of this site.
  function langTag(e) {
    var f = field(D.languageField), v = f ? e.v[f.id] : [];
    if (!D.mine || !v.length || v.indexOf(D.mine) >= 0 || universal(f, v)) return null;
    return el('bdi', { 'class': 'chip chip-lang', text: f.options.filter(function (o) { return v.indexOf(o.id) >= 0; }).map(function (o) { return o.label; }).join(', ') });
  }

  /* ---------- Browse ---------- */
  function browseStart() {
    var root = $('#browse'), scope = root.getAttribute('data-scope'), lane = root.getAttribute('data-lane');
    var listEl = $('#list'), q = $('#q'), sort = $('#sort'), box = $('#filter-box');
    var st = parse(location.search), nodes = {}, openGroups = {};
    q.value = st.q;
    $('#sort-wrap').hidden = false;
    if (window.matchMedia('(min-width:56.010em)').matches) box.open = true;
    var base = D.entries.filter(function (e) { return (!scope || e.c.indexOf(scope) >= 0) && (lane !== 'paid' || e.p) && (lane !== 'odds' || e.o) && (lane !== 'src' || hiddenSource(e)); });

    function groupOptions(f) {
      if (f.type === 'tags') { var seen = {}; base.forEach(function (e) { e.v[f.id].forEach(function (t) { seen[t.toLowerCase()] = t; }); }); return Object.keys(seen).sort().map(function (k) { return { id: k, label: seen[k] }; }); }
      if (f.options.length) return f.options;
      return [{ id: 'yes', label: S.yes }, { id: 'no', label: S.no }];
    }
    var groups = (scope ? [] : [{ id: 'cat', label: S.category, opts: D.cats }]).concat(D.fields.filter(function (f) { return f.filter; }).map(function (f) { return { id: f.id, label: f.label, f: f, help: f.help, opts: groupOptions(f) }; })).filter(function (g) { return g.opts.length; });
    function tri(g) { if (g.id === 'cat' && !g.f) return st.cat; return st.f[g.id] || (st.f[g.id] = { only: [], not: [] }); }
    function stateOf(o, id) { return o.only.indexOf(id) >= 0 ? 'only' : o.not.indexOf(id) >= 0 ? 'not' : ''; }
    function cycle(g, id) {
      var o = tri(g), s = stateOf(o, id);
      o.only = o.only.filter(function (x) { return x !== id; }); o.not = o.not.filter(function (x) { return x !== id; });
      if (!s) o.only.push(id); else if (s === 'only') o.not.push(id);
      draw();
    }
    function active(g) { if (g.f && g.f.type === 'matrix') return Object.keys(st.f[g.id] || {}).length; var o = tri(g); return o.only.length + o.not.length; }

    function drawFilters(pool) {
      var wrap = $('#filters'), focus = document.activeElement && document.activeElement.getAttribute('data-k');
      wrap.textContent = '';
      wrap.appendChild(el('p', { 'class': 'muted small', text: S.filterHint }));
      groups.forEach(function (g, gi) {
        var key = g.f ? g.id : '_cat', n = active(g);
        var open = openGroups[key] !== undefined ? openGroups[key] : (gi < 3 || n > 0);
        var d = el('details', { 'class': 'fgroup', open: open }, [el('summary', { 'data-tip': g.f ? g.f.tip || g.help : S.tipFilters, text: g.label + (n ? ' (' + n + ')' : '') })]);
        d.addEventListener('toggle', function () { openGroups[key] = d.open; });
        if (g.help) d.appendChild(el('p', { 'class': 'muted small', text: g.help }));
        g.opts.forEach(function (o) {
          if (g.f && g.f.type === 'matrix') {
            var cur = (st.f[g.id] || {})[o.id] || '';
            var sel = el('select', { 'data-k': key + o.id, onchange: function () { var m = st.f[g.id] || (st.f[g.id] = {}); if (sel.value) m[o.id] = sel.value; else delete m[o.id]; draw(); } },
              [['', S.any], ['works', S.works], ['ok', S.notBlocked]].map(function (x) { return el('option', { value: x[0], selected: x[0] === cur, text: x[1] }); }));
            d.appendChild(el('label', { 'class': 'fsel', 'data-tip': o.tip || S.tipWebFilter }, [el('span', { text: o.label }), sel]));
            return;
          }
          var s = stateOf(tri(g), o.id);
          var count = (!g.f && o.off ? matched : pool).filter(function (e) { if (!passes(e, st, g.f ? g.id : 'cat')) return false; var v = g.f ? e.v[g.id] : e.c; return v.some(function (x) { return (g.f && g.f.type === 'tags' ? x.toLowerCase() : x) === o.id; }); }).length;
          d.appendChild(el('button', { type: 'button', 'class': 'fopt', 'data-state': s, 'data-k': key + o.id, 'aria-label': o.label + (s === 'only' ? ': only these' : s === 'not' ? ': not these' : ''), 'data-tip': [o.tip || (!g.f && o.desc) || (g.f && g.f.type === 'bool' && g.f.tip ? g.f.tip : ''), S.tipFilter].filter(Boolean).join(' '), 'aria-pressed': s === 'not' ? 'mixed' : s === 'only' ? 'true' : 'false', onclick: function () { cycle(g, o.id); } },
            [el('span', { 'class': 'box', 'aria-hidden': 'true', text: s === 'only' ? '✓' : s === 'not' ? '–' : '' }), el('span', { 'class': 'lab', text: o.label }), el('span', { 'class': 'num', text: String(count) })]));
        });
        wrap.appendChild(d);
      });
      if (focus) { var again = $$('[data-k]', wrap).filter(function (x) { return x.getAttribute('data-k') === focus; })[0]; if (again) again.focus(); }
    }
    function drawActive() {
      var a = $('#active'); a.textContent = '';
      var total = 0;
      groups.forEach(function (g) {
        if (g.f && g.f.type === 'matrix') { var m = st.f[g.id] || {}; Object.keys(m).forEach(function (k) { var o = g.opts.filter(function (x) { return x.id === k; })[0]; if (!o) return; total++; a.appendChild(el('button', { type: 'button', 'class': 'pill', 'data-tip': S.tipPill, text: o.label + ': ' + (m[k] === 'works' ? S.works : S.notBlocked), onclick: function () { delete m[k]; draw(); } })); }); return; }
        var t = tri(g);
        t.only.concat(t.not).forEach(function (id) {
          var o = g.opts.filter(function (x) { return x.id === id; })[0], not = t.not.indexOf(id) >= 0;
          total++;
          a.appendChild(el('button', { type: 'button', 'class': 'pill', 'data-tip': S.tipPill, text: (not ? 'Not ' : '') + (g.f && g.f.type === 'bool' ? g.label + ': ' : '') + (o ? o.label : id), onclick: function () { t.only = t.only.filter(function (x) { return x !== id; }); t.not = t.not.filter(function (x) { return x !== id; }); draw(); } }));
        });
      });
      $('#filter-count').textContent = total ? '(' + total + ')' : '';
      if (!total && !st.q) return;
      a.appendChild(el('button', { type: 'button', 'class': 'linkish', 'data-tip': S.tipClear, text: S.clear, onclick: function () { var s = st.sort; st = emptyState(); st.sort = s; q.value = ''; draw(); } }));
      a.appendChild(el('button', { type: 'button', 'class': 'linkish', 'data-tip': S.tipCopyLink, text: S.copyLink, onclick: function (ev) { var b = ev.target, u = location.href; var done = function () { b.textContent = S.copied; }; if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, function () { window.prompt(S.copyLink, u); }); else window.prompt(S.copyLink, u); } }));
      a.appendChild(el('button', { type: 'button', 'class': 'linkish', 'data-tip': S.tipSaveSearch, text: S.saveSearch, onclick: function () { var n = window.prompt(S.saveSearch, st.q || document.title.split(' · ')[0]); if (n) { set('saved', arr('saved').concat([{ name: n.slice(0, 80), url: location.pathname + location.search }])); draw(); } } }));
    }
    function drawNotices(hid, lost) {
      var n = $('#notices'); n.textContent = '';
      if (closest) n.appendChild(el('p', { 'class': 'notice', text: S.closest }));
      var p = el('p', { 'class': 'notice' }), none = !$('#empty').hidden, gone = $('#gone'), total = 0;
      gone.textContent = '';
      [['paid', S.paidHidden], ['odds', S.oddsHidden], ['off', S.catHidden + ' ' + offNames()], ['src', S.sourceHidden], ['lang', S.languageHidden], ['all', S.personalHidden]].forEach(function (x) {
        if (!hid[x[0]]) return;
        total += hid[x[0]];
        function show() { st[x[0]] = true; draw(); }
        // With nothing else on the page, say it loudly instead of “nothing matches”.
        if (none) { gone.appendChild(el('p', {}, [hid[x[0]] + ' ' + x[1] + ' ', el('button', { type: 'button', 'class': 'btn', 'data-tip': S.tipShow, text: S.show, 'aria-label': S.show + ': ' + x[1], onclick: show })])); return; }
        if (lost === x[0]) { n.insertBefore(el('p', { 'class': 'lost' }, [S.bestHidden + ' (' + hid[x[0]] + ' ' + x[1] + ') ', el('button', { type: 'button', 'class': 'btn', 'data-tip': S.tipShow, text: S.show, 'aria-label': S.show + ': ' + x[1], onclick: show })]), n.firstChild); return; }
        if (p.childNodes.length) p.appendChild(el('span', { 'class': 'sep', 'aria-hidden': 'true', text: ' · ' }));
        p.appendChild(el('span', { 'class': 'hid-part' }, [hid[x[0]] + ' ' + x[1] + ' ', el('button', { type: 'button', 'class': 'linkish', 'data-tip': S.tipShow, text: S.show, 'aria-label': S.show + ': ' + x[1], onclick: show })]));
      });
      gone.hidden = !(none && total); $('#nothing').hidden = none && total > 0;
      if (!gone.hidden) gone.insertBefore(el('h2', { text: total === 1 ? S.goneOne : S.goneMany.replace('{n}', total) }), gone.firstChild);
      if (p.childNodes.length) n.appendChild(p);
      var saved = arr('saved');
      if (saved.length) n.appendChild(el('p', { 'class': 'notice' }, [S.savedSearches + ': '].concat(saved.reduce(function (o, s, i) { if (i) o.push(' · '); o.push(el('a', { href: s.url, text: s.name })); return o; }, []))));
    }
    var closest = false, matched = base, ai = { q: null, hits: null }, aiOff = location.protocol === 'file:', aiTimer;
    // The word results are already on the page. This only improves them, and nothing happens if it fails or is slow.
    function askAi(Q) {
      clearTimeout(aiTimer);
      var text = st.q;
      if (aiOff || !get('smart') || ai.q === text || !wantsAi(text, Q) || !window.fetch) return;
      aiTimer = setTimeout(function () {
        ai = { q: text, hits: null };
        post('/find', { q: text.slice(0, 200) }).then(function (r) {
          if (r.status === 404 || r.status === 405) aiOff = true; // this copy of the site has no AI search
          return r.ok ? r.json() : null;
        }).then(function (o) { if (o && o.hits && ai.q === text && st.q === text) { ai.hits = o.hits; draw(); } })['catch'](function () { /* keep the word results */ });
      }, asked ? 350 : 0);
      asked = true;
    }
    var asked = false;
    function draw() {
      var Q = query(st.q), hid = { paid: 0, odds: 0, off: 0, src: 0, lang: 0, all: 0 }, pool = [], scores = {}, lost = { v: 0, why: '' };
      if (Q.length) { if (ai.q === st.q && ai.hits && get('smart')) blend(Q, ai.hits); else askAi(Q); } else clearTimeout(aiTimer);
      base.forEach(function (e) {
        if (Q.length) { scores[e.id] = score(e, Q); if (!scores[e.id]) return; }
        var why = !lane && e.p && !get('showPaid') && !st.paid ? 'paid' : !lane && e.o && !get('showOdds') && !st.odds ? 'odds' : !lane && !st.off && turnedOff(e, scope, st.cat.only) ? 'off' : !lane && !st.src && !allowed(e) ? 'src' : !st.lang && !speaks(e) ? 'lang' : !st.all && !suits(e, scope) ? 'all' : '';
        if (why) { if (passes(e, st)) { hid[why]++; if (scores[e.id] > lost.v) lost = { v: scores[e.id], why: why }; } return; }
        pool.push(e);
      });
      var out = pool.filter(function (e) { return passes(e, st); });
      matched = Q.length ? base.filter(function (e) { return scores[e.id]; }) : base;
      closest = Q.length > 0 && out.length > 0 && !(Q.ai >= 0.85) && !out.some(function (e) { return Q.hit[e.id].all; });
      if (out.some(function (e) { return scores[e.id] >= lost.v; })) lost.why = '';
      var mode = st.sort || (Q.length ? '' : get('sort'));
      out.sort(function (a, b) {
        var r = 0;
        if (mode === 'new') r = b.a.localeCompare(a.a); else if (mode === 'checked') r = b.ck.localeCompare(a.ck); else if (mode !== 'name') r = (scores[b.id] || 0) - (scores[a.id] || 0);
        return r || a.n.localeCompare(b.n);
      });
      listEl.textContent = '';
      var frag = document.createDocumentFragment();
      out.forEach(function (e) { frag.appendChild(nodes[e.id] || (nodes[e.id] = cardNode(e))); });
      listEl.appendChild(frag);
      $('#count').textContent = out.length + ' ' + (out.length === 1 ? S.result : S.results);
      $('#empty').hidden = out.length > 0;
      var ab = $('.ask-box'); if (ab && !$('#empty').hidden) { var askIdea = $('[name=idea]', ab); if (!askIdea.value || askIdea.value === ab.getAttribute('data-q')) askIdea.value = (st.q || '').slice(0, 150); ab.setAttribute('data-q', askIdea.value); $('[name=from]', ab).value = location.pathname + location.search; $('[name=fromTitle]', ab).value = pageName(); }
      sort.value = mode;
      drawFilters(pool); 
      var s = serial(st);
      try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); } catch (e) { /* some browsers refuse this for files opened from disk */ }
      drawActive(); drawNotices(hid, lost.why); dress(listEl);
    }
    var timer;
    q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { st.q = q.value.trim(); draw(); }, 120); });
    $('#search-form').addEventListener('submit', function (ev) { ev.preventDefault(); clearTimeout(timer); st.q = q.value.trim(); draw(); });
    sort.addEventListener('change', function () { st.sort = sort.value; draw(); });
    draw();
  }

  /* ---------- Settings ---------- */
  function settingsStart() {
    var root = $('#settings'); root.textContent = '';
    function row(label, help, input) { return el('label', { 'class': 'srow' }, [el('span', {}, [label, help && el('small', { text: help })]), input]); }
    function choose(k, opts, label, help) { var s = el('select', { onchange: function () { set(k, s.value); } }, opts.map(function (o) { return el('option', { value: o[0], selected: String(get(k) || '') === o[0], text: o[1] }); })); return row(label, help, s); }
    function toggle(k, label, help) { var c = el('input', { type: 'checkbox', onchange: function () { set(k, c.checked); } }); c.checked = !!get(k); return row(label, help, c); }
    function many(k, items, invert, tip) {
      return el('div', { 'class': 'checks' }, items.map(function (o) {
        var c = el('input', { type: 'checkbox', onchange: function () { var a = arr(k).filter(function (x) { return x !== o.id; }); if (c.checked !== !!invert) a.push(o.id); set(k, a); } });
        c.checked = (arr(k).indexOf(o.id) >= 0) !== !!invert;
        return el('label', { 'data-tip': o.desc || tip }, [c, el('span', { text: o.label || o.name || o.title })]);
      }));
    }
    function group(title, kids) { root.appendChild(el('fieldset', {}, [el('legend', { text: title })].concat(kids))); }
    var wf = field(D.webFilterField), df = field(D.deviceField);
    group('What you see', [
      toggle('showPaid', 'Show paid tools', 'Off means searches only tell you how many were hidden.'),
      toggle('showOdds', 'Show “' + S.oddsTitle + '”', S.oddsIntro)
    ].concat(D.cats.filter(function (c) { return c.off; }).map(function (c) {
      var i = el('input', { type: 'checkbox', onchange: function () { var m = Object.assign({}, get('catsOn')); m[c.id] = i.checked; set('catsOn', m); } });
      i.checked = !!(get('catsOn') || {})[c.id];
      return row('Show “' + c.label + '”', c.desc, i);
    })));
    var sf = field(D.sourceField);
    if (sf && sf.options.length) group(S.sourceSettings, [el('p', { 'class': 'muted small', text: S.sourceHelp }), el('div', { 'class': 'checks' }, sf.options.map(function (o) {
      var c = el('input', { type: 'checkbox', onchange: function () { var m = Object.assign({}, get('from')); m[o.id] = c.checked; set('from', m); } });
      c.checked = sourceOn(o);
      return el('label', { 'data-tip': o.tip }, [c, el('span', { text: o.label })]);
    }))]);
    if (wf && wf.options.length) group('Your web filter', [
      choose('webFilter', [['', 'None or not listed']].concat(wf.options.map(function (o) { return [o.id, o.label]; })), 'I use', 'Entries will say whether they work with it, wherever that is known.'),
      toggle('hideBlocked', 'Hide things it blocks', 'Things we don’t know enough about still show.')]);
    if (df) group('Your devices', [el('p', { 'class': 'muted small', text: 'Tick what you have and the rest is hidden. Tick nothing to see everything.' }), many('devices', df.options.filter(function (o) { return !o.universal; }), false, S.tipDevice)]);
    var lf = field(D.languageField);
    if (lf) group(S.languageSettings, [el('p', { 'class': 'muted small', text: S.languageHelp }), many('languages', lf.options.filter(function (o) { return !o.universal; }), false, S.tipLanguage), toggle('languagesOnly', S.languageOnly, S.languageOnlyHelp)]);
    group('Look', [
      choose('theme', [['system', 'Same as my device'], ['light', 'Light'], ['dark', 'Dark']], 'Colors'),
      choose('view', [['list', 'List'], ['grid', 'Cards']], 'Layout'),
      choose('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], 'Spacing'),
      choose('size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['huge', 'Very large']], 'Text size')]);
    group('Behavior', [
      choose('sort', [['name', S.sortName], ['new', S.sortNew], ['checked', S.sortChecked]], 'Usual order'),
      toggle('smart', S.smartLabel, S.smartHelp),
      toggle('newTab', 'Open outside links in a new tab')]);
    group('Categories to show', [many('hiddenCats', D.cats.filter(function (c) { return !c.off; }), true, S.tipHideCat)]);
    group('Sections to show on the home and Explore pages', [many('hiddenHome', D.home, true, S.tipHideHome)]);
    var saved = arr('saved');
    if (saved.length) group(S.savedSearches, [el('ul', { 'class': 'saved' }, saved.map(function (s, i) { return el('li', {}, [el('a', { href: s.url, text: s.name }), el('button', { type: 'button', 'class': 'linkish', text: 'Remove', 'data-tip': S.tipRemoveSaved, 'aria-label': 'Remove ' + s.name, onclick: function () { set('saved', arr('saved').filter(function (_, j) { return j !== i; })); settingsStart(); } })]); }))]);
    var file = el('input', { type: 'file', accept: '.json', hidden: true, onchange: function () {
      if (!file.files[0]) return;
      file.files[0].text().then(function (t) { var o = JSON.parse(t); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; if (o.saved) o.saved = [].concat(o.saved).filter(function (s) { return s && typeof s.url === 'string' && /^\/(?![\/\\])/.test(s.url); }); delete o.who; o.keep = !!store.keep; store = o; save(); look(); settingsStart(); if (!store.keep) askKeep(); }).catch(function () { window.alert('That is not a settings file.'); });
    } });
    if (OFF.can) group(S.offlineLabel, [el('p', { 'class': 'muted small' }, [offHelp(), el('a', { href: '/p/about/#using-it-without-internet', text: S.offlineMore })])].concat(offSwitch()));
    group('Move or reset', [el('p', { 'class': 'muted small' }, [(store.keep ? S.deviceYes : S.deviceNo) + ' ', store.keep ? null : el('button', { type: 'button', 'class': 'linkish', text: S.keepYes, onclick: function () { keep(true); } }), ' ', el('a', { href: to('/p/privacy/'), text: S.privacyLink })]), el('p', { 'class': 'actions' }, [
      el('button', { type: 'button', 'class': 'btn ghost', 'data-tip': S.tipSaveFile, text: 'Save settings to a file', onclick: saveFile }),
      el('button', { type: 'button', 'class': 'btn ghost', 'data-tip': S.tipLoadFile, text: 'Load from a file', onclick: function () { file.click(); } }),
      el('button', { type: 'button', 'class': 'btn ghost', 'data-tip': S.tipReset, text: 'Reset everything', onclick: function () { if (window.confirm('Reset all settings, likes and saved searches on this device?' + (OFF.on ? ' This also deletes the copy for using it without internet.' : ''))) { forget(); settingsStart(); } } }), file])]);
  }

  /* ---------- Fix or add something ---------- */
  // Where someone was when they pressed a button, so a message makes sense to whoever reads it. It travels in the link and is not kept anywhere.
  var helpFrom = 'near the top of the page', VIA = '#via=', came = null;
  function pageName() { return document.title.replace(/ · [^·]*$/, ''); }
  if (location.hash.indexOf(VIA) === 0) { try { came = JSON.parse(decodeURIComponent(location.hash.slice(VIA.length))); } catch (e) { /* not ours */ } try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* opened as a file */ } }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
    var h = a.getAttribute('href');
    if (h === '#report') helpFrom = 'at the end of the page';
    else if (/(^|\/)(suggest|contact)\/(index\.html)?(\?|#|$)/.test(h) && page !== 'suggest' && page !== 'contact') {
      a.setAttribute('href', h.replace(/#.*$/, '') + VIA + encodeURIComponent(JSON.stringify({ button: '“' + a.textContent.trim() + '”, ' + (a.closest('header.top') ? 'in the top bar' : a.closest('footer') ? 'at the bottom of the page' : a.closest('#empty') ? 'under a search that found nothing' : 'on the page itself') + (a.getAttribute('data-about') ? ', under “' + a.getAttribute('data-about') + '”' : ''), from: location.pathname + location.search, fromTitle: pageName() })));
    }
  });
  function context(data) {
    if (data.kind === 'way') return;
    if (data.kind !== 'report') { if (came) { data.button = came.button; data.from = came.from; data.fromTitle = came.fromTitle; } }
    else { data.button = '“' + ($('#report>summary') || { textContent: S.report || '' }).textContent + '”, ' + helpFrom; data.view = location.search; }
  }
  document.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('#report>summary')) helpFrom = 'near the top of the page'; });
  var topic = false;
  // A link to something inside a closed fold (the README, a heading in it) opens the fold first.
  function openFold() { var id = decodeURIComponent(location.hash.slice(1)), t = id && document.getElementById(id); if (!t || id === 'report') return; var d = t, any = false; while (d) { if (d.tagName === 'DETAILS' && !d.open) { d.open = true; any = true; } d = d.parentElement; } if (any) t.scrollIntoView(); }
  openFold(); window.addEventListener('hashchange', openFold);
  function openHelp() { var d = $('#report'); if (!d || location.hash !== '#report') return; d.open = true; d.scrollIntoView({ block: 'center' }); var f = $(topic ? 'textarea' : 'select,textarea', d); if (topic) f.placeholder = S.forumPaste; if (f) f.focus({ preventScroll: true }); }
  window.addEventListener('hashchange', openHelp); openHelp();
  document.addEventListener('click', function (ev) { var a = ev.target.closest && ev.target.closest('a[href="#report"]'); if (!a) return;
    topic = a.hasAttribute('data-topic');
    if (topic) { var r = $('#report select'); if (r) [].forEach.call(r.options, function (o, i) { if (o.text === S.forumReason) r.selectedIndex = i; }); }
    setTimeout(openHelp, 0); });
  $$('form.feedback').forEach(function (rf) { rf.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var data = {}, out = $('.report-status', rf), b = $('button', rf);
    $$('input,select,textarea', rf).forEach(function (i) { data[i.name] = i.value; });
    context(data);
    b.disabled = true;
    function say(t) { out.textContent = t; b.disabled = false; }
    // Exported copies have no backend, so hand the visitor the text to send another way.
    function manual() {
      var t = [data.title + ' (' + data.page + (data.view || '') + ')', data.button && 'Button: ' + data.button, data.from && 'Came from: ' + data.fromTitle + ' (' + data.from + ')', data.reason, data.idea, data.link, data.text, data.contact].filter(Boolean).join('\n');
      say((S.reportFailed || 'This copy cannot send messages. Copy the text below and send it to us.'));
      var box = el('textarea', { rows: '5', readonly: true }); box.value = t;
      out.appendChild(box);
      out.appendChild(el('button', { type: 'button', 'class': 'linkish', text: S.reportCopy || 'Copy', onclick: function () { box.select(); document.execCommand('copy'); } }));
      var mail = rf.getAttribute('data-email');
      if (mail) out.appendChild(el('a', { 'class': 'mail', href: 'mailto:' + mail + '?subject=' + encodeURIComponent('Mistake: ' + data.title) + '&body=' + encodeURIComponent(t), text: mail }));
    }
    if (location.protocol === 'file:') return manual();
    post('/report', data).then(function (r) {
      if (!/json/.test(r.headers.get('content-type') || '')) throw 0;
      return r.json();
    }).then(function (r) { if (r.ok) { rf.reset(); say(rf.getAttribute('data-thanks')); } else say(r.errors.join(' ')); }).catch(function (e) { if (e && e.queued) { rf.reset(); say(S.offlineHeld); } else manual(); });
  }); });

  function ideasStart() {
    var f = $('form.feedback'); if (!f) return;
    var idea = $('[name=idea]', f), link = $('[name=link]', f), out = $('.dupes', f), q = new URLSearchParams(location.search).get('idea');
    if (q) { idea.value = q.slice(0, 150); idea.focus(); }
    function bare(u) { return u.toLowerCase().trim().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, ''); }
    function check() {
      out.textContent = '';
      var Q = query(idea.value), u = bare(link.value), hits = [];
      if (u.length > 4) hits = D.entries.filter(function (e) { return e.u.some(function (x) { return bare(x) === u; }); });
      if (norm(idea.value).length > 3) {
        hits = hits.concat(D.entries.map(function (e) { return [e, score(e, Q)]; }).filter(function (x) { return x[1] >= 4; }).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[0]; }));
      }
      hits = hits.filter(function (e, i) { return hits.indexOf(e) === i; }).slice(0, 3);
      var big = words(idea.value).filter(function (w) { return w.length > 4; });
      var same = D.ideas.filter(function (i) { var t = words(i.title); return big.some(function (w) { return t.some(function (x) { return x.length > 4 && near(w, x, 1); }); }); }).slice(0, 2);
      if (!hits.length && !same.length) return;
      out.appendChild(document.createTextNode(S.suggestDuplicate + ' '));
      hits.map(function (e) { return el('a', { href: to('/e/' + e.id + '/'), text: e.n }); }).concat(same.map(function (i) { return el('a', { href: '#idea-' + i.id, text: i.title }); })).forEach(function (a, i) { if (i) out.appendChild(document.createTextNode(' · ')); out.appendChild(a); });
    }
    var t; [idea, link].forEach(function (x) { x.addEventListener('input', function () { clearTimeout(t); t = setTimeout(check, 200); }); });
    check();
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== '/' || ev.ctrlKey || ev.metaKey || ev.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    var i = $('[data-main-search]') || $('input[type=search]');
    if (i) { ev.preventDefault(); i.focus(); i.select(); }
  });

  /* ---------- What a button does, shown when the mouse rests on it ---------- */
  var TIP = [['.brand', 'tipHome'], ['[data-star]', 'tipStar'], ['[data-vote]', 'tipVote'], ['[data-say]', 'tipSay'], ['[data-surprise]', 'tipSurpriseMe'], ['[data-more]', 'tipMore'], ['[data-forum]', 'tipForum'], ['[data-topic]', 'tipForumTell'], ['a[data-ext]', 'tipOpen'], ['#report>summary,a[href="#report"]', 'tipFix'], ['.feedback button.btn', 'tipSend'], ['.big-search button', 'tipSearch'], ['#filter-box>summary', 'tipFilters'], ['#sort,#sort-wrap', 'tipSort'], ['#ask', 'tipAsk'], ['.sec-ideas .sec-head a', 'tipAllIdeas']];
  function explain(n) {
    if (!D) return '';
    for (var i = 0; i < TIP.length; i++) if (n.matches(TIP[i][0])) return S[TIP[i][1]];
    if (n.matches('.chip')) {
      var t = n.textContent, got = '';
      D.fields.forEach(function (f) { if (f.type === 'bool' && f.label === t) got = got || f.tip; f.options.forEach(function (o) { if (o.label === t) got = got || o.tip; }); });
      return got;
    }
    if (n.matches('dt')) { var l = D.labels.filter(function (x) { return x.label === n.textContent; })[0]; return l ? l.tip : ''; }
    if (n.tagName !== 'A') return '';
    var h = '/' + n.getAttribute('href').replace(/^(\.\.?\/)+/, '').replace(/^\//, '').replace(/index\.html$/, '').replace(/[?#].*$/, ''), c = /^\/c\/([a-z0-9-]+)\/$/.exec(h), m;
    if (c) { m = D.cats.filter(function (x) { return x.id === c[1]; })[0]; return m ? m.desc : ''; }
    m = D.menu.filter(function (x) { return x.url === h; })[0];
    return (m && m.tip) || { '/suggest/': S.tipSuggest, '/settings/': S.tipSettings, '/paid/': S.tipPaid, '/odds/': S.oddsIntro, '/sources/': S.sourceIntro }[h] || '';
  }
  if (window.JFM_TIPS) window.JFM_TIPS(explain);

  function json(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  Promise.all(window.JFM_INDEX ? [window.JFM_INDEX, {}] : [json('/index.json'), json('/counts.json').catch(function () { return null; })]).then(function (got) {
    D = got[0]; S = D.strings; N = window.JFM_INDEX ? D.counts : got[1] || D.counts; prepare(); applySources(); headerTools(); hideTopOnPhones();
    if (page === 'home' || page === 'explore') { homeStart(); tourStart(); }
    if (page === 'suggest') ideasStart();
    if (page === 'entry') { var id = current(), seen = arr('seen').filter(function (x) { return x !== id; }); seen.push(id); set('seen', seen.slice(-300), true); }
    if (page === 'browse') browseStart();
    if (page === 'settings') settingsStart();
    dress(document); privacyStart(); offReady.then(function (on) { if (on) privacyStart(); offBar(); });
    if (!store.keep && Object.keys(store).some(function (k) { return k !== 'seen' && k !== 'keep'; })) askKeep(); // saved by an older version, before we asked
  }).catch(function (e) { if (window.console) console.error(e); });
})();
