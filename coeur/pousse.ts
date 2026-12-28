// Ce que le serveur de Rust fera pousser sur la carte : arbres, buissons, minerais, plantes, barils. Calculé avec les règles lues dans le jeu, montré seulement, jamais écrit dans la carte.
import fs from 'node:fs'; import path from 'node:path'; import { z } from 'zod'; import type { Carte, V3 } from './carte.ts'; import { angles, matrice, prod, vers } from './maths.ts'; import { python } from './catalogue.ts'; import { CACHE } from './lieux.ts'; import type { Commande, Editeur } from './commandes.ts';

export interface Famille { nom: string; densite: number; sol: number; climat: number; un: number; tous: number; sauf: number; seuil: number; rayon: number; groupe: [number, number, number]; filtre: number; grand: number; droit: number; eau: number; essais: number; modeles: [string, number][] }
export interface Pousse { no: number; prefab: number; famille: number; position: V3; rotation: V3 }
export const GENRES = { arbres: 'Arbres', buissons: 'Buissons', minerais: 'Minerais', cueillette: 'À ramasser', butin: 'Barils et épaves' } as const; export type Genre = keyof typeof GENRES;
export const genreDe = (f: { nom: string }): Genre => /bushes/.test(f.nom) ? 'buissons' : /(^|_)ores?(_|$)/.test(f.nom) ? 'minerais' : /^(jungle-)?(plant|collectable)/.test(f.nom) ? 'cueillette' : /junk|dive|shore|loot/.test(f.nom) ? 'butin' : 'arbres';

