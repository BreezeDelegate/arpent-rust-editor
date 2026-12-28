// Exemple 3 : lire sans rien changer, rendre un texte, garder un fichier dans son propre dossier.
import type { Extension } from './arpent.ts';
import fs from 'node:fs'; import path from 'node:path';

export default {
  commandes: [{
    nom: 'dresser', titre: 'Bilan de la carte', description: 'Compte les objets et montre les modèles les plus utilisés. Garde le dernier bilan pour dire ce qui a changé depuis.', icone: 'list', lecture: true,
    async faire(api) {
      const r = await api.lire('carte.resume'), f = path.join(api.dossier, 'dernier.json'), avant = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; fs.writeFileSync(f, JSON.stringify({ carte: api.infos.nom, objets: r.objets }));
      const ecart = avant?.carte === api.infos.nom ? r.objets - avant.objets : 0;
      return [`${r.objets} objets de ${r.sortes} modèles.`, ...(ecart ? [`${ecart > 0 ? '+' : ''}${ecart} depuis le dernier bilan.`] : []), '', ...r.frequents.slice(0, 10).map(x => `${x.nombre} × ${x.nom.split('/').pop()!.replace('.prefab', '')}`)].join('\n');
    },
  }],
} satisfies Extension;
