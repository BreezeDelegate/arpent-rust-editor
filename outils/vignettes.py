"""Fait une petite image de chaque objet du catalogue, dessinée à partir du vrai modèle du jeu.

Tourne tout seul en arrière-plan, au plus bas de la priorité, et reprend où il s'était arrêté.
Usage : vignettes.py [combien au plus] [liste.json]"""
import ctypes, json, os, sys, time
sys.dont_write_bytecode = True
if os.name == 'nt': ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x40)     # ne passe que quand le PC n'a rien d'autre à faire
for v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ[v] = '1'
import numpy as np
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__)); C = os.environ.get('EDITEUR_CACHE') or os.path.join(ICI, '..', 'cache'); TMP = os.path.join(C, 'vignettes-tmp'); S = os.path.join(C, 'vignettes')
for d in (S, *(f'{TMP}/{x}' for x in ('pieces', 'mat', 'tex'))): os.makedirs(d, exist_ok=True)
import msvcrt
VERROU = open(f'{S}/verrou', 'a+')
try: VERROU.seek(0); msvcrt.locking(VERROU.fileno(), msvcrt.LK_NBLCK, 1)
except OSError: sys.exit('les vignettes sont déjà en cours')
import hashlib; cle = lambda p: hashlib.md5(p.lower().encode()).hexdigest()[:12]
T, SUR = 128, 2; COTE = T*SUR
reg = np.random.default_rng(1)
_img = {}
def image(racine, m):
    k = (racine, m)
    if k in _img: return _img[k]
    r = None
    try:
        d = json.load(open(f'{racine}/mat/{m}.json')); t = d['tex'].get('_MainTex') or d['tex'].get('_BaseColorMap') or d['tex'].get('_DetailAlbedoMap'); co = d['col']; sh = d['shader'].lower()
        c = co.get('_BaseColor' if '_BaseColorMap' in d['tex'] else '_Color', [1, 1, 1, 1])
        a = None
        if t and os.path.exists(f'{racine}/tex/{t[0]}'):
            im = Image.open(f'{racine}/tex/{t[0]}').convert('RGBA')
            if max(im.size) > 256: im = im.resize((min(256, im.width), min(256, im.height)), Image.BOX)
            a = np.asarray(im).astype('f4')/255
        mode = d['flt'].get('_Mode', 0); r = (a, c, t[1:3] if t else [[1, 1], [0, 0]], 'foliage' in sh or mode == 1 or '_ALPHATEST_ON' in d['mots'], 'additive' in sh or 'flare' in sh or 'glass' in m.lower() or mode in (2, 3), 'LocalCoord' in d['shader'])
    except Exception: r = (None, [.6, .6, .6, 1], [[1, 1], [0, 0]], False, False, False)
    if len(_img) > 60: _img.clear()
    _img[k] = r; return r
