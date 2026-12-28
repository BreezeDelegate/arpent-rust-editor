"""Rassemble les pièces extraites en un paquet prêt pour la carte graphique : cache/paquet.

Sommets de 20 octets, triangles, matières, textures compressées BC7 avec toutes leurs réductions.
On ajoute toujours à la fin : ce qui est déjà là ne bouge pas, donc un éditeur ouvert (ou un second) peut continuer à lire pendant ce temps.
paquet.json dit où s'arrête ce qui est valable. Il est remplacé d'un coup, en dernier : une coupure laisse l'ancien paquet entier.
Usage : empaqueter.py [--neuf]"""
import glob, json, os, sys, time, hashlib, struct
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import images, sol
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__)); C = os.environ.get('EDITEUR_CACHE') or os.path.join(ICI, '..', 'cache'); S = os.path.join(C, 'paquet'); os.makedirs(S, exist_ok=True)
cle = lambda p: hashlib.md5(p.lower().encode()).hexdigest()[:12]
manif = lambda p: struct.unpack('<I', hashlib.md5(p.lower().encode()).digest()[:4])[0]
def verrouille():
    """Une seule préparation à la fois, même avec deux éditeurs ouverts (le verrou tombe tout seul si le programme s'arrête)."""
    import msvcrt; h = open(f'{S}/verrou', 'a+')
    for essai in range(900):
        try: h.seek(0); msvcrt.locking(h.fileno(), msvcrt.LK_NBLCK, 1); return h
        except OSError:
            if essai == 0: print('attente : un autre éditeur prépare des objets', flush=True)
            time.sleep(1)
    sys.exit('un autre éditeur prépare des objets depuis trop longtemps')
def ecrit(f, d):
    """D'un coup ou pas du tout."""
    q = f'{f}.partiel'; h = open(q, 'w', encoding='utf8'); json.dump(d, h, separators=(',', ':'), ensure_ascii=False); h.close(); os.replace(q, f)
def lis(f, defaut):
    try: return json.load(open(f, encoding='utf8'))
    except (OSError, ValueError): return defaut
def couche_octets(T): return int(sum(max(1, (T >> k)/4)**2*16 for k in range(int(np.log2(T))+1)))
FORMAT = 8
def ancien(T, version, noms):
    """Le paquet en place, s'il est sain et de la même version du jeu."""
    P = lis(f'{S}/paquet.json', None)
    if not P or P['taille'] != T: return None
    if 'cles' not in P: g = lis(f'{S}/cles.json', [0]); P['cles'] = g[1:]; P['version'] = version     # premier format, à l'ancienne version près : déjà vérifiée par preparer.py
    if P.get('format') != FORMAT: return None                # les points d'apparition montrent ce qui y naît : tout refaire une fois
    if P['version'] != version or len(P['cles']) != 2 or [len(k) for k in P['cles']] != [P['couleurs'], P['reliefs']] or any(m['chemin'] not in noms for m in P['modeles'] if m['id']): return None
    n = couche_octets(T)
    for nom, z in (('sommets', P['sommets']*20), ('indices', P['indices']*4), ('couleurs', P['couleurs']*n), ('reliefs', P['reliefs']*n)):
        f = f'{S}/{nom}{P.get("gen", "")}.bin'
        if not os.path.exists(f) or os.path.getsize(f) < z: return None
    return P

