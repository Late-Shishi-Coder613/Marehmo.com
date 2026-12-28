'use strict';
const { markdown, esc } = require('./markdown');
// A page can have a button under each heading, so a visitor can answer one part and we know which part it was.
// Pages with a button under each heading. Each button opens a page of its own that knows which heading it was.
const parts = h => h.split(/(?=<h2[ >])/).map((x, i) => { const m = x.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/); if (!m) return { html: x }; const title = m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'); return { html: x, title, slug: title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part-' + i, body: x.slice(m[0].length) }; });
const askEach = (c, id, h) => parts(h).map(x => x.slug ? `${x.html}<p class="ask-each"><a class="btn" href="/p/${id}/${x.slug}/">${esc(c.S.askEach)}</a></p>` : x.html).join('');
const wayPage = (c, p, x) => page(c, { kind: 'way', path: `/p/${p.id}/${x.slug}/`, title: `${x.title} · ${c.S.wayTitle}`, body: `<div class="narrow ask"><p class="muted small"><a href="/p/${p.id}/">← ${esc(p.title)}</a></p><h1>${esc(c.S.wayTitle)}</h1><p class="lead">${esc(c.S.wayIntro)}</p><blockquote class="way-about prose"><h2>${esc(x.title)}</h2>${x.body}</blockquote>${feedbackForm(c, { path: `/p/${p.id}/${x.slug}/`, title: x.title }, 'way')}</div>` });
const defaults = require('./defaults');
const { isHttp, isLink } = require('./store');
const readmes = require('./readme');
const abouts = require('./about');
const links = require('./links');
const ideas = require('./ideas');
const likes = require('./likes');

const ICONS = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  book: '<path d="M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M9 6h6v5H9zM9 14.5h.01M12 14.5h.01M15 14.5h.01M9 18h.01M12 18h.01M15 18h.01"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.700-8 9-4.800-1.300-8-4.500-8-9V6z"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4"/>',
  swap: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  wrench: '<path d="M20 7a5 5 0 0 1-6.700 5.700L7 19a2.100 2.100 0 0 1-3-3l6.300-6.300A5 5 0 0 1 16 3l-2.500 3 .5 3 3 .5z"/>',
  grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  bus: '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 11h16M8 17v3M16 17v3"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1-1.500-1.500-3-1.500-3.500 0-3.500 4 0 4.500s3.500 4.500 0 4.500c-1.500 0-2.500-.5-3-1.500M12 6v12"/>',
  music: '<circle cx="7" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M10 18V6l10-2v12"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  langs: '<path d="M3 5h9M7.5 3v2M5 5c.6 3 2.8 5.6 5.5 7M10 5c-.6 3-2.8 5.6-5.5 7"/><path d="M12.5 21l4-10 4 10M14 17.5h5"/>',
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path stroke-width="2.6" d="M8.300 8.300h.01M15.700 8.300h.01M12 12h.01M8.300 15.700h.01M15.700 15.700h.01"/>',
  heart: '<path d="M12 20.500S3.500 15.500 3.500 9.300A4.600 4.600 0 0 1 12 6.800a4.600 4.600 0 0 1 8.500 2.500c0 6.200-8.500 11.200-8.500 11.200z"/>',
  up: '<path d="M12 19V6M6 11.500L12 5.500l6 6"/>',
  box: '<path d="M3.500 7.500L12 3l8.500 4.500v9L12 21l-8.500-4.500zM3.500 7.500L12 12l8.500-4.500M12 12v9"/>'
};
const icon = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.box}</svg>`;
const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
const list = v => Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v];

function context(doc) {
  const S = Object.assign({}, defaults.strings, Object.fromEntries(Object.entries(doc.strings).filter(([, v]) => v)));
  const fields = doc.fields.filter(f => !f.hidden);
  const entries = doc.entries.filter(e => e.status === 'published');
  return { doc, S, fields, entries, byId: new Map(entries.map(e => [e.id, e])),
    cats: doc.categories.filter(c => !c.hidden),
    hid: e => { const f = fields.find(x => x.id === doc.settings.sourceField); return !!f && (f.options || []).some(o => o.hide && list(e.values[f.id]).includes(o.id)); },
    // In a category that is off until the visitor turns it on. Its own page always shows it.
    off: (e, scope) => { const k = doc.categories.filter(x => x.off && !x.hidden && e.cats.includes(x.id)); return k.length > 0 && !k.some(x => x.id === scope); },
    paid: e => fields.some(f => (f.options || []).some(o => o.paid && list(e.values[f.id]).includes(o.id))) };
}

const optLabel = (f, id) => ((f.options || []).find(o => o.id === id) || {}).label;

// Things that are not in the language this site is shown in say so wherever they are listed.
const MINE = { en: 'english', he: 'hebrew', iw: 'hebrew', yi: 'yiddish' };
const mine = c => MINE[String(c.doc.settings.lang || 'en').slice(0, 2)] || '';
function foreign(c, e) {
  const f = c.fields.find(x => x.id === (c.doc.settings.languageField || 'languages')), v = f ? list(e.values[f.id]) : [];
  if (!mine(c) || !v.length || v.includes(mine(c)) || (f.options || []).some(o => o.universal && v.includes(o.id))) return '';
  return v.map(x => optLabel(f, x)).filter(Boolean).map(l => `<bdi class="chip chip-lang">${esc(l)}</bdi>`).join('');
}
// Whether a web filter can make any difference to something. A program that never goes online works behind all of them.
function filtered(e) {
  if (e.filtering === 'yes' || e.filtering === 'no') return e.filtering === 'yes';
  const v = e.values, off = list(v.offline)[0];
  if (['website', 'community', 'api', 'guide'].includes(list(v.kind)[0])) return true;
  return off !== 'yes' && (off === 'no' || list(v.platforms).includes('web'));
}
// How many answers it takes, and how many of them have to agree. Between “works” and “doesn't work” is “sometimes”.
const rule = s => ({ min: Math.max(1, Math.round(+s.filterMin) || 5), agree: Math.max(51, Math.min(100, +s.filterAgree || 80)) });
function verdict(y, n, r) { const t = y + n; return t < r.min ? '' : y * 100 >= t * r.agree ? 'works' : n * 100 >= t * r.agree ? 'blocked' : 'partly'; }
function filterBox(c, e, f) {
  const S = c.S, N = likes.counts(), r = rule(c.doc.settings);
  return `<h2>${esc(S.filterStatus)}</h2><ul class="fv" data-fv="${esc(e.id)}">${f.options.map(o => {
    const own = (e.values[f.id] || {})[o.id] || {}, y = N[`w:${e.id}:${o.id}:y`] || 0, n = N[`w:${e.id}:${o.id}:n`] || 0, st = defaults.statuses.includes(own.s) ? own.s : verdict(y, n, r);
    return `<li data-opt="${esc(o.id)}"><span class="fv-name">${esc(o.label)}</span><span class="yn" hidden><button type="button" data-say="y" aria-pressed="false" aria-label="${esc(`${o.label}: ${S.yes}`)}">${esc(S.yes)}</button><button type="button" data-say="n" aria-pressed="false" aria-label="${esc(`${o.label}: ${S.no}`)}">${esc(S.no)}</button></span><span class="fv-st st-${st || 'untested'}" role="status">${esc(st ? S[st] : S.fewAnswers)}</span>${own.d || own.n ? `<small>${esc([own.d, own.n].filter(Boolean).join(' · '))}</small>` : ''}</li>`; }).join('')}</ul><p class="muted small">${esc(S.filterStatusNote)}</p>`;
}
function chips(c, e) {
  const out = [foreign(c, e)];
  if (c.paid(e)) out.push(`<span class="chip chip-paid">${esc(c.S.paid)}</span>`);
  for (const f of c.fields.filter(f => f.card)) {
    const v = e.values[f.id];
    if (f.type === 'bool') { if (v === 'yes') out.push(`<span class="chip chip-yes">${esc(f.label)}</span>`); }
    else if (f.type === 'matrix' || f.type === 'entries' || f.type === 'url') continue;
    else {
      const all = list(v).map(x => f.options ? optLabel(f, x) : x).filter(Boolean);
      for (const l of all.length > 3 ? all.slice(0, 2) : all) out.push(`<span class="chip">${esc(l)}</span>`);
      if (all.length > 3) out.push(`<span class="chip" title="${esc(all.slice(2).join(', '))}">+${all.length - 2}</span>`);
    }
  }
  return out.join('');
}

function card(c, e, hide) {
  return `<li class="card" data-id="${esc(e.id)}"${hide ? ' hidden' : ''}><div class="card-main"><h3 dir="auto"><a href="/e/${esc(e.id)}/">${esc(e.name)}</a></h3><p dir="auto">${esc(e.summary)}</p></div><div class="card-meta">${chips(c, e)}<span class="fstat"></span></div><button type="button" class="star" data-star="${esc(e.id)}" aria-pressed="false" aria-label="${esc(c.S.star)}: ${esc(e.name)}" hidden>${icon('heart')}<span class="cnt"></span></button></li>`;
}
const cards = (c, es, attrs = '', cls = '') => `<ul class="cards${cls}"${attrs}>${es.map(e => card(c, e)).join('')}</ul>`;
const byName = (a, b) => a.name.localeCompare(b.name);
const plain = (c, es, scope) => es.filter(e => !c.paid(e) && e.lane !== 'odds' && !c.hid(e) && !c.off(e, scope));

function feedbackForm(c, o, kind) {
  const S = c.S, s = c.doc.settings, k = kind + 'Reasons', mark = kind === 'contact' || kind === 'way' ? ' class="feedback plain"' : ' class="feedback"';
  const reasons = kind === 'contact' || kind === 'way' ? [] : String(s[k] === undefined ? defaults.settings[k] : s[k]).split('\n').map(x => x.trim()).filter(Boolean);
  return `<form${mark} action="/report" method="post" data-email="${esc(s.reportEmail || '')}" data-thanks="${esc(S[kind + 'Thanks'])}">
