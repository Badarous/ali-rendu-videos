// Persos « singuliers » (Ali 21/12 : « tes personnages se ressemblent tous ; dans l'autre vidéo ils sont stylés, tous différents »).
// styler(p, opts) habille un perso déjà créé par perso()/ali() : coiffure anime, tenue détaillée, yeux anime, accessoires.
// cheveux : 'pointes' (blond piquant), 'meches' (tignasse en mèches), 'longs' (longs + frange), 'carre', 'herisse', 'iroquois'
// tenue : 'uniforme' (veste, col, boutons, épaulettes, ceinture), 'cape', 'robe', 'gilet' ; yeux : couleur d'iris (anime)
import { THREE, texCanvas, teinteCheveux } from '/moteur/blocs.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .75, ...o });
const add = (par, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; par.add(o); return o; };
const pic = (par, m, x, y, z, l, r, rx, rz) => add(par, new THREE.ConeGeometry(r, l, 5), m, x, y, z, rx, 0, rz);
const bx = (par, m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => add(par, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);

function cheveux(head, sorte, c) {
  // mèches dessinées + plancher de clarté (01/01 : les cheveux noirs en aplat faisaient un « rectangle noir »)
  const hex = '#' + new THREE.Color(teinteCheveux(c)).getHexString(); let sd = 7; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tex = texCanvas(64, 64, g2 => { g2.fillStyle = hex; g2.fillRect(0, 0, 64, 64); for (let i = 0; i < 46; i++) { g2.fillStyle = i % 3 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.05)'; g2.fillRect(rr() * 64, 0, 1 + rr() * 2, 64); } }, false);
  const H = M(0xffffff, { map: tex }), g = new THREE.Group(); head.add(g);
  // casque de base qui couvre le crâne (cache la coiffure d'origine)
  bx(g, H, 1, .26, 1, 0, .5, -.02);
  if (sorte === 'pointes') {   // style Damien : mèches piquantes balayées vers l'arrière et sur le côté
    for (let i = 0; i < 7; i++) pic(g, H, -.42 + i * .14, .62 + Math.sin(i) * .04, -.1 - (i % 2) * .12, .7, .16, -1.1 - (i % 3) * .12, (i - 3) * .12);
    for (let i = 0; i < 4; i++) pic(g, H, -.38 + i * .22, .38, .48, .42, .11, .5, (i - 1.5) * .25);   // frange en pointes sur le front
    for (const s of [-1, 1]) pic(g, H, s * .52, .2, .05, .55, .12, 0, s * 2.6);
  } else if (sorte === 'meches') {   // style Finn : tignasse en mèches dans tous les sens
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; bx(g, H, .32, .14, .5, Math.cos(a) * .36, .6 + Math.sin(i * 2.3) * .05, Math.sin(a) * .36 - .05, Math.sin(a) * .5, a, Math.cos(a) * .4); }
    for (let i = 0; i < 5; i++) bx(g, H, .2, .34, .12, -.36 + i * .18, .38, .47, .3, 0, (i - 2) * .18);
  } else if (sorte === 'longs') {   // longs cheveux + frange droite
    bx(g, H, 1.04, 1.5, .3, 0, -.2, -.38); for (const s of [-1, 1]) bx(g, H, .14, 1.3, .7, s * .52, -.15, -.08);
    bx(g, H, .96, .22, .1, 0, .38, .47);
  } else if (sorte === 'carre') { bx(g, H, 1.08, .85, .5, 0, .1, -.3); for (const s of [-1, 1]) bx(g, H, .14, .85, .6, s * .53, .1, .2); bx(g, H, .96, .24, .1, 0, .38, .48); }
  else if (sorte === 'herisse') { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; pic(g, H, Math.cos(a) * .3, .72, Math.sin(a) * .3, .5, .12, Math.sin(a) * .6, -Math.cos(a) * .6); } }
  else if (sorte === 'iroquois') { for (let i = 0; i < 6; i++) pic(g, H, 0, .78, .35 - i * .16, .55 - Math.abs(i - 2.5) * .05, .13, -.3, 0); }
  return g;
}

// yeux anime : grands yeux avec iris coloré, reflet, cils ; posés devant la face, ils clignent avec le perso
function yeuxAnime(p, iris, skin) {
  const mk = shut => texCanvas(256, 256, g => {
    g.clearRect(0, 0, 256, 256);
    for (const x of [64, 192]) {
      g.fillStyle = '#1a1110'; g.fillRect(x - 46, 62, 92, 12);   // sourcil
      if (shut) { g.fillRect(x - 40, 130, 80, 10); continue; }
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, 130, 38, 46, 0, 0, 7); g.fill();
      g.fillStyle = iris; g.beginPath(); g.ellipse(x, 136, 28, 38, 0, 0, 7); g.fill();
      g.fillStyle = '#0a0606'; g.beginPath(); g.ellipse(x, 140, 13, 20, 0, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + 10, 118, 9, 0, 7); g.fill(); g.beginPath(); g.arc(x - 9, 152, 4, 0, 7); g.fill();
      g.fillStyle = '#120a08'; g.fillRect(x - 42, 82, 84, 9);   // cils du haut
    }
  }, false);
  const tO = mk(false), tF = mk(true), m = new THREE.MeshStandardMaterial({ map: tO, transparent: true, roughness: .8 });
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(.78, .78), m); plan.position.set(0, .12, .456); p.head.add(plan);
  const face0 = p.face; p.face = (open, shut) => { face0(open, shut); m.map = shut ? tF : tO; };
  return plan;
}

