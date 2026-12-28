// Pinceaux du sol : relief, matières, trous. Le même code sert à la fenêtre (aperçu) et au cœur (résultat) : on obtient ce qu'on a vu.
// L'effet dépend du chemin du pinceau, jamais du temps passé : repasser au même endroit dans un trait n'ajoute rien. Une force de 3 m monte de 3 m.
export type P2 = [number, number];
export const MATIERES = { terre: 'Terre', neige: 'Neige', sable: 'Sable', roche: 'Roche', herbe: 'Herbe', foret: 'Sol de forêt', cailloux: 'Cailloux', gravier: 'Gravier' } as const; // dans l'ordre du jeu
export type Matiere = keyof typeof MATIERES; export const RANG = Object.keys(MATIERES) as Matiere[];
/** Les climats, dans l'ordre du jeu. */
export const CLIMATS = { aride: 'Aride', tempere: 'Tempéré', toundra: 'Toundra', arctique: 'Arctique', jungle: 'Jungle' } as const; export type Climat = keyof typeof CLIMATS; export const RANGC = Object.keys(CLIMATS) as Climat[];
/** Les règles du sol, un bit chacune, dans l'ordre du jeu. */
export const NOMS_REGLES = ['champ', 'falaise', 'sommet', 'bordplage', 'plage', 'foret', 'bordforet', 'mer', 'bordmer', 'decor', 'monument', 'route', 'bordroute', 'marais', 'riviere', 'bordriviere', 'lac', 'bordlac', 'large', 'rail', 'bordrail', 'batiment', 'bordfalaise', 'montagne', 'fouillis', 'autre', 'tier0', 'tier1', 'tier2', 'continent', 'colline'] as const; export type NomRegle = typeof NOMS_REGLES[number];
export const R = Object.fromEntries(NOMS_REGLES.map((n, i) => [n, 1 << i])) as Record<NomRegle, number>;
/** Ce que ces règles changent pour un joueur. */
export const ENCLAIR: [number, string][] = [[R.route | R.rail, 'construction interdite'], [R.batiment, 'rien ne pousse'], [R.mer | R.large, 'mer'], [R.lac | R.riviere, 'eau douce'], [R.falaise, 'falaise'], [R.bordfalaise, 'pied de falaise, minerais'], [R.foret, 'forêt'], [R.champ, 'prairie'], [R.plage, 'plage'], [R.marais, 'marais'], [R.monument, 'monument'], [R.montagne, 'montagne']];
const RESTE = R.tier0 | R.tier1 | R.tier2 | R.continent | R.monument, NATURE = 0x7fffffff & ~RESTE;
export interface Regle { nom: string; phrase: string; plus: number; moins: number; /** vaut aussi dans l'eau */ eau?: boolean }
export const REGLES = {
  vide: { nom: 'Rien ne pousse', phrase: 'Ni herbe, ni arbre, ni ressource. On peut toujours y construire.', plus: R.batiment, moins: 0, eau: true },
  interdit: { nom: 'Construction interdite', phrase: 'Les joueurs ne peuvent pas y poser de base. Rien n’y pousse non plus.', plus: R.route | R.batiment | R.decor, moins: 0, eau: true },
  prairie: { nom: 'Prairie', phrase: 'Herbe et fleurs, chanvre, animaux, quelques arbres.', plus: R.champ, moins: NATURE },
  foret: { nom: 'Forêt', phrase: 'Arbres, champignons, troncs. Demande aussi un sol peint en « Sol de forêt ».', plus: R.foret, moins: NATURE },
  minerai: { nom: 'Minerais', phrase: 'Pierre, métal et soufre apparaissent ici, comme au pied des falaises. Demande un sol de terre, roche, cailloux ou gravier.', plus: R.champ | R.bordfalaise, moins: NATURE },
  plage: { nom: 'Plage', phrase: 'Bois flotté et caisses de rivage.', plus: R.plage | R.bordmer | R.continent, moins: NATURE },
} satisfies Record<string, Regle>; export type NomPreset = keyof typeof REGLES; export const RANGR = Object.keys(REGLES) as NomPreset[];
export type Outil = 'monter' | 'baisser' | 'lisser' | 'aplanir' | 'pente' | 'eroder' | 'peindre' | 'percer' | 'reboucher' | 'regler';
export interface Pinceau { outil: Outil; rayon: number; /** mètres pour monter et baisser, sinon part de 0 à 1 */ force: number; /** 0 : bord net, 1 : tout en douceur */ doux: number; /** mètres ; aplanir : la hauteur voulue. monter et baisser : à ne pas dépasser */ hauteur?: number; matiere?: Matiere }
export interface Zone { x: number; y: number; l: number; h: number }
export const enMetres = (v: number) => v / 32766 * 1000 - 500, enPas = (m: number) => Math.max(0, Math.min(32766, Math.round((m + 500) / 1000 * 32766)));
export const lisse = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
/** Une grille posée sur la carte. Le relief a un point sur chaque bord ; les autres couches ont des cases. */
export interface Grille { n: number; taille: number; bords: boolean }
export const versCase = (g: Grille, v: number) => g.bords ? (v / g.taille + .5) * (g.n - 1) : (v / g.taille + .5) * g.n - .5, versMonde = (g: Grille, i: number) => g.bords ? (i / (g.n - 1) - .5) * g.taille : ((i + .5) / g.n - .5) * g.taille;
export const pasDe = (g: Grille) => g.taille / (g.bords ? g.n - 1 : g.n);
/** La trace d'un pinceau : pour chaque case, la plus forte des passes, et où elle se trouve le long du trait. */
export class Trace {
  g: Grille; p: Pinceau; w: Float32Array; part: Float32Array | null; zone: Zone | null = null; private long = 0; private parcouru = 0;
  constructor(g: Grille, p: Pinceau, long = 0) { this.g = g; this.p = p; this.w = new Float32Array(g.n * g.n); this.part = p.outil === 'pente' ? new Float32Array(g.n * g.n) : null; this.long = long; }
  /** Repart de zéro, pour un trait de cette longueur. */
  efface(long = 0) { const z = this.zone; if (z) for (let j = z.y; j < z.y + z.h; j++) this.w.fill(0, j * this.g.n + z.x, j * this.g.n + z.x + z.l); this.zone = null; this.parcouru = 0; this.long = long; }
  /** Ajoute un morceau de trait. Rend les cases touchées. */
  passe(a: P2, b: P2 = a): Zone | null {
    const { g, p } = this, r = p.rayon, net = r * (1 - p.doux), n = g.n, c = (v: number) => Math.max(0, Math.min(n - 1, v)), dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz, L = Math.sqrt(L2), x0 = c(Math.ceil(versCase(g, Math.min(a[0], b[0]) - r))), x1 = c(Math.floor(versCase(g, Math.max(a[0], b[0]) + r))), y0 = c(Math.ceil(versCase(g, Math.min(a[1], b[1]) - r))), y1 = c(Math.floor(versCase(g, Math.max(a[1], b[1]) + r)));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const px = versMonde(g, i) - a[0], pz = versMonde(g, j) - a[1], t = L2 ? Math.max(0, Math.min(1, (px * dx + pz * dz) / L2)) : 0, d = Math.hypot(px - dx * t, pz - dz * t); if (d > r) continue; const v = d <= net ? 1 : 1 - lisse((d - net) / (r - net)), k = j * n + i; if (v > this.w[k]) { this.w[k] = v; if (this.part) this.part[k] = this.long ? (this.parcouru + L * t) / this.long : 0; } }
    this.parcouru += L; if (x1 < x0 || y1 < y0) return null; const z = { x: x0, y: y0, l: x1 - x0 + 1, h: y1 - y0 + 1 }; this.zone = this.zone ? union(this.zone, z) : z; return z;
  }
}
export function union(a: Zone, b: Zone): Zone { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, l: Math.max(a.x + a.l, b.x + b.l) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; }
export const longueur = (P: P2[]) => P.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0);
/** Là où un pinceau agit : certaines pentes (degrés), certaines hauteurs (mètres). Les bords sont fondus, pour ne pas laisser de marche dans le relief. */
export interface Masque { pente?: [number, number]; hauteur?: [number, number] }
export function gardeDe(m: Masque | undefined, H: Int16Array, g: Grille): ((i: number, j: number) => number) | null {
  if (!m?.pente && !m?.hauteur) return null; const dans = (v: number, [a, b]: [number, number], f: number) => lisse(Math.min((v - a) / f + 1, (b - v) / f + 1)); return (i, j) => { let w = 1; if (m.hauteur) w = dans(enMetres(H[j * g.n + i]), m.hauteur, 2); if (w && m.pente) w *= dans(pente(H, g, versMonde(g, i), versMonde(g, j)), m.pente, 6); return w; };
}
/** Moyenne du relief autour d'une case, sur « r » cases : un gros pinceau adoucit les grandes formes, pas seulement les grains. Sommes cumulées : le coût ne dépend pas de r. */
function etale(H: Int16Array, n: number, z: Zone, r: number) {
  const x0 = Math.max(0, z.x - r), y0 = Math.max(0, z.y - r), l = Math.min(n, z.x + z.l + r) - x0, h = Math.min(n, z.y + z.h + r) - y0, L = l + 1, S = new Float64Array(L * (h + 1));
  for (let j = 0; j < h; j++) { let s = 0; for (let i = 0; i < l; i++) { s += H[(y0 + j) * n + x0 + i]; S[(j + 1) * L + i + 1] = S[j * L + i + 1] + s; } }
  const boite = (i: number, j: number, q: number) => { const a = Math.max(0, i - x0 - q), b = Math.min(l, i - x0 + q + 1), c = Math.max(0, j - y0 - q), d = Math.min(h, j - y0 + q + 1); return (S[d * L + b] - S[c * L + b] - S[d * L + a] + S[c * L + a]) / ((b - a) * (d - c)); }, q = Math.round(r / 2);
  return (i: number, j: number) => (boite(i, j, r) + boite(i, j, q)) / 2;
}
/** Le relief sous la trace, à partir du relief d'avant le trait. « bouts » : hauteurs de départ et d'arrivée d'une pente. */
export function sculpte(avant: Int16Array, sortie: Int16Array, t: Trace, z: Zone, bouts?: P2, garde?: ((i: number, j: number) => number) | null) {
  const { n } = t.g, { outil, force, hauteur } = t.p, large = Math.round(t.p.rayon / pasDe(t.g) / 4), r = Math.max(1, Math.min(6, large)), flou = outil === 'lisser' && large > 6 ? etale(avant, n, z, large) : null;
  for (let j = z.y; j < z.y + z.h; j++) for (let i = z.x; i < z.x + z.l; i++) {
    const k = j * n + i, a = avant[k], w = t.w[k] && garde ? t.w[k] * garde(i, j) : t.w[k]; if (!w) { sortie[k] = a; continue; } const m = enMetres(a); let v = m;
    if (outil === 'monter') { v = m + force * w; if (hauteur !== undefined) v = Math.max(m, Math.min(v, hauteur)); } else if (outil === 'baisser') { v = m - force * w; if (hauteur !== undefined) v = Math.min(m, Math.max(v, hauteur)); }
    else if (outil === 'aplanir') v = m + (hauteur! - m) * w * force; else if (outil === 'pente') v = m + (bouts![0] + (bouts![1] - bouts![0]) * t.part![k] - m) * w * force;
    else if (flou) v = m + (enMetres(flou(i, j)) - m) * w * force;
    else if (outil === 'lisser') { let s = 0, q = 0; for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const y = j + b, x = i + c; if (x < 0 || y < 0 || x >= n || y >= n) continue; const f = 1 / (1 + b * b + c * c); s += avant[y * n + x] * f; q += f; } v = m + (enMetres(s / q) - m) * w * force; }
    const e = enPas(v); sortie[k] = e === enPas(m) ? a : e;
  }
}
/** Plusieurs parts par case (huit matières, cinq climats), dont la somme reste celle d'avant. */
export function melange(P: Uint8Array, n: number, k: number, rang: number, w: number, plans = 8) {
  const c = n * n; let s = 0; for (let q = 0; q < plans; q++) s += P[q * c + k]; if (!s) s = 255; const but = P[rang * c + k] + (s - P[rang * c + k]) * w, reste = s - P[rang * c + k], f = reste ? (s - but) / reste : 0; let t = 0;
  for (let q = 0; q < plans; q++) if (q !== rang) { const v = Math.round(P[q * c + k] * f); P[q * c + k] = v; t += v; } P[rang * c + k] = Math.max(0, Math.min(255, Math.round(s - t)));
}
export function peint(avant: Uint8Array, sortie: Uint8Array, t: Trace, z: Zone, garde?: ((i: number, j: number) => number) | null, plans = 8, rang = RANG.indexOf(t.p.matiere!)) {
  const n = t.g.n, c = n * n; for (let j = z.y; j < z.y + z.h; j++) for (let i = z.x; i < z.x + z.l; i++) { const k = j * n + i; for (let q = 0; q < plans; q++) sortie[q * c + k] = avant[q * c + k]; const w = t.w[k] * t.p.force * (garde ? garde(i, j) : 1); if (w > .002) melange(sortie, n, k, rang, w, plans); }
}
export function perce(avant: Uint8Array, sortie: Uint8Array, t: Trace, z: Zone) { const n = t.g.n, v = t.p.outil === 'percer' ? 0 : 255; for (let j = z.y; j < z.y + z.h; j++) for (let i = z.x; i < z.x + z.l; i++) { const k = j * n + i; sortie[k] = t.w[k] > 0 ? v : avant[k]; } }
const EAU = R.mer | R.large | R.lac | R.riviere;
/** Change les règles sous la trace. L'eau garde les siennes, sauf si on le demande : sinon la mer se viderait. */
export function regle(avant: Int32Array, sortie: Int32Array, t: Trace, z: Zone, plus: number, moins: number, eau = false) { const n = t.g.n; for (let j = z.y; j < z.y + z.h; j++) for (let i = z.x; i < z.x + z.l; i++) { const k = j * n + i, v = avant[k]; sortie[k] = t.w[k] > 0 && (eau || !(v & EAU)) ? v & ~moins | plus : v; } }
/** Pente en degrés. */
export function pente(H: Int16Array, g: Grille, x: number, z: number) { const n = g.n, i = Math.max(1, Math.min(n - 2, Math.round(versCase(g, x)))), j = Math.max(1, Math.min(n - 2, Math.round(versCase(g, z)))), p = pasDe(g) * 2, a = enMetres(H[j * n + i + 1]) - enMetres(H[j * n + i - 1]), b = enMetres(H[(j + 1) * n + i]) - enMetres(H[(j - 1) * n + i]); return Math.atan(Math.hypot(a, b) / p) * 57.29578; }