<input type="hidden" name="kind" value="${kind}"><input type="hidden" name="page" value="${esc(o.path || '')}"><input type="hidden" name="title" value="${esc(o.title || s.name)}"><input type="hidden" name="button" value="${kind === 'report' ? esc(`“${S.report}”`) : ''}">
${kind === 'contact' || kind === 'way' ? '' : `<p class="love">${esc(S.loveFeedback)}</p>`}
${reasons.length ? `<label>${esc(S[kind + 'Reason'])}<select name="reason">${reasons.map(r => `<option>${esc(r)}</option>`).join('')}</select></label>` : ''}
${kind === 'suggest' ? `<label>${esc(S.suggestIdea)}<input type="text" name="idea" maxlength="150" required dir="auto" autocomplete="off"></label><p class="dupes" role="status"></p><label>${esc(S.suggestLink)}<input type="text" name="link" maxlength="500" dir="ltr" autocomplete="off" inputmode="url"></label>` : ''}
<label>${esc(S[kind + 'Text'])}<textarea name="text" rows="${{ suggest: 3, contact: 8, way: 8 }[kind] || 4}" maxlength="3000"${kind === 'suggest' ? '' : ' required'} dir="auto"></textarea></label>
${kind === 'way' ? `<label>${esc(S.wayContact)}<input type="email" name="contact" maxlength="200" autocomplete="email" dir="ltr"></label>` : s.askContact ? `<label>${esc(S.reportContact)}<input type="text" name="contact" maxlength="200" autocomplete="off"></label>` : ''}
<label class="trap" aria-hidden="true">Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
<p class="muted small">${esc(S.contextNote)} ${kind === 'way' ? esc(S.wayPrivate) : `${esc(S.privateNote)} ${s.askContact ? esc(S.contactUse) : esc(S.noReply)}`} <a href="/p/privacy/">${esc(S.privacyLink)}</a></p>
<button class="btn">${esc(S[kind + 'Send'])}</button><p class="report-status" role="status"></p></form>`;
}
// Under a search that found nothing: ask for it right there. It arrives as a normal suggestion; nothing goes public by itself.
const askBox = (c, o) => { const S = c.S, s = c.doc.settings; return `<form class="feedback ask-box" action="/report" method="post" data-email="${esc(s.reportEmail || '')}" data-thanks="${esc(S.askThanks)}">
<h2>${esc(S.askTitle)}</h2><p class="muted">${esc(S.askHelp)}</p>
<input type="hidden" name="kind" value="suggest"><input type="hidden" name="page" value="${esc(o.path || '')}"><input type="hidden" name="title" value="${esc(o.title || s.name)}"><input type="hidden" name="button" value="“${esc(S.askForIt)}”, under a search that found nothing"><input type="hidden" name="reason" value="Something I need and can’t find"><input type="hidden" name="from" value=""><input type="hidden" name="fromTitle" value="">
<label>${esc(S.askIdea)}<input type="text" name="idea" maxlength="150" required dir="auto" autocomplete="off"></label>
<label>${esc(S.askMore)}<textarea name="text" rows="2" maxlength="3000" dir="auto"></textarea></label>
<label class="trap" aria-hidden="true">Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
<p class="muted small">${esc(S.contextNote)} ${esc(S.privateNote)} ${esc(S.noReply)} <a href="/p/privacy/">${esc(S.privacyLink)}</a></p>
<button class="btn" id="ask">${esc(S.askForIt)}</button><p class="report-status" role="status"></p></form>`; };
// The button for fixing or adding to a page. It opens in place, so it also works without JavaScript.
const HELP = '<!--help-->';
const reportForm = (c, o) => `<details class="report" id="report"><summary class="help">${esc(c.S.report)}</summary>${feedbackForm(c, o, 'report')}</details>`;

function page(c, o) {
  const s = c.doc.settings;
  const help = !['settings', 'suggest', 'contact', 'way', 'home', 'explore'].includes(o.kind), body = !help || o.body.includes(HELP) ? o.body : o.body.replace(/<h1[\s\S]*?<\/h1>/, h => `<div class="title-row">${h}${HELP}</div>`);
  const title = o.title ? `${o.title} · ${s.name}` : `${s.name}: ${s.tagline}`;
  const here = o.path || '';
  const link = (u, l) => `<a href="${esc(u)}"${u === here ? ' aria-current="page"' : ''}>${esc(l)}</a>`;
  return `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}" dir="${s.dir === 'rtl' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(o.desc || s.tagline)}">
