// Préfabs maison : un assemblage nommé, posé autant de fois qu'on veut. Changer le modèle met à jour toutes les copies.
// Le modèle garde la place de chaque pièce par rapport à une ancre ; chaque copie garde son ancre et le numéro de ses objets.
// Dans la carte, tout est dans l'historique. Un double du modèle va dans la bibliothèque (dossier prefabs) pour servir dans d'autres cartes.
import fs from 'node:fs'; import path from 'node:path'; import { randomUUID } from 'node:crypto'; import { z } from 'zod';
import type { Objet, V3 } from './carte.ts'; import type { Changement, Commande, Editeur } from './commandes.ts';
import { add, angles, appl, applT, matrice, mul, prod, sub, type M3 } from './maths.ts';
export interface Piece { cle: number; chemin: string; prefab: number; categorie: string; p: V3; r: V3; e: V3 }
/** « suite » : prochaine clé libre, jamais réutilisée. « venue » : prise dans la bibliothèque, pas née dans cette carte. */
export interface Modele { id: string; nom: string; suite: number; pieces: Piece[]; venue?: boolean }
export interface Ancre { p: V3; R: M3; k: number }
export interface Copie { id: number; prefab: string; ancre: Ancre; pieces: Record<number, number> }
export const SUPPRIMER = 'Supprimer le préfab';
const T = (m: M3): M3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], ID: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
type Pose = Pick<Objet, 'position' | 'rotation' | 'echelle'>;
export const enPlace = (a: Ancre, x: Piece): Pose => ({ position: add(a.p, appl(a.R, mul(x.p, a.k))), rotation: angles(prod(a.R, matrice(x.r))), echelle: mul(x.e, a.k) });
const parRapport = (a: Ancre, o: Objet, cle: number, chemin: string): Piece => ({ cle, chemin, prefab: o.prefab, categorie: o.categorie, p: mul(applT(a.R, sub(o.position, a.p)), 1 / a.k), r: angles(prod(T(a.R), matrice(o.rotation))), e: mul(o.echelle, 1 / a.k) });
const pareil = (a: Pose, b: Pose) => Math.hypot(...sub(a.position, b.position)) < .01 && a.echelle.every((v, i) => Math.abs(v - b.echelle[i]) <= 1e-3 * Math.abs(v)) && (m => matrice(b.rotation).every((v, i) => Math.abs(v - m[i]) < .003))(matrice(a.rotation));
const vivants = (e: Editeur, c: Copie) => Object.values(c.pieces).filter(n => e.carte.objets.has(n));
export const contenu = (m: Modele) => JSON.stringify([m.nom, m.pieces.map(x => [x.cle, x.prefab, x.categorie, x.p, x.r, x.e])]);

/** Une copie bougée, tournée ou agrandie d'un bloc emmène son ancre. Une pièce bougée seule n'y touche pas : elle devient une différence. */
export function suit(e: Editeur, ch: Changement[]) {
  if (!e.marques.copies.size || !ch.length) return; const par = new Map(ch.map(c => [c.no, c]));
  for (const c of e.marques.copies.values()) {
    if (e.fixes.has(c.id)) continue; const V = vivants(e, c), L = V.map(n => par.get(n)); if (!V.length || !L.every(x => x?.avant && x.apres && x.avant.prefab === x.apres.prefab)) continue;
    // la pièce la moins couchée donne le mouvement le plus précis
    const D = L.map(x => ({ a: x!.avant!, b: x!.apres!, A: matrice(x!.avant!.rotation), B: matrice(x!.apres!.rotation) })), s = D.reduce((m, d) => Math.max(Math.abs(d.A[5]), Math.abs(d.B[5])) < Math.max(Math.abs(m.A[5]), Math.abs(m.B[5])) ? d : m), k = s.b.echelle[0] / s.a.echelle[0], R = s.a.rotation.every((v, i) => v === s.b.rotation[i]) ? ID : prod(s.B, T(s.A)), va = (p: V3) => add(s.b.position, appl(R, mul(sub(p, s.a.position), k)));
    if (D.every(d => pareil({ position: va(d.a.position), rotation: angles(prod(R, d.A)), echelle: mul(d.a.echelle, k) }, d.b))) e.marques.copie({ ...c, ancre: { p: va(c.ancre.p), R: prod(R, c.ancre.R), k: c.ancre.k * k } });
  }
}
/** Des objets copiés : chaque copie entière parmi eux donne une nouvelle copie. */
export function dedouble(e: Editeur, de: Map<number, number>, decalage: V3) { for (const c of [...e.marques.copies.values()]) { const V = Object.entries(c.pieces).filter(([, n]) => e.carte.objets.has(n)); if (V.length && V.every(([, n]) => de.has(n))) nouvelle(e, c.prefab, { ...c.ancre, p: add(c.ancre.p, decalage) }, Object.fromEntries(V.map(([k, n]) => [k, de.get(n)!]))); } }
function nouvelle(e: Editeur, prefab: string, ancre: Ancre, pieces: Record<number, number>) { const c: Copie = { id: Math.max(0, ...e.marques.copies.keys()) + 1, prefab, ancre, pieces }; e.marques.copie(c); e.fixes.add(c.id); return c; }

