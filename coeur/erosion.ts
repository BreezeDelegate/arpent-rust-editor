// L'érosion : des gouttes tombent, descendent la pente, arrachent la terre là où elles vont vite et la déposent là où elles ralentissent.
// Même graine, même résultat. Rien ne bouge là où « part » vaut 0 : c'est ainsi qu'on garde les routes, les rivières et le sol des constructions.
import { enMetres, enPas, type Grille, type Zone } from './sol.ts';
const VIE = 48, INERTIE = .08, CAPACITE = 5, PENTE_MIN = .01, DEPOT = .25, ARRACHE = .3, SECHE = .02, RAYON = 2, AVERSES = 4;
const BROSSE = (() => { const L: [number, number, number][] = []; let s = 0; for (let j = -RAYON; j <= RAYON; j++) for (let i = -RAYON; i <= RAYON; i++) { const w = RAYON + .5 - Math.hypot(i, j); if (w > 0) { L.push([i, j, w]); s += w; } } return L.map(([i, j, w]) => [i, j, w / s] as const); })();
/** Hasard reproductible (mulberry32). */
export const hasard = (g: number) => () => { g = g + 0x6d2b79f5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** « part » : 0 à 1 par case, ce que la pluie a le droit de changer. « pluie » : gouttes par case. « fond » : mètres, jamais creusé ni rempli davantage ; plus on s'en approche, plus la terre résiste. */
export function erode(H: Int16Array, g: Grille, part: Float32Array, z: Zone, pluie: number, fond: number, graine = 1): Int16Array {
  const n = g.n, pas = g.taille / (n - 1), plat = .06 * pas * 32.766, m = RAYON + 1, X0 = Math.max(m, z.x), Y0 = Math.max(m, z.y), X1 = Math.min(n - 1 - m, z.x + z.l), Y1 = Math.min(n - 1 - m, z.y + z.h), ou: number[] = []; for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) { const k = j * n + i; /* sur le plat une goutte ne fait rien : inutile de la suivre */ if (part[k] > .02 && enMetres(H[k]) > .2 && Math.abs(H[k + 1] - H[k - 1]) + Math.abs(H[k + n] - H[k - n]) > plat) ou.push(k); }
  // les gouttes tombent quartier par quartier (64 cases), en plusieurs averses : même effet, mais la mémoire suit
  const tuile = (k: number) => (k / n >> 6) * 4096 + (k % n >> 6), T = new Map<number, number[]>(); for (const k of ou) { const t = tuile(k); let L = T.get(t); if (!L) T.set(t, L = []); L.push(k); } const quartiers = [...T.values()];
  const h = new Float32Array(H.length); for (let k = 0; k < H.length; k++) h[k] = enMetres(H[k]) / pas; const h0 = h.slice(), F = fond / pas, plage = .4 / pas, alea = hasard(graine | 0), /* sur une très grande zone, moins de gouttes, mais chacune compte pour « vaut » : l'éditeur ne reste pas bloqué */ plein = Math.min(1, 1.1e6 / Math.max(1, ou.length * pluie)), vaut = 1 / plein,  nB = BROSSE.length, bo = Int32Array.from(BROSSE, b => b[1] * n + b[0]), bp = Float64Array.from(BROSSE, b => b[2]);
  for (let av = 0; av < AVERSES; av++) for (const L of quartiers) for (let nb = Math.floor(L.length * pluie * plein / AVERSES + alea()); nb > 0; nb--) {
    const d = L[Math.floor(alea() * L.length)]; let x = d % n + alea(), y = (d / n | 0) + alea(), dx = 0, dy = 0, v = 1, eau = 1, terre = 0, i = x | 0, j = y | 0, u = x - i, w = y - j, k = j * n + i, a = h[k], b = h[k + 1], c = h[k + n], e = h[k + n + 1], ici = (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + e * u) * w;
    for (let t = 0; t < VIE && ici > 0; t++) {
      const gx = (b - a) * (1 - w) + (e - c) * w, gy = (c - a) * (1 - u) + (e - b) * u;
      dx = dx * INERTIE - gx * (1 - INERTIE); dy = dy * INERTIE - gy * (1 - INERTIE); const l = Math.sqrt(dx * dx + dy * dy); if (l < 1e-6) break; dx /= l; dy /= l; const x2 = x + dx, y2 = y + dy; if (x2 < m || y2 < m || x2 >= n - 1 - m || y2 >= n - 1 - m) break;
      const i2 = x2 | 0, j2 = y2 | 0, u2 = x2 - i2, w2 = y2 - j2, k2 = j2 * n + i2, la = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - w2) + (h[k2 + n] * (1 - u2) + h[k2 + n + 1] * u2) * w2, dh = la - ici, porte = Math.min(.6, Math.max(-dh, PENTE_MIN) * v * eau * CAPACITE) * Math.min(1, (VIE - 1 - t) / 16);
      if (terre > porte || dh > 0) { const s = dh > 0 ? Math.min(dh, terre) : (terre - porte) * (t > VIE - 12 ? .5 : DEPOT); terre -= s; for (let q = 0; q < 4; q++) { const r = k + (q & 1) + (q >> 1) * n, p = part[r]; if (!p) continue; const de = h[r] - h0[r]; h[r] += vaut * s * (q & 1 ? u : 1 - u) * (q >> 1 ? w : 1 - w) * p * (de > 0 ? Math.max(0, 1 - de / F) : 1); } }
      else { const s = Math.min((porte - terre) * ARRACHE, -dh), bas = la > plage ? la : plage; for (let q = 0; q < nB; q++) { const r = k + bo[q], p = part[r]; if (!p) continue; const hr = h[r], de = h0[r] - hr; let o = vaut * s * bp[q] * p; if (de > 0) o *= de < F ? 1 - de / F : 0; if (o > hr - bas) o = hr - bas; if (o > 0) { h[r] = hr - o; terre += o * plein; } } }
      v = Math.min(3, Math.sqrt(Math.max(.01, v * v - dh * 4))); eau *= 1 - SECHE; x = x2; y = y2; if (part[k2] <= 0 && terre <= 0 && t > 24) break;
      i = i2; j = j2; u = u2; w = w2; k = k2; a = h[k]; b = h[k + 1]; c = h[k + n]; e = h[k + n + 1]; ici = (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + e * u) * w;
    }
  }
  const R = H.slice(); for (let j = Math.max(0, Y0 - m); j < Math.min(n, Y1 + m); j++) for (let i = Math.max(0, X0 - m); i < Math.min(n, X1 + m); i++) { const k = j * n + i; if (part[k] <= 0) continue; const e = enPas(h[k] * pas); if (Math.abs(e - H[k]) > 1) R[k] = e; } return R;
}
