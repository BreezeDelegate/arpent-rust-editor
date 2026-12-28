"""Prépare des objets pour l'éditeur : lit leur modèle dans le jeu installé, puis les ajoute au paquet. Appelé par l'éditeur.
Usage : preparer.py LISTE.json    ({chemin: nombre}). Les modèles lus dans une autre version du jeu sont relus.
Tout se passe sous verrou : deux éditeurs ouverts attendent leur tour, et rien n'est refait si c'est déjà prêt."""
import json, os, sys, time
sys.dont_write_bytecode = True; sys.stdout.reconfigure(encoding='utf8'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from empaqueter import C, FORMAT, S, cle, ecrit, empaquete, lis, verrouille
def main():
    veut = {k.lower(): v for k, v in json.load(open(sys.argv[1], encoding='utf8')).items()}; h = verrouille()
    f = f'{C}/prefabs.json'; tous = {k.lower(): v for k, v in lis(f, {}).items()}; v = json.load(open(f'{C}/catalogue-complet.json', encoding='utf8'))['version']; fv = f'{C}/version-modeles.json'; vm = lis(fv, {}); neuf = False
    if lis(f'{S}/paquet.json', {}).get('format') != FORMAT:       # paquet d'avant : relire ce qui se montre autrement
        for x in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'coeur', 'vie.json'), encoding='utf8')):
            if x.get('donne') and vm.pop(x['p'], None): print('à relire', x['p'].split('/')[-1], flush=True)
        nus = set()                                                # matières lues avant qu'on montre leur grain fin
        for n in os.listdir(f'{C}/mat') if os.path.isdir(f'{C}/mat') else []:
            d = lis(f'{C}/mat/{n}', {}); t, l = d.get('tex', {}), d.get('flt', {})
            if any(l.get(q, 0) and x in t and not os.path.exists(f'{C}/tex/{t[x][0]}') for q, x in (('_DetailLayer', '_DetailAlbedoMap'), ('_DetailLayer', '_DetailNormalMap'), ('_SecondaryDetailLayer', '_SecondaryDetail_AlbedoMap'))): nus.add(n[:-5])
        for p in list(vm) if nus else []:
            if any(m[4] in nus for m in lis(f'{C}/pieces/{cle(p)}.json', {}).get('morceaux', [])): del vm[p]
        for n in nus: os.remove(f'{C}/mat/{n}.json')
        for p in [p for p in vm if '/autospawn/resource/v3_' in p]:   # arbres et buissons lus avant qu'on suive leur arbre source
            if not lis(f'{C}/pieces/{cle(p)}.json', {}).get('morceaux') and vm.pop(p, None): print('à relire', p.split('/')[-1], flush=True)
    tous.update({k: max(n, tous.get(k, 0)) for k, n in veut.items()}); a = [p for p in sorted(tous) if vm.get(p) != v]
    if a:
        import extraire
        if any(p in vm for p in a) or not vm:                    # le jeu a changé : matières et images aussi
            for d in ('mat', 'tex'):
                for n in os.listdir(f'{C}/{d}'): os.remove(f'{C}/{d}/{n}')
            a = sorted(tous); neuf = True
        t = time.time()
        for i, p in enumerate(a):
            try: r = extraire.prefab(p)
            except (OSError, MemoryError): raise                 # disque plein, mémoire pleine : ce n'est pas la faute de l'objet, on le relira
            except Exception as e: r = 'ERREUR '+repr(e)[:150]; ecrit(f'{C}/pieces/{extraire.cle(p)}.json', dict(path=p, morceaux=[], erreur=r))
            vm[p] = v; print(f'{i+1}/{len(a)}', p.split('/')[-1], '|', r, flush=True)
            if time.time()-t > 10: ecrit(fv, vm); t = time.time()     # fermé en route : on reprendra ici
        ecrit(f, tous); ecrit(fv, vm)
        import gc; extraire.G = None; extraire._mesh.clear(); extraire._mat.clear(); gc.collect()   # les fichiers du jeu ne servent plus : la suite a besoin de la mémoire
    print('images', flush=True); empaquete(v, neuf)
if __name__ == '__main__': main()     # les programmes d'aide relisent ce fichier sans le lancer
