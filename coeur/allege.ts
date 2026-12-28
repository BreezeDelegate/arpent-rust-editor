// Allègement : ce qu'on peut retirer sans que personne ne le voie, et ce qui pèse lourd. Rien n'est retiré ici : on propose.
// Dans le doute, un objet est dit visible : mieux vaut en laisser dix que d'en retirer un qu'on voit.
import type { Objet, V3 } from './carte.ts'; import type { Monde } from './geometrie.ts'; import { add, appl, applT, matrice, sub, type M3 } from './maths.ts';
const CUBE = /\/cubes\/tiled\/cube_tiled_/, AJOURE = /glass|grate|grating|mesh|net|water|holo/, MUR = /\/cubes\/tiled\/cube_tiled_|\/nature\/rock|cliff|rock_formation|\/building\//, BOUGE = /door|gate|hatch|window|shutter|barricade/;
/** Du décor sans rôle dans le jeu. Tout ce qui éclaire, sonne, s'ouvre, apparaît ou se ramasse est laissé. */
const DECOR = /\/cubes\/tiled\/cube_tiled_|^assets\/content\/(props|nature|structures|building)\//, ROLE = /light|lamp|lantern|candle|torch|fire|spawn|trigger|volume|collider|door|gate|ladder|loot|button|switch|reader|puzzle|generator|elevator|sound|fx|npc|vending|recycler|workbench|spray|zipline|monument|entity|worldmodel/;
const DIRS: V3[] = []; { const n = 48, or = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < n; i++) { const y = 1 - (i + .5) * 2 / n, r = Math.sqrt(1 - y * y); DIRS.push([Math.cos(i * or) * r, y, Math.sin(i * or) * r]); } DIRS.sort((a, b) => b[1] - a[1]); }
/** Un joueur accroupi ne tient pas dans un creux dont toutes les parois sont à moins de 60 cm. */
const CREUX = .6;
/** Au-delà, on arrête de chercher et l'objet est gardé : sans cela, une carte aux objets très enfouis bloquerait le calcul. */
const POINTS = 30000, PRES = 50;
interface Cube { c: V3; R: M3; e: V3 }
export class Regard {
  private M: Monde; private transparents = new Set<number>(); private cubes = new Map<number, Cube>(); private perces = new Set<string>();
  constructor(M: Monde, sans: Iterable<number> = []) {
    this.M = M; const P = new Set(M.perces().map(q => Math.floor(q.x / PRES) + ',' + Math.floor(q.z / PRES))); for (const k of P) { const [i, j] = k.split(',').map(Number); for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) this.perces.add(i + a + ',' + (j + b)); } const plein = new Map<number, boolean>(), S = new Set(sans);
    for (const o of M.carte.objets.values()) { const m = M.modeles.modele(o.prefab); let p = plein.get(o.prefab); if (p === undefined) plein.set(o.prefab, p = !!m && !m.repere && MUR.test(m.chemin) && !AJOURE.test(m.chemin) && !BOUGE.test(m.chemin) && m.tirs.every(t => !(M.modeles.paquet.matieres[t[5]].drap & 14))); if (!p || S.has(o.no)) { this.transparents.add(o.no); continue; }
      if (CUBE.test(m!.chemin)) { const R = matrice(o.rotation); this.cubes.set(o.no, { R, c: add(o.position, appl(R, m!.min.map((v, i) => (v + m!.max[i]) / 2 * o.echelle[i]) as V3)), e: m!.min.map((v, i) => (m!.max[i] - v) / 2 * o.echelle[i]) as V3 }); } }
  }
  /** Des points sur toute la surface : les coins, puis une grille d'au plus « pas » mètres. */
  private *points(o: Objet, pas: number): Generator<V3> {
    const A = this.M.modeles.arbre(o.prefab); if (!A) return; const T = A.tris, R = matrice(o.rotation), e = o.echelle, w = (x: number, y: number, z: number): V3 => add(o.position, appl(R, [x * e[0], y * e[1], z * e[2]])), n = T.length / 9; const saut = Math.max(1, Math.floor(n / 40)); for (let i = 0; i < n; i += saut) yield w((T[i * 9] + T[i * 9 + 3] + T[i * 9 + 6]) / 3, (T[i * 9 + 1] + T[i * 9 + 4] + T[i * 9 + 7]) / 3, (T[i * 9 + 2] + T[i * 9 + 5] + T[i * 9 + 8]) / 3);
    for (let i = 0; i < T.length; i += 9) { const a = w(T[i], T[i + 1], T[i + 2]), b = w(T[i + 3], T[i + 4], T[i + 5]), c = w(T[i + 6], T[i + 7], T[i + 8]), k = Math.min(200, Math.max(1, Math.ceil(Math.max(Math.hypot(...sub(b, a)), Math.hypot(...sub(c, a)), Math.hypot(...sub(c, b))) / pas))); for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) yield [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * u / k + (c[j] - a[j]) * v / k) as V3; }
  }
  /** À moins de 150 m d'un sol percé, à peu près : on peut y passer sous le relief. */
  private presTrou(x: number, z: number) { return this.perces.has(Math.floor(x / PRES) + ',' + Math.floor(z / PRES)); }
  /** Toute la boîte est sous le plus bas point du sol au-dessus d'elle, loin de toute grotte. */
  private enfoui(lo: V3, hi: V3) { const pas = this.M.carte.taille / 2048; if ((hi[0] - lo[0]) * (hi[2] - lo[2]) > 40000) return false; for (let x = lo[0] - pas; ; x = Math.min(x + pas, hi[0] + pas)) { for (let z = lo[2] - pas; ; z = Math.min(z + pas, hi[2] + pas)) { const h = this.M.hauteurSol(x, z); if (h === null || hi[1] >= h - .15 || this.presTrou(x, z)) return false; if (z >= hi[2] + pas) break; } if (x >= hi[0] + pas) break; } return true; }
  private voitPoint(p: V3, no: number, sauf: Set<number>, cubes: Cube[]): boolean {
    for (const c of cubes) { const l = applT(c.R, sub(p, c.c)); if (Math.abs(l[0]) < c.e[0] - 1e-4 && Math.abs(l[1]) < c.e[1] - 1e-4 && Math.abs(l[2]) < c.e[2] - 1e-4) return false; }
    const h = this.M.hauteurSol(p[0], p[2]); if (h !== null && p[1] < h - .15 && !this.presTrou(p[0], p[2])) return false; // sous terre, loin de toute grotte
    for (const d of DIRS) if (!this.M.rayon(p, d, CREUX, sauf)) return true; return false;
  }
  /** Peut-on apercevoir cet objet de quelque part ? */
  visible(no: number): boolean {
    if (!this.M.carte.objets.has(no)) return true; const o = this.M.carte.objets.get(no)!, b = this.M.boite(no)!; if (this.enfoui(b.min, b.max)) return false; const cubes = this.M.voisins(b.min, b.max).filter(n => n !== no).map(n => this.cubes.get(n)).filter(c => !!c), deja = this.transparents.has(no); this.transparents.add(no); let i = 0;
    try { const t = Math.max(...b.max.map((v, k) => v - b.min[k])); for (const p of this.points(o, Math.max(.04, t / 60))) { if (++i > POINTS || this.voitPoint(p, no, this.transparents, cubes)) return true; } return !i; } finally { if (!deja) this.transparents.delete(no); }
  }
}
const candidat = (M: Monde, o: Objet) => { const m = M.modeles.modele(o.prefab); return !!m && !m.repere && DECOR.test(m.chemin) && !ROLE.test(m.chemin) && !((m as unknown as { lampes?: unknown[] }).lampes?.length); };
export function triangles(M: Monde, prefab: number) { const m = M.modeles.modele(prefab); if (!m || m.repere) return 0; let n = 0; for (const t of m.tirs) if (t[0] === 0) n += t[4] / 3; return n; }
const jumeaux = (a: Objet, b: Objet) => a.prefab === b.prefab && a.categorie === b.categorie && Math.hypot(...sub(a.position, b.position)) < .002 && (R => matrice(b.rotation).every((v, i) => Math.abs(v - R[i]) < .002))(matrice(a.rotation)) && a.echelle.every((v, i) => Math.abs(v - b.echelle[i]) < .002);
/** Juste avant de retirer : ceux qu'on verrait disparaître, parce que la carte a changé depuis le calcul. */
export function seVerrait(M: Monde, L: number[]): number[] { const S = new Set(L), r = new Regard(M, S); return L.filter(no => { const o = M.carte.objets.get(no); if (!o) return false; const b = M.boite(no)!; if (M.voisins(b.min, b.max).some(n => !S.has(n) && jumeaux(o, M.carte.objets.get(n)!))) return false; return !candidat(M, o) || r.visible(no); }); }
export interface Tas { prefab: number; objets: number[]; centre: V3 }
export interface Allegement { doublons: number[]; caches: number[]; tas: Tas[]; charges: { centre: V3; objets: number; triangles: number }[] }
/** « souffle » rend la main de temps en temps : la fenêtre reste vivante pendant le calcul. */
export async function allege(M: Monde, garde: (no: number) => boolean, zone?: { centre: V3; rayon: number }, souffle?: (fait: number, total: number) => Promise<void>): Promise<Allegement> {
  const L = [...M.carte.objets.values()].filter(o => !zone || Math.hypot(o.position[0] - zone.centre[0], o.position[2] - zone.centre[2]) <= zone.rayon), doublons: number[] = [], vus = new Map<string, Objet[]>();
  for (const o of L) { const m = M.modeles.modele(o.prefab); if (!m || m.repere) continue; const k = `${o.prefab}|${o.categorie}|` + o.position.map(v => Math.floor(v)).join(), q = vus.get(k) ?? []; if (q.some(x => jumeaux(x, o)) && !garde(o.no)) doublons.push(o.no); else { q.push(o); vus.set(k, q); } }
  const D = new Set(doublons), C = L.filter(o => !D.has(o.no) && !garde(o.no) && candidat(M, o)), r1 = new Regard(M, D); let caches: number[] = [], t = performance.now();
  for (let i = 0; i < C.length; i++) { if (M.carte.objets.has(C[i].no) && !r1.visible(C[i].no)) caches.push(C[i].no); if (souffle && performance.now() - t > 40) { await souffle(i, C.length); t = performance.now(); } }
  // une fois tout retiré, rien ne doit se découvrir : on refait le calcul sans eux jusqu'à ce que ça tienne
  for (let n = -1; n !== caches.length && caches.length;) { n = caches.length; const r = new Regard(M, [...D, ...caches]), G: number[] = []; for (const no of caches) { if (!r.visible(no)) G.push(no); if (souffle && performance.now() - t > 40) { await souffle(C.length, C.length); t = performance.now(); } } caches = G; }
  const par = new Map<number, Objet[]>(), tas: Tas[] = []; for (const o of L) { const m = M.modeles.modele(o.prefab), b = M.boite(o.no); if (!m || m.repere || !b || CUBE.test(m.chemin) || ROLE.test(m.chemin) || Math.max(...b.max.map((v, i) => v - b.min[i])) > .6) continue; const q = par.get(o.prefab); if (q) q.push(o); else par.set(o.prefab, [o]); }
  for (const [prefab, Q] of par) { if (Q.length < 20) continue; const reste = new Set(Q); for (const d of Q) { if (!reste.delete(d)) continue; const F = [d], g = [d]; while (F.length) { const a = F.pop()!; for (const x of reste) if (Math.hypot(...sub(x.position, a.position)) < .6) { reste.delete(x); F.push(x); g.push(x); } } if (g.length >= 20) tas.push({ prefab, objets: g.map(o => o.no), centre: [0, 1, 2].map(i => g.reduce((s, o) => s + o.position[i], 0) / g.length) as V3 }); } }
  const cases = new Map<string, { n: number; t: number; c: V3 }>(); for (const o of L) { const k = Math.floor(o.position[0] / 50) + ',' + Math.floor(o.position[2] / 50), c = cases.get(k) ?? { n: 0, t: 0, c: [0, 0, 0] as V3 }; c.n++; c.t += triangles(M, o.prefab); c.c = add(c.c, o.position); cases.set(k, c); }
  return { doublons, caches, tas: tas.sort((a, b) => b.objets.length - a.objets.length), charges: [...cases.values()].sort((a, b) => b.n - a.n).slice(0, 5).map(c => ({ centre: c.c.map(v => v / c.n) as V3, objets: c.n, triangles: c.t })) };
}
