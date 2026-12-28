// Ce qu'on range dans l'éditeur sans toucher à la carte : objets masqués, verrouillés, groupes, préfabs maison et leurs copies.
// Chaque changement va dans le journal, comme un déplacement : Ctrl+Z le défait. marques.json n'est plus que le point de départ des anciens projets.
import fs from 'node:fs'; import type { Copie, Modele } from './prefabs.ts'; import type { Ecran, Piece } from './ecran.ts'; import type { Fil } from './fils.ts';
export interface Groupe { id: number; nom: string; objets: Set<number> }
interface GroupeEcrit { id: number; nom: string; objets: number[] }
type PlusMoins = [plus: number[], moins: number[]];
export interface EcartMarques { masques?: PlusMoins; verrous?: PlusMoins; groupes?: { avant: GroupeEcrit[]; apres: GroupeEcrit[] }; prefabs?: { avant: Modele[]; apres: Modele[] }; copies?: { avant: Copie[]; apres: Copie[] }; ecrans?: { avant: Ecran[]; apres: Ecran[] }; pieces?: { avant: Piece[]; apres: Piece[] }; fils?: { avant: Fil[]; apres: Fil[] } }
/** Ce qui diffère entre deux listes. Modèles et copies ne sont jamais modifiés sur place, mais remplacés : comparer l'objet suffit. */
function differe<K, V>(a: Map<K, V>, b: Map<K, V>) { const avant: V[] = [], apres: V[] = []; for (const [k, v] of a) if (b.get(k) !== v) avant.push(v); for (const [k, v] of b) if (a.get(k) !== v) apres.push(v); return avant.length || apres.length ? { avant, apres } : undefined; }
function rejoue<K, V extends { id: K }>(m: Map<K, V>, e: { avant: V[]; apres: V[] }, sens: 'avant' | 'apres') { for (const x of e[sens === 'avant' ? 'apres' : 'avant']) m.delete(x.id); for (const x of e[sens]) m.set(x.id, x); return range(m); }
/** Toujours dans l'ordre des numéros : le même état donne la même liste, quel que soit le chemin pour y arriver. */
const range = <K, V>(m: Map<K, V>) => new Map([...m].sort((a, b) => a[0] < b[0] ? -1 : 1));
const moins = (a: Set<number>, b: Set<number>) => [...a].filter(n => !b.has(n)), ecrit = (g: Groupe): GroupeEcrit => ({ id: g.id, nom: g.nom, objets: [...g.objets] });
export class Marques {
  masques = new Set<number>(); verrous = new Set<number>(); groupes = new Map<number, Groupe>(); abime = false; prefabs = new Map<string, Modele>(); copies = new Map<number, Copie>(); /** écrans du jeu et leurs éléments */ ecrans = new Map<string, Ecran>(); pieces = new Map<number, Piece>(); /** fils entre appareils */ fils = new Map<number, Fil>(); private depart: { fils: Map<number, Fil>; ecrans: Map<string, Ecran>; pieces: Map<number, Piece>; prefabs: Map<string, Modele>; copies: Map<number, Copie>; masques: Set<number>; verrous: Set<number>; groupes: Map<number, GroupeEcrit> } | null = null;
  constructor(fichier: string | null) { if (!fichier || !fs.existsSync(fichier)) return; try { const j = JSON.parse(fs.readFileSync(fichier, 'utf8')), m = new Set<number>(j.masques), v = new Set<number>(j.verrous), g = new Map<number, Groupe>(j.groupes.map((g: GroupeEcrit) => [g.id, { ...g, objets: new Set(g.objets) }])); this.masques = m; this.verrous = v; this.groupes = g; } catch { this.abime = true; if (!fs.existsSync(fichier + '.abime')) fs.copyFileSync(fichier, fichier + '.abime'); } }
  groupeDe(no: number) { for (const g of this.groupes.values()) if (g.objets.has(no)) return g; return undefined; }
  private index: { de: Map<number, Copie>; nos: Map<number, Copie> } | null = null;
  /** La copie de préfab dont cet objet fait partie. */
  copieDe(no: number) { if (this.index?.de !== this.copies) { const nos = new Map<number, Copie>(); for (const c of this.copies.values()) for (const n of Object.values(c.pieces)) nos.set(n, c); this.index = { de: this.copies, nos }; } return this.index.nos.get(no); }
  libre(no: number) { return !this.masques.has(no) && !this.verrous.has(no); }
  etat() { return { masques: [...this.masques], verrous: [...this.verrous], groupes: [...this.groupes.values()].map(ecrit), copies: [...this.copies.values()].map(c => ({ id: c.id, prefab: c.prefab, nom: this.prefabs.get(c.prefab)?.nom ?? '', objets: Object.values(c.pieces) })), fils: [...this.fils.values()] }; }
  compte() { return { masques: this.masques.size, verrouilles: this.verrous.size, groupes: this.groupes.size, prefabs: this.prefabs.size }; }
  // ---- modifications : la première garde une photo de l'état d'avant
  private touche() { this.depart ??= { fils: this.fils, ecrans: this.ecrans, pieces: this.pieces, prefabs: this.prefabs, copies: this.copies, masques: new Set(this.masques), verrous: new Set(this.verrous), groupes: new Map([...this.groupes].map(([k, g]) => [k, ecrit(g)])) }; }
  /** Sans objets : enlève la marque partout. */
  marque(quoi: 'masques' | 'verrous', objets: number[] | undefined, oui: boolean) { this.touche(); if (!objets) this[quoi].clear(); else for (const n of objets) if (oui) this[quoi].add(n); else this[quoi].delete(n); }
  groupe(objets: number[], nom?: string) { this.touche(); for (const [id, g] of this.groupes) { for (const n of objets) g.objets.delete(n); if (!g.objets.size) this.groupes.delete(id); } const id = Math.max(0, ...this.groupes.keys()) + 1, g = { id, nom: nom ?? `Groupe ${id}`, objets: new Set(objets) }; this.groupes.set(id, g); return g; }
  defait(id: number) { this.touche(); return this.groupes.delete(id); }
  renomme(id: number, nom: string) { this.touche(); const g = this.groupes.get(id); if (g) g.nom = nom; return g; }
  // les deux listes sont recopiées à chaque changement : la photo et l'index gardent l'ancienne
  prefab(m: Modele) { this.touche(); this.prefabs = range(new Map(this.prefabs).set(m.id, m)); }
  sansPrefab(id: string) { this.touche(); this.prefabs = new Map(this.prefabs); this.prefabs.delete(id); }
  copie(c: Copie) { this.touche(); this.copies = new Map(this.copies).set(c.id, c); }
  sansCopie(id: number) { this.touche(); this.copies = new Map(this.copies); this.copies.delete(id); }
  fil(f: Fil) { this.touche(); if (this.fils === this.depart!.fils) this.fils = new Map(this.fils); this.fils.set(f.id, f); }
  sansFil(id: number) { this.touche(); if (this.fils === this.depart!.fils) this.fils = new Map(this.fils); this.fils.delete(id); }
  ecran(s: Ecran) { this.touche(); this.ecrans = range(new Map(this.ecrans).set(s.id, s)); }
  sansEcran(id: string) { this.touche(); this.ecrans = new Map(this.ecrans); this.ecrans.delete(id); }
  piece(p: Piece) { this.ajoutePieces([p]); }
  ajoutePieces(L: Piece[]) { this.touche(); if (this.pieces === this.depart!.pieces) this.pieces = new Map(this.pieces); for (const p of L) this.pieces.set(p.id, p); }
  sansPieces(S: Set<number>) { this.touche(); if (this.pieces === this.depart!.pieces) this.pieces = new Map(this.pieces); for (const n of S) this.pieces.delete(n); }
  /** Ce qui a changé depuis la photo ; rien si on n'y a pas touché, vide si tout est revenu pareil. La photo reste jusqu'à valide(). */
  ecart(): EcartMarques | undefined {
    const d = this.depart; if (!d) return undefined; const e: EcartMarques = {}; for (const k of ['masques', 'verrous'] as const) { const x: PlusMoins = [moins(this[k], d[k]), moins(d[k], this[k])]; if (x[0].length || x[1].length) e[k] = x; }
    const a: GroupeEcrit[] = [], b: GroupeEcrit[] = []; for (const id of new Set([...d.groupes.keys(), ...this.groupes.keys()])) { const p = d.groupes.get(id), g = this.groupes.get(id), q = g && ecrit(g); if (JSON.stringify(p) === JSON.stringify(q)) continue; if (p) a.push(p); if (q) b.push(q); } if (a.length || b.length) e.groupes = { avant: a, apres: b }; const p = differe(d.prefabs, this.prefabs), c = differe(d.copies, this.copies); if (p) e.prefabs = p; if (c) e.copies = c; const s = differe(d.ecrans, this.ecrans), q = differe(d.pieces, this.pieces); if (s) e.ecrans = s; if (q) e.pieces = q; const w = differe(d.fils, this.fils); if (w) { this.fils = range(this.fils); e.fils = w; } return e;
  }
  valide() { this.depart = null; }
  annule() { const d = this.depart; if (d) { this.fils = d.fils; this.ecrans = d.ecrans; this.pieces = d.pieces; this.prefabs = d.prefabs; this.copies = d.copies; this.masques = d.masques; this.verrous = d.verrous; this.groupes = new Map([...d.groupes].map(([k, g]) => [k, { ...g, objets: new Set(g.objets) }])); } this.depart = null; }
  applique(e: EcartMarques, sens: 'avant' | 'apres') {
    for (const k of ['masques', 'verrous'] as const) { const x = e[k]; if (!x) continue; const [plus, enleve] = sens === 'apres' ? x : [x[1], x[0]]; for (const n of plus) this[k].add(n); for (const n of enleve) this[k].delete(n); }
    if (e.prefabs) this.prefabs = rejoue(this.prefabs, e.prefabs, sens); if (e.copies) this.copies = rejoue(this.copies, e.copies, sens);
    if (e.fils) this.fils = rejoue(this.fils, e.fils, sens); if (e.ecrans) this.ecrans = rejoue(this.ecrans, e.ecrans, sens); if (e.pieces) this.pieces = rejoue(this.pieces, e.pieces, sens);
    if (e.groupes) { for (const g of e.groupes[sens === 'avant' ? 'apres' : 'avant']) this.groupes.delete(g.id); for (const g of e.groupes[sens]) this.groupes.set(g.id, { ...g, objets: new Set(g.objets) }); this.groupes = new Map([...this.groupes].sort((a, b) => a[0] - b[0])); }
  }
}
/** Les objets touchés par un écart, pour l'historique. */
export const objetsDe = (e?: EcartMarques) => { const s = new Set<number>(); if (e) { for (const x of [e.masques, e.verrous]) for (const l of x ?? []) for (const n of l) s.add(n); const g = e.groupes; if (g) for (const n of (g.apres.at(-1) ?? g.avant.at(-1))?.objets ?? []) s.add(n); for (const c of e.copies?.apres ?? e.copies?.avant ?? []) for (const n of Object.values(c.pieces)) s.add(n); for (const f of e.fils?.apres.length ? e.fils.apres : e.fils?.avant ?? []) { s.add(f.de); s.add(f.vers); } } return [...s]; };
