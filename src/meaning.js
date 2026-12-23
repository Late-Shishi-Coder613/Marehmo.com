'use strict';
// Asks the AI search (the ai folder) which entries fit a question. Optional: without AI_URL, or when it fails, the browser uses its own search.
const http = require('http');
const URL_ = process.env.AI_URL || '';
let busy = 0, restUntil = 0;
const ask = q => new Promise((ok, bad) => {
  const b = JSON.stringify({ q }), r = http.request(URL_ + '/find', { method: 'POST', timeout: 2000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }, res => {
    let s = ''; res.setEncoding('utf8'); res.on('data', d => { s += d; }); res.on('error', bad);
    res.on('end', () => { try { if (res.statusCode !== 200) throw new Error('It answered ' + res.statusCode); ok(JSON.parse(s).hits); } catch (e) { bad(e); } });
  });
  r.on('timeout', () => r.destroy(new Error('Too slow'))); r.on('error', bad); r.end(b);
});
// Gives [[id, score], ...] or null. Nothing is saved or logged.
async function find(q) {
  if (!URL_ || busy >= 8 || Date.now() < restUntil) return null;
  busy++;
  try { return await ask(q); } catch { restUntil = Date.now() + 3000; return null; } finally { busy--; }
}
module.exports = { on: !!URL_, find };
