'use strict';
// Emails each new visitor message to us, through our own mail provider (SMTP over TLS, no packages).
// Off unless SMTP_PASSWORD is set. Never holds up the visitor: failures are only logged, the message is kept either way.
const tls = require('tls');

const cfg = () => ({
  host: process.env.SMTP_HOST || 'smtp.zoho.eu', port: +process.env.SMTP_PORT || 465,
  user: process.env.SMTP_USER || 'admin@marehmo.com', pass: process.env.SMTP_PASSWORD || '',
  from: process.env.MAIL_FROM || 'bot@marehmo.com', to: process.env.MAIL_TO || 'admin@marehmo.com',
});
const on = () => !!cfg().pass;

const KIND = { suggest: 'Suggestion', contact: 'Message', way: 'Has a way', report: 'Fix or add' };
const line = v => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim();
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const word = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
const isEmail = s => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s);

function compose(r, site) {
  const c = cfg(), kind = KIND[r.kind] || 'Message';
  const what = line(r.kind === 'suggest' ? r.idea : r.text).slice(0, 60);
  const subject = `${kind}${r.kind === 'way' || r.kind === 'report' ? `: ${line(r.title).slice(0, 50)}` : ''}${what ? ` (${what}${what.length >= 60 ? '…' : ''})` : ''}`;
  const rows = [
    ['Type', kind], ['When', r.when], ['Page', r.title && r.page ? `${r.title} (${site}${r.page})` : r.page],
    ['Came from', r.fromTitle && `${r.fromTitle} (${site}${r.from})`], ['Button', r.button], ['Looking at', r.view],
    ['What it is', r.reason], ['Idea', r.idea], ['Link', r.link], ['Their email', r.contact],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${line(v)}`);
  const body = `${rows.join('\n')}\n${r.text ? `\n${String(r.text).replace(/\r\n?/g, '\n')}\n` : ''}\n--\nOpen the admin to mark it done or delete it. Delete this email on the same schedule.\n`;
  const reply = isEmail(line(r.contact)) ? line(r.contact) : '';
  const head = [
    `From: ${word('MarehMo.com')} <${c.from}>`, `To: <${c.to}>`, reply && `Reply-To: <${reply}>`,
    `Subject: ${word(line(subject))}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${r.id}.${Date.now().toString(36)}@${c.from.split('@')[1]}>`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64',
  ].filter(Boolean);
  return `${head.join('\r\n')}\r\n\r\n${b64(body).replace(/.{76}/g, '$&\r\n')}\r\n`;
}

// One SMTP conversation: greeting, EHLO, AUTH LOGIN, MAIL, RCPT, DATA, QUIT.
function smtp(c, msg) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host: c.host, port: c.port, servername: c.host });
    let buf = '', step = 0;
    const steps = [
      [220, () => `EHLO ${c.from.split('@')[1]}`], [250, () => 'AUTH LOGIN'], [334, () => b64(c.user)], [334, () => b64(c.pass)],
      [235, () => `MAIL FROM:<${c.from}>`], [250, () => `RCPT TO:<${c.to}>`], [250, () => 'DATA'], [354, () => `${msg}.`], [250, () => 'QUIT'],
    ];
    const fail = e => { sock.destroy(); reject(e); };
    sock.setTimeout(20000, () => fail(new Error('mail server took too long')));
    sock.on('error', fail);
    sock.on('data', d => {
      buf += d.toString('utf8');
      let m;
      while ((m = buf.match(/^(\d{3})([ -])[^\n]*\n/))) {
        buf = buf.slice(m[0].length);
        if (m[2] === '-') continue; // more lines of the same answer
        const code = +m[1];
        if (step >= steps.length) { sock.end(); return resolve(); }
        if (code !== steps[step][0]) return fail(new Error(`mail server said ${code} at step ${step}${step === 3 ? ' (wrong app password?)' : step === 4 ? ' (is the sending address set up?)' : ''}`));
        sock.write(steps[step][1]() + '\r\n'); step++;
      }
    });
  });
}

// Lines starting with a dot get one more, as SMTP requires.
const stuff = msg => msg.replace(/^\./gm, '..');

function send(r, site = '') {
  if (!on()) return Promise.resolve(false);
  return smtp(cfg(), stuff(compose(r, site))).then(() => true, e => { console.error('Emailing a message failed:', e.message); return false; });
}

module.exports = { on, send, compose };
