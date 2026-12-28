'use strict';
// The site's own word search (the "Search" part of public/app.js), run on the server for the API,
// so an API search finds exactly what a search on the site finds. test/search-score.js uses it the same way.
const fs = require('fs');
const path = require('path');

let made = null, madeFrom = '';
function load() {
  const s = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  const a = s.indexOf('/* ---------- Search ---------- */'), b = s.indexOf('/* ---------- Filter rules ---------- */');
  if (a < 0 || b < a) throw new Error('public/app.js has no Search part');
  // eslint-disable-next-line no-new-func
  return new Function('D', 'byId', s.slice(a, b) + ';prepare();return {ask:function(q,ai){var Q=query(q);if(ai&&ai.length&&wantsAi(q,Q))blend(Q,ai);return D.entries.map(function(e){return [e.id,score(e,Q)]}).filter(function(x){return x[1]>0}).sort(function(a,b){return b[1]-a[1]})},wantsAi:function(q){return wantsAi(q,query(q))}}');
}

// index: the object /index.json gives (render.index). key: anything that changes when the index does.
function searcher(index, key) {
  if (!made || madeFrom !== key) {
    const D = JSON.parse(JSON.stringify(index)), byId = Object.fromEntries(D.entries.map(e => [e.id, e]));
    made = load()(D, byId); madeFrom = key;
  }
  return made;
}

module.exports = { searcher };
