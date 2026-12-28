// Starts the backend. Run it with:  node\node.exe start.js
// It also puts updates in place, and goes back to the old version if a new one does not start.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const HOME = __dirname, at = (...p) => path.join(HOME, ...p), DATA = at('data');
const PORT = +process.env.PORT || 4613, URL_ = `http://localhost:${PORT}/`;
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Windows virus scanners hold on to new files for a moment, so try for a while.
function move(a, b) { for (let n = 0; ; n++) { try { return fs.renameSync(a, b); } catch (e) { if (n > 30) throw e; sleep(300); } } }
function remove(d) { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); }
function swap(from) { // from: 'new' or 'old'
  const done = [];
  try {
    for (const d of ['app', 'starter']) {
      if (!fs.existsSync(at(`${d}.${from}`))) continue;
      remove(at(`${d}.out`));
      if (fs.existsSync(at(d))) move(at(d), at(`${d}.out`));
      done.push(d);
      move(at(`${d}.${from}`), at(d));
    }
  } catch (e) {
    for (const d of done.reverse()) if (fs.existsSync(at(`${d}.out`))) { if (fs.existsSync(at(d))) move(at(d), at(`${d}.${from}`)); move(at(`${d}.out`), at(d)); }
    throw e;
  }
  for (const d of done) { remove(at(`${d}.old`)); if (fs.existsSync(at(`${d}.out`))) move(at(`${d}.out`), at(`${d}.old`)); }
}
function note(message) { try { fs.writeFileSync(path.join(DATA, 'update-failed.json'), JSON.stringify({ message })); } catch { /* shown in this window instead */ } console.log(message); }
// A computer that went off in the middle of a swap: put things right first.
function tidy() {
  for (const d of ['app', 'starter']) if (!fs.existsSync(at(d)) && fs.existsSync(at(`${d}.out`))) move(at(`${d}.out`), at(d));
  if (fs.existsSync(at('app.new')) && !fs.existsSync(at('app.new', 'complete'))) { remove(at('app.new')); remove(at('starter.new')); }
}
// This copy's own content: moved out of the old layout, or begun from the real site's.
function content() {
  if (fs.existsSync(path.join(DATA, 'site.json'))) return;
  if (fs.existsSync(at('app', 'data', 'site.json'))) { remove(DATA); return move(at('app', 'data'), DATA); }
  fs.cpSync(at('starter'), DATA, { recursive: true });
}
function openBrowser() {
  if (process.argv.includes('--no-browser')) return;
  const [c, ...a] = process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', URL_] : process.platform === 'darwin' ? ['open', URL_] : ['xdg-open', URL_];
  try { spawn(c, a, { stdio: 'ignore' }).on('error', () => {}); } catch { /* open it by hand */ }
}
function run(trial, first) {
  const has = f => process.allowedNodeEnvironmentFlags.has(f), flags = [];
  if (has('--use-system-ca')) flags.push('--use-system-ca'); // trust the filter's certificate, as the browser does
  if (typeof WebSocket === 'undefined' && has('--experimental-websocket')) flags.push('--experimental-websocket');
  const began = Date.now();
  const child = spawn(process.execPath, [...flags, at('app', 'src', 'server.js')], { cwd: HOME, stdio: 'inherit', env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, DIST_DIR: at('dist'), JFM_COPY: HOME } });
  if (first) setTimeout(openBrowser, 1500).unref();
  child.on('exit', code => {
    if (code === 75 || code === 76) {
      const from = code === 75 ? 'new' : 'old';
      try { swap(from); } catch (e) { note(`The files could not be replaced (${e.code || e.message}), so nothing was changed. Close other windows using this folder and try again.`); return run(false); }
      return run(from === 'new');
    }
    if (trial && code !== 0 && Date.now() - began < 20000) {
      try { swap('old'); } catch (e) { console.log('Could not go back by itself: ' + e.message); process.exit(1); }
      note('The new version did not start, so the earlier one was put back. Tell me, and I will fix it.');
      return run(false);
    }
    console.log('\nThe backend has stopped.' + (code ? ' If there is an error above, copy it and send it to me.' : ''));
    process.exit(code || 0);
  });
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => {}); // the backend closes first, then this does
(async () => {
  if (await fetch(`http://127.0.0.1:${PORT}/robots.txt`, { signal: AbortSignal.timeout(2000) }).then(() => true, () => false)) {
    console.log(`The backend is already running, or an older one is. Open ${URL_}\nTo start a new version, close the other window first.`);
    return openBrowser();
  }
  tidy(); content();
  console.log(`Keep this window open while you use the backend. Closing it stops the backend.\n  ${URL_}        as the backend address shows it (Edit button top left)\n  ${URL_}admin/  the backend\n  http://localhost:${process.env.PUBLIC_PORT || 4614}/        as visitors see it`);
  run(false, true);
})().catch(e => { console.log('Could not start: ' + e.message); process.exitCode = 1; });
