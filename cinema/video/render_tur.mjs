// usage : node render_tur.mjs <fr|tr|en> [--stills 1,8,20] [--fps 30]
// Sert ../public en local, ouvre index.html?tur=1 dans Chrome sans fenêtre (1920x1080), appelle window.frame(t)
// pour chaque image, prend une capture de TOUTE la page (3D + boutons + textes) et envoie tout à ffmpeg avec musique.wav.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url)), PUB = path.join(ICI, '..', 'public');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const dil = args[0] || 'fr', fps = +(opt('--fps') || 30), stills = opt('--stills'), W = 1280, H = 720, ECHELLE = 1.5;   // page en 1280x720, capture x1,5 = 1920x1080 (boutons lisibles)
const CHROME = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => f && fs.existsSync(f));
const FFMPEG = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const f = path.join(PUB, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(PUB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));

// Chrome sur son tuyau DevTools (même principe que short-editing/engine/chrome.mjs)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tur-chrome-'));
const p = spawn(CHROME, ['--headless', '--no-sandbox', '--remote-debugging-pipe', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--use-angle=swiftshader'] : []), '--hide-scrollbars',
  '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb',
  '--disable-features=Translate', '--lang=' + dil, `--user-data-dir=${dir}`, `--window-size=${W},${H}`,
  `http://127.0.0.1:${srv.address().port}/?tur=1&lang=${dil}`], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
let id = 0, rest = Buffer.alloc(0); const pend = new Map();
p.stderr.on('data', () => {}); p.stdio[3].on('error', () => {});
p.stdio[4].on('data', d => { let buf = Buffer.concat([rest, d]), i;
  while ((i = buf.indexOf(0)) >= 0) { const m = JSON.parse(buf.subarray(0, i).toString('utf8')); buf = buf.subarray(i + 1);
    if (m.id && pend.has(m.id)) { const q = pend.get(m.id); pend.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') console.log('  pageerror:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('  page:', m.params.args.map(a => a.value ?? a.description).join(' ')); }
  rest = buf; });
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { pend.set(++id, { res, rej }); p.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target; while (!(target = (await send('Target.getTargets')).targetInfos.find(t => t.type === 'page'))) await sleep(20);
const { sessionId: S } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
await send('Runtime.enable', {}, S); await send('Page.enable', {}, S);
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: ECHELLE, mobile: false }, S);
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, S);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const t0 = Date.now();
for (;;) { const s = await ev('window.READY === true ? "ok" : (window.READY_ERROR || "")').catch(() => '');
  if (s === 'ok') break; if (s) throw new Error(s); if (Date.now() - t0 > 120000) throw new Error('page pas prête'); await sleep(200); }
const shot = async t => { await ev(`window.frame(${t})`); return Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }, S)).data, 'base64'); };

try {
  if (stills) {
    const out = path.join(ICI, 'images'); fs.mkdirSync(out, { recursive: true });
    const want = stills.split(',').map(Number).sort((a, b) => a - b);
    // le scénario avance dans l'ordre : on passe par toutes les images jusqu'à la dernière demandée
    for (let i = 0, k = 0; k < want.length; i++) { const t = i / fps;
      if (t + 1e-6 >= want[k]) { fs.writeFileSync(path.join(out, `${dil}_${want[k]}.jpg`), await shot(t)); k++; } else await ev(`window.frame(${t})`); }
    console.log('images dans', out);
  } else {
    const end = await ev('window.END'), n = Math.ceil(end * fps), outF = path.join(ICI, `kadife_${dil}.mp4`), mus = path.join(ICI, 'musique.wav');
    const audio = fs.existsSync(mus) ? ['-i', mus, '-map', '0:v', '-map', '1:a', '-af', `afade=t=out:st=${end - 2}:d=2`, '-c:a', 'aac', '-b:a', '192k', '-shortest'] : [];
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', ...audio,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-preset', 'medium', '-movflags', '+faststart', outF], { stdio: ['pipe', 'inherit', 'inherit'] });
    const s0 = Date.now();
    for (let i = 0; i < n; i++) {
      if (!ff.stdin.write(await shot(i / fps))) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 60 === 0) console.log(`${i}/${n} images, ${((Date.now() - s0) / 1000).toFixed(0)} s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('ok', outF);
  }
} finally { p.kill('SIGKILL'); srv.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
