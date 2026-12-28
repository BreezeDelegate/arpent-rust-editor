"""Ce que chaque monument fait au terrain, lu dans le Rust installé (jamais modifié) : relief, matières, trous, règles, et la part de fondu au bord. Et son vrai nom dans le jeu.

Usage : monuments.py   écrit monuments.json et le dossier monuments dans le cache. Lié à la version du jeu, comme le catalogue."""
import json, os, sys, zlib
sys.dont_write_bytecode = True; ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI); CACHE = os.environ.get('EDITEUR_CACHE') or os.path.join(ICI, '..', 'cache')
import numpy as np
from game import Game
from indexer import version
REGLE = 2       # à augmenter quand ce fichier range les choses autrement
CHAMPS = ('heightmap', 'splatmap0', 'splatmap1', 'alphamap', 'topologymap', 'blendmap', 'biomemap', 'watermap')
def acces(G, f, racine, vu={}):
    """Où les routes (0) et les chemins (2) entrent dans le monument, au sens du jeu : [genre, x, y, z] depuis son centre."""
    ref = lambda x: G.deref(f, (x['m_FileID'], x['m_PathID']))
    if f not in vu:
        T = {id(t) for t in f.types if t.node and t.class_id == 114 and [x.m_Name for x in t.node.m_Children][4:] == ['Type']}; vu[f] = V = {}
        for o in f.objects.values():
            if o.type.value != 114 or id(o.serialized_type) not in T: continue
            d = o.read_typetree(); s = ref(d['m_Script'])
            if s is None or s.read_typetree().get('m_ClassName') != 'TerrainPathConnect': continue
            t = next((c for c in (ref(c['component']) for c in ref(d['m_GameObject']).read_typetree()['m_Component']) if c is not None and c.type.name in ('Transform', 'RectTransform')), None); p = np.zeros(3)
            while t is not None:
                x = t.read_typetree(); r = x['m_LocalRotation']; q = np.array([r['x'], r['y'], r['z']]); v = p*[x['m_LocalScale'][k] for k in 'xyz']; u = 2*np.cross(q, v); haut = x['m_Father']['m_PathID']; fin = p
                p = v+r['w']*u+np.cross(q, u)+[x['m_LocalPosition'][k] for k in 'xyz']
                if not haut: V.setdefault(x['m_GameObject']['m_PathID'], []).append([d['Type'], *(round(float(k), 2) for k in fin)]); break
                t = ref(x['m_Father'])
    return vu[f].get(racine, [])
