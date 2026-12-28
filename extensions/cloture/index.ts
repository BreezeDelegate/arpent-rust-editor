// Exemple 1 : deux endroits montrés dans la vue, une rangée d'objets entre les deux.
import type { Extension, V3 } from './arpent.ts';

export default {
  commandes: [{
    nom: 'tendre', titre: 'Tendre une clôture', description: 'Pose une rangée de panneaux bout à bout entre deux endroits. Chaque panneau suit la hauteur du sol.', icone: 'fence',
    parametres: {
      debut: { type: 'point', titre: 'Début' }, fin: { type: 'point', titre: 'Fin' },
      modele: { type: 'texte', titre: 'Panneau', aide: 'cherché dans la bibliothèque', defaut: 'wooden_fence_300' },
    },
    async faire(api, r: { debut: V3; fin: V3; modele: string }) {
      const dx = r.fin[0] - r.debut[0], dz = r.fin[2] - r.debut[2], longueur = Math.hypot(dx, dz); if (longueur < 1) throw new Error('Les deux endroits sont trop proches.');
      const p = (await api.lire('catalogue.chercher', { texte: r.modele, max: 20 })).objets.find(o => !o.paye); if (!p) throw new Error(`Aucun panneau gratuit ne correspond à « ${r.modele} ».`);
      const pas = p.taille ? Math.max(p.taille[0], p.taille[2]) : 3, surX = !p.taille || p.taille[0] >= p.taille[2], n = Math.max(1, Math.round(longueur / pas)); if (n > 400) throw new Error(`Il faudrait ${n} panneaux : 400 au plus.`);
      const angle = surX ? -Math.atan2(dz, dx) * 180 / Math.PI : Math.atan2(dx, dz) * 180 / Math.PI;
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, x = r.debut[0] + dx * t, z = r.debut[2] + dz * t, sol = await api.lire('sol.lire', { point: [x, z] });
        api.modifier('objet.ajouter', { chemin: p.chemin, position: [x, sol.hauteur, z], rotation: [0, angle, 0] });
      }
      return `${n} panneau${n > 1 ? 'x' : ''} sur ${Math.round(longueur)} m.`;
    },
  }],
} satisfies Extension;
