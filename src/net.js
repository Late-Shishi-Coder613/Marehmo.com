'use strict';
// Downloads with a time limit and retries. Throws only for problems that may pass (no answer, server errors),
// so callers can always tell "it is gone" (a 404 answer) from "try again later" (an error with .transient).
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const wait = ms => new Promise(r => setTimeout(r, ms));
const PAUSES = (process.env.RETRY_PAUSES || '1500,5000').split(',').map(Number);
const codeOf = err => (err && ((err.cause && (err.cause.code || (err.cause.errors && err.cause.errors[0] && err.cause.errors[0].code))) || err.code || err.name)) || '';

async function get(url, { headers = {}, max = 4e6, body = true, partial = false, time = 20000 } = {}) {
  for (let n = 0; ; n++) {
    let why, code = '', status = 0;
    try {
      const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(time) });
      status = res.status;
      if (status < 500 && status !== 408) {
        const out = { status, ok: res.ok, headers: res.headers, url: res.url || url, buf: null };
        if (!body || !res.ok) { if (res.body) await res.body.cancel().catch(() => {}); return out; }
        const parts = []; let size = 0;
        for await (const c of res.body || []) { size += c.length; if (size > max) { if (partial) break; return Object.assign(out, { ok: false, tooBig: true }); } parts.push(c); }
        out.buf = Buffer.concat(parts);
        return out;
      }
      if (res.body) await res.body.cancel().catch(() => {});
      why = `The site answered with error ${status}.`;
    } catch (err) {
      status = 0; code = codeOf(err);
      why = code === 'TimeoutError' ? 'The site took too long to answer.' : 'The site could not be reached.';
    }
    if (n >= PAUSES.length) throw Object.assign(new Error(why), { transient: true, code, status });
    await wait(PAUSES[n]);
  }
}

// The page as text, in whatever alphabet encoding it says it uses.
function textOf(res) {
  const cs = ((res.headers.get('content-type') || '').match(/charset=([\w-]+)/i) || res.buf.subarray(0, 4000).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  try { return new TextDecoder(cs.toLowerCase()).decode(res.buf); } catch { return res.buf.toString('utf8'); }
}

// Is our own connection working? One proper answer from any of these is enough.
async function online() {
  const tries = ['https://github.com/robots.txt', 'https://www.cloudflare.com/robots.txt', 'https://example.com/'].map(async u => {
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
    if (r.body) await r.body.cancel().catch(() => {});
    if (!r.ok) throw new Error('Not a proper answer');
    return true;
  });
  return Promise.any(tries).catch(() => false);
}
module.exports = { get, textOf, online, wait, BROWSER };