/** Les modèles gardés sur ce PC, un fichier chacun. Rien n'est effacé pour de bon : la corbeille les garde. */
export class Bibliotheque {
  dossier: string; constructor(dossier: string) { this.dossier = dossier; }
  private f(id: string) { if (!/^[\w-]{4,40}$/.test(id)) throw new Error('Ce préfab n’existe pas.'); return path.join(this.dossier, id + '.json'); }
  lit(id: string): Modele | null { try { const m = JSON.parse(fs.readFileSync(this.f(id), 'utf8')), n3 = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite); return m.id === id && typeof m.nom === 'string' && Number.isInteger(m.suite) && Array.isArray(m.pieces) && m.pieces.length && m.pieces.every((x: Piece) => Number.isInteger(x.cle) && Number.isInteger(x.prefab) && typeof x.categorie === 'string' && typeof x.chemin === 'string' && n3(x.p) && n3(x.r) && n3(x.e)) ? { id, nom: m.nom, suite: m.suite, pieces: m.pieces } : null; } catch { return null; } }
  tous() { return fs.existsSync(this.dossier) ? fs.readdirSync(this.dossier).filter(n => n.endsWith('.json')).map(n => this.lit(n.slice(0, -5))).filter(m => !!m) : []; }
  ecrit(m: Modele) { fs.mkdirSync(this.dossier, { recursive: true }); const f = this.f(m.id), { venue, ...x } = m; try { fs.writeFileSync(f + '.partiel', JSON.stringify({ format: 1, ...x })); fs.renameSync(f + '.partiel', f); } catch (e) { fs.rmSync(f + '.partiel', { force: true }); throw e; } }
  jette(id: string) { const f = this.f(id), c = path.join(this.dossier, 'corbeille'); if (!fs.existsSync(f)) return; fs.mkdirSync(c, { recursive: true }); fs.renameSync(f, path.join(c, `${id}-${Date.now()}.json`)); }
  /** Le double suit la carte, annulations comprises, sauf si une autre carte a changé ce modèle entre-temps. */
  suit(avant: Modele | undefined, apres: Modele | undefined, supprime: boolean): boolean {
    const id = (apres ?? avant)!.id, ici = this.lit(id), libre = !ici || !!avant && contenu(ici) === contenu(avant);
    if (!apres) { if (ici && (supprime || libre && !avant!.venue)) this.jette(id); return true; } if (ici && contenu(ici) === contenu(apres)) return true; if (!libre) return false; this.ecrit(apres); return true;
  }
}
/** Trouve un modèle par numéro ou par nom : dans la carte d'abord, puis dans la bibliothèque. */
function cherche(e: Editeur, ref: string): { m: Modele; carte: boolean } {
  const x = e.marques.prefabs.get(ref); if (x) return { m: x, carte: true }; const b = e.bibliotheque?.tous() ?? [], y = b.find(m => m.id === ref); if (y) return { m: y, carte: false };
  const n = ref.trim().toLowerCase(), C = [...e.marques.prefabs.values()].filter(m => m.nom.toLowerCase() === n), B = b.filter(m => m.nom.toLowerCase() === n && !e.marques.prefabs.has(m.id)); if (C.length + B.length > 1) throw new Error(`Plusieurs préfabs s’appellent « ${ref} » : donne leur numéro (prefab.lister).`); if (C[0]) return { m: C[0], carte: true }; if (B[0]) return { m: B[0], carte: false };
  throw new Error(`Le préfab « ${ref} » n’existe pas. prefab.lister donne ceux qui existent.`);
}
const copieDe = (e: Editeur, id: number) => { const c = e.marques.copies.get(id); if (!c || !vivants(e, c).length) throw new Error('Cette copie de préfab n’existe plus.'); return c; };
const copiesDe = (e: Editeur, id: string) => [...e.marques.copies.values()].filter(c => c.prefab === id && vivants(e, c).length);
/** Ce qui distingue une copie de son modèle. */
function ecarts(e: Editeur, c: Copie) { const m = e.marques.prefabs.get(c.prefab)!, changes: number[] = []; let manquants = 0; for (const x of m.pieces) { const o = e.carte.objets.get(c.pieces[x.cle]); if (!o) manquants++; else if (o.prefab !== x.prefab || !pareil(enPlace(c.ancre, x), o)) changes.push(o.no); } return { changes, manquants }; }
/** Passe des copies de l'ancien modèle au nouveau. Ce qui a été réglé à la main dans une copie est gardé. */
function propage(e: Editeur, vieux: Modele, neuf: Modele, sauf?: number) {
  const A = new Map(vieux.pieces.map(x => [x.cle, x])), B = new Map(neuf.pieces.map(x => [x.cle, x])), L = copiesDe(e, vieux.id).filter(c => c.id !== sauf); let gardes = 0; e.marques.prefab(neuf);
  for (const c of L) {
    e.fixes.add(c.id); const P = { ...c.pieces }; for (const [k, a] of A) if (!B.has(k)) { if (e.carte.objets.has(P[k])) e.change(P[k], null); delete P[k]; }
    for (const [k, b] of B) { const a = A.get(k), o = e.carte.objets.get(P[k]); if (!a) { P[k] = ajoute(e, c.ancre, b); continue; } if (a === b || !o) continue; if (o.prefab !== a.prefab || !pareil(enPlace(c.ancre, a), o)) { gardes++; continue; } e.change(o.no, { ...o, prefab: b.prefab, categorie: b.categorie, ...enPlace(c.ancre, b) }); }
    e.marques.copie({ ...c, pieces: P });
  }
  return { copies: L.length, reglagesGardes: gardes };
}
const ajoute = (e: Editeur, a: Ancre, x: Piece) => { const no = e.carte.suivant++; e.change(no, { no, categorie: x.categorie, prefab: x.prefab, ...enPlace(a, x) }); return no; };
const choisit = (e: Editeur, L: number[]) => { e.choisis = L; e.dire({ type: 'choix', objets: L }); };
const cheminDe = (e: Editeur, o: Objet) => e.modeles.modele(o.prefab)?.chemin ?? e.catalogue?.parNumero(o.prefab)?.p ?? '';
/** L'ancre : au milieu, au niveau du sol sur lequel l'assemblage est posé, pour que des fondations enterrées le restent. */
function ancreDe(e: Editeur, L: Objet[]): Ancre {
  const B = L.map(o => e.monde.boite(o.no)!), lo = [0, 1, 2].map(i => Math.min(...B.map(b => b.min[i]))), hi = [0, 1, 2].map(i => Math.max(...B.map(b => b.max[i]))), x = (lo[0] + hi[0]) / 2, y = (lo[2] + hi[2]) / 2, h = e.monde.rayon([x, hi[1] + .01, y], [0, -1, 0], hi[1] - lo[1] + .5, new Set(L.map(o => o.no)));
  return { p: [x, h && h.point[1] > lo[1] ? h.point[1] : lo[1], y], R: ID, k: 1 };
}
const nomLibre = (e: Editeur, nom: string, sauf?: string) => { const pris = new Set([...e.marques.prefabs.values(), ...e.bibliotheque?.tous() ?? []].filter(m => m.id !== sauf).map(m => m.nom.toLowerCase())); let n = nom, k = 2; while (pris.has(n.toLowerCase())) n = `${nom} (${k++})`; return n; };
function libres(e: Editeur, L: number[]) { for (const n of L) { e.objet(n); const c = e.marques.copieDe(n); if (c) throw new Error(`« ${e.nomDe(e.objet(n))} » fait déjà partie du préfab « ${e.marques.prefabs.get(c.prefab)?.nom} ». Détache d’abord cette copie.`); } }

