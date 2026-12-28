// Un projet = une copie de la carte d'origine + le journal de chaque action. L'original n'est jamais rouvert en écriture.
// Le journal est écrit sur le disque après chaque action : une coupure ne perd rien, et l'historique d'annulation survit à la fermeture.
// Le nom du dossier porte l'empreinte de la carte : si la carte est refaite sous le même nom, l'ancien travail reste à part, et on le propose.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { crc32 } from 'node:zlib';
import type { Pas } from './commandes.ts'; import { Verrou } from './verrou.ts'; import { Souci } from './erreurs.ts';
export type Ligne = ({ t: 'pas' } & Pas) | { t: 'annuler' } | { t: 'retablir' } | { t: 'enregistre'; fichier: string };
/** Un travail gardé : la carte à une certaine version, et tout ce qui a été fait dessus. */
export interface Travail { travail: string; nom: string; source: string; actions: number; date: number }
/** Ce qui n'a pas pu être relu. « coupure » : seule la dernière action n'avait pas fini de s'écrire. */
export interface Abime { coupure: boolean; reprises: number; perdues: number; copie: string }
const empreinte = (b: Uint8Array) => createHash('sha256').update(b).digest('hex').slice(0, 10), lis = (f: string) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function remplace(f: string, d: Uint8Array | string) { try { fs.writeFileSync(f + '.partiel', d); fs.renameSync(f + '.partiel', f); } catch (e) { fs.rmSync(f + '.partiel', { force: true }); throw e; } }
/** Une ligne : l'action, une tabulation, puis une somme de contrôle (absente des anciens journaux). */
const ecrit = (l: Ligne) => { const j = JSON.stringify(l); return Buffer.from(`${j}\t${crc32(j).toString(36)}\n`); };
function ligne(t: string): Ligne | null { const [j, c] = t.split('\t'); if (c !== undefined && crc32(j).toString(36) !== c) return null; try { const l = JSON.parse(j); return l && typeof l.t === 'string' ? l : null; } catch { return null; } }
export class Projet {
  source: string; dossier: string; nom: string; original: string; private journal: string; lignes: Ligne[] = []; abime: Abime | null = null; private h: number; private verrou: Verrou; private racine: string;
  /** « travail » : rouvre un dossier de projet précis, même si sa carte n'existe plus ou a changé. */
  constructor(racine: string, source: string, nom = path.basename(source, '.map'), quandMeme = false, travail?: string) {
    this.racine = racine; const b = travail ? null : fs.readFileSync(source), dos = travail ?? Projet.dossierDe(source, nom, b!), info = path.join(racine, dos, 'projet.json'), I = lis(info), cle = dos.slice(-10); if (travail && (path.basename(travail) !== travail || !fs.existsSync(path.join(racine, travail, 'journal.jsonl')))) throw new Error('Ce travail n’existe plus.');
    this.source = travail ? I?.source ?? dos : source; this.nom = travail ? I?.nom ?? dos.slice(0, -11) : nom; this.dossier = path.join(racine, dos); this.original = path.join(this.dossier, 'original.map'); fs.mkdirSync(this.dossier, { recursive: true });
    this.verrou = new Verrou(path.join(this.dossier, 'ouvert'), quandMeme);
    try {
      if (!fs.existsSync(this.original) || empreinte(fs.readFileSync(this.original)) !== cle) { // copie absente ou abîmée : on la refait si la carte d'origine est toujours la même
        const d = b ?? (fs.existsSync(this.source) ? fs.readFileSync(this.source) : null); if (!d || empreinte(d) !== cle) throw new Souci('copie-abimee', 'La copie de la carte gardée par l’éditeur est abîmée, et la carte d’origine a changé depuis. Remets l’ancien fichier de carte à sa place, puis rouvre : ton travail est toujours là.'); remplace(this.original, d); }
      if (!I) remplace(info, JSON.stringify({ nom: this.nom, source: this.source, cree: new Date().toISOString() }, null, 1));
      const j = this.journal = path.join(this.dossier, 'journal.jsonl'); if (fs.existsSync(j)) this.relit(j); this.h = fs.openSync(j, 'a');
    } catch (e) { this.verrou.rend(); throw e; }
  }
  static dossierDe(source: string, nom = path.basename(source, '.map'), b: Uint8Array = fs.readFileSync(source)) { return `${nom.replace(/[^\w -]/g, '_')}-${empreinte(b)}`; }
  /** S'arrête à la première ligne illisible : la suite dépend d'elle. Le journal complet est gardé à côté. */
  private relit(j: string) {
    const b = fs.readFileSync(j); let bon = 0; while (bon < b.length) { const f = b.indexOf(10, bon), l = f < 0 ? null : ligne(b.toString('utf8', bon, f)); if (!l) break; this.lignes.push(l); bon = f + 1; } if (bon === b.length) return;
    const reste = b.toString('utf8', bon).split('\n').filter(x => x.trim()), copie = `${j}.abime-${Date.now()}`; fs.copyFileSync(j, copie); fs.truncateSync(j, bon);
    this.abime = { coupure: reste.length <= 1 && b.at(-1) !== 10, reprises: this.lignes.filter(l => l.t === 'pas').length, perdues: reste.filter((x, i) => !i || x.includes('"t":"pas"')).length, copie };
  }
  /** Écrit une ligne entière ou rien : si le disque refuse en route, le journal reprend sa longueur d'avant. */
  note(l: Ligne) {
    this.verrou.verifie();
    const b = ecrit(l), avant = fs.fstatSync(this.h).size;
    try { for (let o = 0; o < b.length;) { const n = fs.writeSync(this.h, b, o, b.length - o); if (!n) throw Object.assign(new Error('écriture impossible'), { code: 'ENOSPC' }); o += n; } fs.fsyncSync(this.h); } catch (e) { fs.truncateSync(this.journal, avant); throw e; }
    this.lignes.push(l);
  }
  ferme() { fs.closeSync(this.h); this.verrou.rend(); }
  // ---- les autres travaux
  get travail() { return path.basename(this.dossier); }
  /** La carte d'origine a-t-elle été refaite ou retirée depuis ce travail ? */
  get ancienne() { try { return empreinte(fs.readFileSync(this.source)) !== this.travail.slice(-10); } catch { return true; } }
  static liste(racine: string): Travail[] {
    const L: Travail[] = []; if (!fs.existsSync(racine)) return L;
    for (const d of fs.readdirSync(racine)) { const I = lis(path.join(racine, d, 'projet.json')), j = path.join(racine, d, 'journal.jsonl'); if (!I || !fs.existsSync(j)) continue; let n = 0; const b = fs.readFileSync(j); for (let a = 0; a < b.length;) { const f = b.indexOf(10, a), t = b.toString('latin1', a, a + 18); if (t.startsWith('{"t":"pas"') || t.startsWith('{"t":"retablir"')) n++; else if (t.startsWith('{"t":"annuler"')) n--; if (f < 0) break; a = f + 1; } if (n > 0) L.push({ travail: d, nom: I.nom, source: I.source, actions: n, date: fs.statSync(j).mtimeMs }); }
    return L.sort((a, b) => b.date - a.date);
  }
  /** Du travail sur une ancienne version de cette même carte, pas encore signalé. */
  ancien(): Travail | null { const vus: string[] = lis(path.join(this.dossier, 'projet.json'))?.vus ?? [], m = path.resolve(this.source).toLowerCase(); if (this.ancienne) return null; return Projet.liste(this.racine).find(t => t.travail !== this.travail && path.resolve(t.source).toLowerCase() === m && !vus.includes(t.travail)) ?? null; }
  /** « Continuer avec la nouvelle » : on n'en reparle plus, mais l'ancien travail reste dans la liste. */
  vu() { const f = path.join(this.dossier, 'projet.json'), I = lis(f) ?? { nom: this.nom, source: this.source }, m = path.resolve(this.source).toLowerCase(); I.vus = Projet.liste(this.racine).filter(t => t.travail !== this.travail && path.resolve(t.source).toLowerCase() === m).map(t => t.travail); remplace(f, JSON.stringify(I, null, 1)); }
}
