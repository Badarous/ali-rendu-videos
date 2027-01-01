// Moteur des vidéos 3D « en blocs » : décor, personnages, ciel, sous-titres, carte de fin.
// Un épisode (scene.html) importe ce fichier, construit son décor et donne shot(t) à run().
import * as THREE from 'three';
import { RoundedBoxGeometry } from '/moteur/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { THREE };
// format : vertical 1080x1920 par défaut (shorts) ; ?w=1920&h=1080 dans l'adresse = horizontal 16:9 (épisodes longs YouTube)
const _q = new URLSearchParams(location.search);
export const W = +_q.get('w') || 1080, H = +_q.get('h') || 1920;
export const LARGE = W > H;  // vrai en 16:9
{ const st = document.createElement('style'); const u = f => new URL('fonts/' + f, import.meta.url).href;
  st.textContent = `@font-face{font-family:AB;src:url(${u('ArchivoBlack.ttf')})}@font-face{font-family:PS;src:url(${u('Poppins-SemiBold.ttf')})}html,body{margin:0;background:#000;overflow:hidden}canvas{display:block}`;
  document.head.appendChild(st); await document.fonts.load('86px AB'); await document.fonts.load('44px PS'); }

// ---------- outils ----------
let seed = 7;
export const setSeed = s => { seed = s; };
export const seed_get = () => seed;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const ss = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
export const clamp01 = x => Math.max(0, Math.min(1, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .9, flatShading: true, ...o });
export function texCanvas(w, h, draw, nearest = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (nearest) t.magFilter = THREE.NearestFilter; return t;
}

// ---------- rendu ----------
export const scene = new THREE.Scene();
export const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.setSize(W, H); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = .9;
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
export const ctx = out.getContext('2d', { willReadFrequently: true });   // 01/01 : canvas 2D en mémoire (le canvas « accéléré » du Chrome logiciel de GitHub perdait des quarts d'image)
export const cam = new THREE.PerspectiveCamera(45, W / H, .1, 400);
// lumière portée par la caméra : sans elle, les visages sont noirs la nuit
export const camLight = new THREE.PointLight(0xffe2c4, 0, 14); camLight.position.set(.5, .6, 0); cam.add(camLight); scene.add(cam);
// OBJECTIF (Ali 01/01, moteur aura-reel : « faces 28-35° avec fond très flou ») : plus le plan est serré, plus la focale est longue.
// La caméra recule d'autant sur la même ligne : le cadrage du sujet ne change pas, le fond est comprimé et flou. OBJECTIF.auto = false pour couper.
export const OBJECTIF = { auto: true, court: 33, d0: 4.5, d1: 11, k: 1 };
export const PERSOS = [], HOUSES = [], ANIMS = [], FILL = [], IMPORTANTS = [];   // IMPORTANTS : objets d'une scène (sapin, frigo…) que le remplissage ne doit jamais cacher
const _visee = new THREE.Vector3(), _ray = new THREE.Raycaster();
export function look(p, t) {
  _visee.copy(t); let pos = p;
  if (OBJECTIF.auto) { const d = p.distanceTo(t), fov = lerp(OBJECTIF.court, 45, clamp01((d - OBJECTIF.d0) / (OBJECTIF.d1 - OBJECTIF.d0)));
    let k = Math.tan(22.5 * Math.PI / 180) / Math.tan(fov / 2 * Math.PI / 180);
    // jamais reculer dans un mur ou un toit : on s'arrête 0,6 avant le premier bâtiment touché (et la focale suit)
    if (k > 1.001 && HOUSES.length) { const dir = p.clone().sub(t).normalize(); _ray.set(t, dir); _ray.far = d * k + .8;   // rayon lancé depuis la cible (les faces se voient de l'extérieur)
      const hit = _ray.intersectObjects(HOUSES.map(h => h.g).filter(Boolean), true).find(h => h.distance > d * .5); if (hit) k = Math.max(1, (hit.distance - .8) / d); }
    OBJECTIF.k = k; const fv = 2 * Math.atan(Math.tan(22.5 * Math.PI / 180) / k) * 180 / Math.PI;
    if (Math.abs(cam.fov - fv) > .01) { cam.fov = fv; cam.updateProjectionMatrix(); }
    pos = t.clone().add(p.clone().sub(t).multiplyScalar(k)); }
  cam.position.copy(pos); cam.lookAt(t); }

export function box(w, h, d, m, x = 0, y = 0, z = 0, parent) { return boxC(w, h, d, m, x, y, z, parent); }
function boxC(w, h, d, m, x = 0, y = 0, z = 0, parent) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true; (parent || scene).add(b); return b;
}

// ---------- ciel et lumières : sky(0) = nuit, sky(1) = jour ----------
const hemi = new THREE.HemisphereLight(0x8aa0ff, 0x203040, .5); scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xbfd0ff, 1.2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35 }); scene.add(sun);
scene.fog = new THREE.Fog(0x0b1230, 35, 110);
export const windows = [];
const moon = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false })); moon.position.set(-30, 40, -60); scene.add(moon);
let stars; { const p = []; for (let i = 0; i < 700; i++) { const a = rnd() * Math.PI * 2, e = .1 + rnd() * 1.4; p.push(Math.cos(a) * Math.cos(e) * 160, Math.sin(e) * 160, Math.sin(a) * Math.cos(e) * 160); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: .9, fog: false, transparent: true })); scene.add(stars); }
const NIGHT = new THREE.Color(0x0b1230), DAY = new THREE.Color(0x9fd0f0), DAWN = new THREE.Color(0xf5b98a);
export function sky(k, dawn = false) {
  const c = NIGHT.clone().lerp(dawn ? DAWN : DAY, k); scene.background = c; scene.fog.color.copy(c);
  hemi.intensity = lerp(.45, .95, k); hemi.color.set(0x8aa0ff).lerp(new THREE.Color(0xfff6ea), k);
  sun.color.set(0xbfd0ff).lerp(new THREE.Color(dawn ? 0xffc890 : 0xffdcb0), k); sun.intensity = lerp(1.1, 2.7, k);
  sun.position.set(lerp(-20, 30, k), lerp(30, 15, k), 9);   // 01/01 look aura : soleil chaud, bas et de côté
  windows.forEach(m => m.emissiveIntensity = 1 - k); lamps.forEach(m => m.emissiveIntensity = 1.5 * (1 - k) + .1); stars.material.opacity = 1 - k; moon.visible = k < .6;
}

// ---------- décor ----------
// sol vert ; holes = [{x, z, r}] pour un puits. Le ShapeGeometry est tourné : un point (x, z) du monde se place en (x, -z).
export function ground(holes = [], color = 0x4f8f3a) {
  const s = new THREE.Shape(); s.moveTo(-80, -80); s.lineTo(80, -80); s.lineTo(80, 80); s.lineTo(-80, 80);
  holes.forEach(h => { const p = new THREE.Path(); p.absarc(h.x, -h.z, h.r, 0, Math.PI * 2, true); s.holes.push(p); });
  const g = new THREE.Mesh(new THREE.ShapeGeometry(s, 24), mat(color)); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g); return g;
}
export function plaza(cx, cz, r, colors = [0x9a948a, 0x8a847a]) {
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j < r * r + 4) box(.96, .1, .96, mat(colors[rnd() < .5 ? 0 : 1]), cx + i, .05, cz + j);
}
const HC = [0xe8d6b0, 0xd98c5f, 0xf0e6d2, 0xc9a26b, 0xb5c7d9, 0xe3b5a4];
// maison face au point (fx, fz) ; renvoie {g, h} (h = hauteur du mur, pour poser quelqu'un sur le toit)
export function house(x, z, fx = 0, fz = 0, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(fx - x, fz - z); scene.add(g);
  const w = o.w || 3 + rnd() * 1.5, h = o.h || 2.6 + rnd() * 1.2, d = o.d || 3;
  box(w, h, d, mat(o.color || HC[Math.floor(rnd() * HC.length)]), 0, h / 2, 0, g);
  if (o.flat) box(w + .2, .2, d + .2, mat(0x7a5a3a), 0, h + .1, 0, g);
  else { const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * .78, 1.8, 4), mat(o.roof || (rnd() < .5 ? 0x8b3a2b : 0x5a3a2a)));
    roof.position.y = h + .9; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof); }
  box(.8, 1.4, .1, mat(0x5a3a22), 0, .7, d / 2 + .02, g);
  for (const sx of [-w / 3, w / 3]) { const m = mat(0xffd27a, { emissive: 0xffb347, emissiveIntensity: 1 }); windows.push(m); box(.6, .6, .08, m, sx, h * .62, d / 2 + .03, g); }
  if (o.sign) { const t = texCanvas(256, 64, c => { c.fillStyle = '#3a2412'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#ffe3a0'; c.font = '34px AB'; c.textAlign = 'center'; c.fillText(o.sign, 128, 45); }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, .5), new THREE.MeshStandardMaterial({ map: t })); m.position.set(0, h * .9 + .1, d / 2 + .06); g.add(m); }
  HOUSES.push({ x, z, r: Math.max(w, d) * .75, g });
  return { g, h, w, d };
}
// arbre : tronc rond qui s'affine, branches, feuillage en boules à facettes (pas des cubes, Ali 10/12)
export function tree(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); const B = mat(0x6b4a2b);
  const t = new THREE.Mesh(new THREE.CylinderGeometry(.13 * s, .22 * s, 1.8 * s, 9), B); t.position.y = .9 * s; t.castShadow = true; g.add(t);
  barre(new THREE.Vector3(0, 1.3 * s, 0), new THREE.Vector3(.45 * s, 1.9 * s, .1 * s), .06 * s, B, g); barre(new THREE.Vector3(0, 1.5 * s, 0), new THREE.Vector3(-.4 * s, 2.0 * s, -.15 * s), .05 * s, B, g);
  const c = [0x2f6b2a, 0x3a7d32, 0x2a5f26][Math.floor(rnd() * 3)];
  for (const [px, py, pz, r] of [[0, 2.4, 0, .95], [.55, 2.1, .2, .65], [-.5, 2.2, -.2, .7], [.1, 2.9, -.1, .6], [-.1, 2.0, .5, .55]]) sph(r * s * (.9 + rnd() * .2), mat(c + Math.floor(rnd() * 3) * 0x030603), px * s, py * s, pz * s, g);
  return g;
}
// boule à facettes (feuillage, fruits, têtes d'animaux)
export function sph(r, m, x = 0, y = 0, z = 0, parent, det = 1) {
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, det), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (parent || scene).add(o); return o;
}
// puits de profondeur depth ; le sol doit avoir un trou {x, z, r: 1.1}
export function well(x, z, depth = 12, o = {}) {
  const N = 14; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; const b = box(.55, .9, .35, mat(i % 2 ? 0x8d8a85 : 0x7a7772), x + Math.cos(a) * 1.25, .45, z + Math.sin(a) * 1.25); b.rotation.y = -a + Math.PI / 2; }
  if (o.roof !== false) {
    box(.2, 2.4, .2, mat(0x6b4a2b), x - 1.3, 1.2, z); box(.2, 2.4, .2, mat(0x6b4a2b), x + 1.3, 1.2, z);
    const r = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1, 4), mat(0x5a3a2a)); r.position.set(x, 2.9, z); r.rotation.y = Math.PI / 4; r.castShadow = true; scene.add(r);
  }
  if (o.weeds) for (let i = 0; i < 18; i++) { const a = rnd() * Math.PI * 2, d = 1.6 + rnd() * 1.4; box(.2, .3 + rnd() * .5, .2, mat(0x3f7a2a), x + Math.cos(a) * d, .2, z + Math.sin(a) * d); }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, depth, 16, 6, true), mat(0x4a4642, { side: THREE.BackSide }));
  shaft.position.set(x, -depth / 2, z); scene.add(shaft);
  box(2.4, .2, 2.4, mat(0x2e2a26), x, -depth + .1, z);
}

