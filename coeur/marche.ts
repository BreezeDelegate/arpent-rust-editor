// Marcher dans la carte comme un joueur : gravité, murs, marches, pentes. Sert à la visite à pied et à vérifier qu'on peut passer quelque part.
// Vitesses de marche, de course et accroupi mesurées en jeu ; le reste est réglé au plus près, ce n'est pas le code du jeu.
import { z } from 'zod'; import type { V3 } from './carte.ts'; import type { Commande, Editeur } from './commandes.ts'; import { add, dot, mul, sub } from './maths.ts';

export interface Marcheur { p: V3; /** vitesse verticale */ v: number; sol: boolean; bas: boolean; nage: boolean }
export interface Entree { /** où l'on veut aller : x, z, longueur 1 au plus */ vers: [number, number]; course?: boolean; saut?: boolean; bas?: boolean }
export const MARCHE = 2.8, COURSE = 5.5, BAS = 1.7, OEIL = 1.6, OEIL_BAS = .9; const LARGE = .4, HAUT = 1.8, HAUT_BAS = 1.15, MARCHE_H = .45, PENTE = Math.cos(50 * Math.PI / 180), G = 18, SAUT = 6.6, FLOTTE = -1.25;
// ce qu'un joueur traverse, ou ouvre
const PASSE = /(^|[._-])(doors?|hatch|shutters?)(?![a-z]|[._-]?frame)|(^|[._-])(bush|bushes|grass|fern|ivy|vines?|hemp|leaves|decal|cobweb|curtains?|rug|smoke|fog)(?![a-z])|\/autospawn\/collectable\/|\/fx\//;
const listes = new WeakMap<Editeur, { t: number; s: Set<number> }>(), genre = new Map<number, boolean>();
export function traverse(e: Editeur) { const v = listes.get(e); if (v && Date.now() - v.t < 3000) return v.s; const s = new Set<number>(); for (const o of e.carte.objets.values()) { let k = genre.get(o.prefab); if (k === undefined) { const f = e.catalogue?.parNumero(o.prefab); if (e.catalogue) genre.set(o.prefab, k = !!f && PASSE.test(f.p.includes('/autospawn/collectable/') || f.p.includes('/fx/') ? f.p : f.p.split('/').pop()!.replace('.prefab', ''))); } if (k) s.add(o.no); } listes.set(e, { t: Date.now(), s }); return s; }

