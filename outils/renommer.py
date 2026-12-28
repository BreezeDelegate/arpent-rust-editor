"""Remet les noms français et les rubriques du catalogue à jour quand mots.py a changé. Le jeu n'est pas relu : moins d'une seconde."""
import json, os, sys
sys.dont_write_bytecode = True
from mots import ANGLAIS, nomme
f = os.path.join(os.environ.get('EDITEUR_CACHE') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache'), 'catalogue-complet.json')
R = json.load(open(f, encoding='utf8'))
for d in R['objets']: d['nom'], d['rub'] = nomme(d['p'])
R['en'] = ANGLAIS
json.dump(R, open(f+'.partiel', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); os.replace(f+'.partiel', f)