// ---------- décor riche ----------
// pas de décor dans les zones `libre` ({x, z, r}) : place, chemins des persos, puits
const FLEURS = [0xff5d8f, 0xffd23f, 0xffffff, 0x8e7dff, 0xff8c42];
function libre(x, z, zones) { return zones.every(o => (x - o.x) ** 2 + (z - o.z) ** 2 > o.r * o.r); }
export function decor({ zones = [], n = 1, R = 30 } = {}) {
  for (let i = 0; i < 260 * n; i++) { const x = (rnd() - .5) * 2 * R, z = (rnd() - .5) * 2 * R; if (!libre(x, z, zones)) continue;
    const k = rnd();
    if (k < .55) { box(.08, .3, .08, mat(0x2f7a2a), x, .15, z); box(.22, .16, .22, mat(FLEURS[Math.floor(rnd() * 5)]), x, .36, z); }       // fleur
    else if (k < .85) box(.12, .25 + rnd() * .2, .12, mat(0x3f8f2f), x, .15, z);                                                         // touffe
    else if (k < .95) { const s2 = .5 + rnd() * .6; box(s2, s2 * .8, s2, mat(0x3c7a32), x, s2 * .4, z); }                                // buisson
    else { const s2 = .3 + rnd() * .5; const r = box(s2, s2 * .6, s2 * .8, mat(0x8a8780), x, s2 * .3, z); r.rotation.y = rnd() * 3; }     // rocher
  }
}
export function path(a, b, w = 1.4) {   // chemin de terre en dalles
  const d = a.distanceTo(b), n = Math.ceil(d / .9);
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); const t = box(w * (.8 + rnd() * .3), .06, .85, mat(rnd() < .5 ? 0xb08a5a : 0xa07a4c), p.x, .03, p.z); t.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); }
}
export const lamps = [];
// lampadaire : socle, mât rond, bras courbé, lanterne
export function lamp(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); const N = mat(0x2b2b2b, { metalness: .4, roughness: .5 });
  cyl(.2, .3, N, 0, .15, 0, g, 10); cyl(.07, 3, N, 0, 1.6, 0, g, 10);
  barre(new THREE.Vector3(0, 3.05, 0), new THREE.Vector3(.35, 3.25, 0), .045, N, g); barre(new THREE.Vector3(.35, 3.25, 0), new THREE.Vector3(.6, 3.15, 0), .045, N, g);
  const m = mat(0xffe3a0, { emissive: 0xffc56b, emissiveIntensity: 1.5 }); lamps.push(m);
  const ch = new THREE.Mesh(new THREE.ConeGeometry(.28, .22, 10), N); ch.position.set(.62, 3.1, 0); g.add(ch);
  const ampoule = new THREE.Mesh(new THREE.CylinderGeometry(.12, .17, .28, 10), m); ampoule.position.set(.62, 2.88, 0); g.add(ampoule);
  return g;
}
export function fence(a, b) {
  const d = a.distanceTo(b), n = Math.ceil(d / 1.2), ang = Math.atan2(b.x - a.x, b.z - a.z);
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); box(.15, .8, .15, mat(0x8a6a44), p.x, .4, p.z); }
  for (const y of [.35, .65]) { const m = a.clone().lerp(b, .5); const r = box(.07, .08, d, mat(0x9a7a52), m.x, y, m.z); r.rotation.y = ang; }
}
// étal de marché : tréteaux ronds, nappe qui tombe, auvent rayé en pente, cagettes, fruits ronds, paniers
export function stall(x, z, rot = 0, c1 = 0xd94f3d) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); const Bo = mat(0x8a6a44), Bf = mat(0x6b4a2b);
  box(2.2, .08, 1, Bo, 0, .9, 0, g); box(2.24, .4, .03, mat(c1), 0, .7, .52, g);                       // plateau, nappe devant
  for (const [px, pz] of [[-1, -.45], [1, -.45], [-1, .45], [1, .45]]) cyl(.05, 2.3, Bf, px, 1.15, pz, g, 8);
  for (let i = 0; i < 6; i++) { const b = box(.38, .03, 1.35, mat(i % 2 ? 0xffffff : c1), -.95 + i * .38, 2.25, .05, g); b.rotation.x = -.18; }
  for (let i = 0; i < 6; i++) box(.38, .14, .03, mat(i % 2 ? 0xffffff : c1), -.95 + i * .38, 2.1, .72, g);   // lambrequin
  const fruit = [0xff8c00, 0xffd23f, 0x5cb85c, 0xd9534f];
  for (let k = 0; k < 4; k++) { const cx = -.78 + k * .52; box(.46, .16, .42, Bo, cx, 1.02, 0, g);
    for (let i = 0; i < 6; i++) sph(.08, mat(fruit[k]), cx - .14 + (i % 3) * .14, 1.15 + (i > 2 ? .07 : 0), (i > 2 ? .07 : -.08), g, 0); }
  cyl(.22, .3, mat(0xb08a4a), -1.35, .15, .3, g, 10); cyl(.18, .25, mat(0xb08a4a), 1.35, .13, -.2, g, 10);   // paniers
  return g;
}
const clouds = [];
export function sky_clouds(n = 10) {
  for (let i = 0; i < n; i++) { const g = new THREE.Group(); g.position.set((rnd() - .5) * 140, 26 + rnd() * 12, -30 - rnd() * 60); scene.add(g);
    for (let j = 0; j < 4; j++) { const b = new THREE.Mesh(new THREE.BoxGeometry(4 + rnd() * 4, 1.6 + rnd(), 3 + rnd() * 2), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: .92 }));
      b.position.set(j * 3 - 4, rnd() * .8, rnd() * 2); g.add(b); }
    clouds.push(g); }
}
export function cloudsAt(t, k) { clouds.forEach((g, i) => { g.position.x = ((g.userData.x0 ??= g.position.x) + t * .4 + 70) % 140 - 70; g.visible = k > .3; }); }

// ---------- personnages en blocs ----------
// visage : 4 textures (bouche ouverte ou fermée, yeux ouverts ou fermés)
// visage 64x64 : émotions neutre | joie | peur | colere | triste | surpris ; open = bouche qui parle, shut = clignement
const EMO = { // sourcils : [y bout intérieur, y bout extérieur] ; bouche : forme fermée
  neutre: [15, 15, 'ligne'], joie: [13, 14, 'sourire'], peur: [10, 15, 'o'], colere: [18, 12, 'moue'],
  triste: [11, 16, 'moue'], surpris: [9, 10, 'o'] };
