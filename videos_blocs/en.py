# usage : python en.py long_02_chassee      (après : VOIX_LANG=en python voix_chapitres.py long_02_chassee_en)
# Version anglaise d'un épisode long. Le texte anglais est dans <ep>_en/chapitres/chap_NN.txt (même nombre de répliques
# que le français, même ordre). Pour chaque chapitre, fabrique <ep>_en/chapitres/chap_NN/ :
#   scene.html  = la scène française (src/commun.js + src/chNN.js) avec les textes à l'écran traduits (<ep>_en/textes.json)
#   mots_fr.json = les mots français + n° de réplique (l) : les scènes gardent leurs mots-repères français,
#                  moteur/blocs.js cues() les place au même endroit de la même réplique anglaise.
import os, re, sys, json, glob
D = os.path.dirname(os.path.abspath(__file__))
ep = sys.argv[1].rstrip('/\\'); FR = os.path.join(D, ep); EN = FR + '_en'
tx = json.load(open(os.path.join(EN, 'textes.json'), encoding='utf-8'))
COURT = not os.path.isdir(os.path.join(FR, 'src'))   # short : un seul scene.html, pas de chapitres
commun = open(os.path.join(FR, 'scene.html' if COURT else 'src/commun.js'), encoding='utf-8').read()

def traduit(code):
    # ex() (chap 12 de Chassée) cherche un mot exact dans la voix : le chercher dans le texte FR puis passer par c()
    code = code.replace("for (const m of mots) if (m.t.toLowerCase().replace(/[.,!?…]/g, '') === w && ++k === n) return m.a;",
        "let j = 0; for (const m of (motsFr || mots)) { const t = m.t.toLowerCase(); if (t.normalize('NFC').startsWith(w)) j++; if (t.replace(/[.,!?…]/g, '') === w && ++k === n) return c(w, j); }")
    for fr, en in tx.items():
        for q in "'\"":
            code = code.replace(q + fr + q, json.dumps(en, ensure_ascii=False))
    return code

# enseignes des immeubles (moteur/blocs.js ENSEIGNES) en anglais, avant que la scène construise la ville
EN_SIGNES = ("import { ENSEIGNES as __ENS } from '" + re.search(r"\} from '([^']+)'", commun).group(1) + "';\n"
  "__ENS.splice(0, __ENS.length, 'AWA SHOP', 'PHARMACY', 'HAIR SALON', 'PHONES', 'BAKERY', 'RESTAURANT', 'TAILOR', 'GROCERY', 'CAFE', 'GARAGE', 'BANK', 'HOTEL');\n")

def lignes(f):
    return [re.sub(r'^\[\w+\]\s*', '', l.strip()) for l in open(f, encoding='utf-8') if l.strip()]

for src in ([] if COURT else sorted(glob.glob(os.path.join(EN, 'chapitres', 'chap_*.txt')))):
    n = re.search(r'chap_(\d+)\.txt$', src).group(1); out = src[:-4]; os.makedirs(out, exist_ok=True)
    frl, enl = lignes(os.path.join(FR, 'chapitres', 'chap_' + n + '.txt')), lignes(src)
    assert len(frl) == len(enl), f'chap {n} : {len(frl)} répliques FR, {len(enl)} EN'
    mots = json.load(open(os.path.join(FR, 'chapitres', 'chap_' + n, 'mots.json'), encoding='utf-8'))
    k = 0
    for i, l in enumerate(frl):
        for _ in [w for w in l.split() if re.search(r'\w', w)]: mots[k]['l'] = i; k += 1
    assert k == len(mots), f'chap {n} : {k} mots comptés, {len(mots)} dans mots.json'
    json.dump(mots, open(os.path.join(out, 'mots_fr.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    code = EN_SIGNES + traduit(commun + '\n// ---------- chapitre ' + n + ' ----------\n' + open(os.path.join(FR, 'src', 'ch' + n + '.js'), encoding='utf-8').read())
    open(os.path.join(out, 'scene.html'), 'w', encoding='utf-8').write(
        '<!doctype html>\n<html><head><meta charset="utf-8">\n'
        '<script type="importmap">{"imports":{"three":"/moteur/node_modules/three/build/three.module.js"}}</script>\n'
        '</head><body>\n<script type="module">\n// FICHIER FABRIQUÉ par en.py\n' + code + '</script></body></html>\n')
    print('chap', n, 'ok')

def mots_fr(frtxt, frmots, out):
    frl = lignes(frtxt); mots = json.load(open(frmots, encoding='utf-8'))
    # chaque mot de mots.json est cherché dans le texte, dans l'ordre (la voix coupe parfois un mot en deux ou en saute un)
    tok = [(i, w.lower()) for i, l in enumerate(frl) for w in re.findall(r"[\w'’-]+", l)]; j = 0
    for m in mots:
        t = m['t'].lower(); k = next((x for x in range(j, min(j + 4, len(tok))) if t in tok[x][1] or tok[x][1] in t), j)
        m['l'] = tok[min(k, len(tok) - 1)][0]; j = k + 1 if k < len(tok) and (t in tok[k][1] or tok[k][1] in t) else j
    json.dump(mots, open(os.path.join(out, 'mots_fr.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    return len(frl)

if COURT:   # python en.py quartier_07 -> quartier_07_en/scene.html + mots_fr.json (+ musique.wav copiée)
    import shutil
    n = mots_fr(os.path.join(FR, 'histoire.txt'), os.path.join(FR, 'mots.json'), EN)
    assert n == len(lignes(os.path.join(EN, 'histoire.txt'))), 'pas le même nombre de répliques'
    code = traduit(commun).replace("const c = cues(mots);", "const motsFr = await fetch('mots_fr.json').then(r => r.ok ? r.json() : null, () => null);\nconst c = motsFr ? cues(motsFr, mots) : cues(mots);")
    assert 'motsFr' in code
    code = code.replace('<script type="module">', '<script type="module">\n' + EN_SIGNES, 1)
    open(os.path.join(EN, 'scene.html'), 'w', encoding='utf-8').write(code)
    for f in ('musique.wav', 'cris.json'):
        if os.path.exists(os.path.join(FR, f)): shutil.copyfile(os.path.join(FR, f), os.path.join(EN, f))
    print(EN, 'ok')
