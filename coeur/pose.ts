// Pose intelligente, version minimale.
// Idée : l'objet est rigide. On cherche où il touche le sol debout, puis la position de repos naturelle
// (le plan qui passe par trois appuis autour du centre). On ne penche que si c'est faible ET nettement mieux.
import type { Objet, V3 } from './carte.ts';
import { toucheArbre, type Monde } from './geometrie.ts';
import fs from 'node:fs'; import path from 'node:path';
import { add, angles, appl, applT, matrice, prod, sub, vers, norm, type M3 } from './maths.ts';

export interface ReglagesPose { angleMax: number; tolerance: number; gainMin: number; famille: Famille }
export interface Bilan { famille: Famille; enfonce?: number; position: V3; rotation: V3; penche: boolean; angle: number; raison: string; contacts: number; appuis: number; videMoyen: number; videMax: number; alertes: string[]; droit: { videMoyen: number; videMax: number }; essai: { angle: number; videMoyen: number; videMax: number } | null; appuisDetail: { point: V3; vide: number }[] }

/** Ce que le jeu et la terre permettent, selon l'objet : inclinaison en degrés, part de la hauteur qu'on peut cacher dans la terre. */
export function limites(chemin: string): { angle: number; terre: number } {
  const n = chemin.split('/').pop()!.replace('boattown', ''); for (const [r, angle, terre] of [
    [/sack|skull|debris|rubble|driftwood|diftwood|log|skeleton/, 20, .2], [/rug|carpet|card_cluster|decal|net_floor|rope_docks/, 14, .5], [/boat|kayak|canoe/, 15, .15], [/cannon|cart|wheelbarrow/, 10, .06],
    [/barrel|bucket|pot_|keg/, 3, .22], [/crate|box|chest|coffin|cage|bale/, 10, .2], [/grave|cross|fence|anchor|bollard|sandbag|barricade/, 4, .2], [/table|desk|chair|bench|stool|bed|shelf|cabinet|wardrobe|dresser|bookshelf|lantern|furnace|stove|recycler|research/, 4, .03] ] as [RegExp, number, number][]) if (r.test(n)) return { angle, terre }; return { angle: 5, terre: .08 };
}

/** Points bas de l'objet dans son orientation de départ : là où il peut toucher. Coordonnées relatives à sa position. */
export function pointsBas(M: Monde, o: Objet, R: M3): V3[] {
  const m = M.modeles.modele(o.prefab)!, A = M.modeles.arbre(o.prefab), e = o.echelle; if (!A) return [];
  const T = A.tris, N = 18, V: V3[] = []; let lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9]; const pas = Math.max(9, Math.ceil(T.length / 9 / 60000) * 9);
  for (let i = 0; i < T.length; i += pas) for (let k = 0; k < 9; k += 3) { const p = appl(R, [T[i + k] * e[0], T[i + k + 1] * e[1], T[i + k + 2] * e[2]]); V.push(p); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); } }
  void m; const tol = Math.max(.03, (hi[1] - lo[1]) * .06), dx = Math.max((hi[0] - lo[0]) / N, 1e-3), dz = Math.max((hi[2] - lo[2]) / N, 1e-3), G = new Map<number, V3>();
  const garde = (p: V3) => { const i = Math.min(N - 1, Math.floor((p[0] - lo[0]) / dx)), j = Math.min(N - 1, Math.floor((p[2] - lo[2]) / dz)), k = i * N + j, q = G.get(k); if (!q || p[1] < q[1]) G.set(k, p); };
  for (const p of V) if (p[1] < lo[1] + tol) garde(p);
  // rayons depuis dessous : trouve aussi le milieu des grandes faces plates
  const up = applT(R, [0, 1, 0]), ld: V3 = [up[0] / e[0], up[1] / e[1], up[2] / e[2]];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const w: V3 = [lo[0] + (i + .5) * dx, lo[1] - 1, lo[2] + (j + .5) * dz], l = applT(R, w), h = toucheArbre(A, [l[0] / e[0], l[1] / e[1], l[2] / e[2]], ld, 1 + tol); if (h) garde([w[0], w[1] + h.t, w[2]]); }
  return [...G.values()];
}

