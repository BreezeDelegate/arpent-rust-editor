// Ce qu'il faut pour comprendre une panne, et rien de personnel : ni nom, ni dossier, ni nom de carte. Montré à la personne, jamais envoyé.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { format } from 'node:util'; import { PROGRAMME } from './lieux.ts';
const notes: string[] = []; const garde = (a: unknown[]) => { if (/ExperimentalWarning/.test(String(a[0]))) return; notes.push(`${new Date().toISOString().slice(11, 19)} ${format(...a)}`.slice(0, 1500)); if (notes.length > 30) notes.shift(); };
const vrai = console.error; console.error = (...a: unknown[]) => { garde(a); vrai(...a); };
export const VERSION: string = (() => { try { return JSON.parse(fs.readFileSync(path.join(PROGRAMME, 'package.json'), 'utf8')).version; } catch { return '?'; } })();
/** Enlève dossiers, noms de cartes et adresses. Un chemin du jeu (assets/...) reste : il aide et ne dit rien de la personne. */
export function propre(t: string) {
  const moi = os.userInfo().username, pc = os.hostname(); t = t.replace(/(?:file:\/\/\/)?[A-Za-z]:[\\/][^\n"'<>|*?]*?([^\\/\n"'<>|*?:]+\.(?:ts|js|mjs|py|dll|exe))\b/g, '…/$1').replace(/(?:file:\/\/\/)?[A-Za-z]:[\\/][^\n"'<>|*?]*/g, '(dossier)').replace(/\\\\[^\s"']+/g, '(dossier)').replace(/[^\s"'«»\\/]+(?: [^\s"'«»\\/]+)*\.map\b/gi, '(carte).map').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '(adresse)');
  for (const m of [moi, pc]) if (m.length > 2) t = t.replace(new RegExp(m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '(nom)'); return t;
}
export function rapport(carte: { taille: number; objets: number; actions: number; rust?: string } | null) {
  const go = (n: number) => (n / 2 ** 30).toFixed(1), c = os.cpus();
  return [`Arpent Rust Editor ${VERSION}`, `Windows ${os.release()}, ${c[0]?.model.trim() ?? '?'} (${c.length}), ${go(os.freemem())} / ${go(os.totalmem())} GB`, `Editor memory: ${go(process.memoryUsage().rss)} GB, up ${Math.round(process.uptime() / 60)} min`, carte ? `Map: ${carte.taille} m, ${carte.objets} objects, ${carte.actions} actions, Rust ${carte.rust ?? '?'}` : 'Map: none', '', notes.length ? 'Last errors:' : 'No error noted.', ...notes.map(propre)].join('\n');
}
