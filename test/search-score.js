// Asks the search real questions and counts how often a right answer comes first, or in the first five.
//   node test/search-score.js [show]
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
module.exports = (index, questions, ai) => {
  const s = fs.readFileSync(path.join(R, 'public/app.js'), 'utf8'), a = s.indexOf('/* ---------- Search ---------- */'), b = s.indexOf('/* ---------- Filter rules ---------- */');
  const f = new Function('D', 'byId', s.slice(a, b) + ';prepare();return function(q,ai){var Q=query(q);if(ai&&wantsAi(q,Q))blend(Q,ai);return D.entries.map(function(e){return [e.id,score(e,Q)]}).filter(function(x){return x[1]>0}).sort(function(a,b){return b[1]-a[1]})}');
  const ask = f(JSON.parse(JSON.stringify(index)), {});
  return questions.map(([q, ok], i) => { const r = ask(q, ai && ai[i]).map(x => x[0]), good = ok.split(' '), at = r.findIndex(x => good.includes(x)); return { q, at, n: r.length, top: r.slice(0, 5) }; });
};
if (require.main === module) {
  const index = JSON.parse(require('../src/render').routes(require('../src/store').load()).get('/index.json')().body);
  const t = Date.now(), r = module.exports(index, require('./' + (process.argv[3] || 'questions') + '.json'));
  console.log(`${r.length} questions | right answer first: ${r.filter(x => x.at === 0).length} | in the first five: ${r.filter(x => x.at >= 0 && x.at < 5).length} | nothing found at all: ${r.filter(x => !x.n).length} | ${Math.round((Date.now() - t) / r.length)} ms each`);
  if (process.argv[2]) r.filter(x => x.at !== 0).forEach(x => console.log(x.at, x.n, x.q, '->', x.top.join(' ')));
}