/** Repos naturel : le plan le plus bas, au droit du centre, qui reste au-dessus de tous les obstacles. */
function planDeRepos(P: [number, number, number][], cx: number, cz: number): { a: number; b: number; c: number; actifs: number[] } | null {
  const loin = 1e4, F: [number, number, number][] = [[-loin, -loin, -1e7], [loin, -loin, -1e7], [0, loin, -1e7]], pt = (i: number) => i < 0 ? F[-i - 1] : P[i]; let T = [-1, -2, -3], sol = { a: 0, b: 0, c: 0 };
  const plan = (t: number[]) => { const [p, q, r] = t.map(pt), x1 = q[0] - p[0], z1 = q[1] - p[1], y1 = q[2] - p[2], x2 = r[0] - p[0], z2 = r[1] - p[1], y2 = r[2] - p[2], d = x1 * z2 - x2 * z1; if (Math.abs(d) < 1e-10) return null; const b = (y1 * z2 - y2 * z1) / d, c = (x1 * y2 - x2 * y1) / d; return { a: p[2] - b * p[0] - c * p[1], b, c }; };
  const dedans = (t: number[]) => { const s = [0, 1, 2].map(i => { const p = pt(t[i]), q = pt(t[(i + 1) % 3]); return (q[0] - p[0]) * (cz - p[1]) - (q[1] - p[1]) * (cx - p[0]); }); return s.every(v => v >= -1e-9) || s.every(v => v <= 1e-9); };
  for (let k = 0; k < 200; k++) {
    const p = plan(T); if (!p) return null; sol = p; let pire = 1e-5, w = -1; P.forEach((q, i) => { const e = q[2] - (p.a + p.b * q[0] + p.c * q[1]); if (e > pire && !T.includes(i)) { pire = e; w = i; } });
    if (w < 0) return { ...sol, actifs: T.filter(i => i >= 0) }; let mieux: number[] | null = null, ht = -1e30;
    for (let i = 0; i < 3; i++) { const t = T.slice(); t[i] = w; if (!dedans(t)) continue; const q = plan(t); if (q) { const h = q.a + q.b * cx + q.c * cz; if (h > ht) { ht = h; mieux = t; } } } if (!mieux) return null; T = mieux;
  }
  return { ...sol, actifs: T.filter(i => i >= 0) };
}

