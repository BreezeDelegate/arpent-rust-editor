// Ce que toutes les parties de la fenêtre partagent : l'état, le lien avec le cœur et quelques aides pour écrire l'interface.
import { LOCALE, LANGUE } from './langue.ts'; import { Moteur, type Camera, type Obj, type V3 } from './rendu.ts';
export type { Camera, Obj, V3 };
/** Un groupe, ou une copie de préfab maison (« prefab » dit lequel). */
export interface Groupe { id: number; nom: string; objets: number[]; prefab?: string }
export interface Nom { nom: string; rub: string; fic: string }
export interface Fiche { chemin: string; id: number; nom: string; rubrique: string; paye?: [string, string]; pret: boolean; taille?: number[]; /** préfab maison : son numéro et ses pièces, par rapport au point où on le pose */ prefab?: string; pieces?: { id: number; position: V3; rotation: V3; echelle: V3 }[]; nb?: number }
export interface LignePas { titre: string; par: string; n: number; nom?: string }
const lu = (k: string, d: string) => localStorage.getItem(k) ?? d;
export const S = {
  M: new Moteur(), objets: new Map<number, Obj>(), cam: { oeil: [330, 45, -430], cible: [290, 12, -500], champ: 60 } as Camera, choisis: [] as number[], pret: false, nomCarte: '',
  masques: new Set<number>(), verrous: new Set<number>(), groupes: [] as Groupe[], groupeDe: new Map<number, Groupe>(), copies: [] as Groupe[], copieDe: new Map<number, Groupe>(), /** la copie de préfab dont on change les objets un par un */ edite: 0, noms: {} as Record<string, Nom>, histo: { profondeur: 0, passe: [] as LignePas[], futur: [] as LignePas[] },
  pose: null as any, objet: null as Fiche | null, aEnregistrer: false, dernier: '', ancienne: false,
  /** réglages des outils, gardés d'une fois sur l'autre */
  reg: { aimant: lu('aimant', 'oui') === 'oui', groupeEntier: lu('groupeEntier', 'oui') === 'oui', /** monuments : le terrain autour, et l'angle */ faconner: lu('faconner', 'oui') === 'oui', orienter: lu('orienter', 'non') === 'oui', /** éteint tant que la personne ne l'a pas demandé */ propositions: lu('propositions', 'non') === 'oui', /** contours des zones du jeu */ zones: lu('zones', 'oui') === 'oui', traverser: false, pas: 0, pasAngle: 0, retenir: false, vitesse: Number(lu('vitesse', '1')) },
};
export const regle = (k: 'aimant' | 'groupeEntier' | 'propositions' | 'faconner' | 'orienter', v: boolean) => { S.reg[k] = v; localStorage.setItem(k, v ? 'oui' : 'non'); emet('outil'); };
// ---- petits signaux entre les parties
type Signal = 'prefabs' | 'choix' | 'objets' | 'marques' | 'histo' | 'etat' | 'outil' | 'vignettes' | 'ia' | 'noms';
const suivis = new Map<Signal, ((d?: any) => void)[]>();
export const quand = (s: Signal | Signal[], f: (d?: any) => void) => { for (const k of [s].flat()) suivis.set(k, [...(suivis.get(k) ?? []), f]); };
export const emet = (s: Signal, d?: any) => { for (const f of suivis.get(s) ?? []) f(d); };
// ---- lien avec le cœur : toute action de l'utilisateur passe par ici, donc par la même liste que l'IA
export const ws = new WebSocket(`ws://${location.host}/`); const att = new Map<number, (m: any) => void>(); let nid = 0;
export const faire = (commande: string, args: object = {}) => new Promise<any>((ok, non) => { const id = ++nid; att.set(id, m => m.erreur ? (message(m.erreur), non(Object.assign(new Error(m.erreur), { code: m.code }))) : ok(m)); ws.send(JSON.stringify({ id, commande, arguments: args })); });
export const lis = async (commande: string, args: object = {}) => (await faire(commande, args)).resultat;
/** Demande au serveur les modèles de ces objets, s'ils ne sont pas déjà dans la carte graphique : ils arrivent en une fraction de seconde. */
export const montreModeles = (ids: number[]) => { const L = ids.filter(i => S.M.P && S.M.P.prefabs[i] === undefined); if (L.length) ws.send(JSON.stringify({ type: 'montre', ids: [...new Set(L)] })); };
export const repond = (m: any) => { const f = att.get(m.id); att.delete(m.id); f?.(m); };
addEventListener('unhandledrejection', e => { if (S.pret) e.preventDefault(); }); // l'erreur est déjà montrée à l'écran
// ---- écrire l'interface
export const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
export const icone = (n: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '/icones.svg#' + n); s.append(u); return s; };
export const el = (balise: string, texte = '', classe = '') => { const e = document.createElement(balise); if (texte) e.textContent = texte; if (classe) e.className = classe; return e; };
export const bouton = (t: string, f: (e: MouseEvent) => void, o: { icone?: string; classe?: string; titre?: string } = {}) => { const b = document.createElement('button'); if (o.icone) b.append(icone(o.icone)); if (t) b.append(t); if (o.classe) b.className = o.classe; if (o.titre) { b.title = o.titre; if (!t) b.ariaLabel = o.titre; } b.onclick = e => { f(e); b.blur(); }; return b; };
/** Une proposition : rien n'est fait tant qu'on n'a pas cliqué. */
export const note = (t: string, classe = '', ic = 'info') => { const n = el('div', '', 'note ' + classe); n.append(icone(ic), el('span', t)); return n; };
export const propose = (t: string, choix: [string, () => unknown][], duree = 15000) => { message(t, duree); for (const [n, f] of choix) $('#message').append(bouton(n, () => { $('#message').hidden = true; f(); }, { classe: 'petit' })); };
let tm = 0; export const message = (t: string, duree = 6000) => { const m = $('#message'); m.replaceChildren(icone('info'), el('span', t)); m.hidden = false; clearTimeout(tm); tm = window.setTimeout(() => { m.hidden = true; }, duree); };
export const finMessage = () => { $('#message').hidden = true; };
const dlg = () => $<HTMLDialogElement>('#fenetre');
export function dialogue(titre: string, ...c: Node[]) { const f = el('div', '', 'f'); f.append(...c); $('#f-corps').replaceChildren(el('h2', titre), f); const d = dlg(); if (!d.open) d.showModal(); return d; }
export const ferme = () => dlg().close();
export const pied = (...b: Node[]) => { const p = el('div', '', 'pied'); p.append(...b); return p; };
export const demander = (titre: string, texte: string, oui: string) => new Promise<boolean>(ok => { let r = false; const d = dialogue(titre, el('p', texte), pied(bouton('Annuler', ferme), bouton(oui, () => { r = true; ferme(); }, { classe: 'fort' }))); d.onclose = () => { d.onclose = null; ok(r); }; });
export const demanderTexte = (titre: string, texte: string, valeur: string, oui: string) => new Promise<string | null>(ok => { let r: string | null = null; const i = document.createElement('input'); i.value = valeur; i.style.width = '100%'; i.maxLength = 60; const va = () => { if (i.value.trim()) { r = i.value.trim(); ferme(); } }; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); va(); } }; const d = dialogue(titre, el('p', texte), i, pied(bouton('Annuler', ferme), bouton(oui, va, { classe: 'fort' }))); i.focus(); i.select(); d.onclose = () => { d.onclose = null; ok(r); }; });
// ---- noms et nombres
export const nomme = (o: Obj) => S.noms[o.prefab]?.nom ?? String(o.prefab), majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), court = (p: string) => p.split('/').pop()!.replace('.prefab', '');
export const nf = (n: number) => n.toLocaleString(LOCALE), vf = (v: number, d = 2) => LANGUE === 'fr' ? String(+v.toFixed(d)).replace('.', ',') : String(+v.toFixed(d)), pl = (n: number, m: string) => `${nf(n)} ${m.split(' ').map(x => x + (n > 1 && !/s$/.test(x) ? 's' : '')).join(' ')}`;
/** L'image d'un objet du jeu ; tant qu'elle n'existe pas, une boîte, puis l'image arrive toute seule. */
export function vignette(id: number) { const s = el('span', '', 'im'), i = document.createElement('img'); s.dataset.id = String(id); i.alt = ''; i.loading = 'lazy'; i.draggable = false; i.src = `/vignette/${id}`; i.onerror = () => { i.remove(); if (!s.firstChild) s.append(icone('box')); }; s.append(i); return s; }
/** Ce qui se choisit d'un clic avec cet objet : son groupe, sinon sa copie de préfab, sauf celle qu'on est en train de changer. */
export const ensembleDe = (no: number): Groupe | undefined => { const g = S.groupeDe.get(no); if (g) return g; const c = S.copieDe.get(no); return c && c.id !== S.edite ? c : undefined; };
/** La copie de préfab dont font partie tous ces objets. */
export const copieChoisie = (L = S.choisis) => { const c = S.copieDe.get(L[0]); return c && L.every(n => S.copieDe.get(n) === c) ? c : undefined; };
/** Change l'objet dans la vue, sauf s'il est masqué. */
export const montre = (no: number, o: Obj | null) => S.M.objet(no, S.masques.has(no) ? null : o);
