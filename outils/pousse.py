"""Ce que le serveur de Rust fait pousser, lu dans le Rust installé (jamais modifié) : familles, densités, conditions de sol et de climat, modèles et leur poids.

Usage : pousse.py   écrit pousse.json dans le cache. Lié à la version du jeu, comme le catalogue."""
import json, os, sys
sys.dont_write_bytecode = True
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI); CACHE = os.environ.get('EDITEUR_CACHE') or os.path.join(ICI, '..', 'cache')
from game import Game
from indexer import noms, version
REGLE = 1       # à augmenter quand ce fichier range les choses autrement
def main():
    G = Game(); C = json.load(open(f'{CACHE}/catalogue.json')); bas = {p.lower(): p for p in C}; ref = lambda f, x: G.deref(f, (x['m_FileID'], x['m_PathID'])); gens, guid = [], {}
    for n, (b, k) in list(G.where.items()):
        if n.endswith(('.ress', '.resource')) or not n.startswith(('cab-', 'buildplayer-assetscene-props')) or b.nodes[k][1] < 1000: continue
        f = G.sf(n)
        if not f: continue
        for i, t in enumerate(f.types):
            S = {c.m_Name for c in t.node.m_Children or []} if t.node else set()
            if 'ConvarSpawnPopulations' in S: gens += [(f, o.read_typetree()) for o in f.objects.values() if o.type.value == 114 and o.type_id == i]
            elif not guid and 'prefabProperties' in S:
                m = next(o for o in f.objects.values() if o.serialized_type is t).read_typetree(); guid = {p['guid']: p['name'].lower() for p in [*m['guidPaths'], *m['prefabProperties']]}
    # plusieurs scènes ont leur liste ; celle des cartes maison et des cartes générées est la plus complète
    f, d = max(gens, key=lambda x: len(x[1]['SpawnPopulations'])); poids, L = {}, []
    def pese(p):
        s, i = C[p]; g = G.sf(s); o = g.objects[i].read_typetree(); o = o if 'm_Component' in o else ref(g, o['m_GameObject']).read_typetree()
        for c in o['m_Component']:
            q = ref(g, c['component'])
            if q and q.type.value == 114:
                x = q.read_typetree()
                if 'Priority' in x and 'Count' in x: return x['Count']
        return 1.
    for x in d['SpawnPopulations']:
        o = ref(f, x); p = o and o.read_typetree()
        if not p or p.get('_targetDensity', 0) <= 0: continue
        dos = p['ResourceFolder'].lower(); P = [guid.get(r['guid']) for r in p['ResourceList']]+([q for q in bas if q.startswith(f'assets/bundled/prefabs/autospawn/{dos}/')] if dos else []); P = sorted({bas[q] for q in P if q in bas})
        for q in P: poids.setdefault(q, round(pese(q), 3))
        F = p['Filter']; L.append(dict(nom=p['m_Name'], densite=p['_targetDensity'], sol=F['SplatType'], climat=F['BiomeType'], un=F['TopologyAny'], tous=F['TopologyAll'], sauf=F['TopologyNot'], seuil=p['FilterCutoff'], rayon=p['FilterRadius'], groupe=[p['ClusterSizeMin'], p['ClusterSizeMax'], p['ClusterDithering']], filtre=p['ScaleWithSpawnFilter'], grand=p['ScaleWithLargeMaps'], droit=1-p['AlignToNormal'], eau=p['MaxDistanceFromWater'], essais=p['SpawnAttemptsInitial'], modeles=[[q, poids[q]] for q in P]))
    t = f'{CACHE}/pousse.json'; json.dump(dict(regle=REGLE, version=version(), familles=L), open(t+'.partiel', 'w', encoding='utf8'), ensure_ascii=False); os.replace(t+'.partiel', t); print(f'{len(L)} familles, {len(poids)} modèles')
if __name__ == '__main__': main()
