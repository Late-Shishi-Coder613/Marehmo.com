// Only on the backend address (never the public site): an Edit button on every page. It opens the backend's own editor
// for this page in a panel beside it, so the fields are always the same as in the backend. Saving reloads the page.
(function () {
  'use strict';
  var p = location.pathname, m, hash;
  if ((m = p.match(/^\/e\/([^/]+)\//))) hash = 'entries/' + m[1];
  else if ((m = p.match(/^\/p\/([^/]+)\//))) hash = 'pages/' + m[1];
  else if ((m = p.match(/^\/c\/([^/]+)\//))) hash = 'categories/' + m[1];
  else if (p === '/' || p === '/index.html') hash = 'home';
  else if (/^\/explore\//.test(p)) hash = 'explore';
  else hash = 'wording';
  var what = { entries: 'this entry', pages: 'this page', categories: 'this category', home: 'the homepage', explore: 'the Explore page', wording: 'the wording' }[hash.split('/')[0]];
  var dirty = false, panel = null;
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'btn edit-here'; b.textContent = 'Edit'; b.title = 'Edit ' + what + ' here. Saving puts it on the public site at once.';
  // Top left, in the top bar just before the logo, so it never covers anything.
  var brand = document.querySelector('header .brand');
  if (brand) brand.parentNode.insertBefore(b, brand); else document.body.insertBefore(b, document.body.firstChild);
  function close() {
    if (dirty && !confirm('Throw away the changes you have not saved?')) return;
    panel.remove(); panel = null; dirty = false; document.documentElement.classList.remove('editing'); b.hidden = false;
  }
  b.onclick = function () {
    panel = document.createElement('div'); panel.className = 'edit-panel';
    var top = document.createElement('div'); top.className = 'edit-top';
    var t = document.createElement('strong'); t.textContent = 'Editing ' + what;
    var x = document.createElement('button'); x.type = 'button'; x.className = 'btn ghost'; x.textContent = 'Close'; x.onclick = close;
    var f = document.createElement('iframe'); f.src = '/admin/?embed#' + hash; f.title = 'Editor';
    top.append(t, x); panel.append(top, f); document.body.appendChild(panel);
    document.documentElement.classList.add('editing'); b.hidden = true;
  };
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || !panel) return;
    if (e.data.marehmo === 'dirty') dirty = !!e.data.on;
    if (e.data.marehmo === 'saved') { dirty = false; location.reload(); }
  });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel) close(); });
  var css = document.createElement('style');
  css.textContent = '.edit-here{flex:none;margin-inline-end:.6rem;padding:.25rem .8rem;font-size:.85rem;background:var(--help,#f5b335);color:var(--on-help,#222);border-color:var(--help,#f5b335)}' +
    '.edit-panel{position:fixed;top:0;bottom:0;inset-inline-end:0;width:min(46rem,100%);z-index:70;display:flex;flex-direction:column;background:var(--surface,#fff);border-inline-start:2px solid var(--accent,#185);box-shadow:0 0 24px rgba(0,0,0,.3)}' +
    '.edit-top{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:.5rem 1rem;border-bottom:1px solid var(--line,#ccc)}' +
    '.edit-panel iframe{flex:1;border:0;width:100%}' +
    '@media (min-width:110em){html.editing body{margin-inline-end:46rem}}';
  document.head.appendChild(css);
})();
