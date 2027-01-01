# usage : python voix.py <dossier>  -> voix.mp3 + mots.json (mots : t, a, b en secondes, who = qui parle)
# histoire.txt : une ligne par réplique ; « [statue] texte » = un personnage, sinon le narrateur.
# --ali : voix plus humaine (Chatterbox, licence MIT). Le narrateur (et [ali]) = la voix d'Ali copiée,
#   les persos = leur voix edge-tts servant de modèle de timbre. À lancer avec le python de
#   soul-campaign/tools/voix/venv_cb (CPU, ~1 min par réplique). Minutage des mots par Whisper.
import asyncio, json, sys, re, subprocess, os, edge_tts, imageio_ffmpeg

VOIX = {  # nom -> (voix, débit, hauteur)
    'narrateur': ('fr-FR-HenriNeural', '+8%', '+0Hz'),
    'statue': ('fr-FR-HenriNeural', '-15%', '-30Hz'),
    'tidiane': ('fr-FR-EloiseNeural', '+5%', '-10Hz'),
    'frere': ('fr-FR-RemyMultilingualNeural', '+5%', '+0Hz'),
    'femme': ('fr-FR-DeniseNeural', '+5%', '+0Hz'),
    'narratrice': ('fr-FR-DeniseNeural', '-6%', '-4Hz'),   # drames « histoire vraie » : posée
    'bellemere': ('fr-FR-VivienneMultilingualNeural', '-4%', '-18Hz'),
    'aicha': ('fr-FR-EloiseNeural', '-2%', '+0Hz'),
    'pere': ('fr-FR-HenriNeural', '-6%', '-10Hz'),
    'ousmane': ('fr-FR-RemyMultilingualNeural', '-4%', '-12Hz'),
    'diallo': ('fr-FR-HenriNeural', '-2%', '+6Hz'),
    'garcon': ('fr-FR-RemyMultilingualNeural', '+12%', '+20Hz'),
    'grandmere': ('fr-FR-DeniseNeural', '-12%', '-25Hz'),
    'cousin': ('fr-FR-RemyMultilingualNeural', '+10%', '+0Hz'),
    'ia': ('fr-FR-VivienneMultilingualNeural', '+12%', '+15Hz'),
    'oncle': ('fr-FR-HenriNeural', '-8%', '-15Hz'),
    'awa': ('fr-FR-EloiseNeural', '+8%', '+5Hz'),
    'chauffeur': ('fr-FR-HenriNeural', '-5%', '-20Hz'),
    'enfant': ('fr-FR-VivienneMultilingualNeural', '+8%', '+20Hz'),
    'ombre': ('fr-FR-HenriNeural', '-20%', '-35Hz'),
    'moussa': ('fr-FR-RemyMultilingualNeural', '+45%', '+12Hz'),
    'fatou': ('fr-FR-EloiseNeural', '+20%', '+0Hz'),
    'heros': ('fr-FR-RemyMultilingualNeural', '+10%', '+0Hz'),   # Ali 13/12 : voix plus posée, plus humaine (avant +28 %, +14 Hz)
    'nouveau': ('fr-FR-HenriNeural', '+12%', '-12Hz'),
    'voleur': ('fr-FR-HenriNeural', '+5%', '-25Hz'),
    'mere': ('fr-FR-DeniseNeural', '+15%', '+0Hz'),
    'policier': ('fr-FR-HenriNeural', '+0%', '-8Hz'),
    'rappeur': ('fr-FR-RemyMultilingualNeural', '-5%', '-22Hz'),
    'commentateur': ('fr-FR-HenriNeural', '+22%', '+8Hz'),
    'meteo': ('fr-FR-DeniseNeural', '+12%', '+4Hz'),
}
# VOIX_LANG=en : versions anglaises (chaîne anglaise d'Ali). Persos africains : voix anglaises du Nigeria.
VOIX_EN = {
    'meteo': ('en-US-JennyNeural', '+10%', '+4Hz'),
    'commentateur': ('en-US-ChristopherNeural', '+18%', '+6Hz'),
    'statue': ('en-US-GuyNeural', '-12%', '-28Hz'), 'awa': ('en-US-AnaNeural', '+5%', '+0Hz'), 'enfant': ('en-US-AnaNeural', '+5%', '+6Hz'), 'oncle': ('en-US-ChristopherNeural', '-10%', '-16Hz'),
    'narrateur': ('en-US-GuyNeural', '+8%', '+0Hz'), 'narratrice': ('en-US-AvaNeural', '-4%', '-2Hz'),
    'bellemere': ('en-NG-EzinneNeural', '-4%', '-12Hz'), 'aicha': ('en-US-EmmaNeural', '+0%', '+4Hz'),
    'pere': ('en-NG-AbeoNeural', '-6%', '-6Hz'), 'ousmane': ('en-US-ChristopherNeural', '-4%', '-6Hz'),
    'diallo': ('en-US-GuyNeural', '-2%', '+0Hz'), 'garcon': ('en-US-AnaNeural', '+10%', '+0Hz'),
    'grandmere': ('en-NG-EzinneNeural', '-10%', '-20Hz'), 'heros': ('en-US-BrianNeural', '+12%', '+6Hz'), 'ombre': ('en-US-GuyNeural', '-20%', '-35Hz'),
    'moussa': ('en-US-AnaNeural', '+25%', '+8Hz'), 'fatou': ('en-US-EmmaNeural', '+15%', '+0Hz'), 'mere': ('en-US-JennyNeural', '+12%', '+0Hz'),
    'nouveau': ('en-US-GuyNeural', '+10%', '-10Hz'), 'policier': ('en-US-ChristopherNeural', '+0%', '-6Hz'),
    'rappeur': ('en-US-GuyNeural', '-5%', '-18Hz'), 'voleur': ('en-US-GuyNeural', '+5%', '-20Hz'),
}
EN = os.environ.get('VOIX_LANG') == 'en'
if EN: VOIX.update(VOIX_EN)
FF = imageio_ffmpeg.get_ffmpeg_exe()
ALI = '--ali' in sys.argv
POCKET = '--pocket' in sys.argv  # Ali 30/12 : Pocket TTS (Kyutai, local, gratuit) = voix par défaut des vidéos
# VOIX_HEROS="fr-FR-HenriNeural,+0%,-4Hz" : autre voix pour [heros] (épisodes longs, Ali 10/12 « utilise autre voix »)
if os.environ.get('VOIX_HEROS'): VOIX['heros'] = tuple(os.environ['VOIX_HEROS'].split(','))
d = [a for a in sys.argv[1:] if not a.startswith('--')][0]
REF_ALI = os.path.expanduser('~/Desktop/soul-campaign/renders/voix_essai/chatterbox/ref_ali.wav')
lignes = [l.strip() for l in open(f"{d}/histoire.txt", encoding="utf-8") if l.strip()]
GAP = float(os.environ.get('GAP', .12))  # Ali 09/12 : rythme TikTok (~4 mots/s), chaque phrase coupée net  # silence entre deux répliques (GAP=.2 pour le style « parlé » rapide)

