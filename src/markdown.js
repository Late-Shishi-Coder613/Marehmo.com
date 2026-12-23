'use strict';
// A small, safe subset of Markdown. Everything is escaped first, so raw HTML never gets through.
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function inline(s) {
  const held = [];
  const hold = h => `\u0000${held.push(h) - 1}\u0000`;
  s = esc(String(s).replace(/\u0000/g, ''))
    .replace(/`([^`]+)`/g, (_, c) => hold(`<code>${c}</code>`))
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/(?![/\\]))[^\s)]*)\)/g, (_, t, u) => hold(`<a href="${u}"${u[0] === '/' ? '' : ' rel="noopener" class="ext"'}>${t}</a>`))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  for (let i = 0; i < 3 && s.includes('\u0000'); i++) s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => held[n]);
  return s;
}

function markdown(src) {
  const out = [];
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  let para = [];
  const flush = () => { if (para.length) { out.push(`<p dir="auto">${para.map(inline).join('<br>')}</p>`); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) {
      flush();
      const code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre dir="ltr"><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    const h = l.match(/^(#{1,3})\s+(.+)/);
    if (h) { flush(); const n = Math.max(2, h[1].length), id = h[2].toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); out.push(`<h${n}${id ? ` id="${id}"` : ''} dir="auto">${inline(h[2])}</h${n}>`); continue; }
    const kind = /^\s*[-*]\s+/.test(l) ? 'ul' : /^\s*\d+[.)]\s+/.test(l) ? 'ol' : null;
    if (kind) {
      flush();
      const re = kind === 'ul' ? /^\s*[-*]\s+/ : /^\s*\d+[.)]\s+/;
      const items = [];
      for (; i < lines.length && re.test(lines[i]); i++) items.push(`<li dir="auto">${inline(lines[i].replace(re, ''))}</li>`);
      i--;
      out.push(`<${kind}>${items.join('')}</${kind}>`);
      continue;
    }
    if (!l.trim()) flush(); else para.push(l);
  }
  flush();
  return out.join('\n');
}
module.exports = { markdown, inline, esc };
