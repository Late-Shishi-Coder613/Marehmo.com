'use strict';
// Sends and receives one file through JustBeamIt, the same way its website does.
const { BROWSER, wait } = require('./net');
const API = 'https://api.justbeamit.com/v0', SITE = 'https://justbeamit.com';
const HEAD = { Origin: SITE, Referer: SITE + '/', 'User-Agent': BROWSER, Accept: '*/*', 'Accept-Language': 'en-GB,en;q=0.9' };
const friendly = err => { if (err.plain) return err; const c = (err.cause && err.cause.code) || err.code || err.name; return Object.assign(new Error(/CERT|SELF_SIGNED|VERIFY/.test(c) ? 'The filter’s security certificate was not accepted, so JustBeamIt could not be reached. Use the file option instead.' : c === 'TimeoutError' ? 'JustBeamIt took too long to answer.' : `JustBeamIt could not be reached (${c}). Use the file option instead.`), { plain: true }); };
const plain = m => Object.assign(new Error(m), { plain: true });
async function call(method, p, body, type) {
  const r = await fetch(API + p, { method, headers: { ...HEAD, ...(type ? { 'Content-Type': type } : {}) }, body, signal: AbortSignal.timeout(120000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw plain(r.status === 404 ? 'That code was not found. It may have run out.' : `JustBeamIt answered: ${String(j.error || r.status).slice(0, 200)}`);
  return j.data;
}
const socket = (code, what) => new WebSocket(`${API.replace('https', 'wss')}/transfer/${code}/${what}`, { headers: { Origin: SITE, 'User-Agent': BROWSER } });

async function receive(code, say = () => {}) {
  let ws;
  try {
    say('Looking for the file…');
    for (let n = 0; ; n++) {
      const m = await call('GET', `/transfer/${code}`) || {};
      if (['FAILURE', 'STOPPED', 'EXPIRED', 'SUCCESS'].includes(m.status)) throw plain('That code was already used or has run out. Ask for a new one.');
      if ((m.files || []).length) break;
      if (n > 40) throw plain('The sender is not answering. Ask for a new code.');
      await wait(1000);
    }
    ws = socket(code, 'progress'); // the transfer only starts once this is open
    await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(plain('JustBeamIt refused the connection. Use the file option instead.')); setTimeout(() => bad(plain('JustBeamIt took too long to answer.')), 20000).unref(); });
    ws.onerror = null;
    await wait(1000);
    const r = await fetch(`${API}/transfer/${code}/start`, { headers: { ...HEAD, Referer: `${SITE}/${code}` }, signal: AbortSignal.timeout(600000) });
    if (!r.ok) throw plain('That code did not work. Ask for a new one.');
    const total = +r.headers.get('content-length') || 0, parts = []; let n = 0;
    for await (const c of r.body) { parts.push(c); n += c.length; if (n > 300e6) throw plain('That file is too big.'); say(`Downloading… ${total ? Math.min(100, Math.round(n / total * 100)) + '%' : Math.round(n / 1024) + ' KB'}`); }
    const buf = Buffer.concat(parts);
    if (/^\s*<!doctype html/i.test(buf.subarray(0, 40).toString())) throw plain('That code was already used or has run out. Ask for a new one.');
    return buf;
  } catch (err) { throw friendly(err); } finally { if (ws) try { ws.close(); } catch { /* closed */ } }
}

async function send(name, buf, onCode) {
  let ws;
  try {
    const code = await call('POST', '/transfer', '', 'text/plain');
    if (!/^\w{6}$/.test(code)) throw plain('JustBeamIt did not give a code.');
    ws = socket(code, 'wait');
    await new Promise((ok, bad) => {
      const t = setTimeout(() => bad(plain('Nobody collected it within 10 minutes. Press the button again for a new code.')), 600000);
      ws.onopen = () => onCode(code);
      ws.onerror = ws.onclose = () => { clearTimeout(t); bad(plain('The connection to JustBeamIt was lost. Try again.')); };
      ws.onmessage = ev => {
        let s; try { s = JSON.parse(ev.data).data; } catch { return; }
        if (s === 'SYNC_TRANSFER') call('PATCH', `/transfer/${code}/sync`, JSON.stringify({ files: [{ name, path: '/' + name, size: buf.length, type: 'application/json' }] }), 'text/plain;charset=UTF-8').catch(bad);
        else if (s === 'START_TRANSFER') { clearTimeout(t); ws.onclose = ws.onerror = null; ok(); }
      };
    });
    for (let i = 0; i < buf.length; i += 10485760) await call('PATCH', `/transfer/${code}/transfer`, buf.subarray(i, i + 10485760), 'application/octet-stream');
    await call('PATCH', `/transfer/${code}/stop`);
  } catch (err) { throw friendly(err); } finally { if (ws) try { ws.close(); } catch { /* closed */ } }
}
module.exports = { receive, send };
