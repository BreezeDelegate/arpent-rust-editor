"""Lit les modèles d'une carte dans le Rust installé (jamais modifié) et les range dans cache/pieces.

Chaque prefab donne une liste de morceaux : maillage, matière, et la distance (en mètres) entre laquelle le jeu l'affiche.
Usage : extraire.py LISTE.json [i/n]"""
import hashlib, json, math, os, re, sys, time, traceback
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode = True
ICI = os.path.dirname(os.path.abspath(__file__)); CACHE = os.environ.get('EDITEUR_CACHE') or os.path.join(ICI, '..', 'cache')
sys.path.insert(0, ICI)
import numpy as np
import UnityPy.helpers.ResourceReader as RR, UnityPy.helpers.MeshHelper as MH
from game import *

G = Game()
CAT = json.load(open(f'{CACHE}/catalogue.json'))
for d in ('pieces', 'mat', 'tex'): os.makedirs(f'{CACHE}/{d}', exist_ok=True)

def _res(src, _f, off, size):
    b, n = G.where[os.path.basename(src).lower()]; return bytes(b.read(n, off, size))
RR.get_resource_data = _res
for m in list(sys.modules.values()):
    if getattr(m, '__name__', '').startswith('UnityPy') and hasattr(m, 'get_resource_data'): m.get_resource_data = _res

cle = lambda p: hashlib.md5(p.lower().encode()).hexdigest()[:12]
propre = lambda s: re.sub('[^a-zA-Z0-9_.-]', '_', s)
LOIN = 1e9; TMAX = 1024
TEX = ('_MainTex', '_BaseColorMap', '_BumpMap', '_NormalMap', '_MetallicGlossMap', '_SpecGlossMap', '_EmissionMap', '_DetailAlbedoMap', '_DetailNormalMap', '_SecondaryDetail_AlbedoMap')

def trs(t):
    p, q, s = t.m_LocalPosition, t.m_LocalRotation, t.m_LocalScale; x, y, z, w = q.x, q.y, q.z, q.w
    R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
    M = np.eye(4); M[:3, :3] = R*np.array([s.x, s.y, s.z]); M[:3, 3] = p.x, p.y, p.z; return M

_mesh, _mat = {}, {}
def maillage(o):
    k = (id(o.assets_file), o.path_id)
    if k not in _mesh:
        m = o.read(); h = MH.MeshHandler(m); h.process(); n = h.m_VertexCount
        a = lambda v, c: np.array(v, 'f').reshape(n, -1)[:, :c] if v is not None and len(v) else None
        _mesh[k] = (m, a(h.m_Vertices, 3), a(h.m_UV0, 2), a(h.m_Normals, 3), [np.array(t, 'i').reshape(-1, 3) for t in h.get_triangles()], h)
    return _mesh[k]

