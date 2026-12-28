// Visite à pied : on marche dans la carte comme un joueur. Les murs et les marches sont calculés par le cœur (coeur/marche.ts).
import { $, S, lis, message, finMessage, type V3 } from './etat.ts';
interface Etat { p: V3; v: number; sol: boolean; bas: boolean; nage: boolean }
let m: Etat | null = null, vu: V3 = [0, 0, 0], oeil = 1.6, a = 0, h = 0, champ = 60, saut = false, reste = 0, attend = false, tour = 0; const T = new Set<string>(), cv = $<HTMLCanvasElement>('#vue');
const sur = (...k: string[]) => k.some(x => T.has(x)), TOUCHES = /^(Key[WASDC]|Arrow|Shift|Space)/;
export const aPied = () => !!m;
const pointe = () => { try { const r = cv.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* la souris reste libre : on regarde en glissant */ } };
export async function commence() {
  const c = S.cam, d = [0, 1, 2].map(i => c.cible[i] - c.oeil[i]), l = Math.hypot(...d) || 1, r = await lis('rayon.lancer', { origine: c.oeil, direction: d.map(v => v / l) }).catch(() => null), b = r?.point ?? r?.impact?.point, pres = b && Math.hypot(b[0] - c.oeil[0], b[2] - c.oeil[2]) < 400;
  const e: Etat = await lis('marche.pas', { depart: pres ? [b[0], b[1] + .3, b[2]] : c.oeil }); a = Math.atan2(d[0], d[2]); h = 0; vu = [...e.p]; oeil = 1.6; champ = c.champ; c.champ = 75; T.clear(); reste = 0; attend = false; tour++; m = e; document.body.classList.add('a-pied'); pointe(); message('À pied : W A S D (ZQSD sur un clavier français) ou les flèches. Maj : courir, Espace : sauter, C : se baisser. Échap : revenir à l’éditeur.', 9000);
}
export function finit() { if (!m) return; m = null; tour++; T.clear(); S.cam.champ = champ; document.body.classList.remove('a-pied'); if (document.pointerLockElement) document.exitPointerLock(); finMessage(); }
/** Vrai si la touche est pour la marche. */
export function toucheMarche(e: KeyboardEvent, enfonce: boolean) { if (!m) return false; if (enfonce && e.key === 'Escape') { finit(); return true; } if (!TOUCHES.test(e.code)) return !e.ctrlKey && !/^F\d+$/.test(e.key); if (enfonce) { T.add(e.code); if (e.code === 'Space' && !e.repeat) saut = true; } else T.delete(e.code); return true; }
const tourne = (dx: number, dy: number) => { a += dx * .0023; h = Math.max(-1.5, Math.min(1.5, h - dy * .0023)); };
export function avanceMarche(dt: number) {
  if (!m) return; reste = Math.min(.2, reste + dt); if (!attend && reste >= 1 / 90) {
    const f = (sur('KeyW', 'ArrowUp') ? 1 : 0) - (sur('KeyS', 'ArrowDown') ? 1 : 0), c = (sur('KeyD', 'ArrowRight') ? 1 : 0) - (sur('KeyA', 'ArrowLeft') ? 1 : 0), l = Math.max(1, Math.hypot(f, c)), t = tour, duree = reste; reste = 0;
    if (f || c || saut || !m.sol && !m.nage || m.bas !== sur('KeyC') || m.nage) { attend = true; const borne = (v: number) => Math.max(-1, Math.min(1, v)); lis('marche.pas', { etat: m, vers: [borne((Math.sin(a) * f + Math.cos(a) * c) / l), borne((Math.cos(a) * f - Math.sin(a) * c) / l)], course: sur('ShiftLeft', 'ShiftRight'), saut, accroupi: sur('KeyC'), duree }).then(r => { if (t === tour) m = r; }, () => { if (t === tour) finit(); }).finally(() => { if (t === tour) attend = false; }); saut = false; }
  }
  const k = 1 - Math.exp(-dt * 24); vu = vu.map((v, i) => Math.abs(m!.p[i] - v) > 4 ? m!.p[i] : v + (m!.p[i] - v) * k) as V3; oeil += ((m.bas ? .9 : 1.6) - oeil) * k; const o: V3 = [vu[0], vu[1] + oeil, vu[2]]; S.cam.oeil = o; S.cam.cible = [o[0] + Math.sin(a) * Math.cos(h) * 10, o[1] + Math.sin(h) * 10, o[2] + Math.cos(a) * Math.cos(h) * 10];
}
let gx = 0, gy = 0, tient = false; const garde = (e: Event) => { if (m && e.target === cv) { e.preventDefault(); e.stopImmediatePropagation(); return true; } return false; };
for (const n of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'contextmenu', 'dblclick', 'click']) addEventListener(n, x => { if (!garde(x)) return; const e = x as PointerEvent; if (n === 'pointerdown') { tient = true; gx = e.clientX; gy = e.clientY; if (document.pointerLockElement !== cv) pointe(); } else if (n === 'pointerup') tient = false; else if (n === 'pointermove') { if (document.pointerLockElement === cv) tourne(e.movementX, e.movementY); else if (tient) { tourne((e.clientX - gx) * 1.5, (e.clientY - gy) * 1.5); gx = e.clientX; gy = e.clientY; } } }, { capture: true, passive: false });
addEventListener('blur', () => T.clear());
// Échap pendant que la souris est prise n'arrive pas comme une touche : c'est la souris qui est rendue
let prise = false; document.addEventListener('pointerlockchange', () => { const p = document.pointerLockElement === cv; if (prise && !p && m) finit(); prise = p; });