def empaquete(version, neuf=False, T=1024):
    t0 = time.time(); noms = lis(f'{C}/prefabs.json', {}); A = None if neuf else ancien(T, version, noms); gen = A.get('gen', '') if A else f'-{int(t0)}'
    lin = lambda c: [max(0., float(x))**2.2 for x in c[:3]]+[float(c[3])]

    couleurs, reliefs, mats, imat = {}, {}, [], {}
    def couche(d, k): return d.setdefault(k, len(d))
    # tout garde sa place d'une fois sur l'autre : ajouter un objet ne prépare que cet objet
    avant = A['cles'] if A else [[], []]
    for k in avant[0]: couche(couleurs, k)
    for k in avant[1]: couche(reliefs, tuple(k))
    couche(couleurs, 'blanc'); couche(reliefs, ('plat', None, 'M'))

    # drapeaux d'une matière, lus par le nuanceur
    LOCAL, DECOUPE, FONDU, ADDITIF, DOUBLE, SPECULAIRE, FEUILLE, AUSOL, COUCHE, DETAIL = 1, 2, 4, 8, 16, 32, 64, 128, 256, 2048
    APPROX = {}
    def decoupee(d, fl, bas): return fl.get('_Mode', 0) not in (2, 3) and 'additive' not in bas and 'decal' not in bas and 'glass' not in bas and (fl.get('_Mode', 0) == 1 or 'foliage' in bas or 'cutout' in bas or '_ALPHATEST_ON' in d.get('mots', []))
    def matiere(k):
        if k in imat: return imat[k]
        p = f'{C}/mat/{k}.json'; m = dict(nom=k, shader='', couleur=[.6, .6, .6, 1], echelle=[1, 1, 1, 0], st=[1, 1, 0, 0], tex=0, rel=0, drap=0, coupe=.5, lisse=.3, metal=0., bosse=1., em=[0, 0, 0, 0], mel=[0, 0, 1, 1], mt=0)
        if os.path.exists(p):
            d = json.load(open(p)); tx, co, fl, sh = d['tex'], d['col'], d['flt'], d['shader']; bas = (d['nom']+' '+sh).lower(); m['shader'] = sh
            pr = lambda *n: next((tx[x] for x in n if x in tx and os.path.exists(f'{C}/tex/{tx[x][0]}')), None)
            a = pr('_MainTex', '_BaseColorMap'); n = pr('_BumpMap', '_NormalMap'); g = pr('_MetallicGlossMap', '_SpecGlossMap'); spec = '_MetallicGlossMap' not in tx and '_SpecGlossMap' in tx
            m['couleur'] = lin(co.get('_BaseColor' if '_BaseColorMap' in tx and '_BaseColor' in co else '_Color', [1, 1, 1, 1]))
            dl = tx.get('_DetailAlbedoMap')
            if not a and dl and 'Blend Layer' in sh: a = pr('_DetailAlbedoMap'); n = pr('_DetailNormalMap'); g = pr('_DetailMetallicGlossMap'); m['couleur'] = lin(co.get('_DetailColor', [1, 1, 1, 1]))
            if a: m['tex'] = couche(couleurs, ('feuille:' if decoupee(d, fl, bas) else '')+a[0]); m['st'] = [*a[1], *a[2]]
            if n or g: m['rel'] = couche(reliefs, (n[0] if n else None, g[0] if g else None, 'S' if spec else 'M'))
            f = 0
            if 'LocalCoord' in sh: f |= LOCAL; m['echelle'] = [*co.get('_BaseScale', [1, 1, 1, 0])[:3], 0]
            mode = fl.get('_Mode', 0)
            if 'additive' in bas or 'flare' in sh.lower(): f |= ADDITIF
            elif 'decal' in sh.lower() and 'With' not in sh or mode in (2, 3) and 'foliage' not in bas or 'refraction' in bas or 'glass' in bas: f |= FONDU
            elif mode == 1 or 'foliage' in bas or 'cutout' in bas or '_ALPHATEST_ON' in d.get('mots', []): f |= DECOUPE
            if fl.get('_Cull', 2) == 0 or 'foliage' in bas or 'cloth' in sh.lower(): f |= DOUBLE
            if 'foliage' in sh.lower(): f |= FEUILLE
            if spec: f |= SPECULAIRE
            e = pr('_EmissionMap', '_EmissiveColorMap'); ec = co.get('_EmissionColor', [0, 0, 0, 0])
            if (e or '_EMISSION' in d.get('mots', [])) and max(ec[:3]) > .02 and 'foliage' not in bas and 'Blend' not in sh and not f & ADDITIF: m['em'] = [*[min(float(x), 12.) for x in ec[:3]], couche(couleurs, e[0]) if e else -1]
            if 'Terrain Blend' in sh and fl.get('_TerrainLayer', 0): f |= AUSOL; m['mel'] = [fl.get('_TerrainLayer_BlendFactor', 1), fl.get('_TerrainLayer_BlendFalloff', 1), 1, 1]
            for i in (1, 2, 3):
                x, y = pr(f'_BlendLayer{i}_AlbedoMap'), pr(f'_BlendLayer{i}_BlendMaskMap')
                if fl.get(f'_BlendLayer{i}', 0) and x and y: f |= COUCHE; m['mt'] = couche(couleurs, f'melange:{x[0]}|{y[0]}|{int(fl.get(f"_BlendLayer{i}_BlendMaskMapInvert", 0) or 0)}'); m['mel'] = [fl.get(f'_BlendLayer{i}_BlendFactor', 8), fl.get(f'_BlendLayer{i}_BlendFalloff', 1), *(x[1] if 'LocalCoord' not in sh else [1, 1])]; break
            x = pr('_DetailAlbedoMap')                             # grain fin par-dessus la matière : le jeu multiplie par deux fois ce grain
            if x and a and x[0] != a[0] and '_DETAILLAYER_ON' in d.get('mots', []) and not fl.get('_DetailBlendType', 0) and '_DetailMask' not in tx and not f & (COUCHE | LOCAL | FONDU | ADDITIF) and not any(m['em']):
                f |= DETAIL; y = pr('_DetailNormalMap'); z = pr('_SecondaryDetail_AlbedoMap') if '_SECONDARYDETAILLAYER_ON' in d['mots'] and not fl.get('_SecondaryDetail_BlendType', 0) else None
                m['mt'] = couche(couleurs, x[0]) | (couche(reliefs, (y[0], None, 'M')) << 16 if y else 0); c1, c2 = (co.get(q, [1]*4) for q in ('_DetailColor', '_SecondaryDetail_Color')); force = lambda q: 4.59*sum(lin(q)[:3])/3; m['em'] = [force(c1), force(c2), couche(couleurs, z[0])+.9*min(1, c2[3]) if z else 0, 0]
                m['mel'] = [min(1, c1[3]), z[1][0] if z else 1, *x[1]]
            m['coupe'] = fl.get('_Cutoff', .5) or .5; m['lisse'] = fl.get('_GlossMapScale', fl.get('_Glossiness', .5)) if g else fl.get('_Glossiness', .3)
            m['metal'] = 0. if g else fl.get('_Metallic', 0); m['bosse'] = fl.get('_BumpScale', 1.); m['drap'] = f
            L = [i for i in (1, 2, 3) if fl.get(f'_BlendLayer{i}', 0)]
            if len(L) > 1: APPROX[k] = 'une seule couche de mélange montrée sur plusieurs'
            elif L: pass
            elif 'Blend 4-Way' in sh or 'Blend Layer' in sh: APPROX[k] = 'mélange entre 4 matières ignoré'
            elif 'Decal' in sh: APPROX[k] = 'décalque projeté montré comme un simple film'
            elif 'Foliage' in sh: APPROX[k] = 'transparence de la lumière dans les feuilles simplifiée'
            elif sh not in ('Rust/Standard', 'Rust/Standard (Specular setup)') and 'LocalCoord' not in sh and 'Cloth' not in sh: APPROX[k] = f'matière particulière : {sh}'
        imat[k] = len(mats); mats.append(m); return imat[k]

    SO, IN, modeles, prefabs = [], [], [], {}; ns = ni = 0
    if A: mats[:] = A['matieres']; imat.update({m['nom']: i for i, m in enumerate(mats)}); modeles[:] = A['modeles']; prefabs.update(A['prefabs']); ns, ni = A['sommets'], A['indices']
    def oct_(n):
        n = n/np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); xy = n[:, :2].copy(); b = n[:, 2] < 0
        xy[b] = (1-np.abs(n[b][:, [1, 0]]))*np.where(n[b][:, :2] >= 0, 1, -1); return np.clip(np.round(xy*32767), -32767, 32767).astype('i2')
    def ajoute(v, n, uv, f):
        nonlocal ns, ni
        a = np.zeros(len(v), dtype=[('p', '<f4', 3), ('n', '<i2', 2), ('u', '<f2', 2)]); a['p'] = v; a['n'] = oct_(n); a['u'] = np.clip(uv, -6e4, 6e4); SO.append(a); IN.append(f.astype('<u4')); r = (ns, ni); ns += len(v); ni += len(f); return r
    def cube_repere():
        v, n, f = [], [], []
        for ax in range(3):
            for sg in (-1, 1):
                e = np.zeros(3); e[ax] = sg; a = np.roll(e, 1)*sg; b = np.cross(e, a); k = len(v)
                for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): v.append((e+x*a+y*b)*.25); n.append(e)
                f += [k, k+2, k+1, k, k+3, k+2]
        return np.array(v), np.array(n), np.zeros((24, 2)), np.array(f)
    if A: r0 = modeles[prefabs['0']]; rb = (r0['base'], r0['tirs'][0][3])
    else:
        rb = ajoute(*cube_repere())
        mats.append(dict(nom='repère', shader='', couleur=[.05, .55, .9, 1], echelle=[1, 1, 1, 0], st=[1, 1, 0, 0], tex=0, rel=0, drap=0, coupe=.5, lisse=.2, metal=0., bosse=1., em=[0, 0, 0, 0], mel=[0, 0, 1, 1], mt=0)); imat['repère'] = 0
    moy, fixees = {}, set()
    def teinte(i):
        """Couleur moyenne d'une matière découpée, telle qu'on la voit : image en lumière réelle fois teinte."""
        m = mats[i]; k = list(couleurs)[m['tex']]
        if k not in moy:
            try: x = np.asarray(Image.open(f"{C}/tex/{k.split(':')[-1]}").convert('RGBA').resize((128, 128), Image.NEAREST)).astype('f4')/255; x = x[x[..., 3] > .5]; moy[k] = (x[:, :3]**2.2).mean(0) if len(x) else np.ones(3)
            except OSError: moy[k] = np.ones(3)
        return float((moy[k]*np.array(m['couleur'][:3])).mean())
    def accorde(tirs):
        """Plante vue de loin : le jeu la montre par une image déjà teintée ; on la ramène à la clarté de la plante vue de près."""
        pres = [t for t in tirs if t[0] < 1 and (mats[t[5]]['drap'] & 64 or any('Billboard' in mats[x[5]]['shader'] for x in tirs))]; loin = {t[5] for t in tirs if t[0] >= 40 and mats[t[5]]['drap'] & 2}-{t[5] for t in tirs if t[0] < 40}
        if not pres: return
        q = sum(t[4] for t in pres); c = sum(teinte(t[5])*t[4] for t in pres)/q
        for i in loin-fixees:
            fixees.add(i); mats[i]['metal'] = 0.; d = teinte(i)
            if d < c*.8: k = min(c/max(d, 1e-4), 8); mats[i]['couleur'] = [min(v*k, 4) for v in mats[i]['couleur'][:3]]+[mats[i]['couleur'][3]]
    for p in sorted(noms):
        if str(manif(p)) in prefabs: continue
        d = json.load(open(f'{C}/pieces/{cle(p)}.json')); q = f'{C}/pieces/{cle(p)}.npz'; M = dict(chemin=p, id=manif(p), tirs=[], repere=not d['morceaux'], lampes=d.get('lampes', []))
        if d['morceaux']:
            with np.load(q) as h: z = {k: h[k] for k in h.files}     # chaque h[...] relit tout le fichier : une seule fois
            gr = {}
            for a, b, i, c, k, om, ech in d['morceaux']: gr.setdefault((round(a, 2), round(b, 2), ech, k, om), []).append((i, c))
            fs = []; pos = 0; tirs = []
            for (a, b, ech, k, om), l in sorted(gr.items(), key=lambda x: (x[0][0], x[0][3])):
                fs.append(np.concatenate([z['f'][i:i+c] for i, c in l])); tirs.append([a, min(b, 1e9), ech, pos, len(fs[-1]), matiere(k), om]); pos += len(fs[-1])
            f = np.concatenate(fs); sert = np.zeros(len(z['v']), bool); sert[f] = True; used = np.flatnonzero(sert); f = (np.cumsum(sert)-1)[f]; v = z['v'][used]; bs, bi = ajoute(v, z['n'][used], z['uv'][used], f)
            for t in tirs:
                m = mats[t[5]]
                if 'Billboard' not in m['shader']: q = u = None
                else: q = np.unique(f[t[3]:t[3]+t[4]]); u = z['uv'][used[q]]
                if q is not None and len(q) == 4 and np.all((u < .01) | (u > .99)) and ((u[:, 0] > .5).sum() == 2):     # arbre plat : le centre et l'écart, la vue le tourne vers l'œil
                    a = SO[-1]; x = v[q][:, [0, 2]]; g, h = x[u[:, 0] < .5].mean(0), x[u[:, 0] > .5].mean(0); d = np.hypot(*(h-g))/2; a['p'][q, 0], a['p'][q, 2] = (g+h)/2; a['n'][q] = 0; a['n'][q, 0] = np.round(np.where(u[:, 0] > .5, d, -d)/64*32767); m['drap'] |= 512
                t[3] += bi
            accorde(tirs)
            M.update(tirs=tirs, base=bs, min=v.min(0).round(4).tolist(), max=v.max(0).round(4).tolist())
        else: M.update(tirs=[[0, 1e9, 0, rb[1], 36, 0, 0]], base=rb[0], min=[-.25]*3, max=[.25]*3)
        prefabs[str(manif(p))] = len(modeles); modeles.append(M)
    if '0' not in prefabs: prefabs['0'] = len(modeles); modeles.append(dict(chemin='objet inconnu', id=0, repere=True, tirs=[[0, 1e9, 0, rb[1], 36, 0, 0]], base=rb[0], min=[-.25]*3, max=[.25]*3))     # objet que cette version du jeu ne connaît pas
    def ajoute_au_bout(nom, debut, morceaux):
        f = f'{S}/{nom}{gen}.bin'
        with open(f, 'r+b' if A else 'wb') as h:
            h.truncate(debut); h.seek(debut)                       # reste d'un essai coupé : on repart d'un compte juste
            for m in morceaux: h.write(m)
            h.flush(); os.fsync(h.fileno())
    ajoute_au_bout('sommets', A['sommets']*20 if A else 0, (x.tobytes() for x in SO)); ajoute_au_bout('indices', A['indices']*4 if A else 0, (x.tobytes() for x in IN))

    sols = [dict(x, c=couche(couleurs, f'sol/c{i}.png'), r=couche(reliefs, (f'sol/r{i}.png', None, 'SOL'))) for i, x in enumerate(sol.prepare(C)['sols'])]
    travaux = [(nom, deja, fn, list(d)[deja:]) for nom, d, fn, deja in (('couleurs', couleurs, images.fcoul, len(avant[0])), ('reliefs', reliefs, images.frel, len(avant[1])))]; total = sum(len(l) for *_, l in travaux); fait = 0
    def suit(r):
        nonlocal fait
        for x in r:
            fait += 1
            if fait % 10 == 0: print(f'images {fait}/{total}', flush=True)
            yield x
    if total < 12:                                             # quelques images : pas la peine de lancer d'autres programmes
        images.regle(C, T)
        for nom, deja, fn, l in travaux: ajoute_au_bout(nom, deja*couche_octets(T), suit(map(fn, l)))
    else:
        with ProcessPoolExecutor(int(os.environ.get('EDITEUR_FILS') or max(1, min(8, (os.cpu_count() or 2)//2))), initializer=images.aide, initargs=(C, T)) as ex:
            for nom, deja, fn, l in travaux: ajoute_au_bout(nom, deja*couche_octets(T), suit(ex.map(fn, l)))
    ecrit(f'{S}/paquet.json', dict(taille=T, couleurs=len(couleurs), reliefs=len(reliefs), sols=sols, modeles=modeles, prefabs=prefabs, matieres=mats, sommets=ns, indices=ni, version=version, format=FORMAT, gen=gen, cles=[list(couleurs), [list(k) for k in reliefs]]))
    if not A:                                                      # l'ancien paquet ne sert plus : retiré, sauf si un éditeur ouvert le lit encore (la prochaine fois alors)
        for f in glob.glob(f'{S}/*.bin')+[f'{S}/cles.json']:
            if not f.endswith(f'{gen}.bin'):
                try: os.remove(f)
                except OSError: pass
    nb = sum(noms.values()); ap = {}
    for m in modeles:
        for x in {APPROX.get(mats[t[5]]['nom']) for t in m['tirs']}-{None}: ap.setdefault(x, [0, 0]); ap[x][0] += 1; ap[x][1] += noms.get(m['chemin'], 0)
    rap = dict(objets=nb, prefabs=len(noms), avec_modele=sum(noms[m['chemin']] for m in modeles if not m['repere']), reperes={m['chemin'].split('/')[-1]: noms.get(m['chemin'], 0) for m in modeles if m['repere']}, matieres=len(mats), approximations={k: dict(modeles=v[0], objets=v[1]) for k, v in sorted(ap.items(), key=lambda x: -x[1][1])}, tirs=sum(len(m['tirs']) for m in modeles), sommets=ns, triangles=ni//3, secondes=round(time.time()-t0, 1))
    return rap

if __name__ == '__main__':
    h = verrouille(); v = json.load(open(f'{C}/catalogue-complet.json', encoding='utf8'))['version']; r = empaquete(v, '--neuf' in sys.argv); ecrit(f'{ICI}/../mesures/contenu.json', r); print(json.dumps(r))