def duree(f):
    out = subprocess.run([FF, '-i', f], capture_output=True, text=True).stderr
    h, m, s = re.search(r'Duration: (\d+):(\d+):([\d.]+)', out).groups(); return int(h) * 3600 + int(m) * 60 + float(s)

# Ce qu'on fait DIRE à la voix (l'écran garde le texte en MAJUSCULES) : la voix épelait les mots en capitales
# (Ali 10/12 : « ABONNE-TOI » dit bizarrement, « COT » épelé). Mots en capitales -> minuscules, + orthographe phonétique.
PHON = {'codet': 'codette', 'hein': 'hein', 'allô': 'allo', 'cousine': 'couzine', 'sept': 'sète'}  # 31/12 Pocket : « cuisine », « cette »
if not EN: PHON.update({'blue': 'blou', 'monday': 'mondé', 'Blue': 'Blou', 'Monday': 'Mondé'})  # 01/01 (n°53) : « Blue Monday » dit à l'anglaise dans une phrase française
def parle(txt):
    def m(w):
        w = w.group(0); l = w.lower() if len(w) > 1 and w.isupper() else w
        return PHON.get(l, l)
    return re.sub(r"[\w'’-]+", m, txt)
assert parle("ABONNE-TOI ! COT COT CODET") == "abonne-toi ! cot cot codette" and parle("Dans mon quartier") == "Dans mon quartier"

