// Les tracés du fichier : routes, chemins, rivières, rails, lignes électriques. Lecture, écriture, et les réglages que le jeu donne à chacun.
import type { V3 } from './carte.ts';
export interface Voie { no: number; nom: string; courbe: boolean; debut: boolean; fin: boolean; largeur: number; dedans: number; dehors: number; fonduIn: number; fonduOut: number; variation: number; eau: number; fond: number; matiere: number; regle: number; rang: number; points: V3[] }
export type GenreVoie = 'route' | 'chemin' | 'riviere' | 'rail';
const base = { courbe: true, debut: true, fin: true, dedans: 1, dehors: 1, fonduIn: 1, eau: 0, fond: -.125, variation: .75 };
/** Valeurs lues dans le code du jeu. Rivière : variation à 1, pour que l'eau ait exactement la largeur du lit creusé. */
export const VOIES: Record<GenreVoie, Omit<Voie, 'no' | 'nom' | 'points'> & { titre: string; prefixe: string; pente: number; virage: number; lissage: number }> = {
  route: { ...base, titre: 'Route', prefixe: 'Road', largeur: 10, fonduOut: 8, matiere: 128, regle: 2048, rang: 1, pente: .25, virage: 18, lissage: 12 },
  chemin: { ...base, titre: 'Chemin de terre', prefixe: 'Road', largeur: 4, dedans: .4, fonduOut: 8, matiere: 1, regle: 2048, rang: 2, pente: .35, virage: 12, lissage: 8 },
  riviere: { ...base, titre: 'Rivière', prefixe: 'River', largeur: 8, fonduIn: 16, fonduOut: 64, variation: 1, eau: -.5, fond: -1.5, matiere: 128, regle: 16384, rang: 0, pente: 9, virage: 20, lissage: 8 },
  rail: { ...base, titre: 'Voie ferrée', prefixe: 'Rail', debut: false, fin: false, largeur: 4, fonduOut: 32, variation: 1, matiere: 128, regle: 524288, rang: 1, pente: .12, virage: 50, lissage: 60 },
};
export const genreDe = (v: Pick<Voie, 'nom' | 'rang'>): GenreVoie | 'ligne' | null => /^river/i.test(v.nom) ? 'riviere' : /^rail/i.test(v.nom) ? 'rail' : /^road/i.test(v.nom) ? v.rang >= 2 ? 'chemin' : 'route' : /^powerline/i.test(v.nom) ? 'ligne' : null;
const CHAMPS: [keyof Voie, 't' | 'b' | 'f' | 'e'][] = [['nom', 't'], ['courbe', 'b'], ['debut', 'b'], ['fin', 'b'], ['largeur', 'f'], ['dedans', 'f'], ['dehors', 'f'], ['fonduIn', 'f'], ['fonduOut', 'f'], ['variation', 'f'], ['eau', 'f'], ['fond', 'f'], ['matiere', 'e'], ['regle', 'e']];
function champs(b: Uint8Array) { const v = new DataView(b.buffer, b.byteOffset, b.byteLength), L: [number, number, number | Uint8Array][] = []; let o = 0; const e = () => { let r = 0, m = 1; for (let i = 0; i < 10; i++) { const x = b[o++]; if (x === undefined) break; r += (x & 127) * m; if (x < 128) return r; m *= 128; } throw new Error('tracé abîmé'); }; while (o < b.length) { const t = e(), c = t >> 3, k = t & 7; if (k === 0) L.push([c, k, e()]); else if (k === 5 && o + 4 <= b.length) { L.push([c, k, v.getFloat32(o, true)]); o += 4; } else if (k === 2) { const n = e(); if (o + n > b.length) throw new Error('tracé abîmé'); L.push([c, k, b.subarray(o, o + n)]); o += n; } else throw new Error('tracé abîmé'); } return L; }
/** Un champ inconnu ou un nombre impossible : erreur, et la carte garde ce tracé tel quel sans le montrer. */
export function lisVoie(no: number, b: Uint8Array): Voie {
  const v = { no, nom: '', courbe: false, debut: false, fin: false, largeur: 0, dedans: 0, dehors: 0, fonduIn: 0, fonduOut: 0, variation: 0, eau: 0, fond: 0, matiere: 0, regle: 0, rang: 0, points: [] } as Voie;
  for (const [c, k, x] of champs(b)) if (c === 15 && typeof x !== 'number') { const p: V3 = [0, 0, 0]; for (const [i, , y] of champs(x)) { if (i < 1 || i > 3 || typeof y !== 'number' || !Number.isFinite(y)) throw new Error('point impossible'); p[i - 1] = y; } v.points.push(p); } else if (c === 16 && typeof x === 'number') v.rang = x; else { const q = CHAMPS[c - 1]; if (!q || k !== { t: 2, b: 0, f: 5, e: 0 }[q[1]] || typeof x === 'number' && !Number.isFinite(x)) throw new Error('champ inconnu dans un tracé : ' + c); (v as any)[q[0]] = q[1] === 't' ? new TextDecoder().decode(x as Uint8Array) : q[1] === 'b' ? !!x : x; }
  return v;
}
export function ecritVoie(v: Voie): Uint8Array {
  const s: number[] = [], vi = (n: number) => { while (n >= 128) { s.push(n % 128 | 128); n = Math.floor(n / 128); } s.push(n); }, f = (x: number) => s.push(...new Uint8Array(new Float32Array([x]).buffer));
  CHAMPS.forEach(([k, t], i) => { const x = v[k] as any, c = i + 1; if (!x) return; if (t === 't') { const d = new TextEncoder().encode(x); vi(c << 3 | 2); vi(d.length); s.push(...d); } else if (t === 'f') { vi(c << 3 | 5); f(x); } else { vi(c << 3); vi(+x); } });
  for (const p of v.points) { vi(15 << 3 | 2); vi(5 * p.filter(x => x).length); p.forEach((x, k) => { if (x) { s.push(13 + 8 * k); f(x); } }); } if (v.rang) { vi(16 << 3); vi(v.rang); } return Uint8Array.from(s);
}
export const imageVoie = (v: Voie) => JSON.stringify([v.nom, ...CHAMPS.slice(1).map(([k]) => { const x = v[k]; return typeof x === 'number' ? Math.fround(x) : x; }), v.rang, v.points.map(p => p.map(Math.fround))]);