/** Les cases que le serveur regarde : une par quatre mètres environ, avec les règles, le climat dominant et la part de chaque sol. */
export class Cases {
  n: number; taille: number; regles: Int32Array; climat: Uint8Array; sols: Uint8Array;
  constructor(c: Carte) {
    const n = this.n = 2 ** Math.ceil(Math.log2(c.taille * .25)), T = c.couches.get('topology'), B = c.couches.get('biome'), S = c.couches.get('splat')!; this.taille = c.taille; this.regles = new Int32Array(n * n); this.climat = new Uint8Array(n * n).fill(2); this.sols = new Uint8Array(n * n * 8);
    const pris = (z: number) => Int32Array.from({ length: n }, (_, i) => Math.min(z - 1, Math.floor((i + .5) / n * z)));
    if (T) { const z = Math.sqrt(T.length / 4), k = pris(z), v = new DataView(T.buffer, T.byteOffset, T.length); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.regles[j * n + i] = v.getInt32((k[j] * z + k[i]) * 4, true); }
    if (B) { const p = [4, 5].find(p => Number.isInteger(Math.sqrt(B.length / p)))!, z = Math.sqrt(B.length / p), k = pris(z); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = -1, q = 1; for (let b = 0; b < p; b++) { const x = B[(b * z + k[j]) * z + k[i]]; if (x > m) { m = x; q = b; } } this.climat[j * n + i] = 1 << q; } }
    const z = Math.sqrt(S.length / 8), k = pris(z); for (let b = 0; b < 8; b++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.sols[(j * n + i) * 8 + b] = S[(b * z + k[j]) * z + k[i]];
  }
  /** De 0 à 255 : la chance que cette famille pousse dans cette case. */
  chance(f: Famille, c: number) {
    const r = this.regles[c]; if (f.un !== -1 && !(r & f.un) || (r & f.tous) !== f.tous || (r & f.sauf)) return 0; if (f.climat !== -1 && !(this.climat[c] & f.climat)) return 0;
    let v = 255; if (f.sol !== -1) { v = 0; for (let b = 0; b < 8; b++) if (f.sol & 1 << b) v += this.sols[c * 8 + b]; v = Math.min(255, v); } return v / 255 < f.seuil ? 0 : v;
  }
  /** Chances de toutes les cases, et combien d'exemplaires le serveur vise. */
  pese(f: Famille) { const n = this.n * this.n, P = new Uint8Array(n); let s = 0; for (let c = 0; c < n; c++) s += P[c] = this.chance(f, c); const a = this.taille ** 2; return { P, s, vise: s ? Math.round((f.grand ? a : Math.min(a, 16e6)) * f.densite * 1e-6 * (f.filtre ? s / 255 / n : 1)) : 0 }; }
}
const FICHIER = path.join(CACHE, 'pousse.json'), REGLE = 1;
export const litFamilles = (f = FICHIER): Famille[] => JSON.parse(fs.readFileSync(f, 'utf8')).familles;
/** Les règles sont relues quand Rust change. */
async function regles(e: Editeur) { let v: { regle: number; version: string } | null = null; try { v = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch { /* jamais lues */ } if (v?.regle !== REGLE || e.catalogue?.version && v.version !== e.catalogue.version) { e.dire({ type: 'etape', texte: 'Je lis dans le jeu ce que le serveur fait pousser, une seule fois' }); await python('pousse.py', []); } return litFamilles(); }
/** Un nombre entre 0 et 1, toujours le même pour les mêmes entrées : retoucher un coin de la carte ne change pas les arbres des autres. */
export function hasard(a: number, b: number, c: number, d: number) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f) ^ Math.imul(d + 0x2545f491, 0x5bd1e995); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
const FLOTTE = /water/;
export class Pousses {
  genres = new Set<Genre>(); graine = 1; familles: Famille[] = []; L = new Map<string, Pousse>(); vise: Record<string, number> = {}; duree = 0; private e: Editeur; private suivant = -2; private minute: NodeJS.Timeout | undefined; private tour = 0;
  constructor(e: Editeur) { this.e = e; }
  private place(f: Famille, x: number, z: number): [number, V3] | null {
    const M = this.e.monde, h = M.hauteurSol(x, z, true); if (h === null || M.hauteurSol(x, z) === null) return null; if (FLOTTE.test(f.nom)) return [0, [0, 1, 0]];
    if (h < 0 && genreDe(f) !== 'butin' && !/swamp|drift/.test(f.nom)) return null; const r = M.rayon([x, h + 50, z], [0, -1, 0], 50.5); if (r && r.objet !== null) return null; return [h, f.droit ? [0, 1, 0] : M.normaleSol(x, z)];
  }
  /** Le tirage complet, avec le même nombre d'exemplaires que le serveur, au hasard près. */
  tire(): Map<string, Omit<Pousse, 'no'>> {
    const t0 = performance.now(), K = new Cases(this.e.carte), n = K.n, pas = K.taille / n, R = new Map<string, Omit<Pousse, 'no'>>(), tas = new Set<number>(); this.vise = {};
    this.familles.forEach((f, q) => {
      const g = genreDe(f); if (!this.genres.has(g)) return; const { P, s, vise } = K.pese(f), G = f.modeles.map(([p, w]) => [this.e.catalogue?.fiche(p)?.id, w] as const).filter((x): x is [number, number] => x[0] !== undefined && x[1] > 0), W = G.reduce((a, x) => a + x[1], 0); if (!vise || !W) return; this.vise[f.nom] = vise;
      const [a, b, d] = f.groupe, moyen = Math.max(1, (a + b) / 2), k = vise / s / moyen, r = (c: number, i: number) => hasard(this.graine, q, c, i);
      const met = (c0: number, m: number) => { for (let e = 0; e < 14; e++) { const u = m * 64 + e * 4 + 8, dans = (m ? d : 0) + e, i = c0 % n + Math.round((r(c0, u) * 2 - 1) * dans), j = Math.floor(c0 / n) + Math.round((r(c0, u + 1) * 2 - 1) * dans); if (i < 0 || j < 0 || i >= n || j >= n || !P[j * n + i]) continue; const x = (i + r(c0, u + 2)) * pas - K.taille / 2, z = (j + r(c0, u + 3)) * pas - K.taille / 2, h = this.place(f, x, z); if (!h) continue; if (g === 'butin') { const t = Math.floor(x / 12) * 4096 + Math.floor(z / 12); if ([-4097, -4096, -4095, -1, 0, 1, 4095, 4096, 4097].some(v => tas.has(t + v))) continue; tas.add(t); } // le serveur ne met pas deux épaves l’une dans l’autre
        let v = r(c0, m * 64 + 5) * W, p = G[0][0]; for (const [no, w] of G) { p = no; if ((v -= w) < 0) break; } const cap: V3 = [0, r(c0, m * 64 + 6) * 360, 0]; R.set(`${q}.${c0}.${m}`, { prefab: p, famille: q, position: [x, h[0], z], rotation: h[1][1] > .9999 ? cap : angles(prod(vers([0, 1, 0], h[1]), matrice(cap))) }); return; } };
      for (let c = 0; c < P.length; c++) if (P[c]) { const l = Math.min(1, k * P[c]), nb = Math.floor(l) + (r(c, 0) < l % 1 ? 1 : 0); let m = 0; for (let i = 0; i < nb; i++) for (let t = a + Math.floor(r(c, i + 1) * (b - a + 1)); t > 0; t--) met(c, m++); }
    }); this.duree = Math.round(performance.now() - t0); return R;
  }
  /** Refait le tirage et n'envoie à la fenêtre que ce qui change. */
  async refait() {
    clearTimeout(this.minute); this.minute = undefined; const no = ++this.tour; if (this.genres.size && !this.familles.length) this.familles = await regles(this.e); const N = this.genres.size ? this.tire() : new Map<string, Omit<Pousse, 'no'>>();
    if (N.size) await this.e.prepare([...new Set([...N.values()].map(p => p.prefab))].map(p => this.e.catalogue!.parNumero(p)!.p)); if (no !== this.tour) return; const otes: number[] = [], mis: Pousse[] = [];
    for (const [k, p] of this.L) { const x = N.get(k); if (x && x.prefab === p.prefab && x.position.every((v, i) => v === p.position[i]) && x.rotation.every((v, i) => v === p.rotation[i])) N.delete(k); else { otes.push(p.no); this.L.delete(k); } }
    for (const [k, p] of N) { const x = { no: this.suivant--, ...p }; this.L.set(k, x); mis.push(x); } this.e.dire({ type: 'pousses', ...this.etat(), otes, mis: mis.map(plate) });
  }
  /** Le sol, un objet ou une route a changé : on attend que la main s'arrête. */
  change() { if (!this.genres.size) return; clearTimeout(this.minute); this.minute = setTimeout(() => void this.refait().catch(x => this.e.dire({ type: 'avis', texte: 'L’aperçu des arbres et minerais n’a pas pu être refait : ' + (x as Error).message })), Math.max(500, this.duree)); this.minute.unref(); }
  ferme() { clearTimeout(this.minute); this.genres.clear(); this.tour++; }
  etat() { const C: Partial<Record<Genre, { vus: number; attendus: number }>> = {}; for (const f of this.familles) if (this.vise[f.nom] && this.genres.has(genreDe(f))) (C[genreDe(f)] ??= { vus: 0, attendus: 0 }).attendus += this.vise[f.nom]; for (const p of this.L.values()) { const c = C[genreDe(this.familles[p.famille])]; if (c) c.vus++; } return { genres: [...this.genres], graine: this.graine, total: this.L.size, compte: C }; }
}
const plate = (p: Pousse) => [p.no, p.prefab, ...[...p.position, ...p.rotation].map(v => Math.round(v * 1000) / 1000)];
const NOMS = Object.keys(GENRES) as [Genre, ...Genre[]];
export function commandesPousse(commande: <S extends z.ZodObject>(c: Commande<S>) => void) {
  commande({ nom: 'pousses.montrer', titre: 'Montrer ce qui poussera', lecture: true, description: 'Montre ou cache les arbres, buissons, minerais, plantes et barils que le serveur de Rust fera apparaître tout seul sur cette carte, avec les règles du jeu. Seulement un aperçu : rien n’est ajouté à la carte, et l’emplacement exact change à chaque serveur, mais pas la densité ni les zones. L’aperçu suit les changements du sol.', schema: z.object({ genres: z.array(z.enum(NOMS)).default([...NOMS]).describe('ce qu’il faut montrer ; une liste vide cache tout'), graine: z.number().int().min(1).max(1e6).optional().describe('un autre nombre donne un autre tirage') }),
    async faire(e, a) { const P = e.pousses; P.genres = new Set(a.genres); if (a.graine) P.graine = a.graine; await P.refait(); return P.etat(); } });
  commande({ nom: 'pousses.etat', titre: 'Ce qui poussera', lecture: true, description: 'Dit ce que l’aperçu montre, et combien d’exemplaires de chaque famille le serveur fera pousser sur la carte telle qu’elle est, même si l’aperçu est caché.', schema: z.object({ detail: z.boolean().default(false).describe('le nombre attendu pour chaque famille du jeu'), objets: z.boolean().default(false).describe('la place de chaque exemplaire montré') }),
    async faire(e, a) { const P = e.pousses, r = P.etat(); let familles; if (a.detail) { const F = P.familles.length ? P.familles : await regles(e), K = new Cases(e.carte); familles = F.map(f => ({ famille: f.nom, genre: genreDe(f), attendus: K.pese(f).vise })).filter(f => f.attendus); } return { ...r, ...(familles ? { familles } : {}), ...(a.objets ? { objets: [...P.L.values()].map(plate) } : {}) }; } });
}
