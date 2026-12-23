// Adds notes sent back from an offline copy to the live inbox:  node tools/import-notes.js my-notes-to-send.json
'use strict';
const fs = require('fs');
const reports = require('../src/reports');
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let n = 0; const failed = [];
for (const x of Array.isArray(list) ? list : []) {
  const r = reports.add(Object.assign({}, x, { contact: [x.contact, '(from the offline copy)'].filter(Boolean).join(' ') }), { own: true });
  if (r.ok) n++; else failed.push(x);
}
console.log(`Added ${n} of ${list.length} notes.`);
// Keep what didn't go in, so nothing is lost.
if (failed.length) { const f = process.argv[2].replace(/\.json$/, '') + '-not-added.json'; fs.writeFileSync(f, JSON.stringify(failed, null, 1)); console.log(`${failed.length} not added (empty, or the inbox is full). Kept in ${f}`); process.exitCode = 1; }
