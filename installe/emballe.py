"""Fabrique ce qu'on donne aux gens : l'installateur et la version portable. Rien n'est téléchargé, tout vient de ce PC.
Usage : emballe.py [DOSSIER_DE_SORTIE]    (par défaut : installe/sortie)"""
import json, os, re, shutil, subprocess, sys, zipfile, hashlib, time
sys.stdout.reconfigure(encoding='utf8'); t0 = time.time(); R = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); S = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'installe', 'sortie')); NOM = 'Arpent Rust Editor'
V = json.load(open(f'{R}/package.json', encoding='utf8'))['version']; D = f'{S}/{NOM}'; shutil.rmtree(D, ignore_errors=True); os.makedirs(f'{D}/moteur'); A = f'{D}/app'; os.makedirs(A)
NODE = subprocess.run(['node', '-p', 'process.execPath'], capture_output=True, text=True, check=True).stdout.strip(); PYB = re.search(r'^home = (.+)$', open(f'{R}/.venv/pyvenv.cfg', encoding='utf8').read(), re.M)[1].strip(); SP = f'{R}/.venv/Lib/site-packages'
sans = shutil.ignore_patterns('__pycache__', '*.pyc', 'donnees', 'actives.json*')
# 1. le programme : seulement ce que git connaît
suivis = subprocess.run(['git', '-C', R, '-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard', 'coeur', 'vue', 'langues', 'sdk', 'reglages', 'export', 'extensions', 'outils'], capture_output=True, text=True, encoding='utf8', check=True).stdout.split('\n')
HORS = {'outils/lister.py', 'outils/apprendre.ts', 'outils/textes.cjs', 'outils/icones.py', 'outils/genere-sdk.ts', 'langues/sans-traduction.json'}
for f in filter(None, suivis):
    if f in HORS or not os.path.exists(f'{R}/{f}'): continue
    os.makedirs(os.path.dirname(f'{A}/{f}'), exist_ok=True); shutil.copyfile(f'{R}/{f}', f'{A}/{f}')
json.dump({'name': 'arpent-rust-editor', 'private': True, 'type': 'module', 'version': V}, open(f'{A}/package.json', 'w'))
# 2. les bibliothèques JavaScript utiles à l'usage, pas celles du développement
L = json.load(open(f'{R}/package-lock.json', encoding='utf8'))['packages']; notices = []
def licence(titre, dossier, sorte=''):
    T = [];
    for r, ds, fs in os.walk(dossier):
        ds[:] = [x for x in ds if x != 'node_modules']
        for f in fs:
            if re.match(r'(licen[cs]e|copying|notice)', f, re.I) and not f.endswith(('.py', '.js', '.ts')): T.append(open(f'{r}/{f}', encoding='utf8', errors='replace').read().strip())
    notices.append((titre, sorte, '\n\n'.join(dict.fromkeys(T))))
for k, v in sorted(L.items()):
    if not k or v.get('dev') or not os.path.isdir(f'{R}/{k}'): continue
    shutil.copytree(f'{R}/{k}', f'{A}/{k}', ignore=lambda d, n: [x for x in n if x == 'node_modules' or x.endswith(('.map', '.md', '.markdown', '.d.ts', '.d.cts', '.d.mts')) or x in ('test', 'tests', '__tests__', '.github', 'src' if 'zod' in k else '')], dirs_exist_ok=True); licence(f"{k.split('node_modules/')[-1]} {v['version']}", f'{R}/{k}', v.get('license', ''))
