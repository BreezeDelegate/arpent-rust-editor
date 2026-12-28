"""Relève les prises de chaque appareil du jeu (électricité, eau, mécanique, tuyaux) dans coeur/prises.json. À relancer après une grosse mise à jour de Rust : 20 secondes.
Usage : .venv/Scripts/python.exe outils/prises.py"""
import sys, json, os, struct; sys.dont_write_bytecode = True; ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from game import *; from UnityPy.enums import ClassIDType as C
G = Game(); CAT = json.load(open(ICI+'/../cache/catalogue.json')); par = {}; R = {}
SOURCES = {'ElectricGenerator', 'SolarPanel', 'ElectricBattery', 'ElectricWindmill', 'ElectricWaterWheel', 'FuelGenerator', 'BiofuelGenerator', 'PowergridIOAccessPoint'}   # font du courant
for p, (s, i) in CAT.items():
    if '/vehicles/' not in p and '/ch47/' not in p and not any(x in p.split('/')[-1] for x in ('.io.prefab', 'ioent', 'io.entity')): par.setdefault(s, {})[i] = p      # pièces internes : le jeu les ajoute lui-même
def noms(n, s):
    s.add(n.m_Name); [noms(k, s) for k in n.m_Children]; return s
for s, L in par.items():
    f = G.sf(s)
    if not f: continue
    T = {id(t) for t in f.types if t.node and {'inputs', 'outputs', 'handlePosition', 'niceName'} <= noms(t.node, set())}
    if T:
        de = {struct.unpack_from('<q', bytes(o.get_raw_data()[:12]), 4)[0]: pid for pid, o in f.objects.items() if o.type == C.Transform}
        for o in f.objects.values():
            if o.type != C.MonoBehaviour or id(o.serialized_type) not in T: continue
            q = o.read_typetree(); t = de.get(q['m_GameObject']['m_PathID'])
            if t not in L or not (q['inputs'] or q['outputs']): continue
            c = G.deref(f, (q['m_Script']['m_FileID'], q['m_Script']['m_PathID'])); c = c.read_typetree()['m_ClassName'] if c else ''
            pr = lambda S: [[x['niceName'].strip(), x['type'], [round(x['handlePosition'][a], 3) for a in 'xyz'], *([1] if x['rootConnectionsOnly'] else [])] for x in S]
            R[L[t]] = dict(**({'g': 1} if c in SOURCES else {}), e=pr(q['inputs']), s=pr(q['outputs']))
    G.open_.pop(s.lower(), None)
with open(ICI+'/../coeur/prises.json', 'w', encoding='utf8', newline='\n') as h: h.write('{\n'+',\n'.join(json.dumps(k)+': '+json.dumps(R[k], ensure_ascii=False, separators=(',', ':')) for k in sorted(R))+'\n}\n')
print(len(R), 'appareils')
