// Les extensions dans la fenêtre : leur menu, le formulaire de leurs réglages, et la page qui les active.
import { tr } from './langue.ts'; import { $, S, bouton, demander, demanderTexte, dialogue, el, faire, ferme, finMessage, icone, message, pied, pl, vf, type V3 } from './etat.ts'; import type { Entree } from './ui.ts'; import { choisir, designe } from './vue.ts';
type P = { titre: string; aide?: string; type: 'nombre' | 'texte' | 'ouinon' | 'choix' | 'point' | 'objets'; defaut?: any; min?: number; max?: number; entier?: boolean; unite?: string; choix?: Record<string, string> };
interface Cmd { commande: string; titre: string; description: string; icone?: string; touche?: string; lecture: boolean; parametres: Record<string, P> }
interface Ext { id: string; nom: string; version?: string; auteur?: string; description?: string; permissions: string[]; active: boolean; erreur?: string; journal?: string; commandes: Cmd[] }
let L: Ext[] = [], ouverte = false, enCours = ''; const derniers = new Map<string, Record<string, any>>();
const poste = async (quoi: string, q: Record<string, string | string[]> = {}) => { const u = new URLSearchParams(); for (const [k, v] of Object.entries(q)) for (const x of [v].flat()) u.append(k, x); const r = await fetch(`/extensions/${quoi}?${u}`, { method: 'POST' }); if (!r.ok) { const t = await r.text(); message(t); throw new Error(t); } return r.json(); };
export async function charge() { try { L = await (await fetch('/extensions')).json(); } catch { return; } if (ouverte) page(); }
export const menuExtensions = (): Entree[] => [...L.filter(e => e.active).flatMap((e): Entree[] => [{ titre: e.nom }, ...e.commandes.map(c => ({ nom: c.titre + (Object.keys(c.parametres).length ? '...' : ''), icone: c.icone ?? 'shapes', touche: c.touche, faire: () => lance(c) }))]), ...(L.some(e => e.active) ? [null] : []), { nom: 'Gérer les extensions...', icone: 'sliders-horizontal', faire: gere }, { nom: 'Nouvelle extension...', icone: 'plus', faire: nouvelle }];
/** Une touche demandée par une extension. Celles de l'éditeur passent avant. */
export const toucheExt = (k: string) => { const c = L.filter(e => e.active).flatMap(e => e.commandes).find(c => c.touche === k); if (c) void lance(c); return !!c; };

// ---- lancer
const nombre = (t: string) => t.trim() === '' ? NaN : Number(t.trim().replace(',', '.')); const ecrit = (p: V3) => `${vf(p[0], 1)} ; ${vf(p[2], 1)}`;
async function lance(c: Cmd) {
  if (enCours) { message('Une extension travaille déjà. Attends la fin, ou arrête-la.'); return; } const noms = Object.entries(c.parametres); if (!noms.length) return execute(c, {});
  const v: Record<string, any> = { ...derniers.get(c.commande) }; for (const [k, p] of noms) { if (p.type === 'objets') v[k] = [...S.choisis]; else if (v[k] === undefined && p.type !== 'point') v[k] = p.defaut ?? (p.type === 'choix' ? Object.keys(p.choix!)[0] : p.type === 'texte' ? '' : false); } derniers.set(c.commande, v); formulaire(c, v);
}
/** Montre les endroits qui manquent, l'un après l'autre, puis revient au formulaire. */
async function montre(c: Cmd, v: Record<string, any>, k: string) { ferme(); for (let q: string | undefined = k; q;) { const p = await designe(`Clique l’endroit : ${c.parametres[q].titre.toLowerCase()}. Échap pour revenir.`); if (!p) break; v[q] = p; q = Object.keys(c.parametres).find(x => c.parametres[x].type === 'point' && !v[x]); } formulaire(c, v); }
function formulaire(c: Cmd, v: Record<string, any>) {
  const g = el('div', '', 'form'), ok = bouton('Lancer', () => { ferme(); void execute(c, Object.fromEntries(Object.keys(c.parametres).map(k => [k, v[k]]))); }, { classe: 'fort' }), faute = el('p', '', 'faute');
  const juge = () => { const F = Object.entries(c.parametres).map(([k, p]) => p.type === 'nombre' ? !Number.isFinite(v[k]) ? `« ${p.titre} » : donne un nombre.` : p.entier && !Number.isInteger(v[k]) ? `« ${p.titre} » : donne un nombre entier.` : p.min !== undefined && v[k] < p.min ? `« ${p.titre} » : au moins ${vf(p.min)}.` : p.max !== undefined && v[k] > p.max ? `« ${p.titre} » : au plus ${vf(p.max)}.` : '' : p.type === 'point' && !v[k] ? `« ${p.titre} » : montre l’endroit dans la vue.` : p.type === 'objets' && !v[k].length ? 'Choisis d’abord des objets dans la vue, puis relance.' : '').filter(Boolean); ok.disabled = !!F.length; faute.textContent = F[0] ?? ''; };
  for (const [k, p] of Object.entries(c.parametres)) {
    const l = el('label', p.titre) as HTMLLabelElement, z = el('div', '', 'case'), id = 'x-' + k; l.htmlFor = id; let i: HTMLInputElement | HTMLSelectElement | null = null;
    if (p.type === 'point') { const b = bouton(v[k] ? 'Changer' : 'Montrer dans la vue', () => montre(c, v, k), { icone: 'crosshair' }); b.id = id; z.append(b, el('span', v[k] ? ecrit(v[k]) : '')); }
    else if (p.type === 'objets') z.append(el('span', v[k].length ? pl(v[k].length, 'objet choisi') : 'Aucun objet choisi'));
    else if (p.type === 'choix') { i = document.createElement('select'); for (const [a, b] of Object.entries(p.choix!)) i.append(new Option(b, a)); i.value = v[k]; i.onchange = () => { v[k] = i!.value; juge(); }; }
    else { const e = i = document.createElement('input'); if (p.type === 'ouinon') { e.type = 'checkbox'; e.checked = v[k]; e.onchange = () => { v[k] = e.checked; }; } else { e.value = p.type === 'nombre' ? Number.isFinite(v[k]) ? String(v[k]).replace('.', ',') : '' : v[k]; if (p.type === 'nombre') { e.inputMode = 'decimal'; e.className = 'nb'; } else e.maxLength = 2000; e.oninput = () => { v[k] = p.type === 'nombre' ? nombre(e.value) : e.value; juge(); }; e.onkeydown = x => { if (x.key === 'Enter' && !ok.disabled) { x.preventDefault(); ok.click(); } }; } }
    if (i) { i.id = id; z.append(i); } if (p.unite) z.append(el('span', p.unite)); if (p.aide) z.append(el('small', p.aide)); g.append(l, z);
  }
  juge(); dialogue(c.titre, el('p', c.description), g, faute, pied(bouton('Annuler', ferme), ok));
}
async function execute(c: Cmd, a: object) {
  enCours = c.titre; travail(c.titre + '...'); try { const r = (await faire(c.commande, a)).resultat; finMessage(); if (r.poses?.length) await choisir(r.poses); const t = typeof r.valeur === 'string' ? r.valeur : r.valeur == null || typeof r.valeur !== 'object' ? r.modifications ? 'Fait.' : 'Terminé, rien à changer.' : JSON.stringify(r.valeur, null, 1); if (t.includes('\n')) { const p = el('pre', t, 'texte'); dialogue(c.titre, p, pied(bouton('Copier', () => navigator.clipboard.writeText(t)), bouton('Fermer', ferme, { classe: 'fort' }))); } else message(t); } catch { /* déjà dit */ } finally { enCours = ''; }
}
function travail(t: string, part?: number) { message(t, 1e9); const m = $('#message'), b = document.createElement('progress'); if (part !== undefined) { b.max = 1; b.value = part; } m.append(b, bouton('Arrêter', () => poste('arreter'), { classe: 'fin' })); }
export const avancement = (m: { texte: string; part?: number }) => { if (enCours) travail(`${enCours} : ${m.texte}`, m.part); };

