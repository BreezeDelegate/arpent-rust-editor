// Formes des objets et recherche de surfaces : sert au clic, à la pose et aux questions de l'IA.
import fs from 'node:fs';
import type { Carte, Objet, V3 } from './carte.ts';
import { add, appl, applT, cross, dot, matrice, mul, norm, sub, type M3 } from './maths.ts';

export interface Modele { chemin: string; id: number; min: V3; max: V3; base: number; repere: boolean; tirs: [number, number, number, number, number, number, number][] }
export interface Paquet { taille: number; couleurs: number; reliefs: number; sols: unknown[]; modeles: Modele[]; prefabs: Record<string, number>; matieres: { nom: string; shader: string; drap: number }[]; sommets: number; indices: number; version?: string; gen?: string }
interface Arbre { noeuds: Float32Array; enfants: Int32Array; tris: Float32Array }
export interface Impact { distance: number; point: V3; normale: V3; objet: number | null }

export class Modeles {
  paquet!: Paquet; private bases!: number[]; private arbres = new Map<number, Arbre>(); dossier: string;
  constructor(dossier: string) { this.dossier = dossier; this.recharge(); }
  /** Les formes restent sur le disque : on ne lit que celles dont on a besoin. */
  private lit(nom: string, a: number, n: number) { const b = Buffer.allocUnsafeSlow(n), h = fs.openSync(`${this.dossier}/${nom}${this.paquet.gen ?? ''}.bin`, 'r'); try { for (let o = 0; o < n;) { const k = fs.readSync(h, b, o, n - o, a + o); if (!k) throw new Error('Paquet incomplet'); o += k; } } finally { fs.closeSync(h); } return b.buffer; }
  recharge() {
    const P: Paquet = JSON.parse(fs.readFileSync(this.dossier + '/paquet.json', 'utf8')), g = P.gen ?? ''; for (const [n, z] of [['sommets', P.sommets * 20], ['indices', P.indices * 4]] as const) if (fs.statSync(`${this.dossier}/${n}${g}.bin`).size < z) throw new Error('Paquet incomplet'); // rien n'est remplacé tant que tout n'est pas là
    if (g !== (this.paquet?.gen ?? '')) this.arbres.clear(); this.paquet = P; this.bases = [...new Set(P.modeles.map(m => m.base))].sort((a, b) => a - b).concat(P.sommets);
  }
  /** Le sommet juste après ceux du modèle qui commence ici. */
  fin(base: number) { return this.bases[this.bases.indexOf(base) + 1]; }
  modele(prefab: number) { const i = this.paquet.prefabs[prefab]; return i === undefined ? undefined : this.paquet.modeles[i]; }
  /** Triangles détaillés d'un modèle, rangés en arbre de boîtes. Construit au premier besoin. */
  arbre(prefab: number): Arbre | null {
    let a = this.arbres.get(prefab); if (a) return a; const m = this.modele(prefab); if (!m || m.repere) return null;
    let n = 0; const T = m.tirs.filter(t => t[0] <= 1 && !(this.paquet.matieres[t[5]].drap & 12)); for (const t of T) n += t[4] / 3;
    const P = new Float32Array(n * 9), som = n ? new Float32Array(this.lit('sommets', m.base * 20, (this.fin(m.base) - m.base) * 20)) : null!; let k = 0;
    for (const t of T) { const ind = new Uint32Array(this.lit('indices', t[3] * 4, t[4] * 4)); for (let i = 0; i < t[4]; i++) { const v = ind[i] * 5; P[k++] = som[v]; P[k++] = som[v + 1]; P[k++] = som[v + 2]; } }
    this.arbres.set(prefab, a = construit(P, n)); return a;
  }
}
export function construit(P: Float32Array, n: number): Arbre {
  // des millions de triangles pour un monument : des nombres simples, sans tableau à chaque pas
  const C = new Float32Array(n * 3), L = new Float32Array(n * 3), H = new Float32Array(n * 3), ordre = new Uint32Array(n); for (let i = 0; i < n; i++) { ordre[i] = i; for (let a = 0; a < 3; a++) { const u = P[i * 9 + a], v = P[i * 9 + 3 + a], w = P[i * 9 + 6 + a]; C[i * 3 + a] = (u + v + w) / 3; L[i * 3 + a] = u < v ? u < w ? u : w : v < w ? v : w; H[i * 3 + a] = u > v ? u > w ? u : w : v > w ? v : w; } }
  const N: number[] = [], E: number[] = [];
  const fais = (a: number, b: number): number => {
    const q = E.length / 2; E.push(0, 0); let x0 = 1e30, y0 = 1e30, z0 = 1e30, x1 = -1e30, y1 = -1e30, z1 = -1e30, u0 = 1e30, v0 = 1e30, w0 = 1e30, u1 = -1e30, v1 = -1e30, w1 = -1e30;
    for (let i = a; i < b; i++) { const t = ordre[i] * 3; let v = L[t]; if (v < x0) x0 = v; v = L[t + 1]; if (v < y0) y0 = v; v = L[t + 2]; if (v < z0) z0 = v; v = H[t]; if (v > x1) x1 = v; v = H[t + 1]; if (v > y1) y1 = v; v = H[t + 2]; if (v > z1) z1 = v; v = C[t]; if (v < u0) u0 = v; if (v > u1) u1 = v; v = C[t + 1]; if (v < v0) v0 = v; if (v > v1) v1 = v; v = C[t + 2]; if (v < w0) w0 = v; if (v > w1) w1 = v; }
    N.push(x0, y0, z0, x1, y1, z1); if (b - a <= 4) { E[q * 2] = -a - 1; E[q * 2 + 1] = b - a; return q; }
    const eu = u1 - u0, ev = v1 - v0, ew = w1 - w0, ax = eu >= ev && eu >= ew ? 0 : ev >= ew ? 1 : 2, mi = (ax === 0 ? u0 + u1 : ax === 1 ? v0 + v1 : w0 + w1) / 2; let i = a, j = b - 1;
    while (i <= j) if (C[ordre[i] * 3 + ax] < mi) i++; else { const t = ordre[i]; ordre[i] = ordre[j]; ordre[j--] = t; }
    if (i === a || i === b) i = (a + b) >> 1; const g = fais(a, i), d = fais(i, b); E[q * 2] = g; E[q * 2 + 1] = d; return q;
  };
  if (n) fais(0, n); const R = new Float32Array(n * 9); for (let i = 0; i < n; i++) R.set(P.subarray(ordre[i] * 9, ordre[i] * 9 + 9), i * 9);
  return { noeuds: new Float32Array(N), enfants: new Int32Array(E), tris: R };
}
const pile = new Int32Array(256);
/** Premier triangle touché, dans le repère du modèle. */
export function toucheArbre(A: Arbre, o: V3, d: V3, max: number): { t: number; n: V3 } | null {
  if (!A.enfants.length) return null; const ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2], N = A.noeuds, T = A.tris; let best = max, bi = -1, h = 0; pile[h++] = 0;
  while (h) {
    const q = pile[--h], b = q * 6; let a = (N[b] - o[0]) * ix, c = (N[b + 3] - o[0]) * ix, t0 = Math.min(a, c), t1 = Math.max(a, c);
    a = (N[b + 1] - o[1]) * iy; c = (N[b + 4] - o[1]) * iy; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); a = (N[b + 2] - o[2]) * iz; c = (N[b + 5] - o[2]) * iz; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
    if (!(t1 >= Math.max(t0, 0) - 1e-6 && t0 < best)) continue; const e = A.enfants[q * 2];
    if (e >= 0) { pile[h++] = e; pile[h++] = A.enfants[q * 2 + 1]; continue; }
    for (let i = -e - 1, f = i + A.enfants[q * 2 + 1]; i < f; i++) {
      const p = i * 9, x0 = T[p], y0 = T[p + 1], z0 = T[p + 2], ax = T[p + 3] - x0, ay = T[p + 4] - y0, az = T[p + 5] - z0, bx = T[p + 6] - x0, by = T[p + 7] - y0, bz = T[p + 8] - z0;
      const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-12) continue;
      const sx = o[0] - x0, sy = o[1] - y0, sz = o[2] - z0, u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-6 || u > 1.000001) continue;
      const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < -1e-6 || u + v > 1.000001) continue;
      const t = (bx * qx + by * qy + bz * qz) / det; if (t > 1e-6 && t < best) { best = t; bi = i; }
    }
  }
  if (bi < 0) return null; const p = bi * 9; return { t: best, n: cross([T[p + 3] - T[p], T[p + 4] - T[p + 1], T[p + 5] - T[p + 2]], [T[p + 6] - T[p], T[p + 7] - T[p + 1], T[p + 8] - T[p + 2]]) };
}