function faceTex(skin, open, shut, emo = 'neutre') {
  const [bi, bo, bouche] = EMO[emo] || EMO.neutre;
  return texCanvas(64, 64, c => { c.fillStyle = skin; c.fillRect(0, 0, 64, 64);
    c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, 56, 64, 8); // ombre du menton
    for (const [x, d] of [[12, 1], [52, -1]]) { // sourcil : du bout extérieur x vers l'intérieur
      c.strokeStyle = '#1a1110'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, bo + 2); c.lineTo(x + d * 15, bi + 2); c.stroke(); }
    const ey = emo === 'surpris' || emo === 'peur' ? 19 : 21, eh = emo === 'surpris' || emo === 'peur' ? 15 : 12;
    if (shut) { c.fillStyle = '#1a1110'; c.fillRect(13, 27, 13, 3); c.fillRect(38, 27, 13, 3); }
    else for (const x of [13, 38]) {
      c.fillStyle = '#fff'; c.fillRect(x, ey, 13, eh);
      const pw = emo === 'peur' ? 5 : 7; c.fillStyle = '#2b1a10'; c.fillRect(x + (13 - pw) / 2 + (x < 30 ? 1 : -1), ey + eh - 10, pw, 9);
      c.fillStyle = '#fff'; c.fillRect(x + 6, ey + eh - 9, 2, 2); // reflet
      if (emo === 'joie') { c.fillStyle = skin; c.fillRect(x, ey + eh - 3, 13, 3); } // yeux plissés
    }
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(29, 33, 6, 5); c.fillRect(27, 37, 10, 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(28, 38, 2, 1); c.fillRect(34, 38, 2, 1);   // petit nez (Ali 14/12)
    c.fillStyle = '#5a2a1a';
    if (open) { const h = bouche === 'o' ? 12 : 9, w = bouche === 'o' ? 12 : 18; c.fillRect(32 - w / 2, 42, w, h); c.fillStyle = '#c0504d'; c.fillRect(32 - w / 2 + 2, 42 + h - 4, w - 4, 3); c.fillStyle = '#fff'; c.fillRect(32 - w / 2 + 2, 42, w - 4, 2); }
    else if (bouche === 'sourire') { c.fillRect(20, 42, 24, 8); c.fillRect(16, 39, 5, 5); c.fillRect(43, 39, 5, 5); c.fillStyle = '#fff'; c.fillRect(21, 42, 22, 3); c.fillStyle = '#c0504d'; c.fillRect(24, 47, 16, 2); }
    else if (bouche === 'o') { c.fillRect(28, 42, 8, 9); }
    else if (bouche === 'moue') { c.fillRect(24, 44, 16, 3); c.fillRect(20, 46, 5, 3); c.fillRect(39, 46, 5, 3); }
    else c.fillRect(24, 45, 16, 3);
  });
}
// perso({skin:'#6b4226', shirt, pants, hair, stone, scale}) -> {g, head, la, ra, ll, rl}
// options en plus (10/12, Ali : « on doit voir une vraie différence entre les persos ») : toutes éteintes par défaut
//  tenue: 'jogging' (capuche dans le dos, cordons, poche, bandes) | capuche: true (capuche sur la tête) | chaussures: couleur
//  barbe: couleur | lunettes: couleur | casquette: couleur | carrure: .85 (fin) … 1.3 (costaud) | bandes: couleur des bandes du jogging
export function perso({ skin = '#c68a5a', shirt = 0x3a7bd5, pants = 0x2b2b3a, hair = 0x1a1110, stone = false, scale = 1, coiffure = 'court',
  tenue, capuche = false, chaussures, barbe, lunettes, casquette, carrure = 1, bandes = 0xffffff, logo,
  robe, motif, motif2, col, ceinture, foulard, bonnet, ronde = false, articule = false }) {   // ronde : tête et corps arrondis (Ali 12/12, prochaines vidéos)
  const g = new THREE.Group(); scene.add(g); g.scale.setScalar(scale);
  const M = c => stone ? mat(0x9b978f) : ronde ? lisse(c) : mat(c);
  const box = (w, h, d, m, x, y, z, par) => { if (!ronde) return boxC(w, h, d, m, x, y, z, par);   // version arrondie des blocs du perso
    const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(w, h, d) * .28), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; (par || scene).add(b); return b; };
  const tex = {}, getTex = (e, o, sh) => tex[e + o + sh] ||= faceTex(skin, o, sh, e);
  const hm = M(skin), fm = stone ? M() : new THREE.MeshStandardMaterial({ map: getTex('neutre', false, false), flatShading: true });
  if (ronde && !stone) fm.flatShading = false;
  const head = new THREE.Mesh(ronde ? new RoundedBoxGeometry(.9, .9, .9, 6, .3) : new THREE.BoxGeometry(.9, .9, .9), [hm, hm, stone ? M() : M(hair), hm, fm, hm]); head.castShadow = true;
  head.position.y = 2.55; g.add(head);
  const RONDES = ['rond', 'chignon', 'frise', 'queue', 'nattes', 'foulard'];
  if (!stone && RONDES.includes(coiffure)) coiffureRonde(head, coiffure, hair, foulard ?? hair, motif2);
  else if (!stone && hair != null) { const H = mat(hair); // coiffure : court | tresses | afro
    if (coiffure === 'afro') box(1.1, .55, .8, H, 0, .5, -.2, head);
    else { box(.94, .2, .94, H, 0, .47, 0, head); box(.94, .1, .06, H, 0, .36, .46, head); box(.06, .35, .94, H, -.47, .25, 0, head); box(.06, .35, .94, H, .47, .25, 0, head); }
    if (coiffure === 'tresses') for (const x of [-.5, .5]) box(.16, .9, .16, H, x, -.25, -.15, head); }
  const T = (!stone && motif) ? tissu(shirt, motif, motif2) : M(shirt);   // haut uni ou à motif (rayures | carreaux | wax | pois)
  const cw = carrure; box(1 * cw, 1.1, .5 * (cw > 1 ? 1 + (cw - 1) * .8 : 1), T, 0, 1.65, 0, g);
  const arm = x => { const p = new THREE.Group(); p.position.set(x * (cw + 1) / 2 + (cw - 1) * .1 * Math.sign(x), 2.15, 0); g.add(p);
    if (articule) { const e = new THREE.Group(); e.position.y = -.48; p.add(e); p.e = e; box(.4, .62, .45, T, 0, -.22, 0, p); box(.37, .6, .42, T, 0, -.22, 0, e);   // coude
      if (tenue === 'jogging') box(.39, .12, .44, M(0x111111), 0, -.46, 0, e); box(.3, .26, .34, hm, 0, -.6, .02, e); return p; }
    if (tenue === 'boubou' && !stone) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.24, .42, 1.05, 16), T); m.position.y = -.45; m.castShadow = true; p.add(m); }   // manche large évasée
    else box(.4, 1.05, .45, T, 0, -.45, 0, p);
    if (tenue === 'jogging') box(.42, .14, .47, M(shirt === 0x111111 ? 0x2a2a2a : 0x111111), 0, -.92, 0, p);   // poignet resserré
    if (ronde && !stone) box(.3, .24, .34, hm, 0, -1.06, .02, p);   // main (Ali 14/12 : plus de bras en brique sans main)
    return p; };
  const leg = x => { const p = new THREE.Group(); p.position.set(x * cw, 1.1, 0); g.add(p);
    if (articule) { const e = new THREE.Group(); e.position.y = -.55; p.add(e); p.e = e; box(.45, .68, .48, M(pants), 0, -.25, 0, p); box(.42, .62, .45, M(pants), 0, -.22, 0, e);   // genou
      if (tenue === 'jogging') for (const [q, l, y] of [[p, .55, -.25], [e, .5, -.2]]) box(.04, l, .1, M(bandes), x > 0 ? .225 : -.225, y, 0, q);
      box(.48, .2, .64, M(chaussures ?? 0x2b2b2b), 0, -.45, .07, e); box(.5, .06, .66, M(0xf5f5f5), 0, -.53, .07, e); return p; }
    box(.45, 1.1, .48, M(pants), 0, -.55, 0, p);
    if (tenue === 'jogging') { box(.04, 1.05, .1, M(bandes), x > 0 ? .23 : -.23, -.55, 0, p); box(.47, .14, .5, M(0x111111), 0, -1.02, 0, p); }   // bandes, bas resserré
    const ch = chaussures ?? (ronde && !stone ? 0x2b2b2b : null);   // ronde : toujours des chaussures
    if (ch != null) { box(.5, .2, .64, M(ch), 0, -1.0, .07, p); box(.52, .06, .66, M(0xf5f5f5), 0, -1.08, .07, p); }
    return p; };
  if (!stone && tenue === 'jogging') { // sweat à capuche : capuche (dans le dos ou sur la tête), cordons, poche kangourou
    if (capuche) { const C = M(shirt); box(1.04, .3, 1.02, C, 0, .55, -.02, head); box(.08, 1, 1.02, C, -.53, .1, -.02, head); box(.08, 1, 1.02, C, .53, .1, -.02, head); box(1.04, 1, .08, C, 0, .1, -.52, head); }
    else box(.8, .4, .35, M(shirt), 0, 2.15, -.35, g);
    for (const x of [-.12, .12]) box(.05, .38, .04, M(0xf5f5f5), x, 1.98, .27, g);
    box(.6 * cw, .28, .04, M(shirt === 0x111111 ? 0x2a2a2a : 0x111111), 0, 1.3, .26, g); }
  if (!stone && logo != null) { box(.22, .22, .03, mat(logo), -.26, 1.92, .26, g); box(.1, .1, .02, mat(shirt), -.26, 1.92, .28, g); }   // petit logo carré sur le cœur
  if (!stone && barbe != null) { const B = mat(barbe); box(.92, .26, .08, B, 0, -.33, .44, head); box(.08, .5, .5, B, -.46, -.2, .2, head); box(.08, .5, .5, B, .46, -.2, .2, head); box(.3, .06, .04, B, 0, -.06, .465, head); }
  if (!stone && lunettes != null) { const L = mat(lunettes); for (const x of [-.2, .2]) { box(.3, .22, .04, L, x, .07, .47, head); box(.22, .14, .02, mat(0x9fd3e8), x, .07, .49, head); } box(.1, .04, .04, L, 0, .1, .47, head); }
  if (!stone && casquette != null && !capuche) { const K = mat(casquette); box(.98, .22, .98, K, 0, .55, 0, head); box(.98, .06, .45, K, 0, .45, .66, head); }
  if (!stone && (robe != null || tenue === 'boubou')) {   // jupe longue évasée (robe, ou bas du boubou) : cône lisse, pas un bloc
    const J = (motif && (robe == null || robe === shirt || tenue === 'boubou')) ? tissu(robe ?? shirt, motif, motif2, 5) : (motif ? tissu(robe, motif, motif2, 5) : lisse(robe ?? shirt));
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.52 * cw, (tenue === 'boubou' ? .95 : .78) * cw, 1.05, 24), J); m.position.y = .66; m.castShadow = true; g.add(m); }
  if (!stone && col != null) { const C = lisse(col); box(.74 * cw, .1, .56, C, 0, 2.17, 0, g); for (const x of [-.13, .13]) { const k = box(.2, .22, .04, C, x, 2.05, .26, g); k.rotation.z = x > 0 ? -.5 : .5; } }   // col de chemise
  if (ronde && !stone && tenue !== 'jogging' && tenue !== 'boubou' && robe == null) {   // détails d'habits (Ali 14/12)
    const fonce = c => { const k = new THREE.Color(c); k.multiplyScalar(.6); return lisse(k); };
    if (col != null) for (const y of [1.95, 1.7, 1.45]) { const b = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), lisse(0xf5f5f5)); b.position.set(0, y, .27); g.add(b); }   // boutons
    else box(.42, .07, .05, fonce(shirt), 0, 2.16, .25, g);   // encolure du t-shirt
    if (ceinture == null) box(1.02 * cw, .09, .52, lisse(0x222222), 0, 1.14, 0, g);   // ceinture
  }
  if (!stone && ceinture != null) box(1.04 * cw, .12, .54, lisse(ceinture), 0, 1.16, 0, g);
  if (!stone && bonnet != null) { const B = lisse(bonnet); const k = new THREE.Mesh(new THREE.CylinderGeometry(.47, .47, .3, 24), B); k.position.y = .55; head.add(k); }   // bonnet rond (kufi)
  const p = { g, head, la: arm(-.72), ra: arm(.72), ll: leg(-.25), rl: leg(.25), id: rnd() * 10, emo: 'neutre' };
  if (articule) { const bu = new THREE.Group(); bu.position.y = 1.1; for (const o of [...g.children]) if (o !== p.ll && o !== p.rl) { o.position.y -= 1.1; bu.add(o); } g.add(bu); p.bu = bu; }   // buste qui se penche et tourne sur les hanches
  p.face = (open, shut) => { if (!stone) fm.map = getTex(p.emo, !!open, !!shut); };
  PERSOS.push(p);
  return p;
}
// ---------- vêtements et coiffures (Ali 12/12 : « de vrais vêtements pour chacun ; même les cheveux c'est des carrés ») ----------
// pour les PROCHAINES vidéos seulement (options éteintes par défaut, les anciennes vidéos ne changent pas)
const lisse = c => new THREE.MeshStandardMaterial({ color: c, roughness: .85 });
const hex = c => '#' + c.toString(16).padStart(6, '0');
const _tissus = {};
function tissu(c, motif, c2 = 0xffffff, rep = 1) {   // rep : répétition autour d'une jupe (sinon le motif est étiré)
  const k = c + motif + c2 + 'r' + rep; if (_tissus[k]) return _tissus[k];
  const t = texCanvas(64, 64, x => { x.fillStyle = hex(c); x.fillRect(0, 0, 64, 64); x.fillStyle = hex(c2); x.strokeStyle = hex(c2);
    if (motif === 'rayures') for (let y = 0; y < 64; y += 16) x.fillRect(0, y, 64, 6);
    else if (motif === 'carreaux') { x.globalAlpha = .55; for (let i = 0; i < 64; i += 16) { x.fillRect(i, 0, 5, 64); x.fillRect(0, i, 64, 5); } }
    else if (motif === 'pois') for (let y = 8; y < 64; y += 16) for (let i = (y / 16 % 2) * 8 + 8; i < 64; i += 16) { x.beginPath(); x.arc(i, y, 3.5, 0, 7); x.fill(); }
    else { x.lineWidth = 3; for (let y = 0; y < 64; y += 32) for (let i = 0; i < 64; i += 32) {   // wax : cercles et losanges
      x.beginPath(); x.arc(i + 16, y + 16, 10, 0, 7); x.stroke(); x.beginPath(); x.arc(i + 16, y + 16, 4, 0, 7); x.fill();
      x.beginPath(); x.moveTo(i, y + 16); x.lineTo(i + 3, y + 13); x.lineTo(i + 6, y + 16); x.lineTo(i + 3, y + 19); x.fill(); } } }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep > 1 ? 1.4 : 1); return _tissus[k] = new THREE.MeshStandardMaterial({ map: t, roughness: .85 });
}
// 01/01 : cheveux 0x111111 = aplat noir sans aucun relief (lu comme un « grand rectangle noir » sur une tête vue de dos ou de près).
// Plancher de clarté (HSL l ≥ .09) et noir pur -> brun très foncé : le volume se voit, ça reste sombre (règle « pas trop brillant »).
export function teinteCheveux(c) { const col = new THREE.Color(c), h = {}; col.getHSL(h); if (h.l < .09) col.setHSL(h.s < .08 ? .06 : h.h, Math.max(h.s, .22), .09); return col.getHex(); }
// coiffures rondes posées sur la tête (cube de .9) : calotte + chignon, boucles, queue, nattes, ou foulard noué
function coiffureRonde(head, c, hair, fc, f2) {   // refait le 14/12 (Ali : « tu fais mal les cheveux ») : coupe collée à la tête, plus de calotte en chapeau
  const H = c === 'foulard' ? (f2 != null ? tissu(fc, 'wax', f2, 2) : lisse(fc)) : lisse(teinteCheveux(hair));
  const s = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), H); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; head.add(m); return m; };
  const rb = (w, h, d, r, x, y, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, r), H); m.position.set(x, y, z); m.castShadow = true; head.add(m); return m; };
  if (c === 'foulard') { const cal = new THREE.Mesh(new THREE.SphereGeometry(.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), H); cal.scale.set(1.3, 1.05, 1.3); cal.position.y = .3; head.add(cal);
    box(.93, .3, .2, H, 0, .1, -.4, head); s(.22, .15, .78, -.05, 1.4, .8, 1); s(.16, -.12, .8, .05, 1.2, .8, 1); return; }
  // base : dessus (ligne du front au-dessus des sourcils), arrière jusqu'à la nuque, petits côtés au-dessus des oreilles
  rb(.96, .26, .96, .12, 0, .36, -.01);   // dessus
  rb(.96, .62, .22, .1, 0, .12, -.39);    // arrière
  for (const x of [-.47, .47]) rb(.08, .3, .5, .04, x, .2, -.18);   // côtés
  if (c === 'frise') {   // petites boucles serrées sur tout le dessus (pas de grosses boules)
    for (let i = 0; i < 7; i++) for (let k = 0; k < 7; k++) { const x = -.39 + i * .13, z = -.39 + k * .13; s(.085, x + (k % 2) * .03, .5 + ((i * 7 + k) % 3) * .015, z); }
    for (let i = 0; i < 7; i++) s(.08, -.39 + i * .13, .34, .43);   // ligne du front
    for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) s(.08, -.39 + i * .13, .3 - k * .14, -.5);   // arrière
  }
  if (c === 'chignon') s(.25, 0, .6, -.25);
  if (c === 'queue') s(.17, 0, .1, -.6, 1, 2, 1);
  if (c === 'nattes') { box(.03, .02, .5, lisse(0x000000), 0, .495, .1, head);   // raie au milieu
    for (const x of [-.5, .5]) for (let j = 0; j < 5; j++) s(.1 - j * .008, x, .2 - j * .16, -.14, 1, 1.25, 1); }
}
// ALI, le perso récurrent d'Ali (10/12) : toujours le même nom, reconnaissable dans toutes les vidéos :
// jogging noir à bandes blanches, sweat à capuche, baskets blanches. o = options en plus (capuche: true, scale, emo…)
export const ALI_LOOK = { skin: '#5a3520', shirt: 0x2d2f33, pants: 0x2d2f33, hair: 0x111111, tenue: 'jogging', chaussures: 0xffffff, bandes: 0xffffff, logo: 0xffffff };
export const ali = (o = {}) => perso({ ...ALI_LOOK, ...o });
// vie du visage : clignement toutes les ~3,5 s, bouche qui bat quand le perso parle (mots.json, champ who)
export function alive(p, t, mots, who) {
  const shut = ((t + p.id) % 3.7) < .13;
  const w = who && mots.find(m => m.who === who && t >= m.a && t < m.b + .05);
  p.face(w && ((t - w.a) % .2) < .12, shut);
}
export const speaking = (mots, who, t) => !!mots.find(m => m.who === who && t >= m.a && t < m.b + .05);
export function rest(p) { if (p.bu) { p.bu.rotation.set(0, 0, 0); p.bu.position.x = 0; for (const m of [p.la, p.ra, p.ll, p.rl]) m.e.rotation.set(0, 0, 0); } p.emo = 'neutre'; p.face && p.face(false, false); p.la.rotation.set(0, 0, 0); p.ra.rotation.set(0, 0, 0); p.ll.rotation.set(0, 0, 0); p.rl.rotation.set(0, 0, 0); p.head.rotation.set(0, 0, 0); p.g.position.y = 0; }
// marche : bras et jambes en balancier (phase = temps * vitesse)
export function walk(p, phase, amp = .7) {
  const s = Math.sin(phase * Math.PI * 2) * amp;
  p.ll.rotation.x = s; p.rl.rotation.x = -s; p.la.rotation.x = -s * .8; p.ra.rotation.x = s * .8;
  p.g.position.y = Math.abs(Math.cos(phase * Math.PI * 2)) * .06;
}
// place p entre a et b (Vector3) selon k, tourné vers b, en marchant
export function walkPath(p, a, b, k, stepsPerUnit = .9) {
  const pos = a.clone().lerp(b, clamp01(k)); p.g.position.x = pos.x; p.g.position.z = pos.z;
  p.g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  if (k > 0 && k < 1) walk(p, a.distanceTo(b) * k * stepsPerUnit);
}
export function faceTo(p, x, z) { p.g.rotation.y = Math.atan2(x - p.g.position.x, z - p.g.position.z); }