# 3. les moteurs
shutil.copyfile(NODE, f'{D}/moteur/arpent-moteur.exe'); P = f'{A}/python'; os.makedirs(P)
for f in ('python.exe', 'python3.dll', 'python312.dll', 'vcruntime140.dll', 'vcruntime140_1.dll'): shutil.copyfile(f'{PYB}/{f}', f'{P}/{f}')
shutil.copytree(f'{PYB}/DLLs', f'{P}/DLLs', ignore=lambda d, n: [x for x in n if re.search(r'test|tcl|tk|\.ico|\.cat|_msi|sqlite|winsound', x, re.I)])
shutil.copytree(f'{PYB}/Lib', f'{P}/Lib', ignore=lambda d, n: [x for x in n if x in ('__pycache__', 'test', 'tests', 'idlelib', 'tkinter', 'turtledemo', 'ensurepip', 'lib2to3', 'site-packages', 'pydoc_data', 'venv', 'sqlite3', 'msilib', 'turtle.py')])
Q = f'{P}/Lib/site-packages'; os.makedirs(Q); PAQUETS = {'UnityPy': 'UnityPy', 'numpy': 'numpy', 'numpy.libs': None, 'PIL': 'pillow', 'lz4': 'lz4', 'etcpak': 'etcpak', 'texture2ddecoder': 'texture2ddecoder', 'astc_encoder': 'astc_encoder_py', 'archspec': 'archspec', 'attr': 'attrs', 'attrs': 'attrs', 'fsspec': 'fsspec', 'tpk_ar': 'tpk_ar'}
tous = os.listdir(SP)
for p, dist in PAQUETS.items():
    shutil.copytree(f'{SP}/{p}', f'{Q}/{p}', ignore=lambda d, n: [x for x in n if x == '__pycache__' or x in ('tests', 'test', 'f2py', '_pyinstaller') and not d.endswith('_core') or x.endswith(('.pyi', '.lib', '.a'))])
    if dist and dist != 'attrs' or p == 'attrs': i = next(x for x in tous if x.lower().startswith(dist.lower()+'-') and x.endswith('.dist-info')); licence(i[:-10].replace('-', ' '), f'{SP}/{i}')
for x in tous:
    if re.match(r'_?brotli.*\.(py|pyd)$', x, re.I): shutil.copyfile(f'{SP}/{x}', f'{Q}/{x}')