/** Un instant de marche, au plus 1/30 de seconde : au-delà il est découpé. */
export function avance(e: Editeur, m: Marcheur, q: Entree, dt: number): Marcheur { const n = Math.max(1, Math.ceil(dt * 30 - 1e-6)); let r = m; for (let i = 0; i < n; i++) r = pas(e, r, { ...q, saut: q.saut && !i }, dt / n); return r; }
function pas(e: Editeur, m: Marcheur, q: Entree, dt: number): Marcheur {
  const M = e.monde, S = traverse(e), touche = (o: V3, d: V3, l: number) => M.rayon(o, d, l, S), bord = e.carte.taille / 2 - 1; let [x, y, zz] = m.p, v = m.v;
  let bas = !!q.bas; if (!bas && m.bas) bas = !!touche([x, y + .5, zz], [0, 1, 0], HAUT - .5); const H = bas ? HAUT_BAS : HAUT, L = Math.hypot(...q.vers), nage = y < FLOTTE + .25, vit = (nage ? 2.2 : bas ? BAS : q.course ? COURSE : MARCHE) * dt / Math.max(1, L); let d: V3 = [q.vers[0] * vit, 0, q.vers[1] * vit];
  // murs : on glisse le long ; trois passes suffisent pour un angle
  const etages = [MARCHE_H + .05, H * .6, H - .1]; for (let k = 0; k < 3; k++) {
    const l = Math.hypot(d[0], d[2]); if (l < 1e-6) break; const u: V3 = [d[0] / l, 0, d[2] / l]; let pire: { c: number; n: V3 } | null = null;
    for (const h of etages) for (const a of [0, .8, -.8]) { const c = Math.cos(a), s = Math.sin(a), w: V3 = [u[0] * c - u[2] * s, 0, u[0] * s + u[2] * c], t = touche([x, y + h, zz], w, LARGE + l); if (!t || t.normale[1] > PENTE) continue; const p = Math.hypot(t.normale[0], t.normale[2]); if (p < .2) continue; const n: V3 = [t.normale[0] / p, 0, t.normale[2] / p], entre = -dot(d, n), reste = t.distance * -dot(w, n) - LARGE; if (entre <= Math.max(0, reste) + 1e-6) continue; const c2 = entre - Math.max(0, reste); if (!pire || c2 > pire.c) pire = { c: c2, n }; }
    if (!pire) break; d = add(d, mul(pire.n, pire.c + 1e-4)); if (k === 2 && dot(d, [q.vers[0], 0, q.vers[1]]) <= 0) d = [0, 0, 0];
  }
  // dernier garde-fou : le milieu du corps ne passe jamais une paroi, et on n'entre pas dans une pente presque verticale
  { const l = Math.hypot(d[0], d[2]); if (l > 1e-6) { const w: V3 = [d[0] / l, 0, d[2] / l], barre = [.55, 1].some(h => { const t = h < H && touche([x, y + h, zz], w, l + .02); return t && t.normale[1] < PENTE; }), s1 = M.hauteurSol(x + d[0], zz + d[2]), s0 = M.hauteurSol(x, zz); if (barre || s1 !== null && s0 !== null && y >= s0 - .3 && s1 > y + MARCHE_H) d = [0, 0, 0]; } }
  const pied = (X: number, Z: number, haut: number) => { let g: number | null = null, raide = false; for (const [a, b] of [[0, 0], [.22, 0], [-.22, 0], [0, .22], [0, -.22]]) { const t = touche([X + a, y + haut, Z + b], [0, -1, 0], haut + 60); if (t && (g === null || t.point[1] > g)) { g = t.point[1]; raide = t.normale[1] < PENTE; } } return { g, raide }; };
  const X = Math.max(-bord, Math.min(bord, x + d[0])), Z = Math.max(-bord, Math.min(bord, zz + d[2])), f = pied(X, Z, MARCHE_H); // trop raide ou plus haut qu'une marche : on reste où l'on est
  let g = f.g; if (m.sol && f.raide && g !== null && g > y + .02 && !nage) g = pied(x, zz, MARCHE_H).g; else { x = X; zz = Z; }
  if (nage || y <= FLOTTE + .02) { v = 0; y += (FLOTTE - y) * Math.min(1, dt * 6); if (g !== null && g > y) y = g; return { p: [x, y, zz], v, sol: g !== null && y - g < .05, bas: false, nage: true }; }
  if (m.sol && q.saut && !bas) v = SAUT; else if (!m.sol) v -= G * dt; else v = 0;
  if (v > 0) { const t = touche([x, y + H - .2, zz], [0, 1, 0], v * dt + .2); if (t) v = 0; } let ny = y + v * dt, sol = false;
  if (g !== null && v <= 0 && (ny <= g || m.sol && y - g < MARCHE_H + .1)) { ny = g; v = 0; sol = true; } { const s1 = M.hauteurSol(x, zz), s0 = M.hauteurSol(m.p[0], m.p[2]); if (s1 !== null && s0 !== null && m.p[1] >= s0 - .35 && ny < s1) { ny = s1; if (v < 0) { v = 0; sol = true; } } } if (ny < FLOTTE) ny = FLOTTE; if (v < -50) v = -50; return { p: [x, ny, zz], v, sol, bas, nage: false };
}
/** Où poser les pieds près d'un point : la surface la plus haute sous lui. */
export function debout(e: Editeur, p: V3): Marcheur { const t = e.monde.rayon([p[0], p[1] + .6, p[2]], [0, -1, 0], 3000, traverse(e)), s = e.monde.hauteurSol(p[0], p[2]) ?? 0, y = Math.max(FLOTTE, t ? t.point[1] : s); return { p: [p[0], y, p[2]], v: 0, sol: true, bas: false, nage: y <= FLOTTE }; }

