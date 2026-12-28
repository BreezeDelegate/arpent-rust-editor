// Ce que la fenêtre charge dans la carte graphique : seulement les modèles et les images des objets de la carte ouverte, jamais tout ce qui a été lu dans le jeu depuis l'installation.
// Pour elle, c'est un paquet normal qui ne fait que grandir par le bout ; ici, ce sont des morceaux du grand paquet. Rien n'est recopié sur le disque.
import fs from 'node:fs'; import path from 'node:path'; import type { Modeles, Paquet } from './geometrie.ts';
type Fichier = 'sommets' | 'indices' | 'couleurs' | 'reliefs'; interface Bout { ici: number; la: number; n: number }
export class Mince {
  private mod: () => Modeles; private src = ''; private cle = 0; private ids = new Set<number>(); private bouts!: Record<Fichier, Bout[]>; private P: any; private fins = new Map<number, number>(); private vus = new Map<string, [number, number]>(); private couches!: Record<'couleurs' | 'reliefs', Map<number, number>>; private mats = new Map<number, number>();
  constructor(mod: () => Modeles) { this.mod = mod; }
  /** Octets d'une image avec toutes ses tailles réduites. */
  private parCouche(t: number) { let n = 0; for (; t >= 1; t >>= 1) n += Math.max(1, t / 4) ** 2 * 16; return n; }
  /** Une autre carte : on repart de zéro. */
  vide() { this.src = ''; }
  private refait(P: Paquet) {
    this.src = P.gen ?? '-'; this.cle++; this.ids.clear(); this.vus.clear(); this.mats.clear(); this.bouts = { sommets: [], indices: [], couleurs: [], reliefs: [] }; this.couches = { couleurs: new Map(), reliefs: new Map() };
    this.P = { taille: P.taille, couleurs: 0, reliefs: 0, sols: [], modeles: [], prefabs: {}, matieres: [], sommets: 0, indices: 0, version: P.version, gen: `-m${process.pid}x${this.cle}` };
    this.couche('couleurs', 0); this.couche('reliefs', 0); this.P.sols = (P.sols as any[]).map(s => ({ ...s, c: this.couche('couleurs', s.c), r: this.couche('reliefs', s.r) })); this.ajoute(P, 0);
  }
  private bout(f: Fichier, la: number, n: number) { const L = this.bouts[f], d = L.at(-1), ici = d ? d.ici + d.n : 0; if (d && d.la + d.n === la) d.n += n; else L.push({ ici, la, n }); }
  private couche(f: 'couleurs' | 'reliefs', k: number): number { if (k < 0) return k; let v = this.couches[f].get(k); if (v === undefined) { this.couches[f].set(k, v = this.P[f]++ as number); const z = this.parCouche(this.P.taille); this.bout(f, k * z, z); } return v; }
  private matiere(P: Paquet, k: number) { let v = this.mats.get(k); if (v === undefined) { const m = P.matieres[k] as any; this.mats.set(k, v = this.P.matieres.length as number); this.P.matieres.push({ ...m, tex: this.couche('couleurs', m.tex), rel: this.couche('reliefs', m.rel), mt: m.mt ? this.couche('couleurs', m.mt & 65535) | (m.mt >>> 16 ? this.couche('reliefs', m.mt >>> 16) << 16 : 0) : 0, em: [m.em[0], m.em[1], m.drap & 2048 && m.em[2] ? this.couche('couleurs', Math.floor(m.em[2])) + m.em[2] % 1 : m.em[2], m.em[3] > 0 ? this.couche('couleurs', m.em[3]) : m.em[3]] }); } return v; }
  private ajoute(P: Paquet, id: number) {
    const i = P.prefabs[id]; if (i === undefined) return false; this.ids.add(id); const m = P.modeles[i], a = Math.min(...m.tirs.map(t => t[3])), b = Math.max(...m.tirs.map(t => t[3] + t[4])), cle = m.base + ':' + a;
    /* les objets invisibles partagent le même cube repère */ let de = this.vus.get(cle); if (de === undefined) { this.vus.set(cle, de = [this.P.sommets, this.P.indices]); const n = this.mod().fin(m.base) - m.base; this.bout('sommets', m.base * 20, n * 20); this.bout('indices', a * 4, (b - a) * 4); this.P.sommets += n; this.P.indices += b - a; }
    const [base, ind] = de; this.P.prefabs[id] = this.P.modeles.length; this.P.modeles.push({ ...m, base, tirs: m.tirs.map(t => [t[0], t[1], t[2], t[3] - a + ind, t[4], this.matiere(P, t[5]), t[6]]) }); return true;
  }
  /** Ces objets doivent être visibles. Vrai si la fenêtre a du nouveau à lire. */
  veut(ids: Iterable<number>) { const P = this.mod().paquet; if ((P.gen ?? '-') !== this.src) this.refait(P); let plus = false; for (const id of ids) if (!this.ids.has(id) && this.ajoute(P, id)) plus = true; return plus; }
  get json() { return JSON.stringify(this.P); } get modeles() { return this.P.modeles.length as number; }
  /** Le fichier virtuel demandé, ou rien si ce nom n'est pas à nous. */
  fichier(nom: string): { f: Fichier; taille: number } | null { const m = /^(sommets|indices|couleurs|reliefs)(-m\d+x\d+)\.bin$/.exec(nom); if (!m || !this.P || m[2] !== this.P.gen) return null; const f = m[1] as Fichier, d = this.bouts[f].at(-1); return { f, taille: d ? d.ici + d.n : 0 }; }
  async lit(f: Fichier, a: number, z: number): Promise<Buffer> {
    const B = Buffer.allocUnsafe(z - a), h = await fs.promises.open(path.join(this.mod().dossier, f + (this.src === '-' ? '' : this.src) + '.bin'), 'r'); try { const L = this.bouts[f]; let i = 0, j = L.length; while (i < j) { const m = (i + j) >> 1; if (L[m].ici + L[m].n <= a) i = m + 1; else j = m; }
      for (; i < L.length && L[i].ici < z; i++) { const s = L[i], x = Math.max(a, s.ici), y = Math.min(z, s.ici + s.n); for (let o = x; o < y;) { const { bytesRead: k } = await h.read(B, o - a, y - o, s.la + o - s.ici); if (!k) throw new Error('Paquet incomplet'); o += k; } } } finally { await h.close(); } return B;
  }
}
