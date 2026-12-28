// L'API des extensions d'Arpent Rust Editor, version 1. Des types seulement : à importer avec « import type ».
import type { Lectures, Modifications } from './commandes.ts';
/** x, y (hauteur), z, en mètres. */
export type V3 = [number, number, number];

/** Ce que l'utilisateur règle avant de lancer. L'éditeur en fait un formulaire, et des arguments pour l'IA. */
export type Parametre = { titre: string; aide?: string } & (
  | { type: 'nombre'; defaut: number; min?: number; max?: number; entier?: boolean; unite?: string }
  | { type: 'texte'; defaut?: string }
  | { type: 'ouinon'; defaut?: boolean }
  /** choix : { valeur: 'texte montré' } */
  | { type: 'choix'; choix: Record<string, string>; defaut?: string }
  /** un endroit de la carte, montré d'un clic dans la vue */
  | { type: 'point' }
  /** les objets choisis dans la vue */
  | { type: 'objets' });

export interface Sol { point: [number, number]; hauteur: number; /** degrés */ pente: number; perce: boolean; matieres: Record<string, number>; climat: Record<string, number>; regles: string[] }
export interface Objet { no: number; nom: string; francais?: string; chemin?: string; position: V3; rotation: V3; echelle: V3; boite?: { min: V3; max: V3 }; invisible: boolean }
/** Les réponses les plus utiles. Les autres commandes rendent « any » : regarde avec console.log. */
export interface Reponses {
  'sol.lire': Sol; 'objet.decrire': Objet[]; 'mesure.vide': { libre: number | null };
  'zone.decrire': { total: number; objets: any[] }; 'rayon.lancer': { distance: number; point: V3; normale: V3; objet: number | null } | null;
  'catalogue.chercher': { total: number; objets: { chemin: string; nom: string; rubrique: string; taille?: V3; paye?: [string, string] }[] };
  'carte.objets': { total: number; objets: { no: number; nom: string; modele: string; rubrique: string; position: V3 }[] };
  'carte.resume': { taille: number; objets: number; sortes: number; frequents: { nom: string; nombre: number }[] };
}
export interface Api {
  version: 1;
  /** la carte ouverte, au moment du lancement */
  infos: { nom: string; /** côté de la carte, en mètres */ taille: number; objets: number; /** numéros des objets choisis */ choisis: number[] };
  /** le seul dossier où l'extension peut écrire */
  dossier: string;
  /** Pose une question à l'éditeur. La carte ne bouge pas. */
  lire<C extends keyof Lectures>(commande: C, args?: Lectures[C]): Promise<C extends keyof Reponses ? Reponses[C] : any>;
  /** Prévoit une modification. Tout part ensemble à la fin de « faire » : tout ou rien, une seule annulation. */
  modifier<C extends keyof Modifications>(commande: C, args: Modifications[C]): void;
  /** Dit où en est un long calcul. part va de 0 à 1. */
  avance(texte: string, part?: number): void;
}
export interface Commande {
  /** lettres minuscules, chiffres et tirets */
  nom: string; /** dans le menu */ titre: string; /** une ou deux phrases, pour l'utilisateur et pour l'IA */ description: string;
  /** nom d'une icône Lucide connue de l'éditeur */ icone?: string; /** de F2 à F12, avec Ctrl ou Maj devant */ touche?: string;
  /** true : ne change jamais la carte */ lecture?: boolean;
  parametres?: Record<string, Parametre>;
  /** Le texte rendu est montré à l'utilisateur. Une erreur lancée ici est montrée aussi, et rien ne change. */
  faire(api: Api, reglages: any): unknown;
}
export interface Extension { commandes: Commande[] }
