"""Le sol du jeu, lu dans le Rust installé (jamais modifié) : les huit images de sol, leur relief fin, et la couleur que chaque climat leur donne.

Rust range tout cela dans une fiche « Terrain4 ». Chaque image de couleur porte en plus un axe du relief ; l'image de relief porte l'autre axe, la hauteur, la brillance et les creux.
Usage : sol.py DOSSIER   écrit DOSSIER/sol/c0..7.png, r0..7.png et sol.json"""
import json, os, sys, time
sys.dont_write_bytecode = True
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
import numpy as np, texture2ddecoder as D
from PIL import Image
CLIMATS = ('Arid', 'Temperate', 'Tundra', 'Arctic', 'Jungle'); REGLE = 1       # à augmenter quand ce fichier range les choses autrement

def signature():
    from game import ROOT
    return [REGLE]+[[os.path.getsize(p), int(os.path.getmtime(p))] for p in (f'{ROOT}/terrain/temperate.bundle', f'{ROOT}/shared/content.bundle')]
def fiche(G):
    """La fiche « Terrain4 » : retrouvée par sa forme et son nom, pas par un numéro qui changerait à chaque mise à jour."""
    def noms(n, d=0):
        for c in n.m_Children or []:
            yield c.m_Name
            if d < 4: yield from noms(c, d+1)
    for n, (b, _) in list(G.where.items()):
        if '.res' in n or not n.startswith('cab-') or 'content.bundle' not in b.f.name: continue
        f = G.sf(n); bons = {k for k, t in enumerate(f.types) if t.class_id == 114 and t.node and {'AridColor', 'SplatTiling'} <= set(noms(t.node))}
        if not bons: continue
        for o in f.objects.values():
            if o.type.value == 114 and o.type_id in bons:
                d = o.read_typetree()
                if d['m_Name'] == 'Terrain4': return d
    raise SystemExit('La fiche du sol est introuvable dans Rust')
def images(G, chemin):
    """Une pile d'images du jeu, première taille seulement."""
    for n, (b, _) in G.where.items():
        if '.res' in n or 'temperate.bundle' not in b.f.name: continue
        f = G.sf(n)
        for o in f.objects.values():
            if o.type.value != 142: continue
            for k, v in o.read_typetree()['m_Container']:
                if k.lower() != chemin.lower(): continue
                t = G.deref(f, (v['asset']['m_FileID'], v['asset']['m_PathID'])).read_typetree(); z = t['m_StreamData']; c = t['m_Width']; q = os.path.basename(z['path']).lower()
                x = bytes(G.where[q][0].read(G.where[q][1], z['offset'], z['size'])) if z['size'] else bytes(t['image data']); p = len(x)//t['m_Depth']
                if t['m_Format'] not in (100, 101): raise SystemExit(f"Images du sol dans un format nouveau : {t['m_Format']}")
                return [np.frombuffer(D.decode_bc3(x[i*p:i*p+c*c], c, c), 'u1').reshape(c, c, 4)[..., [2, 1, 0, 3]] for i in range(t['m_Depth'])]
    raise SystemExit(f'Image du sol introuvable : {chemin}')
def prepare(cache, G=None):
    """Rend les réglages du sol ; ne relit Rust que s'il a changé."""
    s, f = signature(), f'{cache}/sol/sol.json'
    try:
        d = json.load(open(f))
        if d['signature'] == s: return d
    except (OSError, ValueError, KeyError): pass
    if G is None:
        from game import Game
        G = Game()
    c = fiche(G); os.makedirs(f'{cache}/sol', exist_ok=True); A, N = (images(G, c[k][0]['_path']) for k in ('AlbedoArrays', 'NormalArrays')); r4 = lambda v: [round(v[k], 4) for k in 'rgba']
    for k, (a, n) in enumerate(zip(A, N)):
        Image.fromarray(np.dstack([a[..., :3], n[..., 1]])).resize((1024, 1024), Image.BOX).save(f'{cache}/sol/c{k}.png', compress_level=1)                       # couleur, hauteur
        Image.fromarray(np.dstack([a[..., 3], n[..., 3], n[..., 0], n[..., 2]])).resize((1024, 1024), Image.BOX).save(f'{cache}/sol/r{k}.png', compress_level=1)     # relief x, relief y, brillance, creux
    d = dict(signature=s, sols=[dict(nom=x['Name'], tuile=round(x['SplatTiling'], 4), loin=[round(x[k], 4) for k in ('UVMIXMult', 'UVMIXStart', 'UVMIXDist')], climats=[dict(couleur=r4(x[b+'Color']), dessus=r4(x[b+'Overlay']['Color']), regle=[round(x[b+'Overlay'][k], 4) for k in ('Smoothness', 'NormalIntensity', 'BlendFactor', 'BlendFalloff')]) for b in CLIMATS]) for x in c['Splats']])
    json.dump(d, open(f+'.neuf', 'w')); os.replace(f+'.neuf', f); return d
if __name__ == '__main__':
    t = time.time(); d = prepare(sys.argv[1]); print(len(d['sols']), 'sols', [x['nom'] for x in d['sols']], round(time.time()-t, 1), 's')
