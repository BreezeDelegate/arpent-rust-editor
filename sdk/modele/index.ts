import type { Extension, V3 } from './arpent.ts';

export default {
  commandes: [{
    nom: 'poser', titre: 'Poser un tonneau', description: 'Pose un tonneau à l’endroit choisi. Un exemple à remplacer.', icone: 'barrel',
    parametres: { ou: { type: 'point', titre: 'Où' }, angle: { type: 'nombre', titre: 'Angle', defaut: 0, min: 0, max: 360, unite: '°' } },
    async faire(api, r: { ou: V3; angle: number }) {
      const [tonneau] = (await api.lire('catalogue.chercher', { texte: 'tonneau bois', max: 1 })).objets;
      api.modifier('objet.ajouter', { chemin: tonneau.chemin, position: r.ou, rotation: [0, r.angle, 0], poser: true });
      return `${tonneau.nom} posé.`;
    },
  }],
} satisfies Extension;