const v3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
export function commandesMarche(commande: <S extends z.ZodObject>(c: Commande<S>) => void) {
  commande({ nom: 'marche.pas', titre: 'Avancer à pied', lecture: true, description: 'Un instant de la visite à pied : de l’état donné, avance comme un joueur. Sans état, pose un joueur debout sous le point « depart ». Pour vérifier un trajet entier, prends marche.essayer.', schema: z.object({ depart: v3.optional(), etat: z.object({ p: v3, v: z.number().finite(), sol: z.boolean(), bas: z.boolean(), nage: z.boolean() }).optional(), vers: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]).default([0, 0]), course: z.boolean().default(false), saut: z.boolean().default(false), accroupi: z.boolean().default(false), duree: z.number().min(0).max(.25).default(0) }),
    faire(e, a) { if (!a.etat && !a.depart) throw new Error('Donne « depart » ou « etat ».'); const m = a.etat ?? debout(e, a.depart!); return a.duree ? avance(e, m, { vers: a.vers, course: a.course, saut: a.saut, bas: a.accroupi }, a.duree) : m; } });
  commande({ nom: 'marche.essayer', titre: 'Essayer un trajet à pied', lecture: true, description: 'Fait marcher un joueur le long des points donnés, en ligne droite d’un point au suivant, avec les murs, les marches et les pentes. Dit s’il arrive, et sinon où il bloque. Les portes comptent comme ouvertes. Il ne cherche pas son chemin tout seul.', schema: z.object({ points: z.array(v3).min(2).max(200).describe('[x, hauteur, z] : départ, étapes, arrivée'), course: z.boolean().default(false), sauter: z.boolean().default(false).describe('essaie de sauter quand il bloque') }),
    faire(e, a) {
      let m = debout(e, a.points[0]), t = 0, saute = 0; const trace: V3[] = [m.p], dist = (q: V3) => Math.hypot(q[0] - m.p[0], q[2] - m.p[2]), long = a.points.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - a.points[i][0], q[2] - a.points[i][2]), 0); if (long > 3000) throw new Error('Trajet trop long : 3 km au plus à la fois.');
      for (let i = 1; i < a.points.length; i++) { const q = a.points[i]; let mieux = dist(q), quand = t; while (dist(q) > .35) { const d = sub(q, m.p), l = Math.hypot(d[0], d[2]), bloque = t - quand > .4; if (a.sauter && bloque && m.sol) saute++; m = avance(e, m, { vers: [d[0] / l, d[2] / l], course: a.course, saut: a.sauter && bloque }, 1 / 20); t += .05; if (dist(q) < mieux - .05) { mieux = dist(q); quand = t; } if (Math.round(t * 20) % 20 === 0) trace.push(m.p); if (t - quand > (a.sauter ? 3 : 1.2)) { const devant = e.monde.rayon([m.p[0], m.p[1] + 1, m.p[2]], [d[0] / l, 0, d[2] / l], 1.5, traverse(e)); return { arrive: false, bloque: { point: m.p, etape: i, reste: Math.round(dist(q) * 10) / 10, objet: devant?.objet ?? null }, secondes: Math.round(t), sauts: saute, trace: trace.slice(-60) }; } }
        if (Math.abs(m.p[1] - q[1]) > 2.5) return { arrive: false, bloque: { point: m.p, etape: i, reste: Math.round(Math.abs(m.p[1] - q[1]) * 10) / 10, objet: null, pourquoi: `au bon endroit, mais ${m.p[1] < q[1] ? 'plus bas' : 'plus haut'} que l’étape demandée` }, secondes: Math.round(t), sauts: saute, trace: trace.slice(-60) }; }
      return { arrive: true, secondes: Math.round(t), sauts: saute, trace: trace.slice(-60) };
    } });
}