_m = {}
async def humain(who, txt, f):
    import torchaudio
    if 'tts' not in _m:
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        from faster_whisper import WhisperModel
        _m['tts'] = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
        _m['asr'] = WhisperModel('small', device='cpu', compute_type='int8')
    ref = REF_ALI if who in ('narrateur', 'ali') else f"{d}/_voix/ref_{who}.wav"
    if not os.path.exists(ref):  # timbre du perso = sa voix edge-tts sur une phrase neutre
        v, rate, pitch = VOIX[who]
        await edge_tts.Communicate("Je vais te raconter une histoire que personne ne connaît. Écoute bien, parce que ce que tu vas entendre est vrai.", v, rate=rate, pitch=pitch).save(ref + ".mp3")
        subprocess.run([FF, '-y', '-loglevel', 'error', '-i', ref + ".mp3", '-ac', '1', '-ar', '24000', ref], check=True)
    emo = .75 if '!' in txt else .55
    w = _m['tts'].generate(parle(txt), language_id="fr", audio_prompt_path=ref, exaggeration=emo, cfg_weight=.4)
    torchaudio.save(f, w, _m['tts'].sr)

# Catalogue Pocket (31/12, comparées au Whisper) : paul = homme ~110 Hz net ; charles = grave ; estelle = femme (validée par Ali 30/12)
POCKET_VOIX = {'heros': 'paul', 'narrateur': 'charles', 'oncle': 'charles', 'pere': 'charles', 'policier': 'charles',
               'narratrice': 'estelle', 'awa': 'estelle', 'mere': 'estelle', 'femme': 'estelle', 'grandmere': 'estelle', 'meteo': 'estelle'}
if os.environ.get('VOIX_LANG') == 'en': POCKET_VOIX.update({'heros': 'michael', 'narrateur': 'george', 'narratrice': 'jane', 'awa': 'jane', 'oncle': 'george'})
async def pocket(who, txt, f):
    """Pocket TTS : timbre du perso = sa voix edge-tts clonée (même perso reconnaissable d'une vidéo à l'autre)."""
    import scipy.io.wavfile as wf
    if 'pk' not in _m:
        from pocket_tts import TTSModel
        from faster_whisper import WhisperModel
        _m['pk'] = TTSModel.load_model(language='english' if EN else 'french'); _m['st'] = {}
        _m['asr'] = WhisperModel('small', device='cpu', compute_type='int8')
    if who not in _m['st'] and who in POCKET_VOIX:  # le clonage demande la connexion Hugging Face d'Ali : voix du catalogue
        _m['st'][who] = _m['pk'].get_state_for_audio_prompt(POCKET_VOIX[who])
    if who not in _m['st']:
        ref = f"{d}/_voix/ref_{who}.wav"
        if not os.path.exists(ref):
            v, rate, pitch = VOIX[who]
            phr = "I'm going to tell you a story nobody knows. Listen closely, because what you are about to hear is true." if EN else "Je vais te raconter une histoire que personne ne connaît. Écoute bien, parce que ce que tu vas entendre est vrai."
            await edge_tts.Communicate(phr, v, rate=rate, pitch=pitch).save(ref + ".mp3")
            subprocess.run([FF, '-y', '-loglevel', 'error', '-i', ref + ".mp3", '-ac', '1', '-ar', '24000', ref], check=True)
        _m['st'][who] = _m['pk'].get_state_for_audio_prompt(ref)
    a = _m['pk'].generate_audio(_m['st'][who], parle(txt))
    wf.write(f, _m['pk'].sample_rate, a.squeeze().numpy())