// ---- la page des extensions
async function nouvelle() { ouverte = false; const n = await demanderTexte('Nouvelle extension', 'Un dossier est créé avec un exemple qui marche. Tu le modifies toi-même, ou tu le confies à ton IA.', tr('Mon extension'), 'Créer'); if (!n) return; const r = await poste('nouvelle', { nom: n }); await charge(); gere(); message(`Créée dans ${r.dossier}`, 12000); }
function gere() { ouverte = true; page(); const d = $<HTMLDialogElement>('#fenetre'); d.onclose = () => { d.onclose = null; ouverte = false; }; }
function page() {
  const haut = document.querySelector('.exts')?.scrollTop ?? 0, B = el('div', '', 'exts'); if (!L.length) B.append(el('p', 'Aucune extension. « Nouvelle » en crée une, ou dépose un dossier d’extension dans le dossier des extensions.', 'vide-p'));
  for (const e of L) {
    const c = el('section'), t = el('div', '', 'tete'), droite = el('div', '', 'actes'), change = async (f: () => Promise<unknown>) => { try { await f(); } catch { /* déjà dit */ } await charge(); };
    t.append(el('b', e.nom), el('small', [e.version, e.auteur].filter(Boolean).join(', '))); droite.append(bouton('', () => poste('montrer', { id: e.id }), { icone: 'folder-open', titre: 'Ouvrir le dossier' }));
    if (e.journal) droite.append(bouton('Journal', () => { ouverte = false; const p = el('pre', e.journal, 'texte'); dialogue('Journal de ' + e.nom, p, pied(bouton('Retour', gere, { classe: 'fort' }))); }));
    if (e.active) droite.append(bouton('Désactiver', () => change(() => poste('eteindre', { id: e.id })))); else if (e.commandes.length || e.description) droite.append(bouton('Activer', async () => { ouverte = false; const net = e.permissions.includes('internet'); if (await demander(`Activer « ${e.nom} »`, `Elle pourra modifier la carte ouverte, et tout s’annule avec Ctrl+Z. Elle ne lit pas les fichiers de ton PC.${net ? ' Elle demande l’accès à internet : elle pourra envoyer ce qu’elle lit dans la carte.' : ' Elle n’a pas accès à internet.'} Active seulement une extension dont tu connais la source.`, net ? 'Activer avec internet' : 'Activer')) await change(() => poste('activer', { id: e.id, permission: e.permissions })); gere(); }, { classe: 'fort' }));
    t.append(droite); c.append(t); if (e.description) c.append(el('p', e.description)); if (e.active) c.append(el('small', e.commandes.map(x => x.titre).join(', ') + (e.permissions.length ? ' (internet permis)' : ''))); if (e.erreur) { const f = el('p', '', 'faute'); f.append(icone('triangle-alert'), e.erreur); c.append(f); } B.append(c);
  }
  dialogue('Extensions', B, pied(bouton('Ouvrir le dossier', () => poste('montrer')), bouton('Relire', async () => { await poste('relire'); await charge(); }), bouton('Nouvelle...', nouvelle), bouton('Fermer', ferme, { classe: 'fort' }))); B.scrollTop = haut;
}