_vues, _nuanceurs, _tex, _enattente = {}, {}, {}, []; _ouvriers = ThreadPoolExecutor(4)
def image(r, q):
    im = r.image.convert('RGBA')
    if max(im.size) > TMAX: im = im.resize((max(1, im.width*TMAX//max(im.size)), max(1, im.height*TMAX//max(im.size))), 4)
    im.save(q+f'.{os.getpid()}', 'PNG', compress_level=1); os.replace(q+f'.{os.getpid()}', q)
def range_matieres():
    """Une matière n'est notée qu'une fois ses images écrites : une coupure ne laisse jamais une matière sans image."""
    L = _enattente[:]; _enattente.clear()
    try:
        for k, d, F in L:
            for x in F: x.result()
            q = f'{CACHE}/mat/{k}.json'
            with open(q+'.partiel', 'w') as h: json.dump(d, h, indent=1)
            os.replace(q+'.partiel', q)
    except BaseException: _vues.clear(); _mat.clear(); _tex.clear(); raise
def matiere(f, p):
    fid, pid = (p.m_FileID, p.m_PathID); c = (id(f), fid, pid)
    if c not in _vues: _vues[c] = _matiere(f, p)
    return _vues[c]
def nuanceur(s):
    if not s: return ''
    c = (id(s.assets_file), s.path_id)
    if c not in _nuanceurs:
        try: _nuanceurs[c] = s.read().m_ParsedForm.m_Name
        except Exception: _nuanceurs[c] = '?'
    return _nuanceurs[c]
def _matiere(f, p):
    o = G.deref(f, p)
    if o is None: return 'aucune'
    d = o.read(); k = f'{propre(d.m_Name)}_{o.path_id & 0xffffff:x}'
    if k in _mat or os.path.exists(f'{CACHE}/mat/{k}.json'): _mat[k] = 1; return k
    _mat[k] = 1; sp = d.m_SavedProperties; tx = {}; F = []
    for n, e in sp.m_TexEnvs:
        t = G.deref(o.assets_file, e.m_Texture)
        if t and t.type.name == 'Texture2D':
            r = t.read(); fn = f'{propre(r.m_Name)}_{t.path_id & 0xffffff:x}.png'
            tx[n] = [fn, [e.m_Scale.x, e.m_Scale.y], [e.m_Offset.x, e.m_Offset.y], [r.m_Width, r.m_Height, int(r.m_TextureFormat)]]
            q = f'{CACHE}/tex/{fn}'
            if n in TEX:
                if q not in _tex and not os.path.exists(q): _tex[q] = _ouvriers.submit(image, r, q)
                if q in _tex: F.append(_tex[q])
    sn = nuanceur(G.deref(o.assets_file, d.m_Shader))
    _enattente.append((k, dict(nom=d.m_Name, shader=sn, tex=tx, col={n: [c.r, c.g, c.b, c.a] for n, c in sp.m_Colors}, flt=dict(sp.m_Floats),
                   mots=list(getattr(d, 'm_ValidKeywords', None) or []), file=getattr(d, 'm_CustomRenderQueue', -1)), F))
    return k

NAIT = {v['p']: v.get('montre', v['donne'][0]) for v in json.load(open(os.path.join(ICI, '..', 'coeur', 'vie.json'), encoding='utf8')) if v.get('donne')}
ARBRES = {k.split('/')[-1]: k for k in CAT if k.startswith('assets/content/nature/treessource/')}
def alias(p):
    """Les palmiers « entité » n'ont pas de modèle dans leur prefab : le jeu l'ajoute. On prend l'arbre source."""
    if 'palm_tree' in p and p.endswith('_entity.prefab'):
        q = 'assets/content/nature/treessource/palm_trees/'+p.split('/')[-1].replace('_entity', '')
        if q in CAT: return q
    if NAIT.get(p) in CAT: return NAIT[p]     # point d'apparition : on montre ce qui y naît
    if '/autospawn/resource/v3_' in p:         # arbres qui poussent : même chose que les palmiers, ils portent le nom de leur arbre source
        n = p.split('/')[-1].replace(' ', '_'); q = ARBRES.get(n) or ARBRES.get(n.replace('_small.', '.'))
        if q: return q
    return p

FETE = set()
def prefab(path):
    s, racine = CAT[alias(path.lower())]; f = G.sf(s); monde, rendus, plage, meshes, ecarte, lampes = {}, [], {}, {}, set(), []
    pid = lambda x: x['m_PathID']
    def lire(tid, M, premier, dmax, actif):
        t = f.objects[tid].read(); g = f.objects[t.m_GameObject.m_PathID].read(); W = M if premier else M @ trs(t); monde[tid] = W
        actif = actif and (premier or bool(g.m_IsActive)); mf = None; rs = []
        for x in g.m_Component:
            o = f.objects.get(x.component.m_PathID)
            if not o: continue
            n = o.type.name
            if n == 'MeshFilter': mf = o.read().m_Mesh
            elif n in ('MeshRenderer', 'SkinnedMeshRenderer'): rs.append((n[0] == 'S', o))
            elif n == 'Light':
                q = o.read_typetree(); c = q['m_Color']
                if q['m_Enabled'] and actif and q['m_Type'] in (0, 2) and q['m_Range'] > .2: d = W[:3, 2]/max(np.linalg.norm(W[:3, 2]), 1e-9); lampes.append([*W[:3, 3].round(3).tolist(), round(q['m_Range'], 2), c['r'], c['g'], c['b'], round(q['m_Intensity'], 3), *d.round(3).tolist(), round(q['m_SpotAngle'], 1) if q['m_Type'] == 0 else 0])
            elif n == 'LODGroup':
                q = o.read_typetree(); taille = q['m_Size']*max(np.linalg.norm(W[:3, i]) for i in range(3)); a = 0.
                for l in q['m_LODs']:
                    b = taille/max(l['screenRelativeHeight'], 1e-4)/(2*math.tan(math.radians(75/2)))   # champ vertical de 75 degrés
                    for r in l['renderers']: plage.setdefault(pid(r['renderer']), []).append((a, b, 1))
                    a = b
            elif n == 'MonoBehaviour':
                try: q = o.read_typetree()
                except Exception: continue
                if 'BirthdayBalloonHandler' in str(q.get('onFlagEnabled', '')): ecarte.add(t.m_GameObject.m_PathID); FETE.add(path); return     # ballons : seulement le jour de l'anniversaire du jeu
                if 'States' in q and q['States'] and 'distance' in q['States'][0]:
                    S = q['States']
                    for i, e in enumerate(S):
                        a = 0. if i == 0 else e['distance']; b = S[i+1]['distance'] if i+1 < len(S) else LOIN
                        if 'renderer' in e and pid(e['renderer']): plage.setdefault(pid(e['renderer']), []).append((a, b, 0))
                        elif 'mesh' in e: meshes.setdefault(tid, []).append((a, b, e['mesh']))
                elif 'Distance' in q and 'OccludeeParams' in q: dmax = min(dmax, q['Distance'])     # MeshCull
                elif 'Temperate' in q and 'Arctic' in q:                                              # BiomeVisuals : une seule variante
                    garde = pid(q['Temperate'])
                    for c in ('Arid', 'Temperate', 'Tundra', 'Arctic'):
                        if pid(q[c]) != garde: ecarte.add(pid(q[c]))
        for skin, o in rs: rendus.append((o, skin, mf, tid, dmax, actif, t.m_GameObject.m_PathID))
        for k in t.m_Children:
            c = f.objects[k.m_PathID].read()
            if c.m_GameObject.m_PathID in ecarte: continue
            lire(k.m_PathID, W, False, dmax, actif)
    lire(racine, np.eye(4), True, LOIN, True)
    V, U, N, F, P = [], [], [], [], []; base = 0; ni = 0
    for o, skin, mf, tid, dmax, actif, _g in rendus:
        r = o.read(); pl = plage.get(o.path_id)
        if not actif or r.m_CastShadows == 3 or (not r.m_Enabled and not pl): continue
        if tid in meshes: L = [(a, b, 0, me) for a, b, me in meshes[tid] if pid(me)]
        else:
            me = r.m_Mesh if skin else mf
            if me is None: continue
            L = [(a, b, e, (me.m_FileID, me.m_PathID)) for a, b, e in (pl or [(0., LOIN, 0)])]
        for a, b, ech, me in L:
            b = min(b, dmax)
            if b <= a: continue
            mo = G.deref(f, (me['m_FileID'], me['m_PathID']) if isinstance(me, dict) else me)
            if mo is None or mo.type.name != 'Mesh': continue
            m, v, uv, no, tris, h = maillage(mo)
            if v is None: continue
            W = monde[tid]; hv = np.c_[v, np.ones(len(v))]
            if skin and r.m_Bones and h.m_BoneWeights is not None and len(h.m_BoneWeights):
                bw = np.array(h.m_BoneWeights, 'f').reshape(len(v), -1); bi = np.array(h.m_BoneIndices, 'i').reshape(len(v), -1)
                bp = [np.array([[getattr(z, f'e{i}{j}') for j in range(4)] for i in range(4)]) for z in m.m_BindPose]
                B = np.array([monde.get(z.m_PathID, W) @ bp[i] for i, z in enumerate(r.m_Bones[:len(bp)])]); T = np.einsum('vk,vkij->vij', bw, B[bi]); T /= np.maximum(bw.sum(1), 1e-6)[:, None, None]
                p = np.einsum('vij,vj->vi', T, hv)[:, :3]; no = np.einsum('vij,vj->vi', T[:, :3, :3], no) if no is not None else None; ret = False
            else:
                p = (hv @ W.T)[:, :3]; det = np.linalg.det(W[:3, :3]); ret = det < 0
                no = no @ np.linalg.inv(W[:3, :3]) if no is not None and abs(det) > 1e-12 else no
            if no is None:
                no = np.zeros_like(p)
                for tr in tris:
                    c = np.cross(p[tr[:, 1]]-p[tr[:, 0]], p[tr[:, 2]]-p[tr[:, 0]])
                    for i in range(3): np.add.at(no, tr[:, i], c)
            no = no/np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-9)
            V.append(p); N.append(no); U.append(uv if uv is not None else np.zeros((len(v), 2), 'f'))
            for i, tr in enumerate(tris):
                if not len(tr): continue
                if i >= len(r.m_Materials) and r.m_Materials: k = matiere(f, r.m_Materials[-1])
                else: k = matiere(f, r.m_Materials[i]) if r.m_Materials else 'aucune'
                tr = tr[:, ::-1] if ret else tr
                P.append([float(a), float(b), ni, len(tr)*3, k, int(r.m_CastShadows), ech]); F.append((tr+base).ravel()); ni += len(tr)*3
            base += len(v)
    range_matieres()
    if not V:
        json.dump(dict(path=path, morceaux=[], lampes=lampes), open(f'{CACHE}/pieces/{cle(path)}.json', 'w')); return 'aucun modèle'
    np.savez(f'{CACHE}/pieces/{cle(path)}.npz', v=np.concatenate(V).astype('f'), n=np.concatenate(N).astype('f'), uv=np.nan_to_num(np.concatenate(U)).astype('f'), f=np.concatenate(F).astype('u4'))
    json.dump(dict(path=path, morceaux=P, lampes=lampes), open(f'{CACHE}/pieces/{cle(path)}.json', 'w'))
    return f'{base} sommets, {len(P)} morceaux, distances {sorted(set((round(p[0]), round(min(p[1], 9999))) for p in P))[:6]}'

if __name__ == '__main__':
    ps = sorted(json.load(open(sys.argv[1]))); i, n = map(int, (sys.argv[2] if len(sys.argv) > 2 else '0/1').split('/')); t0 = time.time()
    for p in ps[i::n]:
        if os.path.exists(f'{CACHE}/pieces/{cle(p)}.json'): continue
        t = time.time()
        try: r = prefab(p)
        except Exception as e: r = 'ERREUR '+repr(e)[:200]; traceback.print_exc(limit=-2)
        print(p.split('/')[-1], '|', r, '|', round(time.time()-t, 1), 's', flush=True)
    print('part', i, 'finie en', round(time.time()-t0, 1), 's')