export function styler(p, { cheveux: ch, couleur = 0x111111, tenue, veste = 0x222222, dore = 0xd4a73a, cape, iris, cornes, echarpe, bandeau } = {}) {
  const tronc = p.bu || p.g, y0 = p.bu ? -1.1 : 0;   // le buste articulé est décalé de 1,1
  if (ch) { p.head.children.filter(o => o.isMesh || o.isGroup).forEach(o => { if (o !== p.head) o.visible = false; }); p.cheveux = cheveux(p.head, ch, couleur); }
  const D = M(dore, { metalness: .6, roughness: .35 }), V = M(veste);
  if (tenue === 'uniforme' || tenue === 'gilet') {
    bx(tronc, V, 1.06, 1.12, .56, 0, 1.65 + y0, 0);                                    // veste
    bx(tronc, V, .5, .16, .58, -.27, 2.2 + y0, .02, 0, 0, .35); bx(tronc, V, .5, .16, .58, .27, 2.2 + y0, .02, 0, 0, -.35);   // col
    for (let i = 0; i < 4; i++) add(tronc, new THREE.SphereGeometry(.045, 8, 6), D, .16, 1.95 - i * .2 + y0, .29);   // boutons
    bx(tronc, M(0x1a1110), 1.08, .12, .58, 0, 1.16 + y0, 0); bx(tronc, D, .18, .14, .06, 0, 1.16 + y0, .3);       // ceinture + boucle
    if (tenue === 'uniforme') for (const s of [-1, 1]) { bx(tronc, D, .46, .08, .52, s * .62, 2.24 + y0, 0); for (let i = 0; i < 4; i++) bx(tronc, D, .04, .16, .04, s * (.44 + i * .1), 2.14 + y0, .24); }   // épaulettes à franges
  }
  if (tenue === 'robe') { const r = add(p.g, new THREE.CylinderGeometry(.52, .9, 1.3, 16), V, 0, .75, 0); r.material = V; }
  if (cape != null) { const c = add(tronc, new THREE.PlaneGeometry(1.3, 2.1, 1, 6), M(cape, { side: THREE.DoubleSide }), 0, 1.15 + y0, -.3, .08); p.cape = c; }
  if (echarpe != null) { const E = M(echarpe); bx(tronc, E, 1.02, .2, .6, 0, 2.24 + y0, 0); bx(tronc, E, .2, .7, .08, .25, 1.9 + y0, .3, 0, 0, .1); }
  if (bandeau != null) bx(p.head, M(bandeau, { roughness: .95 }), .98, .14, .98, 0, .3, 0);
  if (cornes) for (const s of [-1, 1]) pic(p.head, M(0x111111), s * .38, .85, 0, .6, .12, 0, -s * .4);
  if (iris) p.yeux = yeuxAnime(p, iris);
  // cape qui ondule : à appeler dans shot(t)
  p.vent = t => { if (!p.cape) return; const a = p.cape.geometry.attributes.position; for (let j = 0; j < a.count; j++) { const y = a.getY(j); a.setZ(j, Math.sin(t * 4 + y * 2) * .08 * (1.05 - y)); } a.needsUpdate = true; };
  return p;
}