def minutage(f, txt, who, t0):
    """Temps des mots du TEXTE (pas ceux entendus par Whisper, qui peut mal écrire un nom)."""
    import numpy as np
    raw = subprocess.run([FF, '-v', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout
    seg, _ = _m['asr'].transcribe(np.frombuffer(raw, np.float32), language='en' if EN else 'fr', word_timestamps=True)
    ws = [w for s in seg for w in s.words]
    mots = re.findall(r"[\w'’-]+", txt)  # sans la ponctuation, comme edge-tts
    if len(ws) == len(mots):
        return [{"t": m, "a": t0 + w.start, "b": t0 + w.end, "who": who} for m, w in zip(mots, ws)]
    # nombres différents : on répartit les mots du texte sur la durée parlée, au prorata des lettres
    a, b = (ws[0].start, ws[-1].end) if ws else (0, duree(f))
    tot, acc, out = sum(map(len, mots)), 0, []
    for m in mots:
        x0 = a + (b - a) * acc / tot; acc += len(m)
        out.append({"t": m, "a": t0 + x0, "b": t0 + a + (b - a) * acc / tot, "who": who})
    return out

async def main():
    mots, parts, t0 = [], [], 0.0
    os.makedirs(f"{d}/_voix", exist_ok=True)
    for i, l in enumerate(lignes):
        m = re.match(r'\[(\w+)\]\s*(.*)', l); who, txt = (m.group(1), m.group(2)) if m else ('narrateur', l)
        if ALI or POCKET:
            f = f"{d}/_voix/{i:02d}.wav"
            await (pocket if POCKET else humain)(who, txt, f)
            mm = [dict(m, l=i) for m in minutage(f, txt, who, t0)]; mots += mm
            if POCKET:  # coupe le blanc de fin, la réplique suivante arrive juste après le dernier mot
                fin = mm[-1]['b'] - t0 + .1; parts.append((f, t0, 0, min(fin, duree(f)))); t0 += fin + GAP; continue
            parts.append((f, t0)); t0 += duree(f) + GAP; continue
        v, rate, pitch = VOIX[who]
        # une phrase = un morceau, recollé juste après le dernier mot du précédent (pas de blanc de fin edge-tts)
        for j, ph in enumerate(x for x in re.split(r'(?<=[.!?…])\s+', txt) if re.search(r'\w', x)):   # « » seul en fin de réplique : pas de son, on le saute
            c = edge_tts.Communicate(parle(ph), v, rate=rate, pitch=pitch, boundary="WordBoundary")
            f = f"{d}/_voix/{i:02d}_{j}.mp3"; deb, fin = None, 0; orig = re.findall(r"[\w'’-]+", ph)   # mots affichés = texte écrit (majuscules gardées)
            with open(f, "wb") as fh:
                async for ch in c.stream():
                    if ch["type"] == "audio": fh.write(ch["data"])
                    elif ch["type"] == "WordBoundary":
                        a, b = ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7
                        deb = a if deb is None else deb; fin = b
                        w = next((o for o in orig if parle(o).lower() == ch["text"].lower()), ch["text"]); orig = orig[orig.index(w) + 1:] if w in orig else orig
                        mots.append({"t": w, "a": t0 - (deb or 0) + a, "b": t0 - (deb or 0) + b, "who": who, "l": i})
            parts.append((f, t0 - (deb or 0), (deb or 0), fin + .08)); t0 += fin - (deb or 0) + GAP
    # pose chaque réplique à son temps exact
    args, flt = [], []
    for k, (f, t, *cut) in enumerate(parts):
        args += ['-i', f]
        tr = f"atrim={cut[0]:.3f}:{cut[1]:.3f},asetpts=PTS-STARTPTS," if cut else ""
        flt.append(f"[{k}:a]{tr}aresample=48000,adelay={int((t + (cut[0] if cut else 0)) * 1000)}:all=1[a{k}]")
    flt.append(''.join(f'[a{k}]' for k in range(len(parts))) + f'amix=inputs={len(parts)}:normalize=0[o]')
    subprocess.run([FF, '-y', '-loglevel', 'error', *args, '-filter_complex', ';'.join(flt), '-map', '[o]', '-b:a', '160k', f"{d}/voix.mp3"], check=True)
    json.dump(mots, open(f"{d}/mots.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(len(mots), "mots, fin", round(mots[-1]["b"], 2), "s")
asyncio.run(main())
