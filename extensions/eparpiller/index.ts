// Exemple 2 : les objets choisis, du hasard qu'on peut refaire, et un long calcul qui dit où il en est.
import type { Extension, V3 } from './arpent.ts';

/** Un hasard qui redonne la même chose avec le même numéro. */
const hasard = (n: number) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export default {
  commandes: [{
    nom: 'semer', titre: 'Éparpiller des copies', description: 'Sème des copies des objets choisis autour d’un endroit, tournées au hasard et bien posées sur le sol.', icone: 'shapes',
    parametres: {
      objets: { type: 'objets', titre: 'Objets à copier' }, centre: { type: 'point', titre: 'Autour de' },
      nombre: { type: 'nombre', titre: 'Combien', defaut: 20, min: 1, max: 500, entier: true }, rayon: { type: 'nombre', titre: 'Rayon', defaut: 20, min: 1, max: 200, unite: 'm' },
      ecart: { type: 'nombre', titre: 'Écart entre deux', defaut: 2, min: 0, max: 50, unite: 'm' }, pente: { type: 'nombre', titre: 'Pente au plus', defaut: 25, min: 0, max: 90, unite: '°' },
      tirage: { type: 'nombre', titre: 'Tirage', aide: 'un autre numéro donne une autre disposition', defaut: 1, min: 1, max: 9999, entier: true },
    },
    async faire(api, r: { objets: number[]; centre: V3; nombre: number; rayon: number; ecart: number; pente: number; tirage: number }) {
      const modeles = (await api.lire('objet.decrire', { objets: r.objets })).filter(o => o.chemin), h = hasard(r.tirage), poses: [number, number][] = []; if (!modeles.length) throw new Error('Ces objets ne peuvent pas être copiés.');
      for (let essai = 0; poses.length < r.nombre && essai < r.nombre * 20; essai++) {
        const a = h() * Math.PI * 2, d = Math.sqrt(h()) * r.rayon, x = r.centre[0] + Math.cos(a) * d, z = r.centre[2] + Math.sin(a) * d, m = modeles[Math.floor(h() * modeles.length)], angle = Math.round(h() * 360);
        if (Math.max(Math.abs(x), Math.abs(z)) > api.infos.taille / 2 || poses.some(p => Math.hypot(p[0] - x, p[1] - z) < r.ecart)) continue;
        const sol = await api.lire('sol.lire', { point: [x, z] }); if (sol.perce || sol.pente > r.pente || sol.hauteur < 0) continue;
        api.modifier('objet.ajouter', { chemin: m.chemin!, position: [x, sol.hauteur + .2, z], rotation: [m.rotation[0], angle, m.rotation[2]], echelle: m.echelle, poser: true }); poses.push([x, z]);
        if (poses.length % 10 === 0) api.avance(`${poses.length} sur ${r.nombre}`, poses.length / r.nombre);
      }
      if (!poses.length) throw new Error('Aucune place ici : trop de pente, d’eau ou de trous.');
      return poses.length < r.nombre ? `${poses.length} copies posées sur ${r.nombre} : plus de place avec cet écart et cette pente.` : `${poses.length} copies posées.`;
    },
  }],
} satisfies Extension;