def dessine(racine, p):
    d = json.load(open(f'{racine}/pieces/{cle(p)}.json'))
    if not d['morceaux']: return False
    z = np.load(f'{racine}/pieces/{cle(p)}.npz'); v, n, uv, f = z['v'], z['n'], z['uv'], z['f']; L = [m for m in d['morceaux'] if m[0] <= .01] or [min(d['morceaux'], key=lambda m: m[0])]
    pleins = [m for m in L if not image(racine, m[4])[4]] or L; tri = np.concatenate([f[m[2]:m[2]+m[3]].reshape(-1, 3) for m in pleins]); mat = np.concatenate([np.full(m[3]//3, i) for i, m in enumerate(pleins)])
    P = v[tri]; pts = P.reshape(-1, 3); lo, hi = np.quantile(pts, [.002, .998], axis=0); ce = (lo+hi)/2; ta = hi-lo
    # vue de trois quarts, un peu au-dessus ; les objets plats se regardent de face
    pl = int(np.argmin(ta)); az = np.radians(35); el = np.radians(24)
    if ta[pl] < .12*np.sort(ta)[1]: az, el = {0: (np.radians(68), np.radians(14)), 1: (np.radians(30), np.radians(52)), 2: (np.radians(22), np.radians(14))}[pl]
    vers = np.array([np.sin(az)*np.cos(el), np.sin(el), np.cos(az)*np.cos(el)]); dr = np.cross([0, 1, 0], vers); dr /= np.linalg.norm(dr); ha = np.cross(vers, dr); B = np.stack([-dr, ha, vers])
    q = (pts-ce) @ B.T; a, b = np.quantile(q[:, :2], [.002, .998], axis=0); m2 = (a+b)/2; ech = COTE*.90/max((b-a).max(), 1e-4)
    e1, e2 = P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]; Q = P @ B.T; g1, g2 = Q[:, 1]-Q[:, 0], Q[:, 2]-Q[:, 0]; aire = np.abs(g1[:, 0]*g2[:, 1]-g1[:, 1]*g2[:, 0])/2+1e-9*np.linalg.norm(np.cross(e1, e2), axis=1); N = 420000; w = np.minimum(aire*ech*ech, COTE*COTE); 
    if w.sum() <= 0: return False
    i = reg.choice(len(tri), N, p=w/w.sum()); r1 = np.sqrt(reg.random(N)); r2 = reg.random(N); u = np.stack([1-r1, r1*(1-r2), r1*r2], 1).astype('f4')
    pos = np.einsum('ij,ijk->ik', u, P[i]); no = np.einsum('ij,ijk->ik', u, n[tri[i]]); no /= np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-6); tx = np.einsum('ij,ijk->ik', u, uv[tri[i]]); s = (pos-ce) @ B.T
    x = ((s[:, 0]-m2[0])*ech+COTE/2).astype(int); y = (COTE/2-(s[:, 1]-m2[1])*ech).astype(int); garde = (x >= 0) & (x < COTE) & (y >= 0) & (y < COTE); col = np.zeros((N, 3), 'f4')
    for k, m in enumerate(pleins):
        o = mat[i] == k
        if not o.any(): continue
        t, c, st, dec, _, loc = image(racine, m[4]); g = np.array([max(0, float(h)) for h in c[:3]], 'f4'); g = np.minimum(g, 1.6)
        if t is not None:
            if loc: aa = np.abs(no[o]); kk = aa.argmax(1); pp = pos[o]; ij = np.where((kk == 1)[:, None], pp[:, [0, 2]], np.where((kk == 0)[:, None], pp[:, [2, 1]], pp[:, [0, 1]]))
            else: ij = tx[o]*st[0]+st[1]
            H, W = t.shape[:2]; ij = np.nan_to_num(ij); e = t[((1-ij[:, 1] % 1)*H).astype(int) % H, ((ij[:, 0] % 1)*W).astype(int) % W]; col[o] = e[:, :3]*g
            if dec: j = np.flatnonzero(o); garde[j[e[:, 3] < .4]] = False
        else: col[o] = g*.75
    face = no @ vers; no = np.where(face[:, None] < 0, -no, no); lu = np.array([-.25, .8, .55]); lu /= np.linalg.norm(lu); li = .42+.75*np.maximum(no @ (B.T @ np.array([-.45, .65, .6])/1.0), 0)+.10*no[:, 1]
    col = np.clip(np.clip(col, 0, 1)**.85*li[:, None]*1.12, 0, 1); g = np.flatnonzero(garde); o = g[np.argsort(s[g, 2])]; idx = y[o]*COTE+x[o]      # le plus proche est écrit en dernier
    A = np.zeros((COTE*COTE, 4), 'f4'); A[idx, :3] = col[o]; A[idx, 3] = 1; A = A.reshape(COTE, COTE, 4)
    for _ in range(2):                                                                                                          # bouche les petits trous entre les points
        vide = A[..., 3] == 0; so = np.zeros_like(A); nb = 0
        for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)): so += np.roll(A, (dx, dy), (0, 1))
        plein = vide & (so[..., 3] >= 3); A[plein] = so[plein]/so[plein][:, 3:]
    A[..., :3] *= A[..., 3:]; A = A.reshape(T, SUR, T, SUR, 4).mean((1, 3)); A[..., :3] /= np.maximum(A[..., 3:], 1e-4); im = Image.fromarray((A*255+.5).astype('u1')); f = f'{S}/{ID[p]}.webp'; im.save(f+'.p', 'WEBP', quality=82); os.replace(f+'.p', f); return True

cat = json.load(open(f'{C}/catalogue-complet.json', encoding='utf8')); ID = {o['p']: o['id'] for o in cat['objets']}; ver = f'{S}/version'
RANG = ['Meubles', 'Tonneaux et caisses', 'Lumières et feux', 'Petits objets', 'Décoration', 'Mer et bateaux', 'Rochers et falaises', 'Arbres et plantes', 'Bâtiments', 'Clôtures et défenses', 'Machines et outils', 'Ruines et débris', 'Routes et rails', 'Véhicules', 'Autres', 'Objets du joueur']
veut = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else [o['p'] for o in sorted((o for o in cat['objets'] if not o.get('x')), key=lambda o: (not os.path.exists(f"{C}/pieces/{cle(o['p'])}.json"), not ('/static' in o['p'] or '/content/' in o['p'] or '/modding/' in o['p']), RANG.index(o['rub']) if o['rub'] in RANG else 99, o['p']))]
fait = lambda p: os.path.exists(f'{S}/{ID[p]}.webp') or os.path.exists(f'{S}/{ID[p]}.vide')
reste = [p for p in veut if p in ID and not fait(p)][:int(sys.argv[1]) if len(sys.argv) > 1 else 300]; X = None; t0 = time.time(); nb = 0
for k, p in enumerate(reste):
    if os.environ.get('PARTAGE_CEDER') and os.path.exists(os.environ['PARTAGE_CEDER']): sys.exit(75)     # un autre travail a besoin de la mémoire : on reprendra plus tard
    try:
        if os.path.exists(f'{C}/pieces/{cle(p)}.json'): ok = dessine(C, p)
        else:
            if X is None: import extraire as X; X.CACHE = TMP; X.TMAX = 256; X.TEX = ('_MainTex', '_BaseColorMap')
            X.prefab(p); X._mesh.clear(); ok = dessine(TMP, p)
            for e in ('json', 'npz'):
                f = f'{TMP}/pieces/{cle(p)}.{e}'
                if os.path.exists(f): os.remove(f)
    except Exception as e: ok = False; print(p.split('/')[-1], repr(e)[:160], flush=True)
    if ok: nb += 1; print('fait', ID[p], flush=True)
    else: open(f'{S}/{ID[p]}.vide', 'w').close()
print(json.dumps(dict(faits=nb, vus=len(reste), restent=sum(not fait(p) for p in veut if p in ID), secondes=round(time.time()-t0, 1))))
