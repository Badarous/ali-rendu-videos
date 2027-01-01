// Rendu des épisodes longs YouTube en 16:9 (1920x1080), sur le PC d'Ali comme sur une machine Linux.
// usage : node moteur/render_long.mjs <dossier> [--w 1920 --h 1080] [--fps 30] [--stills 1,7,14] [--propre]
//   <dossier> contient scene.html + voix.mp3 (+ mots.json, musique.wav). Sortie : <dossier>/video.mp4
//   Un épisode en chapitres : rendre chaque dossier chapitres/chap_NN/, puis
//   node moteur/render_long.mjs --assemble <dossier_episode>  -> <dossier_episode>/episode.mp4
// Différences avec render.mjs : taille au choix (16:9 par défaut), Chrome trouvé tout seul
// (Chrome/Edge Windows, sinon le Chromium de Playwright), ffmpeg du système si imageio_ffmpeg manque.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import { createRequire } from 'node:module';

const MOTEUR = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const W = +(opt('--w') || 1920), H = +(opt('--h') || 1080), fps = +(opt('--fps') || 30), stills = opt('--stills');

function ffmpegExe() {
  for (const py of ['python', 'python3']) {
    try { return execFileSync(py, ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim(); } catch {}
  }
  return 'ffmpeg';
}
const FFMPEG = ffmpegExe();

// --- assemblage des chapitres déjà rendus ---
if (args[0] === '--assemble') {
  const EP = path.resolve(args[1]), dir = path.join(EP, 'chapitres');
  const vids = fs.readdirSync(dir).filter(d => fs.existsSync(path.join(dir, d, 'video.mp4'))).sort().map(d => path.join(dir, d, 'video.mp4'));
  if (!vids.length) { console.error('aucun chapitre rendu dans', dir); process.exit(1); }
  const list = path.join(EP, '_liste.txt');
  fs.writeFileSync(list, vids.map(v => `file '${v.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', path.join(EP, 'episode.mp4')], { stdio: 'inherit' });
  fs.unlinkSync(list); console.log('ok', path.join(EP, 'episode.mp4'), `(${vids.length} chapitres)`); process.exit(0);
}

const EP = path.resolve(args[0]);
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);

// Playwright : celui du dossier, sinon l'installation globale de npm
function loadPlaywright() {
  const tries = [path.join(MOTEUR, 'package.json'), path.join(process.cwd(), 'package.json')];
  try { tries.push(path.join(execFileSync('npm', ['root', '-g'], { shell: true }).toString().trim(), 'x', 'package.json')); } catch {}
  for (const t of tries) { try { return createRequire(t)('playwright'); } catch {} }
  throw new Error('Playwright introuvable : npm i -D playwright (puis npx playwright install chromium si aucun Chrome)');
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const [base, rel] = u.startsWith('/moteur/') ? [MOTEUR, u.slice(8)] : u.startsWith('/ep/') ? [EP, u.slice(4)] : [null, ''];
  const f = base && path.join(base, rel);
  if (!f || !f.startsWith(base) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));

// PC d'Ali : même pilote Chrome que render.mjs (pas de Playwright) ; machines GitHub : Playwright
const URLS = `http://127.0.0.1:${srv.address().port}/ep/scene.html?w=${W}&h=${H}`;
const PILOTE = path.join(os.homedir(), '.claude/skills/short-editing/engine/chrome.mjs');
let page;
if (fs.existsSync(PILOTE)) page = await (await import(pathToFileURL(PILOTE))).openChrome(CHROME, URLS, { width: W, height: H });
else {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ headless: true, ...(CHROME ? { executablePath: CHROME } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => console.error('erreur page :', e.message));
  await p.goto(URLS); await p.waitForFunction(() => window.READY === true, null, { timeout: 120000 });
  page = { evaluate: (f, a) => p.evaluate(f, a), close: () => browser.close() };
}
const jpg = async t => Buffer.from((await page.evaluate(t => window.frame(t), t)).split(',')[1], 'base64');

try {
  if (stills) {
    const dir = path.join(EP, 'frames'); fs.mkdirSync(dir, { recursive: true });
    if (args.includes('--propre')) await page.evaluate(() => { window.PROPRE = true; });
    for (const t of stills.split(',').map(Number)) fs.writeFileSync(path.join(dir, `t${t}_${W}x${H}.jpg`), await jpg(t));
    console.log('images dans', dir);
  } else if (opt('--part')) {  // --part k/N : seulement la k-ième tranche des images, sans son (plusieurs machines en même temps ; --join recolle)
    const [k, N] = opt('--part').split('/').map(Number), end = await page.evaluate(() => window.END), n = Math.ceil(end * fps);
    const i0 = Math.floor(n * k / N), i1 = Math.floor(n * (k + 1) / N), outF = path.join(EP, `part_${String(k).padStart(2, '0')}.mp4`);
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', outF], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = i0; i < i1; i++) if (!ff.stdin.write(await jpg(i / fps))) await new Promise(r => ff.stdin.once('drain', r));
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('ok', outF, i0, i1);
  } else {
    const end = await page.evaluate(() => window.END), n = Math.ceil(end * fps), outF = path.join(EP, 'video.mp4');
    const music = path.join(EP, 'musique.wav'), hasMusic = fs.existsSync(music);
    const audio = hasMusic
      ? ['-i', music, '-filter_complex', '[1:a]aresample=48000,apad[v];[2:a]aresample=48000,volume=0.2[m];[v][m]amix=inputs=2:duration=first:normalize=0[a]', '-map', '0:v', '-map', '[a]']
      : ['-af', 'aresample=48000,apad'];
    // même réglage audio pour tous les chapitres : l'assemblage final se fait sans réencodage
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', '-i', path.join(EP, 'voix.mp3'), ...audio,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outF], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      if (!ff.stdin.write(await jpg(i / fps))) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 300 === 0) console.log(`${i}/${n} images, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('ok', outF, `${W}x${H}`, hasMusic ? '(avec musique)' : '(sans musique)');
    console.log('images refaites (rectangle noir détecté) :', await page.evaluate(() => window.NOIRS || 0));
  }
} finally { await page.close(); srv.close(); }