i = next(x for x in tous if x.lower().startswith('brotli-')); licence('brotli', f'{SP}/{i}')
# le son du jeu ne sert pas : sa bibliothèque (FMOD) est propriétaire, on ne la redistribue pas
open(f'{Q}/fmod_toolkit.py', 'w').write('def _absent(*a, **k): raise RuntimeError("audio is not included")\nraw_to_wav = subsound_to_wav = _absent\n')
licence('Python 3.12', PYB) if False else notices.append(('Python 3.12', 'PSF', open(f'{PYB}/LICENSE.txt', encoding='utf8', errors='replace').read()))
notices.append(('Node.js '+subprocess.run([NODE, '-v'], capture_output=True, text=True).stdout.strip(), 'MIT', 'Copyright Node.js contributors. All rights reserved.\nhttps://github.com/nodejs/node/blob/main/LICENSE'))
notices.append(('Lucide icons', 'ISC', next((open(f'{R}/vue/{f}', encoding='utf8').read() for f in os.listdir(f'{R}/vue') if 'LICENCE-ICONES' in f), 'https://lucide.dev/license')))
notices.append(('Roboto Condensed', 'SIL Open Font License 1.1 / Apache 2.0', 'Copyright The Roboto Project Authors. https://github.com/googlefonts/roboto-classic'))
muets = [t for t, s, x in notices if not x]; open(f'{D}/LICENCES.txt', 'w', encoding='utf8').write('Arpent Rust Editor includes the following open source components.\n\n'+'\n\n'.join(f'{"="*70}\n{t}   {s}\n{"="*70}\n{x or "See the component\'s web page."}' for t, s, x in notices)); print('sans texte de licence :', muets)
# 4. les mots pour la personne
open(f'{D}/LISEZMOI.txt', 'w', encoding='utf-8-sig', newline='\r\n').write(f'''Arpent Rust Editor {V}
Éditeur de cartes gratuit pour Rust. Outil non officiel, sans lien avec Facepunch.

Il faut : Windows 10 ou 11 en 64 bits, Rust installé avec Steam, Microsoft Edge (déjà dans Windows) ou Chrome, et environ 10 Go libres : les objets lus dans ton jeu sont gardés pour s'ouvrir vite ensuite.
Ouvrir : double-clic sur « Arpent Rust Editor ». La première ouverture lit les objets de ton jeu, compte une minute ou deux. Le premier grand monument de chaque sorte prend aussi un peu de temps, une seule fois.
Windows peut dire que l'éditeur est inconnu : « Informations complémentaires », puis « Exécuter quand même ».

Ta carte d'origine n'est jamais modifiée : enregistrer crée toujours un nouveau fichier.
Rien n'est envoyé sur internet : tout reste sur ton PC.
Connecter une IA (Claude, ou une autre qui parle MCP) : bouton IA, en haut à droite.
''')
open(f'{D}/README.txt', 'w', encoding='utf-8-sig', newline='\r\n').write(f'''Arpent Rust Editor {V}
Free map editor for Rust. Unofficial tool, not affiliated with Facepunch.

You need: 64-bit Windows 10 or 11, Rust installed through Steam, Microsoft Edge (included in Windows) or Chrome, and about 10 GB free: objects read from your game are kept so they open fast later.
Start: double-click "Arpent Rust Editor". The first start reads the objects from your game, allow a minute or two. The first large monument of each kind also takes a little while, only once.
Windows may say the app is unrecognized: "More info", then "Run anyway".

Your original map is never changed: saving always creates a new file.
Nothing is sent over the internet: everything stays on your PC.
Connect an AI (Claude, or any other that speaks MCP): AI button, top right.
''')
# 5. l'icône, le lanceur, l'installateur
sys.path.insert(0, SP)
from PIL import Image, ImageDraw
g = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); d = ImageDraw.Draw(g); d.rounded_rectangle((32, 32, 992, 992), 200, (38, 38, 38, 255)); q = lambda P: [(x*36+80, y*36+60) for x, y in P]; d.polygon(q([(3, 20), (9, 8), (13, 15), (16, 11), (21, 20)]), (217, 128, 58, 255)); ico = f'{S}/arpent.ico'; g.save(ico, sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
CSC = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe'; W = CSC.rsplit('/', 1)[0]
def compile(src, sortie, *plus):
    f = f'{S}/{src}'; v = V if V.count('.') == 3 else V+'.0'; open(f, 'w', encoding='utf-8-sig').write(open(f'{R}/installe/{src}', encoding='utf8').read().replace('VERSION', v)); w = lambda p: p.replace('/', os.sep); r = subprocess.run([CSC, '/nologo', '/target:winexe', '/platform:x64', '/optimize+', f'/win32icon:{w(ico)}', f'/out:{w(sortie)}', '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll', *map(str, plus), w(f)], cwd=S, capture_output=True, text=True, errors='replace'); os.remove(f); assert r.returncode == 0, r.stdout
compile('Lanceur.cs', f'{D}/{NOM}.exe')
def zippe(f, racine, portable):
    with zipfile.ZipFile(f, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for r, _, fs in os.walk(D):
            for x in fs: z.write(f'{r}/{x}', racine+os.path.relpath(f'{r}/{x}', D).replace(os.sep, '/'))
        if portable: z.writestr(racine+'portable.txt', 'Tant que ce fichier est là, tout reste dans ce dossier.\nWhile this file is here, everything stays in this folder.\n')
from concurrent.futures import ThreadPoolExecutor
port, cont = f'{S}/ArpentRustEditor-{V}-portable.zip', f'{S}/contenu.zip'
with ThreadPoolExecutor(2) as T: list(T.map(lambda a: zippe(*a), [(port, NOM+'/', True), (cont, '', False)]))
inst = f'{S}/ArpentRustEditor-{V}-installer.exe'; compile('Installeur.cs', inst, '/resource:'+cont.replace('/', os.sep)+',contenu'); os.remove(cont); mo = lambda f: round(os.path.getsize(f)/1e6)
print(f'dossier {round(sum(os.path.getsize(os.path.join(r, x)) for r, _, fs in os.walk(D) for x in fs)/1e6)} Mo, portable {mo(port)} Mo, installateur {mo(inst)} Mo, {time.time()-t0:.0f} s')
for f in (port, inst): print(hashlib.sha256(open(f, 'rb').read()).hexdigest(), os.path.basename(f))