<link rel="icon" href="/img/logo-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/img/logo-180.png">
<link rel="manifest" href="/manifest.webmanifest">
${s.siteUrl && here ? `<link rel="canonical" href="${esc(s.siteUrl.replace(/\/+$/, '') + encodeURI(here))}">
` : ''}<meta property="og:site_name" content="${esc(s.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(o.desc || s.tagline)}">
<meta property="og:type" content="website">${s.siteUrl ? `
<meta property="og:url" content="${esc(s.siteUrl.replace(/\/+$/, '') + (o.path || '/'))}">
<meta property="og:image" content="${esc(s.siteUrl.replace(/\/+$/, ''))}/img/share.jpg">` : ''}
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/theme.css">
<script src="/boot.js"></script>
<script src="/tips.js" defer></script>
<script src="/app.js" defer></script>
</head>
<body data-page="${esc(o.kind)}">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
<a class="brand" href="/"><img class="logo" src="/img/logo-64.png" width="30" height="30" alt="">${esc(s.name)}${s.siteBeta ? `<span class="beta-tag" title="${esc(c.S.betaTip)}">${esc(c.S.betaTag)}</span>` : ''}</a>
<span class="top-tools"><button type="button" class="top-ico flip" data-flip aria-label="${esc(c.S.flipTheme)}" hidden><span class="i-moon">${icon('moon')}</span><span class="i-sun">${icon('sun')}</span></button><span class="lang-wrap"><button type="button" class="top-ico" data-langs aria-label="${esc(c.S.languageSettings)}" aria-expanded="false" hidden>${icon('langs')}</button></span></span>
${o.kind === 'home' || o.kind === 'browse' || o.kind === 'suggest' ? '<span class="grow"></span>' : `<form class="mini-search" action="/browse/" role="search"><input type="search" name="q" aria-label="${esc(c.S.search)}" placeholder="${esc(c.S.search)}"></form>`}
<nav>${c.doc.menu.filter(m => isLink(m.url) && !m.bottom).map(m => link(m.url, m.label)).join('')}<a class="help" href="/suggest/"${here === '/suggest/' ? ' aria-current="page"' : ''}>${esc(c.S.suggest)}</a>${link('/settings/', c.S.settings).replace('<a ', '<a class="to-settings" ').replace(/>([^<]*)<\/a>/, (_, t) => `><span>${t}</span>${icon('gear')}</a>`)}<a class="dice" href="/explore/" data-surprise aria-label="${esc(c.S.surpriseMe)}">${icon('dice')}</a></nav>
</div></header>
<main id="main" class="wrap">
${help ? body.replace(HELP, () => reportForm(c, o)) : body}
${o.kind === 'entry' ? `<p class="help-end"><a class="help" href="#report">${esc(c.S.report)}</a></p>` : ''}
</main>
<footer class="wrap">${o.kind === 'home' ? `<p class="love-small">${esc(c.S.loveFeedback)} <a href="/contact/">${esc(c.S.contactLink)}</a></p>` : `<p>${esc(s.footer)}</p>`}<p class="foot-links">${c.doc.menu.filter(m => isLink(m.url) && m.bottom).map(m => m.url === '/contact/' ? link(m.url, m.label).replace('<a ', '<a class="contact" ') : link(m.url, m.label)).join('')}</p></footer>
</body></html>`;
}

const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

const ideaRow = (c, i, withForm) => {
  const S = c.S, e = i.entry && c.byId.get(i.entry), closed = i.status === 'done' || i.status === 'declined';
  return `<li class="idea" id="idea-${esc(i.id)}" data-idea="${esc(i.id)}" data-status="${esc(i.status)}"><button type="button" class="vote" data-vote="${esc(i.id)}" aria-pressed="false" aria-label="${esc(S.vote)}: ${esc(i.title)}"${closed ? ' disabled' : ''}>${icon('up')}<span class="cnt">0</span></button><div><h3 dir="auto">${esc(i.title)}</h3>${i.text ? `<p dir="auto">${esc(i.text)}</p>` : ''}${i.reply && withForm ? `<p class="reply" dir="auto"><strong>${esc(S.ourReply)}:</strong> ${esc(i.reply)}</p>` : ''}<p class="idea-foot">${i.status === 'open' ? '' : `<span class="chip idea-${esc(i.status)}">${esc(S[i.status])}</span>`}${e ? `<a href="/e/${esc(e.id)}/">${esc(S.seeIt)}: ${esc(e.name)}</a>` : ''}</p></div></li>`;
};
function ideaList(only) {
  const n = likes.counts(), rank = { planned: 0, open: 0, done: 1, declined: 2 };
  return ideas.list().filter(i => !only || rank[i.status] === 0).sort((a, b) => rank[a.status] - rank[b.status] || (n['i:' + b.id] || 0) - (n['i:' + a.id] || 0));
}

// Draws the sections of the homepage or the Explore page. Parts marked data-* are filled in by the browser.
function sections(c, items) {
  const visible = plain(c, c.entries), S = c.S;
  const count = id => plain(c, c.entries, id).filter(e => e.cats.includes(id)).length;
  const lim = h => Math.max(1, Math.min(100, +h.limit || 6));
  const sec = (h, inner, o = {}) => `<section class="home-sec sec-${esc(h.type)}" data-home="${esc(h.id)}"${o.attrs || ''}><div class="sec-head"><h2>${esc(h.title)}</h2>${o.side || ''}</div>${h.text && h.type !== 'text' ? `<p class="sec-text">${esc(h.text)}</p>` : ''}${inner}</section>`;
  const featured = visible.filter(e => e.featured), pool = featured.length ? featured : visible;
  const tiles = (es, attrs = '') => `<ul class="cards tiles"${attrs}>${es.map(e => card(c, e)).join('')}</ul>`;
  return items.filter(h => !h.hidden).map(h => {
    switch (h.type) {
      case 'search': return `<section class="hero"><h1>${esc(h.title)}</h1><p>${esc(h.text)}</p><form action="/browse/" role="search" class="big-search"><input type="search" name="q" aria-label="${esc(S.search)}" placeholder="${esc(S.searchPlaceholder)}" data-main-search><button>${esc(S.search)}</button></form></section>`;
      case 'teaser': { const l = pick(lines(h.terms), 4); return l.length ? `<form class="terms" data-home="${esc(h.id)}" action="/browse/"><span>${esc(h.title)}</span>${l.map(t => `<button name="q" value="${esc(t)}" dir="auto">${esc(t)}</button>`).join('')}</form>` : ''; }
      case 'invite': {
        const can = lines(h.items).map(x => x.split('|').map(y => y.trim())).filter(x => x[0]);
        return `<section class="invite${can.length ? ' wide' : ''}" data-home="${esc(h.id)}"><div><h2>${esc(h.title)}</h2>${h.intro ? `<p>${esc(h.intro)}</p>` : ''}<a class="help" href="/suggest/">${esc(h.text)}</a></div>${can.length ? `<ul class="can">${can.map(x => `<li><strong>${esc(x[0])}</strong>${x[1] ? `<span>${esc(x.slice(1).join(' | '))}</span>` : ''}</li>`).join('')}</ul>` : ''}</section>`;
      }
      case 'tour': { // Parts of the site itself, each filling the screen. public/app.js makes the panels work.
        const l = list(h.parts).map((x, n) => ({ ...x, n })).filter(x => x.title && (x.show !== 'explore' || c.cats.length));
        const label = p => { const f = c.doc.fields.find(y => y.id === p.field); if (!f) return ''; const o = list(f.options).find(y => y.id === p.option); return f.type === 'bool' ? f.label : o ? o.label : ''; };
        const panel = {
          search: x => { const q = lines(x.questions); return `<form class="askbox" action="/browse/" role="search" data-questions="${esc(JSON.stringify(q))}"><input type="search" name="q" value="${esc(q[0] || '')}" aria-label="${esc(S.search)}" autocomplete="off"></form><div data-found></div>`; },
          filters: x => `<p class="tally"><strong data-left>${visible.length}</strong> <span>${esc(S.tourLeft)}</span></p><div data-picks='${esc(JSON.stringify(list(x.picks)))}'>${list(x.picks).map(p => label(p)).filter(Boolean).map(t => `<p class="fopt"><span class="box"></span><span class="lab">${esc(t)}</span></p>`).join('')}</div>`,
          explore: () => `<ul class="cats">${c.cats.filter(k => !k.off).map(k => `<li data-cat="${esc(k.id)}"><a href="/c/${esc(k.id)}/">${icon(k.icon)}<span class="cat-text"><strong>${esc(k.name)}</strong></span><span class="num">${count(k.id)}</span></a></li>`).join('')}</ul>`,
          settings: () => `<div data-tryout><p>${esc(S.tourNoScript)}</p></div>`
        };
        const go = { search: ['/browse/', S.tourAll], filters: ['/browse/', S.tourAll], explore: ['/explore/', S.tourExplore], settings: ['/settings/', S.tourSettings] };
        return l.length ? `<div class="tour" data-home="${esc(h.id)}">${l.map(x => `<section class="part${panel[x.show] ? '' : ' plain'}" id="${esc(h.id)}-${x.n + 1}" data-part="${esc(x.show || 'text')}"><div class="part-pin"><div class="part-words"><h2>${esc(x.title)}</h2>${x.text ? `<p>${esc(x.text)}</p>` : ''}${go[x.show] ? `<a class="btn" href="${go[x.show][0]}" data-go>${esc(go[x.show][1])}</a>` : ''}</div>${panel[x.show] ? `<div class="panel">${panel[x.show](x)}</div>` : ''}</div></section>`).join('')}</div>` : '';
      }
      case 'spotlight': { const e = pick(pool, 1)[0]; return e ? sec(h, `<ul class="cards spot" data-random="1">${card(c, e)}</ul>`) : ''; }
      case 'popular': return sec(h, tiles(featured.slice(0, lim(h))), { attrs: ` data-popular="${lim(h)}"` });
      case 'foryou': return sec(h, tiles([]), { attrs: ` data-foryou="${lim(h)}" hidden` });
      case 'categories': return sec(h, `<ul class="cats">${c.cats.map(k => `<li data-cat="${esc(k.id)}"><a href="/c/${esc(k.id)}/">${icon(k.icon)}<span class="cat-text"><strong>${esc(k.name)}</strong></span><span class="num">${count(k.id)}</span></a></li>`).join('')}</ul>`);
      case 'collection': return sec(h, `<ul class="shelf">${list(h.entries).map(id => c.byId.get(id)).filter(Boolean).map(e => `<li data-id="${esc(e.id)}"${c.hid(e) ? ' hidden' : ''}><a href="/e/${esc(e.id)}/"><strong dir="auto">${esc(e.name)}</strong>${foreign(c, e)}<span dir="auto">${esc(e.summary)}</span></a></li>`).join('')}</ul>`);
      case 'featured': return sec(h, tiles(featured.slice(0, lim(h))));
      case 'newest': return sec(h, tiles(visible.map((e, n) => [e, n]).sort((a, b) => String(b[0].added).localeCompare(String(a[0].added)) || b[1] - a[1]).slice(0, lim(h)).map(x => x[0])));
      case 'random': return sec(h, tiles(pick(visible, lim(h)), ` data-random="${lim(h)}"`));
      case 'stream': return sec(h, `${tiles(pick(visible, lim(h)), ` data-stream="${lim(h)}"`)}<p class="more"><button type="button" class="btn ghost" data-more hidden>${esc(S.more)}</button></p><p class="missing">${esc(S.missing)} <a href="/suggest/">${esc(S.addIt)}</a></p>`);
      case 'ideas': { const l = ideaList(true).slice(0, lim(h)); return sec(h, l.length ? `<ul class="ideas">${l.map(i => ideaRow(c, i)).join('')}</ul>` : `<p>${esc(S.noIdeas)}</p>`, { side: `<a href="/suggest/">${esc(S.seeAllIdeas)}</a>` }); }
      case 'starred': return sec(h, '<ul class="cards tiles" data-starred></ul>', { attrs: ' hidden' });
      case 'text': return sec(h, `<div class="prose">${markdown(h.text)}</div>`);
      default: return '';
    }
  }).join('\n');
}
const homePage = c => {
  const l = c.doc.home.filter(h => !h.hidden), at = l.findIndex(h => h.type === 'tour' && sections(c, [h])), first = at < 0 ? l : l.slice(0, at);
  return page(c, { kind: 'home', path: '/', body: `<div class="first">${sections(c, first)}${at < 0 ? '' : `<a class="cue" href="#${esc(l[at].id)}-1">${esc(c.S.scrollCue)}</a>`}</div>${at < 0 ? '' : `${sections(c, [l[at]])}<div class="last">${sections(c, l.slice(at + 1))}</div>`}` });
};
const explorePage = c => page(c, { kind: 'explore', path: '/explore/', title: (c.doc.menu.find(m => m.url === '/explore/') || { label: 'Explore' }).label, body: `<h1 class="sr-only">${esc((c.doc.menu.find(m => m.url === '/explore/') || { label: 'Explore' }).label)}</h1><div class="explore">${sections(c, c.doc.explore)}</div>` });
const ideasPage = c => {
  const l = ideaList();
  return page(c, { kind: 'suggest', path: '/suggest/', title: c.S.suggest, body: `<div class="ideas-cols"><div class="ask"><h1>${esc(c.S.suggestTitle)}</h1><p class="lead">${esc(c.S.suggestIntro)}</p><p class="muted small">${esc(c.S.ownWords)} <a href="/p/find-a-way/">${esc(c.S.ownWordsWhy)}</a></p>${feedbackForm(c, { path: '/suggest/', title: c.S.suggest }, 'suggest')}</div>
