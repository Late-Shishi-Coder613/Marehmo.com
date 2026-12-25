'use strict';
// Writes the whole public site as plain files. The admin is never included.
const fs = require('fs');
const path = require('path');
const render = require('./render');
const ROOT = path.join(__dirname, '..');

// For opening straight from a folder: every link becomes relative and the index loads as a script.
function relative(html, p) {
  const root = '../'.repeat(p.split('/').length - 2) || './';
  return html.replace(/(href|src|action)="\/([^"#]*)(#[^"]*)?"/g, (_, a, u, h = '') => `${a}="${root}${u === '' || u.endsWith('/') ? u + 'index.html' : u}${h}"`)
    .replace('<body ', `<body data-root="${root}" `)
    .replace(/<script src="([^"]*)app\.js"/, '<script src="$1index.js" defer></script>\n$&');
}

function build(doc, out = process.env.DIST_DIR || path.join(ROOT, 'dist'), offline = false) {
  const tmp = out + '.new';
  fs.rmSync(tmp, { recursive: true, force: true });
  let files = 0;
  const put = (p, b) => { const f = path.join(tmp, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); files++; };
  for (const [p, fn] of render.routes(doc)) {
    const r = fn();
    const body = offline && r.type.startsWith('text/html') ? relative(r.body, p) : r.body;
    if (offline && p === '/index.json') put('index.js', 'window.JFM_INDEX=' + body + ';');
    else put(p.endsWith('/') ? p + 'index.html' : p, body);
  }
  for (const f of ['style.css', 'app.js', 'tips.js']) put(f, fs.readFileSync(path.join(ROOT, 'public', f)));
  for (const f of fs.readdirSync(path.join(ROOT, 'public', 'img'))) put('img/' + f, fs.readFileSync(path.join(ROOT, 'public', 'img', f)));
  if (!offline) put('counts.json', JSON.stringify(require('./likes').counts()));
  if (!offline) put('_headers', "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Content-Security-Policy: default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'\n");
  fs.rmSync(out, { recursive: true, force: true });
  fs.renameSync(tmp, out);
  return { files, folder: out };
}
module.exports = build;
if (require.main === module) { const r = build(require('./store').load()); console.log(`Wrote ${r.files} files to ${r.folder}`); }