function poseSol(M: Monde, o: Objet, reg: Partial<ReglagesPose> = {}): Bilan {
  const chemin = M.modeles.modele(o.prefab)?.chemin ?? '', r: ReglagesPose = { famille: 'sol', angleMax: reg.angleMax ?? limites(chemin).angle, tolerance: reg.tolerance ?? .03, gainMin: reg.gainMin ?? .4 }, R0 = matrice(o.rotation), sauf = new Set([o.no]), P = pointsBas(M, o, R0);
  const rien = (raison: string): Bilan => ({ famille: 'sol', position: o.position, rotation: o.rotation, penche: false, angle: 0, raison, contacts: 0, appuis: P.length, videMoyen: 0, videMax: 0, alertes: [raison], droit: { videMoyen: 0, videMax: 0 }, essai: null, appuisDetail: [] });
  if (!P.length && M.modeles.modele(o.prefab)?.repere) return { ...rien('Invisible en jeu : il reste où tu l’as mis.'), alertes: [] };
  if (!P.length) return rien("Pas de forme connue pour cet objet : il n'a pas été déplacé.");
  let surObjet = 0; const bas = Math.min(...P.map(p => p[1])), haut = o.position[1] + bas + .3; // on part juste au-dessus du bas : on ne grimpe ni sur un toit, ni sur une lampe voisine
  const sol = (x: number, z: number) => { const h = M.rayon([x, haut, z], [0, -1, 0], 60, sauf); if (h?.objet != null) surObjet++; return h ? h.point[1] : M.hauteurSol(x, z); }; // rien dessous : ce côté est déjà enterré dans la pente, on prend la surface
  const mesure = (Q: V3[], x: number, z: number) => Q.map(p => { const g = sol(x + p[0], z + p[2]); return { p, g }; });
  const cx = (Math.min(...P.map(p => p[0])) + Math.max(...P.map(p => p[0]))) / 2, cz = (Math.min(...P.map(p => p[2])) + Math.max(...P.map(p => p[2]))) / 2;
  const bilan = (Q: V3[]) => {
    const m = mesure(Q, o.position[0], o.position[2]), hs = m.filter(k => k.g !== null).map(k => k.g! - k.p[1]); if (!hs.length) return null; const y = Math.max(...hs), v = m.map(k => k.g === null ? 60 : y + k.p[1] - k.g);
    const vc = v.map(k => Math.min(k, 1)); return { y, v, m, moyen: vc.reduce((a, b) => a + b, 0) / v.length, max: Math.max(...v), contacts: v.filter(k => k <= r.tolerance).length };
  };
  const d = bilan(P), dehors = surObjet === 0; if (!d) return rien('Aucun sol trouvé dessous : rien à quoi se poser.');
  // recherche du repos incliné, en trois passes car les appuis bougent un peu en penchant
  let R = R0, Q = P, e: ReturnType<typeof bilan> = null, ang = 0, stable = true;
  for (let k = 0; k < 4; k++) {
    const m = mesure(Q, o.position[0], o.position[2]), pts = m.filter(a => a.g !== null).map(a => [a.p[0], a.p[2], a.g! - a.p[1]] as [number, number, number]), pl = planDeRepos(pts, cx, cz); if (!pl || pl.actifs.length < 3) { stable = false; break; }
    const n = norm([-pl.b, 1, -pl.c]); if (Math.hypot(pl.b, pl.c) < 5e-4) break; R = prod(vers([0, 1, 0], n), R); Q = Q.map(p => appl(vers([0, 1, 0], n), p));
  }
  if (stable) { const up = appl(prod(R, trans(R0)), [0, 1, 0]); ang = Math.acos(Math.min(1, up[1])) * 180 / Math.PI;
    if (ang > r.angleMax && r.angleMax >= 8 && ang < r.angleMax * 2.2) { const a = r.angleMax * Math.PI / 180, h = Math.hypot(up[0], up[2]), V = vers([0, 1, 0], [up[0] / h * Math.sin(a), Math.cos(a), up[2] / h * Math.sin(a)]); R = prod(V, R0); Q = P.map(p => appl(V, p)); ang = r.angleMax; } // roues et caisses : penchées jusqu'à leur limite, pas au-delà
    if (ang > .05) e = bilan(Q); }
  const gain = e ? d.moyen - e.moyen : 0; let penche = false, raison = '';
  if (d.moyen <= .01 && d.max <= r.tolerance) raison = 'Le sol est plat : l’objet repose bien droit.';
  else if (!stable) raison = "Le centre de l'objet n'est pas soutenu de tous les côtés : le pencher le ferait basculer, il reste droit.";
  else if (!e) raison = "Pencher n'apporte rien, il reste droit.";
  else if (ang > r.angleMax) raison = `Il faudrait le pencher de ${ang.toFixed(1)}°, plus que la limite de ${r.angleMax}° pour cet objet : il reste droit.`;
  else if (gain < .008 || gain < d.moyen * r.gainMin) raison = `Le pencher de ${ang.toFixed(1)}° n'améliore pas vraiment l'appui : il reste droit.`;
  else { penche = true; raison = `Penché de ${ang.toFixed(1)}° : le vide moyen dessous passe de ${(d.moyen * 100).toFixed(1)} à ${(e.moyen * 100).toFixed(1)} cm.`; }
  const F = penche ? e! : d, QQ = penche ? Q : P; let enfonce = 0;
  if (dehors && F.max > r.tolerance * 2) { // terre ou sable : comme on le ferait à la main, on cale en enterrant un peu le bas
    const H = M.modeles.modele(o.prefab)!, lim = limites(chemin).terre * (H.max[1] - H.min[1]) * o.echelle[1]; enfonce = Math.min(F.max, lim); if (enfonce < .02) enfonce = 0;
    else { F.y -= enfonce; F.v = F.v.map(v => Math.max(0, v - enfonce)); F.max = Math.max(...F.v); F.moyen = F.v.reduce((a, b) => a + Math.min(b, 1), 0) / F.v.length; F.contacts = F.v.filter(k => k <= r.tolerance).length; raison = (penche ? raison.replace(/ : le vide.*/, '') : 'Il reste droit') + `, bas enterré de ${Math.round(enfonce * 100)} cm pour tenir dans la pente.`; }
  }
  const alertes: string[] = [], seuil = Math.max(.08, r.tolerance * 2);
  const vides = F.v.map((v, i) => ({ v, p: QQ[i] })).filter(k => k.v > seuil); const Y = matrice([0, o.rotation[1], 0]);
  if (vides.length) {
    const cote = new Map<string, number>(); for (const k of vides) { const l = applT(Y, sub(k.p, [cx, 0, cz])), n = (Math.abs(l[2]) > .15 * Math.abs(l[0]) ? (l[2] > 0 ? 'avant' : 'arrière') : '') + (Math.abs(l[0]) > .15 * Math.abs(l[2]) ? (l[0] > 0 ? ' droit' : ' gauche') : ''); cote.set(n.trim() || 'centre', Math.max(cote.get(n.trim() || 'centre') ?? 0, k.v)); }
    for (const [n, v] of [...cote].sort((a, b) => b[1] - a[1]).slice(0, 4)) alertes.push(`Appui ${n} dans le vide : ${v >= 60 ? 'aucun sol dessous' : v >= 1 ? v.toFixed(1) + ' m' : Math.round(v * 100) + ' cm'}.`);
  }
  const position: V3 = [o.position[0], F.y, o.position[2]];
  if (dehors && position[1] + bas < -.3) alertes.push(`Sous l'eau : il est posé au fond, à ${(-position[1] - bas).toFixed(1)} m de profondeur.`);
  return { famille: 'sol', enfonce, position, rotation: penche ? angles(R) : o.rotation, penche, angle: penche ? ang : 0, raison, contacts: F.contacts, appuis: P.length, videMoyen: F.moyen, videMax: F.max, alertes, droit: { videMoyen: d.moyen, videMax: d.max }, essai: e && { angle: ang, videMoyen: e.moyen, videMax: e.max }, appuisDetail: F.v.map((v, i) => ({ point: add(position, QQ[i]), vide: v })) };
}
const trans = (m: M3): M3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

