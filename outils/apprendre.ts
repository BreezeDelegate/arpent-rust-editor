// Apprend des cartes déjà faites : de quel côté chaque objet touche-t-il quelque chose ? (dessous, dessus, dos...)
import { Modeles, type Monde } from '../coeur/geometrie.ts'; import { Editeur } from '../coeur/commandes.ts'; import { appl, matrice } from '../coeur/maths.ts'; import type { V3 } from '../coeur/carte.ts'; import fs from 'node:fs';
const e = new Editeur(process.argv[2], new Modeles('cache/paquet'), 'cache/sorties'), W: Monde = e.monde, R: Record<string, any> = {}; const D: [string, V3][] = [['bas', [0, -1, 0]], ['haut', [0, 1, 0]], ['+x', [1, 0, 0]], ['-x', [-1, 0, 0]], ['+z', [0, 0, 1]], ['-z', [0, 0, -1]]];
for (const o of e.carte.objets.values()) {
  const m = e.modeles.modele(o.prefab); if (!m || m.repere) continue; const r = R[m.chemin] ??= { n: 0, bas: 0, haut: 0, '+x': 0, '-x': 0, '+z': 0, '-z': 0, debout: 0, y: [], bord: {} }; if (r.n >= 80) continue; r.n++; const M = matrice(o.rotation); if (M[4] > .94) r.debout++; r.y.push(+o.position[1].toFixed(2));
  const c = m.min.map((v, i) => (v + m.max[i]) / 2 * o.echelle[i]) as V3, k = appl(M, c), p: V3 = [o.position[0] + k[0], o.position[1] + k[1], o.position[2] + k[2]];
  for (const [n, d] of D) { const w = appl(M, d), i = d.findIndex(v => v), q = W.rayon(p, w, 3, new Set([o.no])); if (!q) continue; const j = q.distance - (m.max[i] - m.min[i]) / 2 * o.echelle[i]; if (Math.abs(j) < .08) r[n]++; }
}
for (const r of Object.values(R)) { r.y.sort((a: number, b: number) => a - b); r.ymed = r.y[r.y.length >> 1]; delete r.y; delete r.bord; }
fs.mkdirSync('reglages', { recursive: true }); fs.writeFileSync('reglages/appuis.json', JSON.stringify(R, null, 0).replace(/},/g, '},\n')); console.log(Object.keys(R).length);
