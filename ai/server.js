'use strict';
// Finds entries by meaning. Only the site can reach this, it has no internet, and it never saves or logs what people search for.
// POST /find {"q":"..."} -> {"hits":[["entry-id",0.87],...]}, best first. The site does the rest, and works without this.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const SITE = process.env.SITE_URL || 'http://site:4614', CACHE = path.join(process.env.CACHE_DIR || path.join(__dirname, 'cache'), 'vectors.json');
const MODEL = 'Xenova/multilingual-e5-small', EVERY = 30000;
let run = null, pieces = [], last = '', busy = 0;

const hash = s => crypto.createHash('sha1').update(MODEL + s).digest('base64').slice(0, 20);
const embed = async t => (await run(t, { pooling: 'mean', normalize: true })).tolist();
const pack = v => Buffer.from(Float32Array.from(v).buffer).toString('base64');
const unpack = s => { const b = Buffer.from(s, 'base64'), f = new Float32Array(b.length / 4); for (let i = 0; i < f.length; i++) f[i] = b.readFloatLE(i * 4); return f; };
let known = {};
try { known = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { /* first start: everything gets read once */ }

// Reads entries that are new or changed. Searches go on using the previous version meanwhile.
async function refresh() {
  const r = await fetch(SITE + '/index.json', { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('The site answered ' + r.status);
  const raw = await r.text(), h = hash(raw);
  if (h === last) return;
  const want = [];
  for (const e of JSON.parse(raw.replace(/עברית/g, 'Hebrew')).entries) for (const t of [`${e.n}. ${e.s}`, ...String(e.q || '').split('\n'), String(e.b || '').slice(0, 500)]) if (t.trim()) want.push([e.id, 'passage: ' + t, hash(t)]);
  const todo = want.filter((x, i) => !known[x[2]] && want.findIndex(y => y[2] === x[2]) === i);
  for (let i = 0; i < todo.length; i += 8) { const part = todo.slice(i, i + 8), v = await embed(part.map(x => x[1])); part.forEach((x, k) => { known[x[2]] = pack(v[k]); }); }
  known = Object.fromEntries(want.map(x => [x[2], known[x[2]]]));
  pieces = want.map(x => [x[0], unpack(known[x[2]])]);
  last = h;
  if (todo.length) { fs.writeFileSync(CACHE + '.new', JSON.stringify(known)); fs.renameSync(CACHE + '.new', CACHE); console.log(`Read ${todo.length} new pieces of text, ${pieces.length} in all`); }
}

async function find(q) {
  const v = (await embed(['query: ' + q]))[0], best = new Map();
  for (const [id, p] of pieces) { let s = 0; for (let i = 0; i < p.length; i++) s += p[i] * v[i]; if (!(best.get(id) >= s)) best.set(id, s); }
  return [...best].sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => [x[0], Math.round(x[1] * 1e4) / 1e4]);
}

const server = http.createServer((req, res) => {
  const send = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/ready') return send(pieces.length ? 200 : 503, { pieces: pieces.length });
  if (req.url !== '/find' || req.method !== 'POST') return send(404, {});
  let b = ''; req.setEncoding('utf8');
  req.on('data', d => { b += d; if (b.length > 4000) req.destroy(); });
  req.on('end', async () => {
    let q; try { q = String(JSON.parse(b).q || '').trim().slice(0, 200); } catch { return send(400, {}); }
    if (!q) return send(400, {});
    if (!pieces.length || busy >= 8) return send(503, {});
    busy++;
    try { send(200, { hits: await find(q) }); } catch (e) { console.error('Search failed:', e.message); send(500, {}); } finally { busy--; }
  });
});

(async () => {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowRemoteModels = false; env.localModelPath = process.env.MODEL_DIR || path.join(__dirname, 'model');
  run = await pipeline('feature-extraction', MODEL, { dtype: 'q8', session_options: { intraOpNumThreads: 2 } });
  server.listen(+process.env.PORT || 4620, () => console.log('AI search is listening'));
  for (;;) { try { await refresh(); } catch (e) { console.error('Could not read the entries:', e.message); } await new Promise(r => setTimeout(r, last ? EVERY : 3000)); }
})().catch(e => { console.error(e); process.exit(1); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