// ---------- familles ----------
export type Famille = 'sol' | 'enterre' | 'mur' | 'suspendu' | 'eau';
export const FAMILLES: Record<Famille, string> = { sol: 'posé sur le sol', enterre: 'planté ou enfoui', mur: 'contre un mur', suspendu: 'suspendu', eau: "sur l'eau" };
const REG = path.join(import.meta.dirname, '..', 'reglages'), lis = (f: string) => { try { return JSON.parse(fs.readFileSync(path.join(REG, f), 'utf8')); } catch { return {}; } };
type Appui = { n: number } & Record<'bas' | 'haut' | '+x' | '-x' | '+z' | '-z', number>; const APPUIS: Record<string, Appui> = lis('appuis.json'), CHOIX: Record<string, Famille> = lis('familles.json');
/** L'utilisateur a corrigé la famille d'un objet : on s'en souvient pour tous les suivants. */
export function retiens(chemin: string, f: Famille) { CHOIX[chemin] = f; const d = process.env.ARPENT_REGLAGES ?? REG; /* un essai n'écrit jamais dans les vrais réglages */ fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'familles.json'), JSON.stringify(CHOIX, null, 1)); }
const COTES = ['+x', '-x', '+z', '-z'] as const;
/** Ordre : choix de l'utilisateur, puis nom, puis ce que montrent les cartes déjà faites, puis forme. */
export function familleDe(M: Monde, prefab: number): { famille: Famille; dos: V3 } {
  const m = M.modeles.modele(prefab); if (!m) return { famille: 'sol', dos: [0, 0, -1] }; const n = m.chemin.split('/').pop()!, a = APPUIS[m.chemin], ex = m.max[0] - m.min[0], ez = m.max[2] - m.min[2], ax = ex < ez ? 0 : 2; let dos: V3 = [0, 0, 0];
  dos[ax] = Math.abs(m.min[ax]) <= Math.abs(m.max[ax]) + 1e-3 ? -1 : 1; let c: typeof COTES[number] | null = null; if (a?.n >= 2) for (const k of COTES) if (a[k] >= a.n * .6 && a[k] > a.bas && (!c || a[k] > a[c])) c = k; if (c) { dos = [0, 0, 0]; dos[c[1] === 'x' ? 0 : 2] = c[0] === '+' ? 1 : -1; }
  const f = (): Famille => {
    if (CHOIX[m.chemin]) return CHOIX[m.chemin]; if (/(^|_)(boat|rowboat|kayak|canoe|raft|buoy|floating)|rowboat|tugboat/.test(n) && !/shopkeeper|barrel/.test(n)) return 'eau';
    if (/\/(trees?|treessource|bushes|plants|v3_[a-z_]*forest|field|grass|cactus)/.test(m.chemin) || /palm_tree|_tree_|(^|_)(bush|reeds|fern|monstera|cactus|ivy)/.test(n) || /rock_formation|cliff|coastal_rock|boulder|(^|_)rock/.test(n)) return 'enterre';
    if (/hanging|chandelier|^rope_type|ceiling/.test(n) && !/tarp|barrel/.test(n)) return 'suspendu'; if (a?.n >= 2 && a.haut >= a.n * .7 && a.haut > a.bas) return 'suspendu'; if (c) return 'mur';
    if (/torchholder|mirror|frame_|trophy|wall_?(light|lamp|mount)|sconce|poster|painting|sign\.(hanging|wall)|clock_wall/.test(n)) return 'mur'; return 'sol';
  }; return { famille: f(), dos };
}
const vide = (o: Objet, famille: Famille, raison: string, alertes: string[] = [], p: Partial<Bilan> = {}): Bilan => ({ famille, position: o.position, rotation: o.rotation, penche: false, angle: 0, raison, contacts: 0, appuis: 0, videMoyen: 0, videMax: 0, alertes, droit: { videMoyen: 0, videMax: 0 }, essai: null, appuisDetail: [], ...p });
/** Dessous complet de l'objet, sur une grille : pour chaque case occupée, le point le plus bas. */
export function dessous(M: Monde, o: Objet, R: M3, N = 16) {
  const A = M.modeles.arbre(o.prefab), e = o.echelle; if (!A) return null; const T = A.tris, lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9], pas = Math.max(9, Math.ceil(T.length / 9 / 60000) * 9);
  for (let a = 0; a < 3; a++) { const r0 = R[a * 3], r1 = R[a * 3 + 1], r2 = R[a * 3 + 2], e0 = e[0], e1 = e[1], e2 = e[2]; let u = 1e9, v = -1e9; for (let i = 0; i < T.length; i += pas) { const w = r0 * (T[i] * e0) + r1 * (T[i + 1] * e1) + r2 * (T[i + 2] * e2); if (w < u) u = w; if (w > v) v = w; } lo[a] = u; hi[a] = v; }      // des centaines d'appels de 60 000 points : aucun tableau créé ici
  const G: (V3 | null)[] = [], up = applT(R, [0, 1, 0]), ld: V3 = [up[0] / e[0], up[1] / e[1], up[2] / e[2]]; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const w: V3 = [lo[0] + (i + .5) * (hi[0] - lo[0]) / N, lo[1] - 1, lo[2] + (j + .5) * (hi[2] - lo[2]) / N], l = applT(R, w), h = toucheArbre(A, [l[0] / e[0], l[1] / e[1], l[2] / e[2]], ld, 1e4); G.push(h ? [w[0], w[1] + h.t, w[2]] : null); }
  const bord = G.filter((p, k) => p && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => { const i = (k / N | 0) + a, j = k % N + b; return i < 0 || j < 0 || i >= N || j >= N || !G[i * N + j]; })) as V3[]; return { lo, hi, bord, tout: G.filter(Boolean) as V3[] };
}
const terreSous = (M: Monde, o: Objet, haut: number) => (x: number, z: number) => { const h = M.rayon([x, haut, z], [0, -1, 0], 80, new Set([o.no])), s = M.hauteurSol(x, z); return h ? h.point[1] : s; };
function poseEnterre(M: Monde, o: Objet): Bilan {
  const m = M.modeles.modele(o.prefab)!, n = m.chemin, [x, , z] = o.position, sol = terreSous(M, o, o.position[1] + 1), y0 = sol(x, z); if (y0 === null) return vide(o, 'enterre', 'Aucun sol trouvé dessous.', ['Aucun sol trouvé dessous.']);
  if (!/rock|cliff|boulder/.test(n)) { // plante : verticale, son origine est au niveau de la terre ; on descend jusqu'au côté le plus bas du pied
    const A = M.modeles.arbre(o.prefab), H = m.max[1] - m.min[1]; let r = .15; if (A) { const d: number[] = []; for (let i = 0; i < A.tris.length; i += 3) if (A.tris[i + 1] < H * .04 + .05) d.push(Math.hypot(A.tris[i], A.tris[i + 2])); d.sort((a, b) => a - b); if (d.length) r = d[Math.floor(d.length * .8)]; }
    r = Math.min(r * Math.max(o.echelle[0], o.echelle[2]), /tree/.test(n) ? 1.2 : .6); let y = y0; for (let k = 0; k < 12; k++) y = Math.min(y, sol(x + Math.cos(k * Math.PI / 6) * r, z + Math.sin(k * Math.PI / 6) * r) ?? y); y = Math.max(y, y0 - H * .15 * o.echelle[1]);
    return vide(o, 'enterre', `Planté droit, pied enterré de ${Math.round((y0 - y) * 100)} cm côté montée.`, [], { position: [x, y, z], enfonce: y0 - y });
  }
  const D0 = dessous(M, o, matrice(o.rotation)); if (!D0) return vide(o, 'enterre', "Pas de forme connue : il n'a pas été déplacé.", ["Pas de forme connue : il n'a pas été déplacé."]);
  // pente moyenne sous l'emprise (moindres carrés), puis inclinaison limitée, puis on descend jusqu'à ce que tout le tour touche la terre
  let s = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const p of D0.tout) { const g = sol(x + p[0], z + p[2]); if (g === null) continue; const h = g - y0; s = [s[0] + 1, s[1] + p[0], s[2] + p[2], s[3] + p[0] * p[0], s[4] + p[0] * p[2], s[5] + p[2] * p[2], s[6] + h, s[7] + h * p[0], s[8] + h * p[2]]; }
  const mx = s[1] / s[0], mz = s[2] / s[0], mh = s[6] / s[0], xx = s[3] / s[0] - mx * mx, xz = s[4] / s[0] - mx * mz, zz = s[5] / s[0] - mz * mz, hx = s[7] / s[0] - mh * mx, hz = s[8] / s[0] - mh * mz, det = xx * zz - xz * xz || 1, b = (hx * zz - hz * xz) / det, c = (hz * xx - hx * xz) / det, pente = Math.atan(Math.hypot(b, c)) * 57.2958, lim = 35, k = pente > lim ? Math.tan(lim / 57.2958) / Math.tan(pente / 57.2958) : 1, V = vers([0, 1, 0], norm([-b * k, 1, -c * k])), R = pente > 1 ? prod(V, matrice(o.rotation)) : matrice(o.rotation), D = dessous(M, o, R)!;
  const H = D.hi[1] - D.lo[1], bord = D.bord.filter(p => p[1] < D.lo[1] + H * .22), e = bord.map(p => { const g = sol(x + p[0], z + p[2]); return g === null ? null : g - p[1]; }).filter(v => v !== null).sort((p, q) => p - q); if (!e.length) return vide(o, 'enterre', 'Aucun sol trouvé dessous.', ['Aucun sol trouvé dessous.']);
  const but = e[0] - .03, repos = e[e.length - 1], ymin = repos - H * .4, y = Math.max(but, ymin), reste = Math.max(0, y - e[0]), alertes = reste > .08 ? [`Un côté reste ${reste >= 1 ? reste.toFixed(1) + ' m' : Math.round(reste * 100) + ' cm'} au-dessus du sol : ce rocher est trop grand ou trop plat pour ce relief.`] : [], vu = D.hi[1] + y - y0; if (vu < .15) alertes.push('Il est presque entièrement enterré.');
  return vide(o, 'enterre', `Couché dans la pente (${Math.min(pente, lim).toFixed(0)}°) et enfoncé jusqu'à ce que son tour touche la terre.`, alertes, { position: [x, y, z], rotation: pente > 1 ? angles(R) : o.rotation, penche: pente > 1, angle: Math.min(pente, lim), videMax: reste, enfonce: repos - y });
}
function centreDe(M: Monde, o: Objet, R: M3): { c: V3; m: { min: V3; max: V3 } } { const m = M.modeles.modele(o.prefab)!; return { c: add(o.position, appl(R, m.min.map((v, i) => (v + m.max[i]) / 2 * o.echelle[i]) as V3)), m }; }
function poseMur(M: Monde, o: Objet, dos: V3): Bilan {
  const { c, m } = centreDe(M, o, matrice(o.rotation)), sauf = new Set([o.no]); let mieux: { d: number; n: V3; p: V3 } | null = null;
  for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16, d: V3 = [Math.sin(a), 0, Math.cos(a)], h = M.rayon(c, d, 3, sauf); if (!h) continue; let n = norm(h.normale); if (n[0] * d[0] + n[2] * d[2] > 0) n = [-n[0], -n[1], -n[2]]; if (Math.abs(n[1]) > .25) continue; const q = -(n[0] * d[0] + n[2] * d[2]) * h.distance; if (h.distance * .3 + q < (mieux?.d ?? 1e9)) mieux = { d: h.distance * .3 + q, n: norm([n[0], 0, n[2]]), p: h.point }; }
  if (!mieux) return vide(o, 'mur', "Aucun mur à moins de 3 m : il n'a pas été déplacé.", ["Aucun mur à moins de 3 m : approche-le d'un mur, puis repose-le."]);
  const n = mieux.n, lacet = (Math.atan2(-n[0], -n[2]) - Math.atan2(dos[0], dos[2])) * 57.2958, rot: V3 = [0, ((lacet % 360) + 360) % 360, 0], R = matrice(rot), q = { ...o, rotation: rot }, C = centreDe(M, q, R).c, iax = dos[0] ? 0 : 2, prof = dos[iax] < 0 ? -m.min[iax] * o.echelle[iax] : m.max[iax] * o.echelle[iax], l = (m.max[2 - iax] - m.min[2 - iax]) / 2 * o.echelle[2 - iax], v = (m.max[1] - m.min[1]) / 2 * o.echelle[1], t: V3 = [n[2], 0, -n[0]];
  // on garde le centre là où la personne l'a mis, le long du mur et en hauteur, et on touche le point du mur qui avance le plus
  const base: V3 = [c[0], c[1], c[2]], dist: number[] = []; for (const i of [-.9, 0, .9]) for (const j of [-.9, 0, .9]) { const p = add(base, [t[0] * l * i + n[0] * .3, v * j, t[2] * l * i + n[2] * .3]), h = M.rayon(p, [-n[0], 0, -n[2]], 3.6, sauf); dist.push(h ? h.distance - .3 : 99); }
  const d = Math.min(...dist), k = add(base, [-n[0] * (d - prof - .004), 0, -n[2] * (d - prof - .004)]), dc = appl(R, m.min.map((a, i) => (i === iax ? 0 : (a + m.max[i]) / 2 * o.echelle[i])) as V3), position: V3 = [k[0] - dc[0], k[1] - dc[1], k[2] - dc[2]]; void C;
  const hors = dist.filter(x => x - d > .06).length, alertes = hors ? [`${hors === 9 ? 'Il' : 'Une partie'} dépasse du mur ou passe devant un creux (${hors} points sur 9 sans appui).`] : []; return vide(o, 'mur', 'Dos contre le mur, à la hauteur choisie.', alertes, { position, rotation: rot, contacts: 9 - hors, appuis: 9 });
}
function poseSuspendu(M: Monde, o: Objet): Bilan {
  const m = M.modeles.modele(o.prefab)!, sauf = new Set([o.no]), rot: V3 = [0, o.rotation[1], 0], haut = m.max[1] * o.echelle[1], bas = m.min[1] * o.echelle[1], [x, y, z] = o.position, h = M.rayon([x, y, z], [0, 1, 0], 15, sauf); if (!h || h.objet === null) return vide(o, 'suspendu', "Rien au-dessus à moins de 15 m : il n'a pas été déplacé.", ["Rien au-dessus pour l'accrocher : place-le sous un plafond, une poutre ou une branche."]);
  const Y = h.point[1] - haut + .01, s = M.rayon([x, h.point[1] - .05, z], [0, -1, 0], 60, sauf), manque = s ? s.point[1] - (Y + bas) : -1, alertes = manque > .02 ? [`Trop long : il traverse le sol de ${manque >= 1 ? manque.toFixed(1) + ' m' : Math.round(manque * 100) + ' cm'}.`] : []; return vide(o, 'suspendu', `Accroché ${h.objet === null ? 'à la roche' : 'dessous'}, à ${(h.point[1] - (s?.point[1] ?? h.point[1])).toFixed(1)} m du sol.`, alertes, { position: [x, Y, z], rotation: rot, contacts: 1, appuis: 1 });
}
function poseEau(M: Monde, o: Objet, reg: Partial<ReglagesPose>): Bilan {
  const m = M.modeles.modele(o.prefab)!, [x, y, z] = o.position, h = M.rayon([x, Math.max(y + 1, .5), z], [0, -1, 0], 200, new Set([o.no])); if (!h || h.point[1] >= -.02) { const b = poseSol(M, o, reg); return { ...b, raison: "À terre : " + b.raison[0].toLowerCase() + b.raison.slice(1) }; }
  const rot: V3 = [0, o.rotation[1], 0], R = matrice(rot), bas = m.min[1] * o.echelle[1], Y = Math.min(0, -.12 - bas), P = pointsBas(M, { ...o, rotation: rot }, R); let fond = -1e9; for (const p of P) { const g = M.rayon([x + p[0], .3, z + p[2]], [0, -1, 0], 200, new Set([o.no])); if (g) fond = Math.max(fond, g.point[1] - p[1]); }
  if (fond > Y) { const manque = fond - Y; return vide(o, 'eau', "L'eau n'est pas assez profonde ici : il touche le fond.", [`Eau trop peu profonde : il manque ${manque >= 1 ? manque.toFixed(1) + ' m' : Math.max(1, Math.round(manque * 100)) + ' cm'}.`], { position: [x, fond, z], rotation: rot }); }
  return vide(o, 'eau', `Il flotte, avec ${(Y - fond).toFixed(1)} m d'eau sous la coque.`, [], { position: [x, Y, z], rotation: rot });
}
export function pose(M: Monde, o: Objet, reg: Partial<ReglagesPose> = {}): Bilan {
  const m = M.modeles.modele(o.prefab), F = familleDe(M, o.prefab), f = reg.famille ?? F.famille; if (!m || m.repere) return poseSol(M, o, reg);
  return f === 'mur' ? poseMur(M, o, F.dos) : f === 'suspendu' ? poseSuspendu(M, o) : f === 'eau' ? poseEau(M, o, reg) : f === 'enterre' ? poseEnterre(M, o) : poseSol(M, o, reg);
}
/** Un assemblage se pose d'un bloc : on cherche de combien le descendre (ou le remonter s'il est enterré) pour que son point le plus bas touche. */
export function descend(M: Monde, L: Objet[]): { hauteur: number; raison: string; alertes: string[] } {
  const s = new Set(L.map(o => o.no)); let g = Infinity; for (const o of L) for (const p of pointsBas(M, o, matrice(o.rotation))) { const x = o.position[0] + p[0], y = o.position[1] + p[1], z = o.position[2] + p[2], t = M.hauteurSol(x, z), h = M.rayon([x, y + .12, z], [0, -1, 0], 60, s), v = Math.min(h ? h.distance - .12 : Infinity, t === null ? Infinity : y - t); if (v < g) g = v; }
  if (g === Infinity) return { hauteur: 0, raison: 'Rien sous cet assemblage', alertes: ['Il n’y a rien sous cet assemblage à moins de 60 m : déplace-le au-dessus d’un sol, puis repose-le.'] };
  return { hauteur: Math.abs(g) < .002 ? 0 : -g, raison: 'Assemblage posé d’un bloc', alertes: [] };
}
