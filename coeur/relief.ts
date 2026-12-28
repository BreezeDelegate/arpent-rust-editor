// Le relief abîmé : parois d'une seule case, où l'image du sol s'étire, et pointes ou creux d'un seul point. On les signale, on ne les corrige que sur demande.
import type { V3 } from './carte.ts'; import type { Monde } from './geometrie.ts'; import { enMetres, versMonde, type Grille } from './sol.ts';
/** Une paroi de plus de 68° : l'image du sol y est étirée au moins 2,7 fois. */
export const RAIDE = 2.5; /** Un point seul qui dépasse de ses deux voisins, des deux côtés, d'autant de mètres. */ export const POINTE = .8;
export interface Accident { k: number; cases: number; surface: number; chute: number; pointes: number; etire: number; point: V3; oeil: V3; rayon: number }
/** Voit-on ce point ? Sous une falaise ou un bâtiment posé dessus, le relief peut être aussi laid qu'il veut. */
function visible(M: Monde, p: V3, n: V3) { const q: V3 = [p[0] + n[0] * .2, p[1] + n[1] * .2 + .1, p[2] + n[2] * .2], libre = (d: V3) => { const r = M.rayon(q, d, 40); return !r || r.objet === null && r.distance > 3; }; if (libre([0, 1, 0])) return true; let l = 0; for (const d of [[n[0], .35, n[2]], [n[0] + n[2] * .8, .5, n[2] - n[0] * .8], [n[0] - n[2] * .8, .5, n[2] + n[0] * .8]] as V3[]) if (libre(d)) l++; return l >= 2; }
export function accidents(M: Monde, H: Int16Array, g: Grille, zone?: { centre: number[]; rayon: number }): Accident[] {
  const n = g.n, pas = g.taille / (n - 1), h = (k: number) => enMetres(H[k]), seuil = Math.round(RAIDE * pas / 1000 * 32766), dent = Math.round(POINTE / 1000 * 32766), mer = Math.round(499 / 1000 * 32766), S = new Map<number, number>(); // 1 : paroi, 2 : pointe
  const b = (v: number) => Math.max(1, Math.min(n - 2, Math.round((v / g.taille + .5) * (n - 1)))), [x0, x1, y0, y1] = zone ? [b(zone.centre[0] - zone.rayon), b(zone.centre[0] + zone.rayon), b(zone.centre[2] - zone.rayon), b(zone.centre[2] + zone.rayon)] : [1, n - 2, 1, n - 2];
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const k = j * n + i, v = H[k]; if (v < mer) continue; let f = 0; if (Math.abs(H[k + 1] - v) > seuil || Math.abs(H[k - 1] - v) > seuil || Math.abs(H[k + n] - v) > seuil || Math.abs(H[k - n] - v) > seuil) f = 1;
    for (const d of [1, n, n + 1, n - 1]) { const a = v - H[k - d], c = v - H[k + d]; if (a > dent && c > dent || a < -dent && c < -dent) { f |= 2; break; } }
    if (f && (!zone || Math.hypot(versMonde(g, i) - zone.centre[0], versMonde(g, j) - zone.centre[2]) <= zone.rayon)) S.set(k, f);
  }
  for (const k of [...S.keys()]) { const nx = (h(k - 1) - h(k + 1)) / (2 * pas), nz = (h(k - n) - h(k + n)) / (2 * pas), l = Math.hypot(nx, 1, nz); if (!visible(M, [versMonde(g, k % n), h(k), versMonde(g, k / n | 0)], [nx / l, 1 / l, nz / l])) S.delete(k); }
  const L: Accident[] = [], reste = new Map(S); for (const t of S.keys()) {
    if (!reste.delete(t)) continue; const F = [t], C: number[] = []; while (F.length) { const k = F.pop()!; C.push(k); for (let q = -3; q <= 3; q++) for (let p = -3; p <= 3; p++) { const w = k + q * n + p; if (reste.delete(w)) F.push(w); } } if (C.length < 4) continue;
    let pire = C[0], chute = 0, sx = 0, sz = 0, pointes = 0; for (const k of C) { if (S.get(k)! & 2) pointes++; for (const d of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) { const e = h(k) - h(k + d); if (e > chute) { chute = e; pire = k; sz = Math.round(d / n); sx = d - sz * n; } } }
    const p: V3 = [versMonde(g, pire % n), h(pire) - chute / 2, versMonde(g, pire / n | 0)], r = Math.max(...C.map(k => Math.hypot(versMonde(g, k % n) - p[0], versMonde(g, k / n | 0) - p[2]))), oeil: V3 = [p[0] + sx * 9 + sz * 4, h(pire) + 5, p[2] + sz * 9 + sx * 4];
    { const s = M.hauteurSol(oeil[0], oeil[2], true); if (s !== null) oeil[1] = Math.max(oeil[1], s + 2); } L.push({ k: Math.min(...C), cases: C.length, surface: Math.round(C.length * pas * pas), chute, pointes, etire: Math.max(1, Math.hypot(1, chute / pas)), point: p, oeil, rayon: r });
  }
  return L.sort((a, b) => b.cases * b.chute - a.cases * a.chute);
}
/** Étale les parois jusqu'à une pente supportable, sans ajouter ni enlever de terre, seulement là où « dans » le permet. Un plateau reste plat : seuls ses bords bougent. */
export function adoucis(H: Int16Array, g: Grille, dans: (k: number) => boolean, z: { x: number; y: number; l: number; h: number }, limite = 1) {
  const n = g.n, m = limite * g.taille / (n - 1) / 1000 * 32766, dent = POINTE * .5 / 1000 * 32766, F = Float32Array.from(H), C: number[] = []; for (let j = Math.max(1, z.y); j < Math.min(n - 1, z.y + z.h); j++) for (let i = Math.max(1, z.x); i < Math.min(n - 1, z.x + z.l); i++) if (dans(j * n + i)) C.push(j * n + i); const mien = new Uint8Array(H.length); for (const k of C) mien[k] = 1;
  for (let t = 0; t < 400; t++) { let pire = 0; for (const [d, l] of [[1, m], [n, m], [n + 1, m * Math.SQRT2], [n - 1, m * Math.SQRT2]] as const) for (const k of C) for (const a of [k, k - d]) { if (a !== k && mien[a]) continue; const q = a + d, e = F[a] - F[q], x = Math.abs(e) - l; if (x <= 0) continue; const s = Math.sign(e) * x; if (mien[a] && mien[q]) { F[a] -= s / 2; F[q] += s / 2; } else if (mien[a]) F[a] -= s * .5; else if (mien[q]) F[q] += s * .5; if (x > pire) pire = x; } for (const d of [1, n, n + 1, n - 1]) for (const k of C) { const a = F[k] - F[k - d], c = F[k] - F[k + d]; if (a * c <= 0) continue; const x = Math.min(Math.abs(a), Math.abs(c)) - dent; if (x <= 0) continue; const s = Math.sign(a) * x / 3; F[k] -= s; if (mien[k - d]) F[k - d] += s / 2; if (mien[k + d]) F[k + d] += s / 2; if (x > pire) pire = x; } if (pire < m * .05) break; }
  for (const k of C) H[k] = Math.round(F[k]);
}