const PAS = 8, RANGS = 2048, GEANT = 4096;      // cases de 8 m ; au-delà de GEANT cases (plus de 500 m de côté), l'objet est rangé à part
const rang = (v: number) => Math.max(0, Math.min(RANGS - 1, Math.floor((v + 8192) / PAS)));
interface Pose { m: M3; min: V3; max: V3; cases: number[] }
export class Monde {
  carte: Carte; modeles: Modeles; private poses = new Map<number, Pose>(); private grille = new Map<number, Set<number>>(); private geants = new Set<number>(); private relief: Int16Array; private res: number; private trous: Uint8Array; private rt: number;
  constructor(carte: Carte, modeles: Modeles) {
    this.carte = carte; this.modeles = modeles; const t = carte.couches.get('terrain')!.slice(), a = carte.couches.get('alpha')!; this.relief = new Int16Array(t.buffer); this.res = Math.sqrt(this.relief.length); this.trous = a; this.rt = Math.sqrt(a.length);
    for (const o of carte.objets.values()) this.place(o);
  }
  private cle = (i: number, j: number) => i * 65536 + j;
  place(o: Objet) {
    this.oublie(o.no); const M = this.modeles.modele(o.prefab), m = matrice(o.rotation), lo: V3 = [1e30, 1e30, 1e30], hi: V3 = [-1e30, -1e30, -1e30], a = M?.min ?? [-.3, -.3, -.3], b = M?.max ?? [.3, .3, .3], e: V3 = M?.repere ? [1, 1, 1] : o.echelle;
    for (let i = 0; i < 8; i++) { const p = add(o.position, appl(m, [(i & 1 ? b : a)[0] * e[0], (i & 2 ? b : a)[1] * e[1], (i & 4 ? b : a)[2] * e[2]])); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
    const c: number[] = [], i0 = rang(lo[0]), i1 = rang(hi[0]), j0 = rang(lo[2]), j1 = rang(hi[2]); if ((i1 - i0 + 1) * (j1 - j0 + 1) > GEANT) this.geants.add(o.no); else for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.cle(i, j); c.push(k); let s = this.grille.get(k); if (!s) this.grille.set(k, s = new Set()); s.add(o.no); }
    this.poses.set(o.no, { m, min: lo, max: hi, cases: c });
  }
  oublie(no: number) { const p = this.poses.get(no); if (p) { for (const k of p.cases) this.grille.get(k)?.delete(no); this.geants.delete(no); this.poses.delete(no); } }
  boite(no: number) { const p = this.poses.get(no); return p && { min: p.min, max: p.max }; }
  /** Le sol a changé : on relit les lignes touchées. */
  relisSol(couche: string, y: number, h: number) { if (couche === 'terrain') { const o = this.carte.couches.get('terrain')!, w = this.res * 2; new Uint8Array(this.relief.buffer).set(o.subarray(y * w, (y + h) * w), y * w); } }
  /** « plein » : la hauteur du relief même là où il est percé. */
  hauteurSol(x: number, z: number, plein = false): number | null {
    const S = this.carte.taille, n = this.res - 1, u = Math.max(0, Math.min(n - 1e-3, (x / S + .5) * n)), v = Math.max(0, Math.min(n - 1e-3, (z / S + .5) * n)), i = u | 0, j = v | 0, f = u - i, g = v - j, R = this.relief, r = this.res;
    if (Math.abs(x) > S / 2 || Math.abs(z) > S / 2) return null; const a = Math.min(this.rt - 1, ((x / S + .5) * this.rt) | 0), b = Math.min(this.rt - 1, ((z / S + .5) * this.rt) | 0); if (!plein && this.trous[b * this.rt + a] < 128) return null;
    return ((R[j * r + i] * (1 - f) + R[j * r + i + 1] * f) * (1 - g) + (R[(j + 1) * r + i] * (1 - f) + R[(j + 1) * r + i + 1] * f) * g) / 32766 * 1000 - 500;
  }
  /** Les endroits où le sol a été percé (entrées de grottes, sous-sols), avec la hauteur qu'il aurait. */
  perces() { const L: { i: number; j: number; x: number; z: number; h: number; pas: number }[] = [], S = this.carte.taille, n = this.rt, r = this.res; for (let k = 0; k < this.trous.length; k++) if (this.trous[k] < 128) { const i = k % n, j = (k / n) | 0, x = ((i + .5) / n - .5) * S, z = ((j + .5) / n - .5) * S, a = Math.round((i + .5) / n * (r - 1)), b = Math.round((j + .5) / n * (r - 1)); L.push({ i, j, x, z, h: this.relief[b * r + a] / 32766 * 1000 - 500, pas: S / n }); } return L; }
  voisins(min: V3, max: V3) { const s = new Set<number>(), voit = (n: number) => { const p = this.poses.get(n)!; if (p.min.every((v, k) => v <= max[k] && p.max[k] >= min[k])) s.add(n); }, i1 = rang(max[0]), j1 = rang(max[2]); for (const n of this.geants) voit(n); for (let i = rang(min[0]); i <= i1; i++) for (let j = rang(min[2]); j <= j1; j++) for (const n of this.grille.get(this.cle(i, j)) ?? []) voit(n); return [...s]; }
  /** Première surface rencontrée par un rayon : objet ou relief. */
  rayon(o: V3, dir: V3, max = 5000, sauf?: Set<number>, reperes = false): Impact | null {
    const d = norm(dir); let best: Impact | null = null, lim = max; const vus = new Set<number>();
    const essaie = (no: number) => {
      if (vus.has(no) || sauf?.has(no)) return; vus.add(no); const p = this.poses.get(no)!; let t0 = 0, t1 = lim; for (let k = 0; k < 3; k++) { const a = (p.min[k] - o[k]) / d[k], b = (p.max[k] - o[k]) / d[k]; if (Number.isNaN(a) || Number.isNaN(b)) continue; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 > t1) return;
      const ob = this.carte.objets.get(no)!, M = this.modeles.modele(ob.prefab), e = ob.echelle; if (!M || M.repere) { if (reperes && t0 < lim) { lim = t0; best = { distance: t0, point: add(o, mul(d, t0)), normale: [0, 1, 0], objet: no }; } return; }
      const A = this.modeles.arbre(ob.prefab); if (!A || !e[0] || !e[1] || !e[2]) return; const lo = applT(p.m, sub(o, ob.position)), ld = applT(p.m, d), h = toucheArbre(A, [lo[0] / e[0], lo[1] / e[1], lo[2] / e[2]], [ld[0] / e[0], ld[1] / e[1], ld[2] / e[2]], lim);
      if (h) { lim = h.t; let n = norm(appl(p.m, [h.n[0] / e[0], h.n[1] / e[1], h.n[2] / e[2]])); if (dot(n, d) > 0) n = mul(n, -1); best = { distance: h.t, point: add(o, mul(d, h.t)), normale: n, objet: no }; }
    };
    // parcours des cases de la grille le long du rayon
    let x = (o[0] + 8192) / PAS, z = (o[2] + 8192) / PAS, i = Math.floor(x), j = Math.floor(z); const dx = d[0] / PAS, dz = d[2] / PAS, si = Math.sign(dx), sj = Math.sign(dz);
    let tx = dx ? ((si > 0 ? i + 1 : i) - x) / dx : 1e30, tz = dz ? ((sj > 0 ? j + 1 : j) - z) / dz : 1e30, t = 0; const ex = dx ? 1 / Math.abs(dx) : 1e30, ez = dz ? 1 / Math.abs(dz) : 1e30;
    for (const n of this.geants) essaie(n);
    while (t <= lim && i >= 0 && j >= 0 && i < RANGS && j < RANGS) { for (const n of this.grille.get(this.cle(i, j)) ?? []) essaie(n); if (tx < tz) { t = tx; tx += ex; i += si; } else { t = tz; tz += ez; j += sj; } }
    // relief
    if (d[1] < -.9999) { const h = this.hauteurSol(o[0], o[2]); if (h !== null && h <= o[1] && o[1] - h < lim) best = { distance: o[1] - h, point: [o[0], h, o[2]], normale: this.normaleSol(o[0], o[2]), objet: null }; return best; }
    let ta = 0, da: number | null = null; for (let s = 0; s < lim;) { const p = add(o, mul(d, s)), h = this.hauteurSol(p[0], p[2]), e = h === null ? null : p[1] - h; if (e !== null && e <= 0 && da !== null && da > 0) { let a = ta, b = s; for (let k = 0; k < 24; k++) { const m = (a + b) / 2, q = add(o, mul(d, m)); if (q[1] - (this.hauteurSol(q[0], q[2]) ?? -1e9) > 0) a = m; else b = m; } const q = add(o, mul(d, b)); if (b < lim) best = { distance: b, point: q, normale: this.normaleSol(q[0], q[2]), objet: null }; break; } da = e; ta = s; s += Math.max(.4, e === null ? 1 : Math.abs(e) * .35); }
    return best;
  }
  normaleSol(x: number, z: number): V3 { const h = (a: number, b: number) => this.hauteurSol(a, b) ?? 0; return norm([h(x - .5, z) - h(x + .5, z), 1, h(x, z - .5) - h(x, z + .5)]); }
}
