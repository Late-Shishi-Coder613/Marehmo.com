'use strict';
// A small puzzle the browser solves before a like, an answer, a message or an AI search.
// A person never notices it, but sending thousands costs a lot of computer time. It tells us nothing about who anyone is.
// The server hands out a signed seed (GET /proof). The browser looks for a number that, put after the seed, gives a
// SHA-256 starting with BITS zero bits. Each answer works once, for up to TTL.
const crypto = require('crypto');

const BITS = 16, TTL = 10 * 60e3;
const SECRET = crypto.randomBytes(32); // new on every start, so nothing needs to be kept
const used = new Map();

const sign = t => crypto.createHmac('sha256', SECRET).update(t).digest('hex').slice(0, 16);
const seed = (now = Date.now()) => { const t = now.toString(36); return { seed: `${t}.${sign(t)}`, bits: BITS }; };
const good = s => crypto.createHash('sha256').update(s).digest().readUInt32BE(0) >>> (32 - BITS) === 0;

function check(token, now = Date.now()) {
  const m = /^([0-9a-z]{1,11})\.([0-9a-f]{16})\.([0-9a-z]{1,11})$/.exec(String(token || ''));
  if (!m) return false;
  const t = parseInt(m[1], 36);
  if (!(now - t < TTL && t - now < 60e3)) return false;
  const a = Buffer.from(m[2]), b = Buffer.from(sign(m[1]));
  if (!crypto.timingSafeEqual(a, b) || !good(token) || used.has(token)) return false;
  for (const [k, when] of used) if (now - when > TTL + 60e3) used.delete(k); else break;
  used.set(token, now);
  return true;
}

// For tests: finds an answer the slow way.
function solve(s) { for (let n = 0; ; n++) { const tok = `${s}.${n.toString(36)}`; if (good(tok)) return tok; } }

module.exports = { seed, check, solve, BITS };
