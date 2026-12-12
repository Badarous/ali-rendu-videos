# usage : python cris.py <dossier_chapitre>   (après voix.py)
# Ajoute de vrais cris de foule par-dessus la voix : chaque cri = plusieurs voix edge-tts différentes,
# plus fortes et plus aiguës, légèrement décalées et réparties gauche/droite, posées sur un mot de mots.json.
# Les cris sont lus dans <dossier>/cris.json, sinon dans ../../cris.json (clé = nom du dossier, ex. "chap_03") :
#   [{"mot": "attention", "n": 1, "texte": "Attention !", "foule": "adultes", "nb": 6, "gain": 1.0, "decal": 0.0}]
# voix.mp3 d'origine gardée dans voix_seule.mp3 (relancer repart toujours d'elle).
import asyncio, json, os, sys, random, shutil, subprocess, edge_tts, imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
FOULES = {
    'adultes': [('fr-FR-HenriNeural', -5), ('fr-FR-RemyMultilingualNeural', 5), ('fr-FR-DeniseNeural', 10), ('fr-CA-AntoineNeural', 0),
                ('fr-CA-SylvieNeural', 15), ('fr-BE-GerardNeural', -10), ('fr-CH-FabriceNeural', 0), ('fr-FR-EloiseNeural', 20)],
    'enfants': [('fr-FR-VivienneMultilingualNeural', 45), ('fr-FR-EloiseNeural', 40), ('fr-FR-RemyMultilingualNeural', 60), ('fr-CA-SylvieNeural', 50),
                ('fr-BE-CharlineNeural', 45), ('fr-CH-ArianeNeural', 50), ('fr-FR-DeniseNeural', 55), ('fr-CA-JeanNeural', 70)],
}
# VOIX_LANG=en : foules anglaises ; « mot » reste le mot français, placé au même endroit de la réplique anglaise (mots_fr.json)
if os.environ.get('VOIX_LANG') == 'en':
    FOULES = {'adultes': [('en-US-GuyNeural', -5), ('en-US-ChristopherNeural', 5), ('en-US-AvaNeural', 10), ('en-GB-RyanNeural', 0),
                          ('en-NG-EzinneNeural', 15), ('en-NG-AbeoNeural', -10), ('en-GB-ThomasNeural', 0), ('en-US-EmmaNeural', 20)],
              'enfants': [('en-US-AnaNeural', 30), ('en-US-EmmaNeural', 40), ('en-US-BrianNeural', 60), ('en-GB-MaisieNeural', 30),
                          ('en-US-AvaNeural', 45), ('en-NG-EzinneNeural', 50), ('en-US-JennyNeural', 55), ('en-US-ChristopherNeural', 70)]}
d = sys.argv[1].rstrip('/\\'); nom = os.path.basename(d)
src = os.path.join(d, 'cris.json') if os.path.exists(os.path.join(d, 'cris.json')) else os.path.join(d, '..', '..', 'cris.json')
cris = json.load(open(src, encoding='utf-8')) if os.path.exists(src) else {}
cris = cris.get(nom, []) if isinstance(cris, dict) else cris
if not cris: print(nom, ': pas de cri'); sys.exit(0)
seule = os.path.join(d, 'voix_seule.mp3')
if not os.path.exists(seule): shutil.copyfile(os.path.join(d, 'voix.mp3'), seule)
mots = json.load(open(os.path.join(d, 'mots.json'), encoding='utf-8'))
fr_f = os.path.join(d, 'mots_fr.json')
if os.path.exists(fr_f):
    fr = json.load(open(fr_f, encoding='utf-8'))
    def temps(mot, n):
        k = 0
        for m in fr:
            if m['t'].lower().startswith(mot.lower()):
                k += 1
                if k == n:
                    span = lambda a: (min(x['a'] for x in a if x['l'] == m['l']), max(x['b'] for x in a if x['l'] == m['l']))
                    (a, b), (A, B) = span(fr), span(mots)
                    return A + (m['a'] - a) / ((b - a) or 1) * (B - A)
        raise SystemExit(f'{nom} : mot introuvable {mot} #{n}')
else:
  def temps(mot, n):
    k = 0
    for m in mots:
        if m['t'].lower().startswith(mot.lower()):
            k += 1
            if k == n: return m['a']
    raise SystemExit(f'{nom} : mot introuvable {mot} #{n}')
os.makedirs(os.path.join(d, '_cris'), exist_ok=True)
async def main():
    random.seed(nom); pistes = []   # (fichier, temps, gain, pan)
    for i, c in enumerate(cris):
        t0 = temps(c['mot'], c.get('n', 1)) + c.get('decal', 0.0)
        voix = FOULES[c.get('foule', 'adultes')][:c.get('nb', 6)]
        for j, (v, hz) in enumerate(voix):
            f = os.path.join(d, '_cris', f'{i:02d}_{j}.mp3')
            if not os.path.exists(f):
                await edge_tts.Communicate(c['texte'], v, rate=f"+{random.randint(15, 35)}%", volume='+60%', pitch=f"{hz + random.randint(-8, 8):+d}Hz").save(f)
            pistes.append((f, t0 + random.uniform(0, .18), c.get('gain', 1.0) * random.uniform(.55, .8), random.uniform(-.8, .8)))
    args, flt = ['-i', seule], ['[0:a]aresample=48000[v]']
    for k, (f, t, g, p) in enumerate(pistes):
        args += ['-i', f]
        gl, gr = g * (1 - max(p, 0)), g * (1 + min(p, 0))
        flt.append(f"[{k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,pan=stereo|c0={gl:.2f}*c0|c1={gr:.2f}*c1,adelay={int(t * 1000)}:all=1[c{k}]")
    n = len(pistes)
    flt.append(''.join(f'[c{k}]' for k in range(n)) + f'amix=inputs={n}:normalize=0,aecho=0.8:0.5:40|70:0.25|0.15,highpass=f=120,volume=4.5[cr]')
    flt.append('[v]aformat=channel_layouts=stereo,volume=1.41[vs];[vs][cr]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[o]')
    subprocess.run([FF, '-y', '-loglevel', 'error', *args, '-filter_complex', ';'.join(flt), '-map', '[o]', '-b:a', '192k', os.path.join(d, 'voix.mp3')], check=True)
    print(nom, ':', len(cris), 'cris,', n, 'voix')
asyncio.run(main())