const nos = z.array(z.number().int().nonnegative()).min(1).max(5000).describe('numéros des objets'), nom = z.string().trim().min(1).max(60), ref = z.string().min(1).max(60).describe('numéro ou nom du préfab');
export function commandesPrefab(commande: <S extends z.ZodObject>(c: Commande<S>) => void) {
  commande({ nom: 'prefab.creer', titre: 'Créer un préfab', lecture: false, description: 'Fait d’un assemblage d’objets un préfab maison, à poser autant de fois qu’on veut avec prefab.poser. Les objets donnés deviennent sa première copie. Il va aussi dans la bibliothèque, pour les autres cartes.', schema: z.object({ objets: nos, nom }), faire(e, a) {
    const L = [...new Set(a.objets)]; libres(e, L); const O = L.map(n => e.objet(n)), A = ancreDe(e, O), m: Modele = { id: randomUUID().slice(0, 13), nom: nomLibre(e, a.nom), suite: O.length, pieces: O.map((o, i) => parRapport(A, o, i, cheminDe(e, o))) };
    e.marques.prefab(m); const c = nouvelle(e, m.id, A, Object.fromEntries(L.map((n, i) => [i, n]))); return { prefab: m.id, nom: m.nom, copie: c.id, objets: L.length }; } });
  commande({ nom: 'prefab.poser', titre: 'Poser un préfab', lecture: false, description: 'Pose une copie d’un préfab maison. « position » est le point du sol, au milieu de l’assemblage. Rend le numéro de la copie et de ses objets.', schema: z.object({ prefab: ref, position: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]), angle: z.number().finite().default(0).describe('degrés autour de la verticale'), taille: z.number().min(.05).max(50).default(1), payant: z.boolean().default(false) }),
    async avant(e, a) { let t; try { t = cherche(e, a.prefab); } catch { return; /* peut-être créé plus tôt dans le même lot : la suite le dira */ } const { m, carte } = t, F = [...new Set(m.pieces.map(x => x.chemin))].map(c => e.catalogue?.fiche(c)).filter(f => !!f), p = F.find(f => f.paye); if (p && !carte && !a.payant) throw new Error(`Ce préfab contient « ${p.nom} », qui vient d'un pack payant ou de la boutique (${p.paye![1]}). Confirme avec payant : true si tu as le droit de t'en servir.`); await e.prepare(F.map(f => f.p.toLowerCase())); },
    faire(e, a) { const { m, carte } = cherche(e, a.prefab); if (!carte) e.marques.prefab({ ...m, venue: true }); const A: Ancre = { p: a.position, R: matrice([0, a.angle, 0]), k: a.taille }, P: Record<number, number> = {}; for (const x of m.pieces) P[x.cle] = ajoute(e, A, x); const c = nouvelle(e, m.id, A, P), L = Object.values(P); choisit(e, L); return { prefab: m.id, nom: m.nom, copie: c.id, objets: L }; } });
  commande({ nom: 'prefab.appliquer', titre: 'Mettre à jour le préfab', lecture: false, description: 'Prend une copie telle qu’elle est maintenant comme nouveau modèle, et met à jour toutes les autres copies. Un objet supprimé de la copie disparaît partout ; « ajouter » y fait entrer des objets de la carte. Un objet réglé à la main dans une autre copie garde son réglage.', schema: z.object({ copie: z.number().int(), ajouter: nos.optional() }), faire(e, a) {
    const c = copieDe(e, a.copie), m = e.marques.prefabs.get(c.prefab)!, d = new Set(ecarts(e, c).changes), P = { ...c.pieces }; let suite = m.suite; const pieces: Piece[] = [];
    for (const x of m.pieces) { const o = e.carte.objets.get(P[x.cle]); if (!o) delete P[x.cle]; else pieces.push(d.has(o.no) ? parRapport(c.ancre, o, x.cle, cheminDe(e, o)) : x); }
    if (a.ajouter) { const L = [...new Set(a.ajouter)]; libres(e, L); for (const n of L) { const o = e.objet(n); P[suite] = n; pieces.push(parRapport(c.ancre, o, suite++, cheminDe(e, o))); } }
    if (!d.size && !a.ajouter && pieces.length === m.pieces.length) return { nom: m.nom, change: false, copies: 0, reglagesGardes: 0 };
    const r = propage(e, m, { ...m, suite, pieces }, c.id); e.marques.copie({ ...c, pieces: P }); e.fixes.add(c.id); return { nom: m.nom, change: true, objets: pieces.length, ...r }; } });
  commande({ nom: 'prefab.remettre', titre: 'Remettre comme le préfab', lecture: false, description: 'Efface les différences d’une copie : elle redevient comme son modèle, à la même place. Les objets supprimés reviennent.', schema: z.object({ copie: z.number().int() }), faire(e, a) {
    const c = copieDe(e, a.copie), m = e.marques.prefabs.get(c.prefab)!, d = ecarts(e, c), s = new Set(d.changes), P = { ...c.pieces }; e.fixes.add(c.id); for (const x of m.pieces) { const o = e.carte.objets.get(P[x.cle]); if (!o) P[x.cle] = ajoute(e, c.ancre, x); else if (s.has(o.no)) e.change(o.no, { ...o, prefab: x.prefab, categorie: x.categorie, ...enPlace(c.ancre, x) }); }
    if (d.manquants) e.marques.copie({ ...c, pieces: P }); choisit(e, Object.values(P).filter(n => e.carte.objets.has(n))); return { remis: d.changes.length + d.manquants }; } });
  commande({ nom: 'prefab.detacher', titre: 'Détacher du préfab', lecture: false, description: 'Les objets de ces copies redeviennent des objets ordinaires. Ils ne bougent pas et ne suivent plus le préfab.', schema: z.object({ copies: z.array(z.number().int()).min(1).max(10000) }), faire(e, a) { for (const n of a.copies) { copieDe(e, n); e.marques.sansCopie(n); } return { detachees: a.copies.length }; } });
  commande({ nom: 'prefab.renommer', titre: 'Renommer le préfab', lecture: false, description: 'Change le nom d’un préfab maison.', schema: z.object({ prefab: ref, nom }), faire(e, a) { const { m, carte } = cherche(e, a.prefab), n = nomLibre(e, a.nom, m.id); if (carte) e.marques.prefab({ ...m, nom: n }); else { e.bibliotheque!.ecrit({ ...m, nom: n }); e.dire({ type: 'prefabs' }); } return { prefab: m.id, nom: n }; } });
  commande({ nom: 'prefab.supprimer', titre: SUPPRIMER, lecture: false, description: 'Retire un préfab de la bibliothèque. Les objets de ses copies restent sur la carte et redeviennent ordinaires.', schema: z.object({ prefab: ref }), faire(e, a) { const { m, carte } = cherche(e, a.prefab); let n = 0; if (carte) { for (const c of [...e.marques.copies.values()]) if (c.prefab === m.id) { if (vivants(e, c).length) n++; e.marques.sansCopie(c.id); } e.marques.sansPrefab(m.id); } else { e.bibliotheque!.jette(m.id); e.dire({ type: 'prefabs' }); } return { nom: m.nom, copiesDetachees: n }; } });
  commande({ nom: 'prefab.actualiser', titre: 'Prendre la version de la bibliothèque', lecture: false, description: 'Le modèle a été changé depuis une autre carte : les copies de cette carte prennent cette nouvelle version.', schema: z.object({ prefab: ref }), async avant(e, a) { const { m } = cherche(e, a.prefab), b = e.bibliotheque?.lit(m.id); if (b) await e.prepare([...new Set(b.pieces.map(x => x.chemin))].filter(c => e.catalogue?.fiche(c)).map(c => c.toLowerCase())); }, faire(e, a) {
    const { m, carte } = cherche(e, a.prefab), b = e.bibliotheque?.lit(m.id); if (!carte) throw new Error('Ce préfab n’est pas encore sur cette carte.'); if (!b || contenu(b) === contenu(m)) return { nom: m.nom, change: false, copies: 0, reglagesGardes: 0 };
    const V = new Map(m.pieces.map(x => [x.cle, x])), pieces = b.pieces.map(x => { const v = V.get(x.cle); return v && JSON.stringify([v.prefab, v.categorie, v.p, v.r, v.e]) === JSON.stringify([x.prefab, x.categorie, x.p, x.r, x.e]) ? v : x; }); return { nom: b.nom, change: true, ...propage(e, m, { ...b, suite: Math.max(b.suite, m.suite), pieces, venue: true }) }; } });
  commande({ nom: 'prefab.lister', titre: 'Préfabs maison', lecture: true, description: 'Les préfabs maison : ceux de cette carte et ceux de la bibliothèque. « autreVersion » : la bibliothèque a une version différente, faite depuis une autre carte (prefab.actualiser la prend).', schema: z.object({ texte: z.string().max(80).default('') }), faire(e, a) {
    const B = new Map((e.bibliotheque?.tous() ?? []).map(m => [m.id, m])), n = a.texte.trim().toLowerCase(), M = new Map([...B, ...e.marques.prefabs]); return [...M.values()].filter(m => m.nom.toLowerCase().includes(n)).sort((p, q) => p.nom.localeCompare(q.nom, 'fr')).map(m => { const b = B.get(m.id), carte = e.marques.prefabs.has(m.id), f = m.pieces.map(x => e.catalogue?.fiche(x.chemin)?.paye).find(x => x); return { prefab: m.id, nom: m.nom, pieces: m.pieces.length, copies: copiesDe(e, m.id).length, surLaCarte: carte, autreVersion: carte && !!b && contenu(b) !== contenu(m) || undefined, paye: f, images: [...m.pieces.reduce((s, x) => s.set(x.prefab, (s.get(x.prefab) ?? 0) + 1), new Map<number, number>())].sort((p, q) => q[1] - p[1]).slice(0, 4).map(x => x[0]) }; }); } });
  commande({ nom: 'prefab.decrire', titre: 'Décrire un préfab', lecture: true, description: 'Les pièces d’un préfab et ses copies sur la carte, avec ce qui a été changé à la main dans chacune. Donne le préfab, ou une de ses copies.', schema: z.object({ prefab: ref.optional(), copie: z.number().int().optional() }), faire(e, a) {
    if (a.prefab === undefined === (a.copie === undefined)) throw new Error('Donne soit prefab, soit copie.'); const u = a.copie === undefined ? null : copieDe(e, a.copie), m = u ? e.marques.prefabs.get(u.prefab)! : cherche(e, a.prefab!).m, L = copiesDe(e, m.id), b = e.bibliotheque?.lit(m.id);
    return { prefab: m.id, nom: m.nom, autreVersion: e.marques.prefabs.has(m.id) && !!b && contenu(b) !== contenu(m), nombreCopies: L.length, copies: (u ? [u] : L.slice(0, 200)).map(c => ({ copie: c.id, position: c.ancre.p, taille: c.ancre.k, objets: vivants(e, c), ...ecarts(e, c) })), pieces: m.pieces.slice(0, 1000).map(x => ({ nom: e.catalogue?.fiche(x.chemin)?.nom, chemin: x.chemin, id: x.prefab, position: x.p, rotation: x.r, echelle: x.e })) }; } });
}
