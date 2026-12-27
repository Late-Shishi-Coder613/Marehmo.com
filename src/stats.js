'use strict';
// Counting visits (see "Counting visits" on the privacy page). Off unless STATS_URL and STATS_SITE are set,
// so copies of the site and test copies never send anything anywhere.
// The browser sends the page it is on (no search words), or the outside link it opened. We pass that on to our own
// Rybbit with a NEW random id every time, so nothing links one person's page views together: only totals.
// The visitor's IP address is handed over only so Rybbit can work out a rough place; Rybbit does not store it
// ("Track IP" stays off there) and nothing here keeps or logs it.
const crypto = require('crypto');
const net = require('net');

const TARGET = process.env.STATS_URL || '', SITE = process.env.STATS_SITE || '';
const on = !!(TARGET && SITE);
// Cloudflare adds this header only on the /count address (a transform rule), and overwrites any the visitor sent.
const IP_HEADER = 'x-count-ip';
// What a browser sends anyway; Rybbit uses it to tell browsers from bots.
const PASS = ['user-agent', 'accept', 'accept-language', 'accept-encoding', 'sec-fetch-site', 'sec-fetch-mode', 'sec-fetch-dest', 'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform'];

const text = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const size = v => Number.isInteger(v) && v > 0 && v < 100000 ? v : 0;
const web = (v, n) => { try { const u = new URL(String(v)); return /^https?:$/.test(u.protocol) && u.href.length <= n ? u.href : ''; } catch { return ''; } };

// The event for Rybbit, or null when the browser sent something odd.
function event(b, host) {
  if (!b || typeof b !== 'object') return null;
  const page = text(b.p, 500);
  if (!/^\/[^?#\s]*$/.test(page)) return null;
  let from = web(b.r, 1000);
  try { if (from && new URL(from).hostname === host) from = ''; } catch { from = ''; }
  const base = {
    site_id: SITE, hostname: host, pathname: page, page_title: text(b.t, 300), referrer: from,
    screenWidth: size(b.w), screenHeight: size(b.h),
    language: /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/.test(b.l || '') ? b.l : '',
    anonymous_id: crypto.randomUUID(),
  };
  if (b.o === undefined) return { type: 'pageview', ...base };
  const url = web(b.o, 1500);
  return url ? { type: 'outbound', ...base, properties: JSON.stringify({ url, text: text(b.x, 200) }) } : null;
}

function headers(h) {
  const out = { 'Content-Type': 'application/json' };
  for (const k of PASS) if (typeof h[k] === 'string') out[k] = h[k].slice(0, 500);
  const ip = typeof h[IP_HEADER] === 'string' ? h[IP_HEADER].trim() : '';
  if (net.isIP(ip)) out['X-Real-IP'] = ip;
  return out;
}

// At most LIMIT a minute for everybody together, so nobody can flood the counts.
const LIMIT = 600; let recent = [];
const busy = () => { const now = Date.now(); recent = recent.filter(t => now - t < 60e3); if (recent.length >= LIMIT) return true; recent.push(now); return false; };

// Never waits and never fails loudly: counting must not slow down or break the site.
function take(raw, h, host) {
  if (!on || busy()) return;
  let b; try { b = JSON.parse(raw); } catch { return; }
  const e = event(b, host);
  if (!e) return;
  fetch(TARGET, { method: 'POST', headers: headers(h), body: JSON.stringify(e), signal: AbortSignal.timeout(5000) }).catch(() => {});
}

module.exports = { on, take, event, headers, IP_HEADER };
