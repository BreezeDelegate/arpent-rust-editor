// Repère du jeu (Unity) : main gauche, Y vers le haut, angles en degrés appliqués Z puis X puis Y.
import type { V3 } from './carte.ts';
export type M3 = [number, number, number, number, number, number, number, number, number]; // lignes
const D = Math.PI / 180;
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l); };
export function matrice([x, y, z]: V3): M3 {
  const cx = Math.cos(x * D), sx = Math.sin(x * D), cy = Math.cos(y * D), sy = Math.sin(y * D), cz = Math.cos(z * D), sz = Math.sin(z * D);
  return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx];
}
export function angles(m: M3): V3 {
  const x = Math.asin(Math.max(-1, Math.min(1, -m[5]))); let y, z;
  if (Math.abs(m[5]) < 0.999999) { y = Math.atan2(m[2], m[8]); z = Math.atan2(m[3], m[4]); } else { y = Math.atan2(-m[6], m[0]); z = 0; }
  const f = (a: number) => { a = a / D; return a < 0 ? a + 360 : a; }; return [f(x), f(y), f(z)];
}
export const appl = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const applT = (m: M3, v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
export const prod = (a: M3, b: M3): M3 => { const r = [] as unknown as M3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
/** Plus petite rotation qui amène a sur b (vecteurs unitaires). */
export function vers(a: V3, b: V3): M3 { const v = cross(a, b), c = dot(a, b), k = 1 / (1 + c); return [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c]; }
// ---- gestes partagés par le cœur et l'aperçu de la fenêtre : ce qu'on voit pendant le geste est ce qui sera fait
type Pose = { position: V3; rotation: V3; echelle: V3 };
export function tourneAutour<T extends Pose>(L: T[], axe: 'x' | 'y' | 'z', angle: number): T[] { const r = matrice([axe === 'x' ? angle : 0, axe === 'y' ? angle : 0, axe === 'z' ? angle : 0]), c = [0, 1, 2].map(i => L.reduce((s, o) => s + o.position[i], 0) / L.length) as V3; return L.map(o => ({ ...o, position: L.length > 1 ? add(c, appl(r, sub(o.position, c))) : o.position, rotation: angles(prod(r, matrice(o.rotation))) })); }
export const centreTaille = (L: Pose[]): V3 => [L.reduce((s, o) => s + o.position[0], 0) / L.length, Math.min(...L.map(o => o.position[1])), L.reduce((s, o) => s + o.position[2], 0) / L.length];
export const tailleDe = (o: Pose, f: V3, c: V3, groupe: boolean) => ({ echelle: o.echelle.map((v, i) => v * f[i]) as V3, position: groupe && f[0] === f[1] && f[1] === f[2] ? add(c, mul(sub(o.position, c), f[0])) : o.position });