<section class="board"><h2>${esc(c.S.board)}</h2><p class="muted">${esc(c.S.boardIntro)}</p>${l.length ? `<ul class="ideas">${l.map(i => ideaRow(c, i, true)).join('')}</ul>` : `<p>${esc(c.S.noIdeas)}</p>`}</section></div>` });
};

const contactPage = c => page(c, { kind: 'contact', path: '/contact/', title: c.S.contactTitle, body: `<div class="narrow ask"><h1>${esc(c.S.contactTitle)}</h1><p class="lead">${esc(c.S.contactIntro)}</p>${feedbackForm(c, { path: '/contact/', title: c.S.contactTitle }, 'contact')}</div>` });

function listPage(c, o) {
  const es = o.entries.slice().sort(byName);
  const gated = es.filter(e => !plain(c, [e], o.scope).length).length;
  const show = o.all ? es : plain(c, es, o.scope);
  const opts = [['', c.S.sortBest], ['name', c.S.sortName], ['new', c.S.sortNew], ['checked', c.S.sortChecked]];
  return page(c, { kind: 'browse', path: o.path, title: o.title, desc: o.desc, body: `
<div class="browse-head"><h1>${esc(o.title)}</h1>${o.desc ? `<p>${esc(o.desc)}</p>` : ''}
<form class="big-search" action="/browse/" role="search" id="search-form"><input type="search" name="q" id="q" aria-label="${esc(c.S.search)}" placeholder="${esc(c.S.searchPlaceholder)}" data-main-search><button>${esc(c.S.search)}</button></form></div>
<div class="browse" id="browse" data-scope="${esc(o.scope || '')}" data-lane="${esc(o.lane || '')}">
<aside>${HELP}<details id="filter-box"><summary>${esc(c.S.filters)} <span id="filter-count"></span></summary><div id="filters"><ul class="cat-links">${c.cats.map(k => `<li><a href="/c/${esc(k.id)}/">${esc(k.name)}</a></li>`).join('')}</ul></div></details></aside>
<div class="results">
<div class="bar"><p id="count" aria-live="polite">${show.length} ${esc(show.length === 1 ? c.S.result : c.S.results)}</p><label id="sort-wrap" hidden>${esc(c.S.sort)} <select id="sort">${opts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label></div>
<div id="notices">${!o.all && gated ? `<p class="notice"><a href="/paid/">${esc(c.S.paidTitle)}</a> · <a href="/odds/">${esc(c.S.oddsTitle)}</a>${c.cats.filter(k => k.off && k.id !== o.scope).map(k => ` · <a href="/c/${esc(k.id)}/">${esc(k.name)}</a>`).join('')}${c.entries.some(c.hid) ? ` · <a href="/sources/">${esc(c.S.sourceTitle)}</a>` : ''}</p>` : ''}</div>
<div id="active"></div>
${cards(c, show, ' id="list"')}
${o.scope ? `<p class="missing">${esc(c.S.missing)} <a href="/suggest/">${esc(c.S.addIt)}</a></p>` : ''}
<div id="empty" hidden><div id="gone" hidden></div><div id="nothing"><p>${esc(c.S.noResults)}</p><p class="muted">${esc(c.S.noResultsBuild)}</p></div>${askBox(c, o)}</div>
</div></div>` });
}

function value(c, f, v) {
  if (f.type === 'bool') return v === 'yes' ? esc(c.S.yes) : v === 'no' ? esc(c.S.no) : '';
  if (f.type === 'url') return isHttp(v) ? `<a href="${esc(v)}" rel="noopener" class="ext">${esc(v.replace(/^https?:\/\//, ''))}</a>` : '';
  if (f.options) return list(v).map(x => optLabel(f, x)).filter(Boolean).map(esc).join(', ');
  return list(v).map(esc).join(', ');
}

// The maker: the entry's own "Made by" box, or else the account in its GitHub/GitLab code link. Settings → "Maker names"
// can give an account a nicer name ("TripleU613 = TripleU", one per line), so it shows that way everywhere.
let makerNames = { text: null, map: new Map() };
const makerName = (doc, raw) => {
  const t = String((doc && doc.settings && doc.settings.makerNames) || '');
  if (makerNames.text !== t) makerNames = { text: t, map: new Map(t.split('\n').map(l => l.split('=')).filter(x => x.length === 2 && x[0].trim() && x[1].trim()).map(([a, b]) => [a.trim().toLowerCase(), b.trim()])) };
  return makerNames.map.get(raw.toLowerCase()) || raw;
};
const makerOf = (e, doc) => makerName(doc, String((e.values || {}).maker || '').trim() || (r => r ? readmes.label(r).split('/')[0] : '')(readmes.repoOf(e)));
const licenseId = repo => repo.toLowerCase().replace(/[^a-z0-9.-]+/g, '--');
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Links to the project's own documents point at our copies, so a filtered visitor never has to leave the site.
function localize(html, e, repo, rm) {
  const docs = new Map((rm.docs || []).map(d => [d.path.toLowerCase(), d.slug]));
  const lic = rm.license && !rm.permission && rm.licenseFile ? rm.licenseFile.toLowerCase() : '';
  const re = new RegExp(`href="${readmes.blobRe(repo)}([^"#?]*)(?:\\?[^"#]*)?(#[^"]*)?" rel="noopener" class="ext"`, 'gi');
  return html.replace(re, (all, p, frag) => {
    let k; try { k = decodeURIComponent(p).replace(/&amp;/g, '&').toLowerCase(); } catch { return all; }
    const hash = frag && frag.length > 1 ? '#' + esc(readmes.anchor(frag.slice(1))) : '';
    if (k === rm.path.toLowerCase()) return `href="/e/${esc(e.id)}/${hash || '#readme'}"`;
    if (docs.has(k)) return `href="/e/${esc(e.id)}/doc/${esc(docs.get(k))}/${hash}"`;
    if (k && k === lic) return `href="/licenses/${licenseId(repo)}.txt"`;
    return all;
  });
}
function sourceNote(c, repo, rm, p, note) {
  const ext = (u, t) => `<a href="${esc(u)}" rel="noopener" class="ext">${esc(t)}</a>`;
  return `<p class="muted small readme-src">${esc(note)} ${esc(c.S.readmeUpdated)} ${esc(rm.fetched)}. ${esc(c.S.original)}: ${ext(readmes.blobUrl(repo, p), `${readmes.label(repo)}/${p}`)}.${rm.license && !rm.permission ? ` ${esc(c.S.license)}: <a href="/licenses/${licenseId(repo)}.txt">${esc(rm.license)}</a>.` : ''}</p>`;
}
function docPage(c, e, repo, rm, d) {
  const S = c.S, path = `/e/${e.id}/doc/${d.slug}/`;
  return page(c, { kind: 'entry', path, title: `${d.title} · ${e.name}`, desc: e.summary, body: `
<article class="entry doc"><header class="entry-head"><p class="crumbs"><a href="/e/${esc(e.id)}/">${esc(e.name)}</a><span aria-hidden="true">·</span>${esc(S.docsTitle)}</p>
<h1 dir="auto">${esc(d.title)}</h1></header>
${sourceNote(c, repo, rm, d.path, S.docNote)}
<div class="prose readme-body">${localize(d.html, e, repo, rm)}</div>
<p class="back"><a href="/e/${esc(e.id)}/">← ${esc(S.backTo)} ${esc(e.name)}</a></p></article>` });
}
function entryPage(c, e) {
  const S = c.S;
  const facts = c.fields.filter(f => f.page && !['matrix', 'entries'].includes(f.type)).map(f => [f, value(c, f, e.values[f.id])]).filter(x => x[1]);
  const matrices = c.fields.filter(f => f.page && f.type === 'matrix' && (f.options || []).length);
  // If A is an alternative to B, then B is one to A, even if only one of them says so. The ones picked for this page come first.
  const linked = c.fields.filter(f => f.page && f.type === 'entries').map(f => { const own = list(e.values[f.id]).map(id => c.byId.get(id)).filter(Boolean); return [f, own.concat(plain(c, c.entries).filter(x => x.id !== e.id && !own.includes(x) && list(x.values[f.id]).includes(e.id)))]; }).filter(x => x[1].length);
  // More by the same maker: from the backend's "Made by" box, or else the account in the code link (github.com/<maker>/…).
  const maker = makerOf(e, c.doc), mk = maker.toLowerCase();
  const byMaker = mk ? plain(c, c.entries).filter(x => x.id !== e.id && makerOf(x, c.doc).toLowerCase() === mk) : [];
  const used = new Set([e.id].concat(...linked.map(x => x[1].map(y => y.id)), byMaker.map(x => x.id)));
  const related = plain(c, c.entries, e.cats[0]).filter(x => !used.has(x.id) && x.cats[0] === e.cats[0]).slice(0, 6);
  const cats = e.cats.map(id => c.cats.find(k => k.id === id)).filter(Boolean);
  const repo = readmes.repoOf(e), rm = readmes.get(repo);
  const showReadme = !e.hideReadme && readmes.allowed(rm);
  const ext = (u, t) => `<a href="${esc(u)}" rel="noopener" class="ext">${esc(t)}</a>`;
  const repoUrl = readmes.webUrl(repo);
  // Our own short write-up first, then the project's full README, with its documents kept on this site.
  const ours = e.body.trim() ? `<div class="prose">${markdown(e.body)}<p class="muted small">${esc(S.ownNotes)}</p></div>` : '';
  const docs = showReadme ? rm.docs || [] : [];
  const readme = showReadme ? `<details class="readme docs" id="readme"><summary class="docs-head">${esc(docs.length ? S.readmeDocsTitle : S.readmeTitle)}</summary>${sourceNote(c, repo, rm, rm.path, S.readmeNote)}
<div class="prose readme-body">${localize(rm.html, e, repo, rm)}</div>
${docs.length ? `<div class="doc-list"><h3>${esc(S.docsTitle)}</h3><p class="muted small">${esc(S.docsNote)}</p><ul>${docs.map(d => `<li><a href="/e/${esc(e.id)}/doc/${esc(d.slug)}/" dir="auto">${esc(d.title)}</a> <span class="muted small">${esc(d.path)}</span></li>`).join('')}</ul></div>` : ''}</details>` : '';
  // Websites with no README: their own About page in the same place, when its license or the owner allows it.
  const ab = !showReadme && !e.hideAbout ? abouts.get(e.id) : null;
  const about = abouts.allowed(ab) ? `<details class="readme docs" id="about"><summary class="docs-head">${esc(S.aboutTitle)}</summary>
<p class="muted small readme-src">${esc(S.aboutNote)} ${esc(S.readmeUpdated)} ${esc(ab.fetched)}. ${esc(S.original)}: ${ext(ab.url, ab.title || ab.url)}.${ab.permission ? ` ${esc(S.usedWithPermission)}` : ` ${esc(S.license)}: ${esc(ab.license)}.`}</p>
<div class="prose readme-body">${ab.html}</div></details>` : '';
  const description = `${ours}${repo && !showReadme ? `<p>${ext(repoUrl + '#readme', S.readmeLink)}</p>` : ''}${readme}${about}`;
  // A topic on JTech Forums: a button to it, or a question to whoever may know one. Whatever link the backend has is shown.
  const jtech = u => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)jtechforums\.org$/.test(x.hostname); } catch { return false; } };
  const asks = c.fields.some(f => f.id === 'jtech') && !jtech(e.url), topic = asks && isHttp(e.values.jtech) ? e.values.jtech : '';
  return page(c, { kind: 'entry', path: `/e/${e.id}/`, title: e.name, desc: e.summary, body: `
<article class="entry" data-entry="${esc(e.id)}">
<header class="entry-head"><p class="crumbs">${cats.map(k => `<a href="/c/${esc(k.id)}/">${esc(k.name)}</a>`).join('<span aria-hidden="true">·</span>')}</p>
<h1 dir="auto">${esc(e.name)}</h1>${foreign(c, e) ? `<p class="langs">${foreign(c, e)}</p>` : ''}<p class="lead" dir="auto">${esc(e.summary)}</p>
<div class="actions"><a class="btn" href="${esc(e.url)}" rel="noopener" data-ext>${esc(S.openSite)}</a><button type="button" class="btn ghost" data-star="${esc(e.id)}" data-star-text aria-pressed="false" hidden>${esc(S.star)}</button>${topic ? `<a class="btn ghost" href="${esc(topic)}" rel="noopener" data-ext data-forum>${esc(S.forumOpen)}</a>` : ''}${c.paid(e) ? `<span class="chip chip-paid">${esc(S.paid)}</span>` : ''}</div>
<p class="url" dir="ltr">${esc(e.url)}</p>${asks && !topic ? `<p class="muted small forum-ask">${esc(S.forumAsk)} <a href="#report" data-topic>${esc(S.forumTell)}</a></p>` : ''}</header>
<div class="entry-cols">${HELP}<div class="entry-main">${description}
${linked.map(([f, es]) => `<section class="linked"${es.every(c.hid) ? ' hidden' : ''}><h2>${esc(f.label)}</h2><ul class="cards">${es.slice(0, es.length > 7 ? 5 : 7).map(x => card(c, x, c.hid(x))).join('')}</ul>${es.length > 7 ? `<details class="rest"><summary>${esc(S.andMore.replace('{n}', es.length - 5))}</summary><ul class="cards">${es.slice(5).map(x => card(c, x, c.hid(x))).join('')}</ul></details>` : ''}</section>`).join('')}
</div>
<aside class="facts"><h2>${esc(S.details)}</h2><dl>${facts.map(([f, v]) => `<div><dt>${esc(f.label)}</dt><dd dir="auto">${v}</dd></div>`).join('')}
<div><dt>${esc(S.added)}</dt><dd>${esc(e.added)}</dd></div><div><dt>${esc(S.lastChecked)}</dt><dd>${esc(links.worked(e) || S.notChecked)}</dd></div></dl>
${matrices.map(f => f.id === c.doc.settings.webFilterField ? (filtered(e) ? filterBox(c, e, f) : '') : `<h2>${esc(f.label)}</h2><table class="matrix"><tbody>${f.options.map(o => { const r = (e.values[f.id] || {})[o.id] || {}; const st = defaults.statuses.includes(r.s) ? r.s : 'untested'; return `<tr data-opt="${esc(o.id)}"><th scope="row">${esc(o.label)}</th><td class="st st-${st}">${esc(S[st])}${r.d ? ` <small>${esc(r.d)}</small>` : ''}${r.n ? `<br><small>${esc(r.n)}</small>` : ''}</td></tr>`; }).join('')}</tbody></table>`).join('')}
</aside></div>
${byMaker.length || related.length ? `<div class="entry-foot">${byMaker.length >= 1 ? `<section class="home-sec linked by-maker"${byMaker.every(c.hid) ? ' hidden' : ''}><div class="sec-head"><h2>${esc(S.moreBy.replace('{maker}', maker))}</h2></div><ul class="cards tiles">${byMaker.slice(0, byMaker.length > 7 ? 5 : 7).map(x => card(c, x, c.hid(x))).join('')}</ul>${byMaker.length > 7 ? `<details class="rest"><summary>${esc(S.andMore.replace('{n}', byMaker.length - 5))}</summary><ul class="cards tiles">${byMaker.slice(5).map(x => card(c, x, c.hid(x))).join('')}</ul></details>` : ''}</section>` : ''}
${related.length ? `<section class="home-sec"><div class="sec-head"><h2>${esc(S.related)}</h2></div>${cards(c, related, '', ' tiles')}</section>` : ''}</div>` : ''}
</article>` });
}