def main():
    G = Game(); C = json.load(open(f'{CACHE}/catalogue.json')); D = f'{CACHE}/monuments'; os.makedirs(D, exist_ok=True); ref = lambda f, x: G.deref(f, (x['m_FileID'], x['m_PathID'])); L, veut = [], {}
    for p, (s, i) in C.items():
        q = p.lower()
        if not q.startswith('assets/bundled/prefabs/autospawn/') or not q.endswith('.prefab'): continue
        f = G.sf(s); g = f.objects[i].read_typetree() if f and i in f.objects else None
        if not g: continue
        racine = i
        if 'm_Component' not in g: racine = g['m_GameObject']['m_PathID']; g = ref(f, g['m_GameObject']).read_typetree()
        E = N = None
        for c in g['m_Component']:
            o = ref(f, c['component'])
            if o is None or o.type.value != 114: continue
            S = {x.m_Name for x in o.serialized_type.node.m_Children or []} if o.serialized_type.node else set()
            if {'heightmap', 'blendmap', 'Radius'} <= S: E = o.read_typetree()
            elif 'displayPhrase' in S and 'Tier' in S: N = o.read_typetree()
        if not E and not N: continue
        v3 = lambda v: [round(v[k], 5) for k in 'xyz']; m = {'p': q}
        if N: m |= {'nom': N['displayPhrase']['legacyEnglish'].strip(), 'carte': N['shouldDisplayOnMap'], 'sur': N['IsSafeZone'], 'demi': v3(N['Bounds']['m_Extent']), 'milieu': v3(N['Bounds']['m_Center'])}
        if E and (E['HeightMap'] or E['AlphaMap'] or E['SplatMask'] or E['TopologyMask']):
            m['terrain'] = {'taille': v3(E['size']), 'demi': v3(E['extents']), 'decale': v3(E['offset']), 'relief': E['HeightMap'], 'trous': E['AlphaMap'], 'eau': E['WaterMap'], 'matieres': E['SplatMask'], 'climats': E['BiomeMask'], 'regles': E['TopologyMask'], 'rayon': E['Radius'], 'fondu': E['Fade'], 'efface': E['RemoveExistingTopology']}
            for k in CHAMPS:
                if E[k]['guid']: veut.setdefault(E[k]['guid'], []).append((m, k))
        A = [a for a in acces(G, f, racine) if a[0] in (0, 2)]
        if A: m['acces'] = A
        L.append(m)
    # identifiant du jeu -> chemin -> image
    noms, T = {}, {}
    for n, (b, k) in list(G.where.items()):
        if noms or n.endswith(('.ress', '.resource')) or not n.startswith(('cab-', 'buildplayer-assetscene-props')) or b.nodes[k][1] < 1000: continue
        f = G.sf(n)
        for t in f.types if f else []:
            if t.node and 'prefabProperties' in {c.m_Name for c in t.node.m_Children or []}: m = next(o for o in f.objects.values() if o.serialized_type is t).read_typetree(); noms = {p['guid']: p['name'].lower() for p in [*m['guidPaths'], *m['prefabProperties']]}; break
    par = {}
    for g in veut: par.setdefault(noms.get(g), []).append(g)
    for n, (b, k) in list(G.where.items()):
        f = G.sf(n) if not n.endswith(('.ress', '.resource')) and b.nodes[k][1] > 1000 else None
        for o in f.objects.values() if f else []:
            if o.type.name != 'AssetBundle': continue
            for p, i in o.read_typetree()['m_Container']:
                for g in par.get(p.lower(), []):
                    a = ref(f, i['asset'])
                    if a is None or a.type.name != 'Texture2D' or g in T: continue
                    d = a.read_typetree(); w, h = d['m_Width'], d['m_Height']; q = d['m_TextureFormat']
                    if q in (4, 5): x = np.frombuffer(bytes(d['image data']), 'u1', w*h*4).reshape(h, w, 4); T[g] = x if q == 4 else x[..., [1, 2, 3, 0]]
                    elif q == 3: T[g] = np.concatenate([np.frombuffer(bytes(d['image data']), 'u1', w*h*3).reshape(h, w, 3), np.full((h, w, 1), 255, 'u1')], 2)
                    elif q == 1: T[g] = np.concatenate([np.zeros((h, w, 3), 'u1'), np.frombuffer(bytes(d['image data']), 'u1', w*h).reshape(h, w, 1)], 2)
                    else: T[g] = np.asarray(a.read().image.convert('RGBA'))[::-1]     # images compressées : le décodeur les rend à l'endroit, le jeu les lit de bas en haut
    for j, m in enumerate(L):
        if 'terrain' not in m: continue
        t = m['terrain']; B, t['plans'] = [], {}
        for g, U in veut.items():
            for q, k in U:
                if q is m and g in T: B.append((k, T[g]))
        # chaque image réduite à ce qu'elle dit vraiment
        deux = lambda a: (a[..., 0].astype('u2') | a[..., 2].astype('u2') << 8)
        S, pos = [], 0
        for k, a in sorted(B, key=lambda x: x[0]):
            if k in ('heightmap', 'watermap'): x = deux(a).astype('<u2')
            elif k == 'topologymap': x = a.copy().view('<u4')[..., 0]
            elif k in ('alphamap', 'blendmap'): x = a[..., 3]
            else: x = a
            o = np.ascontiguousarray(x).tobytes(); t['plans'][k] = [a.shape[0], pos, len(o)]; pos += len(o); S.append(o)
        t['fichier'] = m['p'].split('/')[-1][:-7]+'.bin'; open(f'{D}/{t["fichier"]}', 'wb').write(zlib.compress(b''.join(S), 3))
    f = f'{CACHE}/monuments.json'; json.dump({'regle': REGLE, 'version': version(), 'monuments': L}, open(f+'.partiel', 'w', encoding='utf8'), ensure_ascii=False); os.replace(f+'.partiel', f); print(len(L), 'monuments,', sum('terrain' in m for m in L), 'façonnent le terrain,', len(T), 'images')
if __name__ == '__main__': main()
