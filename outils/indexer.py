"""Refait le catalogue depuis le Rust installé : tous les objets, leur numéro, leur nom français, leur rubrique, et ceux des packs payants.
Lié à la version du jeu (numéro Steam) : l'éditeur le refait quand le jeu change. Rien n'est repris d'un ancien catalogue."""
import json, os, re, struct, sys, time, hashlib, collections
sys.dont_write_bytecode = True; sys.stdout.reconfigure(encoding='utf8')
from game import *
from mots import ANGLAIS, nomme
from UnityPy.enums import ClassIDType as C
ICI = os.path.dirname(os.path.abspath(__file__)); CACHE = os.environ.get('EDITEUR_CACHE') or os.path.join(ICI, '..', 'cache')
numero = lambda p: struct.unpack('<I', hashlib.md5(p.lower().encode()).digest()[:4])[0]    # le jeu numérote ses objets ainsi
def version():
    t = open(f'{ROOT}/../../../appmanifest_252490.acf', encoding='utf8').read(); return re.search(r'"buildid"\s+"(\d+)"', t)[1]
def noms(n, S): S.add(n.m_Name); [noms(c, S) for c in n.m_Children]; return S
# choses qui existent dans le jeu mais qui n'ont pas de sens posées sur une carte
HORS = re.compile(r'/ui/|\.ui\.|/fx/|effects?/|viewmodel|/vm_|\.worldmodel|/clothes/|/clothing/|\.item\.prefab|automatedtest|/system/|/skin|/gestures|/engine/|_gib|/gibs|gib\.|/weapon mods/|/ammo/|\.weapon\.prefab|\.entity\.prefab$(?<!deployed\.prefab).*weapons|/sound|/audio|/camera|instrument|/missions/|/debug|/tests?/|/wip/')
def main():
    G = Game(); t = time.time(); cat, compte, items, manif, gu = {}, {}, [], None, {}
    # 1. le manifeste du jeu : la liste des objets que le jeu sait poser depuis une carte
    for n, (b, k) in G.where.items():
        if n.endswith(('.ress', '.resource')) or b.nodes[k][1] < 1000 or not n.startswith('cab-'): continue
        f = G.sf(n)
        for ty in f.types:
            if ty.node and 'pooledStrings' in noms(ty.node, set()): manif = next(o for o in f.objects.values() if o.serialized_type is ty).read_typetree()
        if manif: break
    connus = {p['name'].lower() for p in manif['prefabProperties']}; ent = {e.lower() for e in manif['entities']}; gu = {p['guid']: p['name'].lower() for p in manif['prefabProperties']}; gu.update({p['guid']: p['name'].lower() for p in manif['guidPaths'] if p['name'].endswith('.prefab')}); G.open_.clear()
    # 2. chaque scène d'objets : racines, puis ce que contient chaque objet
    for s in json.load(open(ROOT+'/AssetSceneManifest.json'))['Scenes']:
        n = 'BuildPlayer-'+s['Name']
        if n.lower() not in G.where: continue
        f = G.sf(n); pere, go2t, vus = {}, {}, []
        for pid, o in f.objects.items():
            if o.type in (C.Transform, C.RectTransform):
                r = bytes(o.get_raw_data()); k = struct.unpack_from('<i', r, 52)[0]; go = struct.unpack_from('<q', r, 4)[0]; pere[pid] = struct.unpack_from('<q', r, 56+12*k+4)[0]; go2t[go] = pid
                if not pere[pid]:
                    g = bytes(f.objects[go].get_raw_data()); p = 4+12*struct.unpack_from('<i', g, 0)[0]+4; z = struct.unpack_from('<i', g, p)[0]; cat[g[p+4:p+4+z].decode('utf8', 'replace').lower()] = [n, pid]
            elif o.type in (C.MeshRenderer, C.SkinnedMeshRenderer, C.Light, C.ParticleSystem): vus.append((o.type.name, struct.unpack_from('<q', bytes(o.get_raw_data()[:12]), 4)[0]))
        rac = {}
        def racine(t):
            L = []
            while t not in rac and pere.get(t): L.append(t); t = pere[t]
            r = rac.get(t, t)
            for x in L: rac[x] = r
            return r
        for nom, go in vus:
            t0 = go2t.get(go)
            if t0: compte.setdefault((n, racine(t0)), collections.Counter())[nom] += 1
        # articles du jeu : lesquels sont payants, et quel objet ils posent
        T = {id(ty): noms(ty.node, set()) for ty in f.types if ty.node}
        td = [ty for ty in f.types if 'steamDlc' in T.get(id(ty), ())]; tp = [ty for ty in f.types if {'entityPrefab', 'showCrosshair', 'UnlockAchievement'} <= T.get(id(ty), set())]
        if td:
            dep = {}
            for o in f.objects.values():
                if any(o.serialized_type is x for x in tp): q = o.read_typetree(); dep.setdefault(q['m_GameObject']['m_PathID'], []).append(q['entityPrefab']['guid'])
            for o in f.objects.values():
                if any(o.serialized_type is x for x in td):
                    q = o.read_typetree(); items.append(dict(court=q['shortname'], nom=q['displayName']['legacyEnglish'], dlc=bool(q['steamDlc']['m_PathID']), boutique=bool(q['steamItem']['m_PathID']) or bool(q['isRedirectOf']['m_PathID']), poses=[gu.get(g) for g in dep.get(q['m_GameObject']['m_PathID'], [])], monde=gu.get(q['worldModelPrefab']['guid'])))
        G.open_.pop(n.lower(), None)
    paye = {}; libre = set()
    for i in items:
        for p in filter(None, i['poses']):
            if i['dlc'] or i['boutique']: paye.setdefault(p, ('pack payant' if i['dlc'] else 'boutique', i['nom']))
            else: libre.add(p)
    liste = []
    for p, (s, pid) in cat.items():
        if not p.endswith('.prefab'): continue
        c = compte.get((s, pid), {}); nom, rub = nomme(p); forme = c.get('MeshRenderer', 0)+c.get('SkinnedMeshRenderer', 0); d = dict(p=p, id=numero(p), nom=nom, rub=rub, f=forme)
        if c.get('Light'): d['l'] = c['Light']
        if c.get('ParticleSystem'): d['e'] = c['ParticleSystem']
        if p in ent: d['v'] = 1                                          # vivant : le jeu le gère (coffre, porte, personnage...)
        if p in paye and p not in libre: d['paye'] = paye[p]
        elif re.search(r'_dlc/|[_/.]dlc[_/.]', p): d['paye'] = ('pack payant', 'rangé dans un dossier de pack')
        if p not in connus: d['x'] = 'inconnu du jeu'                    # le jeu ne saurait pas le charger depuis une carte
        elif re.search(r'_lod_?\d+\.prefab|_lod\d', p): d['x'] = 'version lointaine d’un autre objet'
        elif HORS.search(p) and not re.search(r'/fx/.*(fire|smoke|fume|steam|fog|dust|ember)|smoke_volcano|fire_static', p): d['x'] = 'pas fait pour être posé'
        elif 'palm_tree' in p and p.endswith('_entity.prefab'): d['f'] = 1        # le jeu ajoute le modèle lui-même
        elif not forme and not c.get('Light') and not c.get('ParticleSystem'): d['x'] = 'invisible'
        liste.append(d)
    liste.sort(key=lambda d: d['p']); b = version(); R = dict(version=b, date=time.strftime('%Y-%m-%d %H:%M'), objets=liste, en=ANGLAIS)
    json.dump(cat, open(f'{CACHE}/catalogue.json', 'w')); json.dump(R, open(f'{CACHE}/catalogue-complet.json.partiel', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); os.replace(f'{CACHE}/catalogue-complet.json.partiel', f'{CACHE}/catalogue-complet.json')
    # tous les numéros que le jeu connaît, et le chemin de ceux qu'il a perdus depuis : une carte ancienne peut s'en servir
    f = f'{CACHE}/numeros.json'; jeu = {str(numero(p)): p for p in connus if p.endswith('.prefab')}; av = json.load(open(f, encoding='utf8')) if os.path.exists(f) else dict(jeu={}, anciens={}); ids = {n: g for g, n in gu.items()}; guids = {k: ids[p] for k, p in jeu.items() if p in ids}
    anciens = {k: v for k, v in {**av['anciens'], **av['jeu']}.items() if k not in jeu}; ag = {k: g for k, g in {**av.get('guidsAnciens', {}), **av.get('guids', {})}.items() if k in anciens}   # l'identifiant fixe d'un objet : il suit l'objet quand Rust le renomme
    json.dump(dict(version=b, jeu=jeu, anciens=anciens, guids=guids, guidsAnciens=ag), open(f+'.partiel', 'w', encoding='utf8'), separators=(',', ':')); os.replace(f+'.partiel', f)
    pos = [d for d in liste if 'x' not in d]; print(json.dumps(dict(version=b, tous=len(liste), posables=len(pos), payants=sum('paye' in d for d in pos), ecartes=collections.Counter(d['x'] for d in liste if 'x' in d), rubriques=collections.Counter(d['rub'] for d in pos), articles=len(items), numeros_uniques=len({d['id'] for d in liste}) == len(liste), secondes=round(time.time()-t, 1)), ensure_ascii=False, indent=1))
if __name__ == '__main__': main()