// Everything the browser needs for searching and filtering.
function index(c) {
  const filterable = c.fields.filter(f => f.filter);
  const norm = (f, v) => {
    if (f.type === 'matrix') return Object.fromEntries(Object.entries(v || {}).filter(([, r]) => r && r.s).map(([k, r]) => [k, r.s]));
    if (f.options || f.type === 'tags' || f.type === 'bool') return list(v);
    return list(v).length ? ['yes'] : ['no'];
  };
  const { languageField = 'languages' } = c.doc.settings;
  const used = [...new Set(filterable.concat(c.fields.filter(f => [languageField, c.doc.settings.deviceField, c.doc.settings.webFilterField, c.doc.settings.sourceField].includes(f.id))))];
  return {
    counts: likes.counts(), ideas: ideas.list().map(i => ({ id: i.id, title: i.title })), featured: c.entries.filter(e => e.featured).map(e => e.id),
    strings: c.S, statuses: defaults.statuses, rule: rule(c.doc.settings),
    deviceField: c.doc.settings.deviceField, webFilterField: c.doc.settings.webFilterField, sourceField: c.doc.settings.sourceField, languageField, mine: mine(c), sky: sky(c.doc.settings),
    synonyms: String(c.doc.synonyms || '').split('\n').map(l => l.split(',').map(x => x.trim()).filter(Boolean)).filter(l => l.length > 1),
    menu: c.doc.menu.map(m => ({ url: m.url, tip: m.tip || '' })), labels: c.fields.map(f => ({ label: f.label, tip: f.tip || f.help || '' })),
    cats: c.cats.map(k => ({ id: k.id, label: k.name, desc: k.desc || '', off: !!k.off })),
    home: c.doc.home.concat(c.doc.explore).filter(h => !h.hidden && h.type !== 'search').map(h => ({ id: h.id, title: h.title })),
    fields: used.map(f => ({ id: f.id, label: f.label, type: f.type, help: f.help || '', tip: f.tip || '', filter: !!f.filter, options: (f.options || []).map(o => ({ id: o.id, label: o.label, universal: !!o.universal, hide: !!o.hide, tip: o.tip || '' })) })),
    entries: c.entries.map(e => ({
      id: e.id, u: [e.url, e.values.source].filter(Boolean), n: e.name, s: e.summary, k: e.keywords || '', q: e.asks || '', c: e.cats, a: e.added || '', ck: links.worked(e),
      p: c.paid(e) ? 1 : 0, o: e.lane === 'odds' ? 1 : 0, nf: filtered(e) ? 0 : 1, b: String(e.body || '').replace(/[`#*\[\]()]/g, ' ').slice(0, 1200),
      l: c.fields.filter(f => f.options && f.type !== 'matrix').flatMap(f => list(e.values[f.id]).map(x => optLabel(f, x))).concat(...c.fields.filter(f => f.type === 'tags').map(f => list(e.values[f.id])), e.cats.map(id => (c.cats.find(k => k.id === id) || {}).name)).filter(Boolean).join(' '),
      v: Object.fromEntries(used.map(f => [f.id, norm(f, e.values[f.id])])), h: card(c, e)
    }))
  };
}

// The colors the home page goes through on the way down.
const sky = s => { const l = String(s.homeColors || defaults.settings.homeColors).match(/#[0-9a-f]{6}\b/gi) || []; return l.length > 1 ? l : ['#0b6472', '#0f1a33']; };
function readable(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.053 ? '#ffffff' : '#0c1213';
}
function theme(doc) {
  const s = doc.settings;
  const fonts = { system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Hebrew", Arial, sans-serif', serif: 'Georgia, "Noto Serif", "Noto Serif Hebrew", "Times New Roman", serif', mono: 'ui-monospace, Consolas, "DejaVu Sans Mono", monospace' };
  const dark = `--accent:${s.accentDark};--on-accent:${readable(s.accentDark)}`;
  const deep = '#' + [1, 3, 5].map(i => Math.round(parseInt(s.accentLight.slice(i, i + 2), 16) * 0.4).toString(16).padStart(2, '0')).join('');
  const up = sky(s);
  const glow = [1, 3, 5].map(i => parseInt(up[0].slice(i, i + 2), 16)).join(',');
  return `:root{--glow:${glow};--s0:${up[0]};--s1:${up[1]};--on-sky:${readable(up[0])};--deep:${deep};--lit:${s.helpColor || defaults.settings.helpColor};--accent:${s.accentLight};--on-accent:${readable(s.accentLight)};--radius:${Math.max(0, Math.min(24, +s.radius || 0))}px;--font:${fonts[s.font] || fonts.system};--help:${s.helpColor || defaults.settings.helpColor};--on-help:${readable(s.helpColor || defaults.settings.helpColor)}}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${dark}}}
:root[data-theme=dark]{${dark}}
${s.customCss || ''}`;
}

const boot = doc => `window.JFM_DEFAULTS=${JSON.stringify({ smart: true, ...doc.visitorDefaults }).replace(/</g, '\\u003c')};
(function(){var s={},k,d=window.JFM_DEFAULTS;try{s=JSON.parse(localStorage.getItem('jfm:settings'))||{}}catch(e){}
for(k in d)if(s[k]===undefined)s[k]=d[k];var h=document.documentElement;h.className='js';
h.setAttribute('data-theme',s.theme);h.setAttribute('data-density',s.density);h.setAttribute('data-size',s.size);h.setAttribute('data-view',s.view);})();`;

// How to use the public API. Listed only while the API is on; the backend address shows it anyway (server.js).
const devPage = c => page(c, { kind: 'page', path: '/developers/', title: 'For developers: the API', body: `<article class="prose narrow"><h1>For developers: the API</h1>${markdown(require('./apidocs')((c.doc.settings.siteUrl || '').replace(/\/+$/, '')))}</article>` });
const developers = doc => devPage(context(doc));
// Map of web path -> function returning { type, body }. Used by both the local server and the exporter.
function routes(doc) {
  const c = context(doc);
  const html = f => () => ({ type: 'text/html; charset=utf-8', body: f() });
  const r = new Map();
  r.set('/', html(() => homePage(c)));
  r.set('/browse/', html(() => listPage(c, { path: '/browse/', title: c.S.browseAll, entries: c.entries })));
  r.set('/paid/', html(() => listPage(c, { path: '/paid/', title: c.S.paidTitle, entries: c.entries.filter(c.paid), all: true, lane: 'paid' })));
  r.set('/odds/', html(() => listPage(c, { path: '/odds/', title: c.S.oddsTitle, desc: c.S.oddsIntro, entries: c.entries.filter(e => e.lane === 'odds'), all: true, lane: 'odds' })));
  r.set('/sources/', html(() => listPage(c, { path: '/sources/', title: c.S.sourceTitle, desc: c.S.sourceIntro, entries: c.entries.filter(c.hid), all: true, lane: 'src' })));
  for (const k of c.cats) r.set(`/c/${k.id}/`, html(() => listPage(c, { path: `/c/${k.id}/`, title: k.name, desc: k.desc, scope: k.id, entries: c.entries.filter(e => e.cats.includes(k.id)) })));
  for (const e of c.entries) {
    r.set(`/e/${e.id}/`, html(() => entryPage(c, e)));
    const repo = readmes.repoOf(e), rm = readmes.get(repo);
    if (!e.hideReadme && readmes.allowed(rm)) for (const d of rm.docs || []) r.set(`/e/${e.id}/doc/${d.slug}/`, html(() => docPage(c, e, repo, rm, d)));
    if (!e.hideReadme && readmes.allowed(rm) && rm.license && !rm.permission) r.set(`/licenses/${licenseId(repo)}.txt`, () => ({ type: 'text/plain; charset=utf-8', body: rm.licenseText }));
  }
  for (const p of doc.pages.filter(x => x.askEach)) for (const x of parts(markdown(p.body))) if (x.slug) r.set(`/p/${p.id}/${x.slug}/`, html(() => wayPage(c, p, x)));
  for (const p of doc.pages) r.set(`/p/${p.id}/`, html(() => page(c, { kind: 'page', path: `/p/${p.id}/`, title: p.title, body: `<article class="prose narrow"><h1>${esc(p.title)}</h1>${p.id === 'privacy' ? '<div id="privacy-tools" hidden></div>' : ''}${p.askEach ? askEach(c, p.id, markdown(p.body)) : markdown(p.body)}${p.id === 'privacy' && doc.settings.reportEmail ? `<p>${esc(c.S.privacyEmail)} <a href="mailto:${esc(doc.settings.reportEmail)}">${esc(doc.settings.reportEmail)}</a></p>` : ''}</article>` })));
  r.set('/settings/', html(() => page(c, { kind: 'settings', path: '/settings/', title: c.S.settings, body: `<div class="narrow"><h1>${esc(c.S.settings)}</h1><p class="muted">Saved on this device only. Changes apply straight away.</p><div id="settings"><p>Settings need JavaScript. Without it you can still browse every page, including <a href="/paid/">${esc(c.S.paidTitle)}</a>, <a href="/odds/">${esc(c.S.oddsTitle)}</a> and <a href="/sources/">${esc(c.S.sourceTitle)}</a>.</p></div></div>` })));
  r.set('/suggest/', html(() => ideasPage(c)));
  r.set('/contact/', html(() => contactPage(c)));
  r.set('/explore/', html(() => explorePage(c)));
  if (doc.settings.apiOn) r.set('/developers/', html(() => devPage(c)));
  r.set('/404.html', html(() => page(c, { kind: 'page', title: '404', body: `<h1>${esc(c.S.notFound)}</h1><p><a href="/">${esc(c.S.backHome)}</a></p>` })));
  r.set('/index.json', () => ({ type: 'application/json; charset=utf-8', body: JSON.stringify(index(c)) }));
  r.set('/theme.css', () => ({ type: 'text/css; charset=utf-8', body: theme(doc) }));
  r.set('/boot.js', () => ({ type: 'text/javascript; charset=utf-8', body: boot(doc) }));
  r.set('/manifest.webmanifest', () => ({ type: 'application/manifest+json', body: JSON.stringify({ name: doc.settings.name, short_name: doc.settings.name.replace(/\.com$/i, ''), description: doc.settings.tagline || '', start_url: '/', scope: '/', display: 'minimal-ui', background_color: '#f4f1e8', theme_color: '#0b6472', icons: [{ src: '/img/logo-192.png', sizes: '192x192', type: 'image/png' }, { src: '/img/logo-512.png', sizes: '512x512', type: 'image/png' }] }) }));
  r.set('/icon.svg', () => ({ type: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${esc(doc.settings.accentLight)}"/><text x="16" y="23" font-family="Arial,sans-serif" font-size="20" font-weight="700" text-anchor="middle" fill="${readable(doc.settings.accentLight)}">${esc([...doc.settings.name][0] || '')}</text></svg>` }));
  // For search engines: every page worth listing, on the live address. Without the address set there is nothing to list.
  r.set('/sitemap.xml', () => {
    const base = (doc.settings.siteUrl || '').replace(/\/+$/, ''), when = new Map(doc.entries.map(e => [`/e/${e.id}/`, e.checked || e.added]));
    const skip = p => !p.endsWith('/') || /^\/(settings|contact)\/$/.test(p) || /^\/p\/[^/]+\/[^/]+\/$/.test(p);
    const urls = base ? [...r.keys()].filter(p => !skip(p)).map(p => `<url><loc>${esc(base + encodeURI(p))}</loc>${when.get(p) ? `<lastmod>${esc(when.get(p))}</lastmod>` : ''}</url>`) : [];
    return { type: 'application/xml; charset=utf-8', body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n` };
  });
  return r;
}
module.exports = { filtered, verdict, routes, context, index, ICONS, makerOf, plain, rule, developers };