// ---------- temps des mots ----------
// cue('mot', n) = début du n-ième (1 par défaut) mot qui commence par ce texte (accents compris, minuscules)
// cible = mots d'une autre langue (version anglaise) : le mot français est cherché dans mots (français, champ l = n° de réplique)
// puis placé au même endroit de la même réplique dans cible.
export function cues(mots, cible) {
  const norm = s => s.toLowerCase().normalize('NFC');
  const find = (w, n) => { let k = 0; for (const m of mots) if (norm(m.t).startsWith(norm(w)) && ++k === n) return m; throw new Error('mot introuvable : ' + w + ' #' + n); };
  const span = (a, l) => { const ws = a.filter(m => m.l === l); return [ws[0].a, ws.at(-1).b]; };
  return (w, n = 1) => { const m = find(w, n); if (!cible) return m.a;
    const [a, b] = span(mots, m.l), [A, B] = span(cible, m.l); return A + (m.a - a) / (b - a || 1) * (B - A); };
}

// ---------- sous-titres mot à mot ----------
let chunks = [];
function makeChunks(mots, max = 3) { chunks = []; let cur = [];
  mots.forEach((w, i) => { cur.push(w); const gap = mots[i + 1] ? mots[i + 1].a - w.b : 9;
    if (cur.length >= max || gap > .25 || !mots[i + 1] || mots[i + 1].l !== w.l || /[.,!?:»]$/.test(w.t)) { chunks.push(cur); cur = []; } }); }
