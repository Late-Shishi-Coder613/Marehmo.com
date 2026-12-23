// Adds notes sent back from an offline copy to the live inbox:  node tools/import-notes.js my-notes-to-send.json
'use strict';
const fs = require('fs');
const reports = require('../src/reports');
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let n = 0;
for (const x of Array.isArray(list) ? list : []) if (reports.add(Object.assign({}, x, { contact: [x.contact, '(from the offline copy)'].filter(Boolean).join(' ') })).ok) n++;
console.log(`Added ${n} of ${list.length} notes.`);
