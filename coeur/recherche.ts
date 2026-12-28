// La recherche, la même pour l'IA, la bibliothèque et la liste des objets : sans accents, sans petits mots, et tolérante aux fautes.
export const plat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/’/g, "'");
const VIDES = new Set('de du des la le les un une en a au aux et avec pour sur dans d l the of with in'.split(' '));
/** Mots proches : chercher « baril » trouve aussi le tonneau en bois. Regardés dans le nom du jeu. */
const PROCHES: [RegExp, string][] = [[/barrel/, 'tonneau baril fut'], [/chest|woodbox|box\.wooden/, 'coffre malle'], [/lantern|lamp|light/, 'lampe lanterne lumiere'], [/rock|boulder|cliff/, 'rocher roche pierre caillou'], [/rowboat|kayak|boat/, 'barque bateau chaloupe'], [/sofa|couch/, 'canape sofa'], [/stair/, 'escalier marches'], [/fence|barricade/, 'cloture barriere palissade'], [/house|shack|cabin|hut/, 'maison cabane'], [/campfire|bonfire/, 'feu'], [/tree|palm/, 'arbre'], [/flag|banner/, 'drapeau banniere']];
export const texteDe = (nom: string, chemin: string) => { const f = chemin.split('/').pop()!; return plat(`${nom} ${chemin.split('/').slice(2).join(' ')} ${PROCHES.filter(p => p[0].test(f)).map(p => p[1]).join(' ')}`); };
/** « Des tonneaux en bois » devient tonneau, bois. */
export function mots(t: string) { const L = plat(t).split(/[\s,]+/).map(x => x.replace(/^[dl]'/, '')).filter(Boolean), M = L.filter(x => !VIDES.has(x)); return (M.length ? M : L).map(x => x.length > 4 ? x.replace(/s$/, '').replace(/aux$/, 'au').replace(/eaux$/, 'eau').replace(/([ao])ux$/, '$1u') : x); }
/** Nombre de lettres à changer, ajouter, enlever ou échanger ; Infinity au-delà de max. */
function ecart(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return Infinity; let P: number[] = [], Q = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const R = [i]; for (let j = 1; j <= b.length; j++) { R[j] = Math.min(Q[j] + 1, R[j - 1] + 1, Q[j - 1] + +(a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) R[j] = Math.min(R[j], P[j - 2] + 1); } if (Math.min(...R) > max) return Infinity; P = Q; Q = R; } return Q[b.length];
}
export const vocabulaire = (T: Iterable<string>) => { const n = new Map<string, number>(); for (const t of T) for (const m of new Set(t.split(/[^a-z]+/).flatMap(m => [m, m.replace(/(?<=...)s$/, '')]))) if (m.length > 2) n.set(m, (n.get(m) ?? 0) + 1); return n; };
/** Les mots qui n'existent nulle part sont remplacés par le mot connu le plus proche. Rien de proche : on garde le mot tel quel. */
export function corrige(M: string[], textes: Iterable<string>, voc: () => Map<string, number>) {
  const T = [...textes], change: Record<string, string> = {}, R = M.map(m => { if (m.length < 4 || !/^[a-z]+$/.test(m) || T.some(t => t.includes(m))) return m; const max = m.length < 6 ? 1 : 2; let bon = m, note = Infinity; for (const [v, n] of voc()) { const d = ecart(m, v, max); if (d === Infinity) continue; const s = d + (v[0] === m[0] ? 0 : .6) - Math.min(.4, Math.log10(n) / 8); if (s < note) { note = s; bon = v; } } if (bon !== m) change[m] = bon; return bon; }); return { mots: R, change };
}