function subs(t) {
  const c = chunks.find((ch, i) => t >= ch[0].a - .05 && t < (chunks[i + 1] ? chunks[i + 1][0].a - .05 : ch.at(-1).b + .6));
  if (!c) return;
  ctx.font = '86px AB'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const txt = c.map(w => w.t.toUpperCase()), sp = 22, widths = txt.map(s => ctx.measureText(s).width);
  const total = widths.reduce((a, b) => a + b, 0) + sp * (txt.length - 1), scale = Math.min(LARGE ? .8 : 1, W * .89 / total);
  const pop = 1 + .08 * (1 - clamp01((t - c[0].a) / .12));
  ctx.save(); ctx.translate(W / 2, H * (LARGE ? .84 : .66)); ctx.scale(scale * pop, scale * pop);
  let x = -total / 2;
  txt.forEach((s, i) => { const on = t >= c[i].a - .05 && t < c[i].b + .15;
    ctx.lineWidth = 16; ctx.strokeStyle = '#000'; ctx.strokeText(s, x, 0); ctx.fillStyle = on ? '#ffe14a' : '#fff'; ctx.fillText(s, x, 0); x += widths[i] + sp; });
  ctx.restore();
}
function endCard(t, END, l1, l2) {
  const k = ss((t - (END - 1.4)) / .6); if (k <= 0) return;
  ctx.fillStyle = `rgba(0,0,0,${k * .85})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k; ctx.textAlign = 'center'; ctx.lineWidth = 18; ctx.strokeStyle = '#000';
  // taille réduite si la ligne dépasse 90 % de la largeur (sinon les textes longs sont coupés)
  const fit = (s, px) => { ctx.font = `${px}px AB`; const w = ctx.measureText(s).width; if (w > W * .9) ctx.font = `${Math.floor(px * W * .9 / w)}px AB`; };
  fit(l1, 120); ctx.strokeText(l1, W / 2, H * .45); ctx.fillStyle = '#ffe14a'; ctx.fillText(l1, W / 2, H * .45);
  fit(l2, 70); ctx.fillStyle = '#fff'; ctx.strokeText(l2, W / 2, H * .53); ctx.fillText(l2, W / 2, H * .53); ctx.globalAlpha = 1;
}

// signature d'Ali en haut à gauche (Ali 07/12 : son nom, pas d'étiquette IA)
function signe() { ctx.save(); ctx.globalAlpha = .75; ctx.font = '44px AB'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.lineWidth = 8; ctx.strokeStyle = '#000'; const sy = LARGE ? 40 : 150; ctx.strokeText('Ali', 48, sy); ctx.fillStyle = '#fff'; ctx.fillText('Ali', 48, sy); ctx.restore(); }

// ---------- lancement ----------
// run({mots, shot, fin: ['PARTIE 2', 'DEMAIN'], tail: 1.6, before, over}) : window.frame(t) -> JPEG, window.END = durée
// over(t, ctx) : dessin 2D par-dessus tout (écran noir d'accroche, carte de fin perso)
// chunk : mots par sous-titre (1 = un mot à la fois, style « bête qui marche »)
// ---------- look « cinéma » (Ali 21/12, style apexloop3) : halo sur ce qui brille + arrière-plan flou ----------
// await cinema({bloom, flou}) dans scene.html ; focus(d) dans shot(t) = distance nette en mètres
// Étalonnage final (Ali 01/01, réanalyse apexloop3) : la réf est plus sombre (luminosité ~74/255 contre ~120 chez nous) et bien plus saturée (~160 contre ~85).
// ETALONNAGE.f = filtre canvas appliqué à chaque image ; une scène peut le changer (ETALONNAGE.f = 'none').
export const ETALONNAGE = { f: 'saturate(1.35) contrast(1.08) brightness(.92)' };
let composer = null, bokeh = null, look_aura = null;
export const _dbg = () => composer;
export const LOOK = { vignette: .42, grain: .035 };
export async function cinema({ bloom = 1.1, seuil = .82, rayon = .5, flou = .006 } = {}) {
  const J = '/moteur/node_modules/three/examples/jsm/postprocessing/';
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { BokehPass }, { OutputPass }] = await Promise.all(
    ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'BokehPass', 'OutputPass'].map(f => import(J + f + '.js')));
  composer = new EffectComposer(gl); composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, cam));
  // VRAIE CAUSE DU RECTANGLE NOIR (01/01, reproduit avec SWIFT=1) : un pixel NaN/infini sorti du rendu logiciel (SwiftShader) est étalé par le halo
  // (UnrealBloom, images réduites) en un grand bloc noir aligné sur la grille. On nettoie chaque pixel AVANT le halo et le flou.
  const { ShaderPass: SP0 } = await import(J + 'ShaderPass.js');
  composer.addPass(new SP0({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (any(notEqual(c, c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = clamp(c, 0.0, 64.0); }` }));
  // Ali 01/01 : « moins brillant, des parties trop brillantes pour rien » -> halo divisé par ~2,5, seuil haut : seules les vraies lumières brillent
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), Math.min(bloom * .4, .35), Math.min(rayon, .5), Math.max(seuil, .92)));
  if (flou) { _ouv = flou; bokeh = new BokehPass(scene, cam, { focus: 8, aperture: flou, maxblur: .016 }); composer.addPass(bokeh); }
  composer.addPass(new OutputPass());
  // LOOK AURA (Ali 01/01) : coins sombres, ombres un peu froides / lumières chaudes, grain fin qui change à chaque image (fonction du temps)
  const { ShaderPass } = await import(J + 'ShaderPass.js');
  look_aura = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uV: { value: LOOK.vignette }, uG: { value: LOOK.grain } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uV, uG; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(.299, .587, .114));
        c.rgb += mix(vec3(-.012, .0, .018), vec3(.03, .012, -.02), smoothstep(.15, .75, l));
        vec2 q = (vUv - .5) * vec2(1.0, 1.25); c.rgb *= 1.0 - uV * smoothstep(.28, .85, length(q) * 1.15);
        c.rgb += (h(vUv * vec2(1080.0, 1920.0) + fract(uT * 7.13) * 91.0) - .5) * uG;
        gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a); }` });
  composer.addPass(look_aura);
}
let _ouv = .006;
export const focus = d => { if (bokeh) { bokeh.uniforms.focus.value = d * OBJECTIF.k; bokeh.uniforms.aperture.value = _ouv * OBJECTIF.k * OBJECTIF.k; } };

// RECTANGLE NOIR (vraie cause, 01/01) : sur GitHub (Chrome + SwiftShader), une image sur ~100 sort avec un grand bloc noir pur
// (environ un quart de l'écran, n'importe où), même sans particules ni étalonnage (déjà dans la 50). On attend la fin du GPU (finish),
// puis on cherche un bloc de 6x6 points d'une grille 24x24 tous à (0,0,0) exact (impossible dans une vraie image : grain + étalonnage)
// et on redessine l'image (jusqu'à 4 fois). window.NOIRS compte les images refaites.
function dessine() { composer ? composer.render() : gl.render(scene, cam); gl.getContext().finish(); ctx.filter = ETALONNAGE.f; ctx.drawImage(gl.domElement, 0, 0); ctx.filter = 'none'; }
function trouNoir() {
  const N = 24, B = 6, d = ctx.getImageData(0, 0, W, H).data, z = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = Math.floor((i + .5) * W / N), y = Math.floor((j + .5) * H / N), o = (y * W + x) * 4; z.push(d[o] + d[o + 1] + d[o + 2] === 0 ? 1 : 0); }
  for (let j = 0; j + B <= N; j++) for (let i = 0; i + B <= N; i++) { let ok = true; for (let b = 0; b < B && ok; b++) for (let a = 0; a < B; a++) if (!z[(j + b) * N + i + a]) { ok = false; break; } if (ok) return true; }
  return false;
}
export async function run({ mots, shot, fin = ['PARTIE 2', 'DEMAIN'], tail = 1.6, before, over, chunk = 3 }) {
  makeChunks(mots, chunk);
  const END = mots.at(-1).b + tail;
  await document.fonts.load('86px AB'); await document.fonts.load('44px PS');
  if (before) await before();
  window.END = END;
  window.frame = t => { shot(t); ANIMS.forEach(f => f(t)); masquerFill(); if (look_aura) { look_aura.uniforms.uT.value = t; look_aura.uniforms.uV.value = LOOK.vignette; look_aura.uniforms.uG.value = LOOK.grain; } dessine(); for (let k = 0; k < 1 && trouNoir(); k++) { window.NOIRS = (window.NOIRS || 0) + 1; dessine(); } if (window.PROPRE) return out.toDataURL('image/jpeg', .92);   // --propre : image sans texte (couvertures)
    subs(t); signe(); if (fin) endCard(t, END, ...fin); if (over) over(t, ctx); return out.toDataURL('image/jpeg', .92); };
  window.COMPOSER = composer;
  window.READY = true;
}

// ---------- Afrique de l'Ouest (Ali 06/12 : « mieux faire les maisons et le décor ») ----------
// texture de terre ou de sable en pixels : base + taches
export function noiseTex(base, spread = 18, n = 32) {
  const t = texCanvas(n, n, g => { const R = base >> 16 & 255, G = base >> 8 & 255, B = base & 255; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = 1 + (rnd() - .5) * spread / 100; g.fillStyle = `rgb(${Math.min(255, R * k) | 0},${Math.min(255, G * k) | 0},${Math.min(255, B * k) | 0})`; g.fillRect(x, y, 1, 1); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const mudMat = c => new THREE.MeshStandardMaterial({ map: noiseTex(c, 16), roughness: 1, flatShading: true });
// maison en banco style Djenné : murs texturés, piliers à pointe, créneaux, bois qui dépassent, porte cloutée, socle
export function banco(x, z, fx = 0, fz = 0, o = {}) {
  const w = o.w || 3.6, h = o.h || 2.8, d = o.d || 3, col = o.color || 0xb8794a;
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(fx - x, fz - z); scene.add(g);
  const M = mudMat(col), dark = mudMat(((col >> 16 & 255) * .82 << 16) | ((col >> 8 & 255) * .82 << 8) | ((col & 255) * .82 | 0));
  box(w, h, d, M, 0, h / 2, 0, g);
  box(w + .16, .35, d + .16, dark, 0, .17, 0, g);                                   // socle
  for (let i = 0; i <= Math.round(w / .55); i++) if (i % 2 === 0) for (const zz of [d / 2 - .1, -d / 2 + .1]) box(.32, .38, .22, M, -w / 2 + .16 + i * (w - .32) / Math.round(w / .55), h + .19, zz, g);
  for (let i = 0; i <= Math.round(d / .55); i++) if (i % 2 === 0) for (const xx of [w / 2 - .1, -w / 2 + .1]) box(.22, .38, .32, M, xx, h + .19, -d / 2 + .16 + i * (d - .32) / Math.round(d / .55), g);
  for (const px of [-w / 2 + .12, -.62, .62, w / 2 - .12]) {                            // piliers à pointe
    box(.34, h + .5, .26, M, px, (h + .5) / 2, d / 2 + .08, g);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.22, .45, 4), M); cone.position.set(px, h + .72, d / 2 + .08); cone.rotation.y = Math.PI / 4; cone.castShadow = true; g.add(cone); }
  for (let i = 0; i < 5; i++) box(.1, .1, .5, mat(0x5b3d24), -w / 2 + .35 + i * (w - .7) / 4, h - .45, d / 2 + .2, g);   // torons
  for (let i = 0; i < 3; i++) box(.1, .1, .5, mat(0x5b3d24), -w / 2 + .5 + i * (w - 1) / 2, h * .45, d / 2 + .2, g);
  box(1, 1.7, .08, mat(0x3a2414), 0, .85 + .3, d / 2 + .03, g);                       // cadre
  box(.78, 1.5, .1, mat(0x7a4a24), 0, .78 + .3, d / 2 + .05, g);                      // porte
  for (let i = 0; i < 9; i++) box(.06, .06, .04, mat(0xc9b37a, { metalness: .6 }), -.25 + (i % 3) * .25, .6 + .3 + Math.floor(i / 3) * .45, d / 2 + .11, g);
  for (const sx of [-w * .36, w * .36]) { const m = mat(0xffd27a, { emissive: 0xffb347, emissiveIntensity: 1 }); windows.push(m);
    box(.5, .45, .06, m, sx, h * .62, d / 2 + .02, g); box(.06, .45, .08, mat(0x5b3d24), sx, h * .62, d / 2 + .05, g); box(.6, .08, .12, mat(0x5b3d24), sx, h * .62 - .26, d / 2 + .06, g); }
  if (o.ladder) { for (const lx of [w / 2 + .25, w / 2 + .65]) { const r = box(.08, h + .4, .08, mat(0x6b4a2b), lx, (h + .4) / 2, d / 2 - .6, g); r.rotation.z = -.12; }
    for (let i = 0; i < 6; i++) box(.45, .06, .06, mat(0x6b4a2b), w / 2 + .45 + i * .05, .4 + i * .5, d / 2 - .6, g); }
  return { g, h, w, d };
}
// grenier rond à toit de paille, sur pierres
export function grenier(x, z, s = 1) {
  for (let i = 0; i < 4; i++) box(.3 * s, .35 * s, .3 * s, mat(0x8a8780), x + Math.cos(i * 1.57) * .45 * s, .17 * s, z + Math.sin(i * 1.57) * .45 * s);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(.75 * s, .85 * s, 1.6 * s, 8), mudMat(0xb07548)); b.position.set(x, 1.15 * s, z); b.castShadow = true; scene.add(b);
  const r = new THREE.Mesh(new THREE.ConeGeometry(1.15 * s, 1.3 * s, 8), mat(0xd9b45a)); r.position.set(x, 2.55 * s, z); r.castShadow = true; scene.add(r);
  box(.18 * s, .3 * s, .18 * s, mat(0xa88a3a), x, 3.3 * s, z);
}
// baobab : tronc énorme, branches courtes, peu de feuilles
export function baobab(x, z, s = 1) {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(.75 * s, 1.15 * s, 4.2 * s, 8), mudMat(0x8a7a68)); t.position.set(x, 2.1 * s, z); t.castShadow = true; scene.add(t);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + .4, L = (1.3 + (i % 3) * .4) * s;
    const br = box(.3 * s, .3 * s, L, mat(0x7d6d5c), x + Math.cos(a) * L / 2, 4.3 * s + (i % 2) * .3 * s, z + Math.sin(a) * L / 2); br.rotation.y = -a + Math.PI / 2; br.rotation.x = -.35;
    box(1 * s, .6 * s, 1 * s, mat(0x4f7a2a), x + Math.cos(a) * L, 4.7 * s + (i % 2) * .3 * s, z + Math.sin(a) * L); }
}
// pirogue peinte
export function pirogue(x, z, rot = 0, y = .12) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; scene.add(g);
  box(4, .35, .8, mat(0x6b4a2b), 0, 0, 0, g); box(4.1, .1, .82, mat(0xd94f3d), 0, .13, 0, g); box(4.1, .08, .84, mat(0xf2c12e), 0, .02, 0, g);
  for (const sx of [-1, 1]) { const p = box(.7, .3, .5, mat(0x6b4a2b), sx * 2.25, .08, 0, g); p.rotation.z = sx * .35; }
  box(.08, 2.4, .08, mat(0x8a6a44), .8, 1.1, 0, g); return g;
}
// jarre en terre (canari)
export function canari(x, z, s = 1) { box(.5 * s, .45 * s, .5 * s, mat(0x9a4a2a), x, .22 * s, z); box(.38 * s, .12 * s, .38 * s, mat(0x8a3e22), x, .5 * s, z); box(.3 * s, .06 * s, .3 * s, mat(0x2a1a10), x, .57 * s, z); }
// palissade en paille tressée (seko)
export function seko(a, b) { const d = a.distanceTo(b), n = Math.ceil(d / .9), ang = Math.atan2(b.x - a.x, b.z - a.z);
  for (let i = 0; i < n; i++) { const p = a.clone().lerp(b, (i + .5) / n); const m = box(.08, 1.3 + (i % 2) * .15, d / n - .04, mat(i % 2 ? 0xcfae6a : 0xc29f5c), p.x, .65, p.z); m.rotation.y = ang; } }
// champ de mil : rangées de tiges avec épis
export function mil(x0, z0, x1, z1) { for (let x = x0; x < x1; x += .7) for (let z = z0; z < z1; z += .9) { const h = 1.2 + rnd() * .6, px = x + rnd() * .2, pz = z + rnd() * .2;
  box(.08, h, .08, mat(0x8aa040), px, h / 2, pz); box(.16, .35, .16, mat(0xc9a24a), px, h + .15, pz); } }

// ---------- ville dense (« Dans cette ville », Ali 07/12 : décors pleins comme Kolzy / LeoDCV) ----------
// immeuble : étages à fenêtres, boutique en bas (store + enseigne), balcons ; face au point (fx, fz)
const FACADES = [0xe8d6b0, 0xd98c5f, 0xf0e6d2, 0xc9a26b, 0xb5c7d9, 0xe3b5a4, 0x9fc5a8, 0xf2c14e, 0xd4a5a5];
const STORES = [0xd94f3d, 0x2e86c1, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085];
export const ENSEIGNES = ['BOUTIQUE AWA', 'PHARMACIE', 'COIFFURE', 'TÉLÉPHONES', 'BOULANGERIE', 'RESTAURANT', 'TAILLEUR', 'ÉPICERIE', 'CAFÉ', 'GARAGE', 'BANQUE', 'HÔTEL'];
// immeuble : socle, bandeaux d'étage, fenêtres encadrées à croisillons, volets, balcons à barreaux ronds, gouttière,
// porte d'entrée, vitrine à montants, store, toit avec rebord, réservoir, clim (Ali 10/12 : « plus de formes et de détails »)
export function immeuble(x, z, fx = 0, fz = 0, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(fx - x, fz - z); scene.add(g);
  const et = o.etages || 2 + Math.floor(rnd() * 3), w = o.w || 3.6 + rnd() * 1.6, d = o.d || 3.4, h = et * 1.6 + .6, col = o.color || FACADES[Math.floor(rnd() * FACADES.length)];
  const F = d / 2, C = new THREE.Color(col), fonce = mat(C.clone().multiplyScalar(.72).getHex()), blanc = mat(0xf4efe6), cadre = mat(0x5a4a3a);
  box(w, h, d, mat(col), 0, h / 2, 0, g);
  box(w + .06, .5, d + .06, fonce, 0, .25, 0, g);                                                       // socle
  for (let e = 1; e < et; e++) box(w + .08, .1, d + .08, blanc, 0, .6 + e * 1.6, 0, g);                 // bandeaux d'étage
  box(w + .2, .14, d + .2, fonce, 0, h + .07, 0, g); for (const sx of [-1, 1]) box(.12, .3, d + .2, fonce, sx * (w / 2 + .04), h + .25, 0, g);   // toit, acrotère
  box(w + .2, .3, .12, fonce, 0, h + .25, F + .04, g);
  const volet = mat([0x2e7d32, 0x2471a3, 0x8b4513, 0x7f8c8d][Math.floor(rnd() * 4)]);
  const nf = Math.max(2, Math.round(w / 1.3)), balc = rnd() < .45;
  for (let e = 1; e < et; e++) for (let i = 0; i < nf; i++) { const wx = -w / 2 + (i + .5) * w / nf, y = .6 + e * 1.6 + .55;
    const m = mat(0x9fd3e8, { emissive: 0xffb347, emissiveIntensity: 0, roughness: .3 }); if (rnd() < .5) windows.push(m);
    box(.52, .72, .04, m, wx, y, F + .02, g); box(.64, .08, .08, cadre, wx, y + .4, F + .04, g); box(.04, .72, .05, cadre, wx, y, F + .04, g); box(.52, .04, .05, cadre, wx, y + .08, F + .04, g);
    box(.7, .07, .16, blanc, wx, y - .4, F + .08, g);                                                     // appui
    if (rnd() < .5) for (const sx of [-1, 1]) box(.24, .72, .04, volet, wx + sx * .4, y, F + .03, g);
    if (balc && i % 2 === 0) { box(.95, .07, .5, blanc, wx, y - .5, F + .25, g); barre(new THREE.Vector3(wx - .46, y - .12, F + .49), new THREE.Vector3(wx + .46, y - .12, F + .49), .025, cadre, g);
      for (let b = 0; b < 7; b++) cyl(.015, .36, cadre, wx - .42 + b * .14, y - .3, F + .49, g, 5);
      if (rnd() < .5) { cyl(.1, .14, mat(0xb5651d), wx + .3, y - .39, F + .3, g, 8); sph(.13, mat(0x3a8d3a), wx + .3, y - .24, F + .3, g, 0); } } }
  cyl(.05, h, mat(0x8a8a8a), w / 2 - .1, h / 2, F + .06, g, 8);                                         // gouttière
  const sc = STORES[Math.floor(rnd() * STORES.length)], vw = w * .55;
  box(vw, 1.2, .05, mat(0x4a6a7a, { emissive: 0xffd27a, emissiveIntensity: .15, roughness: .3 }), -w * .17, .8, F + .03, g);   // vitrine
  for (let i = 0; i <= 3; i++) box(.06, 1.25, .08, cadre, -w * .17 - vw / 2 + i * vw / 3, .8, F + .05, g);
  box(vw + .1, .08, .1, cadre, -w * .17, 1.42, F + .05, g);
  box(.7, 1.3, .06, mat(0x5a3a22), w * .32, .75, F + .03, g); box(.85, .08, .1, cadre, w * .32, 1.44, F + .05, g); sph(.04, mat(0xd4af37), w * .32 + .22, .75, F + .07, g, 0);
  box(.9, .12, .3, fonce, w * .32, .06, F + .15, g);                                                      // marche
  for (let i = 0; i < 5; i++) { const s = box(vw / 5, .04, .7, mat(i % 2 ? 0xffffff : sc), -w * .17 - vw / 2 + (i + .5) * vw / 5, 1.6, F + .33, g); s.rotation.x = .35; }   // store
  barre(new THREE.Vector3(-w * .17 - vw / 2, 1.48, F + .66), new THREE.Vector3(-w * .17 + vw / 2, 1.48, F + .66), .03, cadre, g);
  const txt = o.sign ?? ENSEIGNES[Math.floor(rnd() * ENSEIGNES.length)];
  if (txt) { const t = texCanvas(256, 64, c => { c.fillStyle = '#222'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#ffe3a0'; c.font = '30px AB'; c.textAlign = 'center'; c.fillText(txt, 128, 44); }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(2.6, w * .7), .5), new THREE.MeshStandardMaterial({ map: t, emissive: 0x332211 })); m.position.set(-w * .1, 2.0, F + .05); g.add(m); }
  if (rnd() < .5) { const r = cyl(.35, .8, mat(0xdddddd), -w / 3, h + .6, -d / 5, g, 12); cyl(.36, .06, mat(0xaaaaaa), -w / 3, h + 1.02, -d / 5, g, 12); }   // réservoir d'eau
  if (rnd() < .5) { box(.6, .45, .4, mat(0xcfcfcf), w / 2 - .5, h + .37, 0, g); cyl(.15, .02, mat(0x555555), w / 2 - .5, h + .37, .21, g, 12).rotation.x = Math.PI / 2; }   // clim
  if (rnd() < .3) { const p = new THREE.Mesh(new THREE.SphereGeometry(.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), mat(0xeeeeee, { side: THREE.DoubleSide })); p.position.set(w / 4, h + .45, -d / 4); p.rotation.x = -1.1; g.add(p); }   // parabole
  HOUSES.push({ x, z, r: Math.max(w, d) * .75, g });
  return { g, h, w, d };
}
// cylindre (axe Y par défaut) et barre ronde entre deux points : pour roues, tubes, poteaux (Ali 10/12 : « pas que des cubes »)
export function cyl(r, h, m, x = 0, y = 0, z = 0, parent, seg = 20) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); c.position.set(x, y, z);
  c.castShadow = c.receiveShadow = true; (parent || scene).add(c); return c;
}
export function barre(a, b, r, m, parent) {
  const d = new THREE.Vector3().subVectors(b, a), c = cyl(r, d.length(), m, 0, 0, 0, parent, 10);
  c.position.copy(a).addScaledVector(d, .5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return c;
}
const prisme = (pts, ep, m, parent) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: ep, bevelEnabled: false }); g.translate(0, 0, -ep / 2);
  const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
// voiture : caisse, capot, habitacle incliné, vitres, roues rondes avec jantes, phares, feux, pare-chocs, rétros, poignées
export function voiture(x, z, rot = 0, c = 0xc0392b) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  const M = mat(c), V = mat(0x2c3e50, { roughness: .2, metalness: .3 }), N = mat(0x1a1a1a), G = mat(0xbdc3c7, { metalness: .6, roughness: .3 });
  prisme([[-1.4, .32], [1.4, .32], [1.42, .62], [1.3, .86], [-1.36, .9], [-1.42, .62]], 1.4, M, g);   // caisse
  prisme([[-1.08, .86], [-.86, 1.36], [.3, 1.38], [.8, .86]], 1.26, M, g);                             // habitacle
  prisme([[-1.0, .9], [-.82, 1.3], [-.18, 1.31], [-.18, .9]], 1.3, V, g); prisme([[-.06, .9], [-.06, 1.31], [.27, 1.32], [.68, .9]], 1.3, V, g);   // vitres côté
  const pare = box(.72, .03, 1.16, V, .56, 1.13, 0, g); pare.rotation.z = -.83; const lunette = box(.52, .03, 1.16, V, -.98, 1.12, 0, g); lunette.rotation.z = 1.15;
  for (const [px, pz] of [[-.9, .64], [.9, .64], [-.9, -.64], [.9, -.64]]) { const w = cyl(.33, .24, N, px, .33, pz, g); w.rotation.x = Math.PI / 2; const j = cyl(.19, .26, G, px, .33, pz, g); j.rotation.x = Math.PI / 2; }
  for (const zz of [.48, -.48]) { box(.06, .16, .3, mat(0xfff6d0, { emissive: 0xffe6a0, emissiveIntensity: .7 }), 1.42, .7, zz, g); box(.06, .14, .26, mat(0xc0392b, { emissive: 0x801010, emissiveIntensity: .5 }), -1.43, .72, zz, g); }
  box(.06, .14, .5, N, 1.43, .55, 0, g);                                                    // calandre
  box(.14, .14, 1.44, mat(0x555555), 1.46, .38, 0, g); box(.14, .14, 1.44, mat(0x555555), -1.46, .38, 0, g);   // pare-chocs
  for (const s of [1, -1]) { box(.14, .1, .12, M, .42, .98, s * .72, g); box(.7, .015, .01, N, .1, .62, s * .705, g); box(.16, .04, .03, G, -.35, .78, s * .715, g); box(.16, .04, .03, G, .45, .78, s * .715, g); }
  return g;
}
// vélo : cadre en triangle (tubes ronds), roues fines à rayons, fourche, guidon, selle, pédalier. Avance selon +x, roues dans g.userData.roues
export function velo(c = 0xe74c3c) {
  const g = new THREE.Group(); scene.add(g); const M = mat(c), N = mat(0x1a1a1a), G = mat(0xbdc3c7, { metalness: .6, roughness: .3 });
  const roues = [-.75, .75].map(x => { const r = new THREE.Group(); r.position.set(x, .45, 0); g.add(r);
    r.add(new THREE.Mesh(new THREE.TorusGeometry(.42, .04, 8, 28), N)); r.add(new THREE.Mesh(new THREE.TorusGeometry(.37, .015, 6, 28), G));
    const h = cyl(.05, .1, G, 0, 0, 0, r); h.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) { const s = box(.74, .012, .012, G, 0, 0, 0, r); s.rotation.z = i * Math.PI / 8; } return r; });
  const P = (x, y, z = 0) => new THREE.Vector3(x, y, z), R = P(-.75, .45), F = P(.75, .45), B = P(-.12, .38), S = P(-.32, .98), H = P(.5, 1.0), Hb = P(.56, .84);
  for (const [a, b] of [[B, S], [S, H], [B, Hb], [Hb, H]]) barre(a, b, .035, M, g);
  for (const z of [.07, -.07]) { barre(P(R.x, R.y, z), P(B.x, B.y, 0), .022, M, g); barre(P(R.x, R.y, z), P(S.x, S.y - .04, 0), .022, M, g); barre(P(F.x, F.y, z), P(Hb.x, Hb.y, 0), .025, G, g); }
  barre(H, P(.55, 1.16), .03, G, g); barre(P(.55, 1.16, -.34), P(.55, 1.16, .34), .025, G, g);
  for (const z of [.3, -.3]) { const p = cyl(.035, .12, N, .55, 1.16, z, g); p.rotation.x = Math.PI / 2; }
  barre(S, P(-.33, 1.06), .025, G, g); box(.3, .06, .16, N, -.35, 1.08, 0, g); box(.12, .07, .1, N, -.2, 1.08, 0, g);   // tige et selle
  const plateau = new THREE.Mesh(new THREE.TorusGeometry(.11, .02, 6, 18), G); plateau.position.copy(B).setZ(.08); g.add(plateau);
  for (const s of [1, -1]) { const m = box(.03, .2, .03, G, B.x, B.y - s * .09, s * .1, g); box(.1, .03, .08, N, B.x, B.y - s * .19, s * .14, g); }
  barre(P(R.x, R.y, .08), P(B.x, B.y + .1, .08), .008, N, g); barre(P(R.x, R.y, .08), P(B.x, B.y - .1, .08), .008, N, g);   // chaîne
  g.userData.roues = roues; return g;
}
// remplit tout ce qui n'est pas dans `zones` (lieux de l'action et de la caméra) : immeubles serrés + mobilier de rue au bord des zones
export function ville({ zones = [], R = 36, pas = 5.2, marge = 2.6, voitures = 8 } = {}) {
  const proche = (x, z) => zones.reduce((b, o) => { const d = Math.hypot(x - o.x, z - o.z) - o.r; return d < b.d ? { d, o } : b; }, { d: 1e9 });
  for (let x = -R; x <= R; x += pas) for (let z = -R; z <= R; z += pas) {
    const px = x + (rnd() - .5) * .8, pz = z + (rnd() - .5) * .8, n = proche(px, pz);
    if (n.d > marge) immeuble(px, pz, n.o ? n.o.x : 0, n.o ? n.o.z : 0); }
  const CC = [0xc0392b, 0xf1c40f, 0x2980b9, 0xecf0f1, 0x2c3e50, 0x27ae60, 0x95a5a6];
  let nv = 0;
  zones.forEach((o, zi) => { const n = Math.max(4, Math.round(o.r * 1.6));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + zi, r2 = o.r + .6, x = o.x + Math.cos(a) * r2, z = o.z + Math.sin(a) * r2;
      if (zones.some(q => q !== o && Math.hypot(x - q.x, z - q.z) < q.r)) continue;
      const k = rnd(), n0 = scene.children.length;
      if (k < .3) lamp(x, z);
      else if (k < .5) { cyl(.4, .45, mat(0x8a6a44), x, .22, z, null, 10); tree(x, z, .7); }
      else if (k < .65) { cyl(.25, .7, mat(0x2e7d32), x, .35, z, null, 12); cyl(.27, .06, mat(0x1b5e20), x, .72, z, null, 12); }      // poubelle
      else if (k < .8) { const bg = new THREE.Group(); bg.position.set(x, 0, z); bg.rotation.y = -a; scene.add(bg); for (let l = 0; l < 3; l++) box(1.4, .05, .12, mat(0x9a6a3a), 0, .45, -.14 + l * .14, bg);
        for (let l = 0; l < 2; l++) box(1.4, .1, .05, mat(0x9a6a3a), 0, .65 + l * .16, -.22, bg); for (const sx of [-.6, .6]) { box(.06, .45, .4, mat(0x333333), sx, .22, 0, bg); box(.06, .45, .05, mat(0x333333), sx, .62, -.22, bg); } }   // banc
      else if (nv < voitures) { voiture(x + Math.cos(a) * .8, z + Math.sin(a) * .8, -a + Math.PI / 2, CC[nv++ % CC.length]); }
      if (scene.children.length > n0) { const gg = new THREE.Group(); scene.children.slice(n0).forEach(o => gg.add(o)); scene.add(gg); FILL.push({ g: gg, p: new THREE.Vector3(x, 1, z), r: .9 }); }   // masqué s'il gêne (01/01)
    } });
}

// chat : corps rond allongé, tête ronde, oreilles pointues, museau, yeux, moustaches, pattes, queue courbe.
// Regarde vers +x. Pour l'animer : c.userData.queue.rotation.z, c.userData.tete.rotation.y
export function chat(coul = 0xe67e22) {
  const g = new THREE.Group(); scene.add(g); const M = mat(coul), N = mat(0x222222);
  const corps = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .34, 4, 10), M); corps.rotation.z = Math.PI / 2; corps.position.y = .3; corps.castShadow = true; g.add(corps);
  for (const [px, pz] of [[.2, .08], [.2, -.08], [-.2, .08], [-.2, -.08]]) { cyl(.045, .24, M, px, .12, pz, g, 6); sph(.05, M, px + .02, .02, pz, g, 0); }
  const tete = new THREE.Group(); tete.position.set(.36, .48, 0); g.add(tete);
  const tt = sph(.15, M, 0, 0, 0, tete); tt.scale.set(1, .9, 1.05);
  for (const z of [.08, -.08]) { const o = new THREE.Mesh(new THREE.ConeGeometry(.055, .13, 4), M); o.position.set(-.01, .15, z); o.rotation.x = z > 0 ? .25 : -.25; tete.add(o);
    sph(.03, mat(0x2ecc71, { emissive: 0x1e8449 }), .12, .04, z * .75, tete, 0); sph(.013, N, .145, .04, z * .75, tete, 0); }
  sph(.06, mat(0xf5e6d3), .12, -.04, 0, tete, 0); sph(.018, mat(0xe08080), .175, -.02, 0, tete, 0);
  for (const z of [1, -1]) for (const yy of [-.03, -.06]) barre(new THREE.Vector3(.15, yy, z * .04), new THREE.Vector3(.2, yy - .01, z * .16), .004, mat(0xffffff), tete);
  const queue = new THREE.Group(); queue.position.set(-.3, .34, 0); g.add(queue);
  const courbe = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-.12, .12, 0), new THREE.Vector3(-.14, .32, 0), new THREE.Vector3(-.05, .44, 0)]);
  const q = new THREE.Mesh(new THREE.TubeGeometry(courbe, 12, .035, 6), M); q.castShadow = true; queue.add(q);
  g.userData = { tete, queue }; return g;
}

// ---------- PLUS JAMAIS DE VIDE SUR LA MAP (Ali 01/01, fâché : « des trucs dont j'ai pas besoin de te parler ») ----------
// remplir() garnit l'anneau r0..r1 autour de (x, z) : lampadaires, arbres en bac, bancs, poubelles, vélos, étals, voitures garées,
// bornes, jardinières, caisses, chevalets, bouches d'incendie, et des passants qui bougent. Évite libres [{x,z,r}], les maisons et les autres objets.
// À chaque image, masquerFill() cache ce qui gênerait : trop près de l'objectif, collé à un perso visible, ou entre la caméra et un perso / la cible de look().
export function remplir({ x = 0, z = 0, r0 = 4, r1 = 13.6, n = 70, libres = [], passants = 10, saison = 'hiver', seed } = {}) {
  const seed0 = seed_get(); setSeed(seed || 4242);   // son propre hasard, puis on rend celui de la scène (le reste du décor ne bouge pas)
  const pris = [], C = [0xc0392b, 0x2980b9, 0xf1c40f, 0x27ae60, 0x8e44ad, 0xe67e22, 0x2c3e50, 0xecf0f1];
  const ok = (px, pz, rr) => Math.hypot(px - x, pz - z) > r0 + rr && Math.hypot(px - x, pz - z) < r1 - rr * .3 && libres.every(o => Math.hypot(px - o.x, pz - o.z) > o.r + rr)
    && HOUSES.every(h => Math.hypot(px - h.x, pz - h.z) > h.r + rr) && pris.every(q => Math.hypot(px - q.x, pz - q.z) > q.r + rr);
  const prend = (fn, px, pz, rr, ry) => { const n0 = scene.children.length; fn(); const g = new THREE.Group(); scene.children.slice(n0).forEach(o => g.add(o));
    g.position.set(px, 0, pz); g.rotation.y = ry; scene.add(g); FILL.push({ g, p: new THREE.Vector3(px, 1, pz), r: rr }); pris.push({ x: px, z: pz, r: rr }); };
  const N = mat(0x2b2b2b, { metalness: .4, roughness: .5 }), B = mat(0x8a6a44);
  const neigeSur = t => { if (saison !== 'hiver') return; t.children.filter(o => o.geometry && o.geometry.parameters && o.geometry.parameters.radius > .3 && o.position.y > 1.5).forEach(o => {
    const r2 = o.geometry.parameters.radius * o.scale.x, s2 = sph(r2 * .75, mat(0xdfe4e9), o.position.x, o.position.y + r2 * .6, o.position.z, t, 1); s2.scale.y = .4; }); };
  const types = [
    [.9, .45, () => lamp(0, 0)],
    [.8, 1.0, () => { cyl(.55, .5, mat(0x7a6a5a), 0, .25, 0, null, 12); neigeSur(tree(0, 0, .75)); }],
    [.7, .9, () => { for (let l = 0; l < 3; l++) box(1.4, .05, .12, mat(0x9a6a3a), 0, .45, -.14 + l * .14); for (let l = 0; l < 2; l++) box(1.4, .1, .05, mat(0x9a6a3a), 0, .65 + l * .16, -.22); for (const sx of [-.6, .6]) { box(.06, .45, .4, mat(0x333333), sx, .22, 0); box(.06, .45, .05, mat(0x333333), sx, .62, -.22); } }],
    [.6, .4, () => { cyl(.25, .7, mat(0x2e7d32), 0, .35, 0, null, 12); cyl(.27, .06, mat(0x1b5e20), 0, .72, 0, null, 12); }],
    [.5, .9, () => { const v = velo(C[Math.floor(rnd() * C.length)]); v.rotation.x = .12; cyl(.04, .9, N, .9, .45, .25, null, 8); }],
    [.45, 1.6, () => stall(0, 0, 0, C[Math.floor(rnd() * C.length)])],
    [.35, 1.7, () => voiture(0, 0, Math.PI / 2, C[Math.floor(rnd() * C.length)])],
    [.5, .8, () => { for (let i = 0; i < 3; i++) { cyl(.09, .7, N, -.6 + i * .6, .35, 0, null, 8); sph(.1, N, -.6 + i * .6, .72, 0, null, 0); } }],
    [.5, .8, () => { box(1.4, .45, .45, mat(0x8a5a3a), 0, .22, 0); for (let i = 0; i < 5; i++) sph(.16, mat(saison === 'hiver' ? 0xdfe4e9 : [0xff6b9a, 0xffd23f, 0xb28dff][i % 3]), -.56 + i * .28, .5, 0, null, 0); }],
    [.5, .6, () => { for (let i = 0; i < 3; i++) { const c = box(.55, .4, .45, B, (i % 2) * .15, .2 + i * .4, 0); c.rotation.y = i * .3; } }],
    [.4, .5, () => { const a = box(.6, .9, .06, mat(0x2a2a2a), 0, .45, .12); a.rotation.x = -.25; const b2 = box(.6, .9, .06, mat(0x2a2a2a), 0, .45, -.12); b2.rotation.x = .25; box(.5, .3, .02, mat(0xf5e6c8), 0, .6, .17).rotation.x = -.25; }],
    [.35, .35, () => { cyl(.14, .55, mat(0xc0392b), 0, .28, 0, null, 10); sph(.15, mat(0xc0392b), 0, .58, 0, null, 0); cyl(.06, .35, mat(0xc0392b), 0, .35, 0, null, 6).rotation.z = Math.PI / 2; }],
  ];
  const tot = types.reduce((a, t) => a + t[0], 0);
  let mis = 0;
  for (let essai = 0; essai < n * 12 && mis < n; essai++) {
    const a = rnd() * 6.283, rr = r0 + Math.sqrt(rnd()) * (r1 - r0), px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
    let k = rnd() * tot, ti = 0; while (ti < types.length - 1 && k > types[ti][0]) k -= types[ti++][0];
    const [, rad, fn] = types[ti]; if (!ok(px, pz, rad)) continue;
    prend(fn, px, pz, rad, Math.atan2(x - px, z - pz) + (rnd() - .5) * .3); mis++; }
  // passants, qui bougent (respiration, poids, tête, bras qui parlent, clignements)
  const SK = ['#5a3520', '#8d5a3b', '#6b4226', '#c68a5a', '#3f2516'], CO = ['frise', 'nattes', 'court', 'chignon', 'queue'];
  for (let i = 0, essai = 0; i < passants && essai < 400; essai++) {
    const a = rnd() * 6.283, rr = r0 + .8 + rnd() * (r1 - r0 - 1.2), px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; if (!ok(px, pz, .6)) continue;
    const p = perso({ skin: SK[i % SK.length], shirt: C[Math.floor(rnd() * C.length)], pants: [0x2a2a40, 0x3d2a1a, 0x222222][i % 3], coiffure: CO[i % CO.length], hair: 0x111111,
      ronde: true, articule: true, bonnet: saison === 'hiver' && i % 2 ? C[(i + 3) % C.length] : undefined });
    PERSOS.splice(PERSOS.indexOf(p), 1); p.g.position.set(px, 0, pz); p.g.rotation.y = Math.atan2(x - px, z - pz) + (i % 2 ? 1.2 : -1.2); const ph = rnd() * 6;
    FILL.push({ g: p.g, p: new THREE.Vector3(px, 1, pz), r: 1 }); pris.push({ x: px, z: pz, r: .6 });
    ANIMS.push(t => { if (!p.g.visible) return; const u = t + ph; p.bu.rotation.set(Math.sin(u * 1.3) * .04, Math.sin(u * .5) * .15, Math.sin(u * .9) * .03); p.head.rotation.y = Math.sin(u * .7) * .35;
      p.ra.rotation.x = -.35 - Math.max(0, Math.sin(u * 2.1)) * .5; p.ra.e.rotation.x = -.6; p.la.rotation.x = Math.sin(u * .8) * .08; p.face(true, (u % 3.6) < .12); });
    i++; }
  setSeed(seed0);
}
const _ndc = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();
export function masquerFill() {
  if (!FILL.length) return; cam.updateMatrixWorld(); const cp = cam.position;
  const vis = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  const cibles = [...PERSOS.map(p => p.g), ...IMPORTANTS].filter(vis).map(g => g.getWorldPosition(new THREE.Vector3()).setY(1.2)); cibles.push(_visee.clone());
  for (const f of FILL) { _v1.copy(f.p).sub(cp); let cache = _v1.length() < 3.2 + f.r;
    for (const q of cibles) { if (cache) break;
      if (Math.hypot(f.p.x - q.x, f.p.z - q.z) < .9 + f.r) { cache = true; break; }
      _v2.copy(q).sub(cp); const L = _v2.length(), k = _v1.dot(_v2) / L; if (k > 0 && k < L + .5) { _dir.copy(_v2).multiplyScalar(k / L); if (_dir.sub(_v1).length() < f.r + .7) cache = true; } }
    // avant-plan : rien au milieu de l'image devant le sujet (seulement sur les bords, pour la profondeur)
    if (!cache) { const dT = cp.distanceTo(_visee); if (_v1.length() < dT * .9) { if (!f.box) { f.g.updateMatrixWorld(true); f.box = new THREE.Box3().setFromObject(f.g); }   // les 8 coins de la boîte de l'objet
        const bx = f.box; for (let c = 0; c < 8 && !cache; c++) { _ndc.set(c & 1 ? bx.max.x : bx.min.x, c & 2 ? bx.max.y : bx.min.y, c & 4 ? bx.max.z : bx.min.z).project(cam);
          if (_ndc.z < 1 && Math.abs(_ndc.x) < .72 && Math.abs(_ndc.y) < 1.1) cache = true; } } }
    f.g.visible = !cache; }
  if (window.DBGFILL) window.DBG = FILL.filter(f => f.g.visible).map(f => [+f.p.x.toFixed(1), +f.p.z.toFixed(1), +f.p.distanceTo(cp).toFixed(1), f.r]).sort((a, b) => a[2] - b[2]).slice(0, 6).concat([[cp.x, cp.y, cp.z].map(v => +v.toFixed(1))]);
}

// dalles : texture de pavés pour une place (jamais un aplat vide). base = couleur, n = dalles par côté
export function dalles(base = 0xb9b2a6, n = 8, rep = 4) {
  const R = base >> 16 & 255, G = base >> 8 & 255, B = base & 255;
  const t = texCanvas(256, 256, g => { const s = 256 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = .88 + rnd() * .2, o = (j % 2) * s / 2;
    g.fillStyle = `rgb(${Math.min(255, R * k) | 0},${Math.min(255, G * k) | 0},${Math.min(255, B * k) | 0})`; g.fillRect(i * s + o, j * s, s - 3, s - 3); g.fillRect(i * s + o - 256, j * s, s - 3, s - 3); }
    g.fillStyle = 'rgba(0,0,0,.0)'; }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t;
}
