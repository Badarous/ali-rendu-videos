// usage : node render.mjs <dossier_episode> [--stills 1,7,14] [--fps 30]
// Sert le moteur (/moteur/) et l'épisode (/ep/) en local, ouvre ep/scene.html dans Chrome sans fenêtre,
// demande chaque image à window.frame(t) et envoie tout à ffmpeg avec voix.mp3 (+ musique.wav si présente).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const MOTEUR = path.dirname(fileURLToPath(import.meta.url));
const { openChrome } = await import(pathToFileURL(path.join(os.homedir(), '.claude/skills/short-editing/engine/chrome.mjs')));
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const EP = path.resolve(args[0]), fps = +(opt('--fps') || 30), stills = opt('--stills');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const FFMPEG = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const [base, rel] = u.startsWith('/moteur/') ? [MOTEUR, u.slice(8)] : u.startsWith('/ep/') ? [EP, u.slice(4)] : [null, ''];
  const f = base && path.join(base, rel);
  if (!f || !f.startsWith(base) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const page = await openChrome(CHROME, `http://127.0.0.1:${srv.address().port}/ep/scene.html`, { width: 1080, height: 1920, args: process.env.SWIFT ? ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] : [] });   // SWIFT=1 : même rendu logiciel que GitHub
const jpg = async t => Buffer.from((await page.evaluate(t => window.frame(t), t)).split(',')[1], 'base64');

try {
  if (stills) {
    const dir = path.join(EP, 'frames'); fs.mkdirSync(dir, { recursive: true });
    if (args.includes('--propre')) await page.evaluate(() => { window.PROPRE = true; });
    if (opt('--js')) console.log('js:', await page.evaluate(c => String(eval(c)), opt('--js')));   // débogage : code exécuté dans la page avant les images
    for (const t of stills.split(',').map(Number)) { fs.writeFileSync(path.join(dir, `t${t}.jpg`), await jpg(t)); if (args.includes('--dbg')) console.log(t, await page.evaluate(() => JSON.stringify([window.DBG ?? null, window.NOIRS ?? 0]))); }
    console.log('images dans', dir);
  } else {
    const end = await page.evaluate(() => window.END), n = Math.ceil(end * fps), outF = path.join(EP, 'video.mp4');
    const music = path.join(EP, 'musique.wav'), hasMusic = fs.existsSync(music);
    // voix devant, musique 14 dB plus bas, prolongée jusqu'à la fin de l'image
    const audio = hasMusic
      ? ['-i', music, '-filter_complex', '[1:a]aresample=48000,apad[v];[2:a]aresample=48000,volume=0.2[m];[v][m]amix=inputs=2:duration=first:normalize=0[a]', '-map', '0:v', '-map', '[a]']
      : ['-af', 'aresample=48000,apad'];
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', '-i', path.join(EP, 'voix.mp3'), ...audio,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outF], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      if (!ff.stdin.write(await jpg(i / fps))) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 150 === 0) console.log(`${i}/${n} images, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('ok', outF, hasMusic ? '(avec musique)' : '(sans musique)');
  }
} finally { await page.close(); srv.close(); }
