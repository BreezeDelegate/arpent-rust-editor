// La langue choisie, partagée par la fenêtre et le connecteur IA. Gardée avec les projets ; au premier lancement, celle de Windows.
import fs from 'node:fs'; import path from 'node:path'; import { traducteur, type Dico } from '../vue/traduit.ts';
export const LANGUES = ['fr', 'en'] as const; export type Langue = typeof LANGUES[number]; const D = path.join(import.meta.dirname, '..', 'langues');
let fichier = '', langue: Langue = 'fr', noms: Dico = {}, textes: Dico | undefined, tr = (t: string) => t;
const valable = (l: unknown): l is Langue => LANGUES.includes(l as Langue);
function installe(l: Langue) { langue = l; textes = l === 'fr' ? undefined : JSON.parse(fs.readFileSync(path.join(D, l + '.json'), 'utf8')); tr = textes ? traducteur(textes, noms) : t => t; }
/** Lit le choix gardé dans ce dossier. */
export function demarreLangue(dossier: string) { fichier = path.join(dossier, 'langue.json'); let l: unknown = process.env.EDITEUR_LANGUE; if (!valable(l)) try { l = JSON.parse(fs.readFileSync(fichier, 'utf8')).langue; } catch { /* pas encore choisie */ } installe(valable(l) ? l : /^fr/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'fr' : 'en'); }
export function choisitLangue(l: string) { if (!valable(l)) return false; installe(l); if (fichier) fs.writeFileSync(fichier, JSON.stringify({ langue: l })); return true; }
/** Les noms d'objets, connus une fois le catalogue lu. */
export function nomsAnglais(n: Dico) { noms = n; installe(langue); }
export const T = (t: string) => tr(t), langueActuelle = () => langue, pourFenetreLangue = () => ({ langue, textes, noms: textes && noms });
/** La page de départ, traduite avant même que la fenêtre ne démarre. */
export const pageTraduite = (h: string) => textes ? h.replace('<html lang="fr">', `<html lang="${langue}">`).replace(/>([^<>]*\p{L}[^<>]*)</gu, (_, t) => `>${T(t)}<`).replace(/(aria-label|placeholder|title|alt)="([^"]+)"/g, (_, a, t) => `${a}="${T(t)}"`) : h;
// ce que l'utilisateur a nommé, les chemins et le contenu de ses écrans ne se traduisent pas
const TELS = new Set(['chemin', 'commande', 'fichier', 'travail', 'dossier', 'guide', 'png', 'url', 'adresse', 'groupe', 'groupes', 'prefab', 'prefabs', 'copies', 'ecran', 'ecrans', 'elements', 'pieces', 'journal', 'version', 'carte', 'cartes', 'corrige']);
/** Un résultat de commande, avec ses phrases et ses noms d'objets dans la langue choisie. */
export function resultatTraduit(v: unknown, clef = ''): unknown {
  if (!textes) return v; if (typeof v === 'string') return TELS.has(clef) || !/[\sÀ-ÿœ’]|^[A-Z]/.test(v) ? v : T(v); if (Array.isArray(v)) return TELS.has(clef) ? v : v.map(x => resultatTraduit(x, clef));
  if (v && typeof v === 'object') return TELS.has(clef) ? v : Object.fromEntries(Object.entries(v).map(([k, x]) => [/^rubriques$/.test(clef) ? T(k) : k, resultatTraduit(x, k)])); return v;
}
/** « Furniture » redevient « Meubles » : le programme ne connaît que les rubriques françaises. */
export function argumentsFrancais(a: Record<string, unknown> | undefined, rubriques: Iterable<string>) { if (!textes || typeof a?.rubrique !== 'string') return a; const r = a.rubrique.toLowerCase(), f = [...rubriques].find(x => T(x).toLowerCase() === r); return f ? { ...a, rubrique: f } : a; }
