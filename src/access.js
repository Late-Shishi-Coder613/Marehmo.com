'use strict';
// Checks the login that Cloudflare Access adds to every request that passed its login page.
// The backend checks it itself, so a mistake in the Cloudflare settings cannot leave the admin open.
const crypto = require('crypto');

const b64 = s => Buffer.from(s, 'base64url');

function make({ team, aud, getKeys }) {
  const issuer = `https://${team}.cloudflareaccess.com`;
  let keys = [], got = 0;
  const load = async force => {
    if (!force && keys.length && Date.now() - got < 36e5) return keys;
    if (force && Date.now() - got < 6e4) return keys;
    try { keys = (await getKeys(issuer + '/cdn-cgi/access/certs')).keys || []; got = Date.now(); } catch (e) { console.error('Could not fetch the Cloudflare Access keys: ' + e.message); }
    return keys;
  };
  return async token => {
    try {
      const [h, p, s, extra] = String(token || '').split('.');
      if (!h || !p || !s || extra !== undefined) return false;
      const head = JSON.parse(b64(h)), body = JSON.parse(b64(p));
      if (head.alg !== 'RS256') return false;
      let key = (await load()).find(k => k.kid === head.kid);
      if (!key) key = (await load(true)).find(k => k.kid === head.kid);
      if (!key) return false;
      if (!crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), crypto.createPublicKey({ key, format: 'jwk' }), b64(s))) return false;
      const now = Date.now() / 1000;
      return body.iss === issuer && [].concat(body.aud).includes(aud) && body.exp > now && !(body.nbf > now + 60);
    } catch { return false; }
  };
}

const getKeys = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('status ' + r.status); return r.json(); };

module.exports = { make, getKeys };
