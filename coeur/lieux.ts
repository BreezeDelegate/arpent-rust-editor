// Où sont les choses : le programme, les données de la personne, et le Rust installé (dans n'importe quelle bibliothèque Steam).
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
export const PROGRAMME = path.join(import.meta.dirname, '..');
/** Installé : un dossier à part, qu'une mise à jour du programme ne touche jamais. En développement ou en portable sans réglage : à côté du programme. */
export const DONNEES = process.env.ARPENT_DONNEES ? path.resolve(process.env.ARPENT_DONNEES) : PROGRAMME;
export const CACHE = process.env.EDITEUR_CACHE ? path.resolve(process.env.EDITEUR_CACHE) : path.join(DONNEES, 'cache');
export const CARTES = process.env.ARPENT_CARTES ? path.resolve(process.env.ARPENT_CARTES) : path.join(DONNEES, 'cartes');
const livre = path.join(PROGRAMME, 'python', 'python.exe'); export const PY = fs.existsSync(livre) ? livre : path.join(PROGRAMME, '.venv', 'Scripts', 'python.exe');
process.env.EDITEUR_CACHE = CACHE; // les outils Python lisent au même endroit
const CHOIX = path.join(DONNEES, 'rust.json'), propre = (d: string) => d.replaceAll('\\\\', '/').replaceAll('\\', '/').replace(/\/+$/, ''), estRust = (d: string) => fs.existsSync(path.join(d, 'RustClient.exe')) && fs.existsSync(path.join(d, 'Bundles'));
function steams() { if (process.env.ARPENT_STEAM !== undefined) return [process.env.ARPENT_STEAM]; /* pour les essais */ const L: string[] = []; for (const [k, v] of [['HKCU\\Software\\Valve\\Steam', 'SteamPath'], ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath']]) try { const m = /REG_SZ\s+(.+)/.exec(execFileSync('reg', ['query', k, '/v', v], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })); if (m) L.push(propre(m[1].trim())); } catch { /* pas de Steam ici */ } return [...L, 'C:/Program Files (x86)/Steam', 'C:/Program Files/Steam']; }
/** Le dossier de Rust dans une des bibliothèques de ces Steam, ou null. */
export function chercheRust(S = steams()) { for (const s of new Set(S)) { const L = [s]; try { for (const m of fs.readFileSync(path.join(s, 'steamapps', 'libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)) L.push(propre(m[1])); } catch { /* pas de Steam ici */ } for (const l of L) { const d = l + '/steamapps/common/Rust'; if (estRust(d)) return d; } } return null; }
let trouve: string | null | undefined;
/** Le dossier de Rust : celui que la personne a montré, sinon celui de Steam. */
export function rust(): string | null { if (trouve && estRust(trouve)) return trouve; const L = [process.env.RUST_DOSSIER]; try { L.push(JSON.parse(fs.readFileSync(CHOIX, 'utf8')).dossier); } catch { /* jamais montré */ } trouve = null; for (const d of L) if (typeof d === 'string' && estRust(d)) { trouve = propre(d); break; } trouve ??= chercheRust(); if (trouve) process.env.RUST_DOSSIER = trouve; return trouve; }
/** La personne montre où est Rust : le dossier du jeu, son programme, ou un dossier au-dessus. */
export function montreRust(d: string) { d = propre(d.trim().replace(/^"|"$/g, '')); for (const x of [d, path.dirname(d), d + '/Rust', d + '/common/Rust', d + '/steamapps/common/Rust']) if (d && estRust(x)) { trouve = propre(x); process.env.RUST_DOSSIER = trouve; fs.mkdirSync(DONNEES, { recursive: true }); fs.writeFileSync(CHOIX, JSON.stringify({ dossier: trouve })); return trouve; } return null; }
/** Le numéro de version que Steam donne au jeu installé. */
export function versionRust() { const d = rust(); if (!d) return undefined; try { return /"buildid"\s+"(\d+)"/.exec(fs.readFileSync(path.join(d, '..', '..', 'appmanifest_252490.acf'), 'utf8'))?.[1]; } catch { return undefined; } }
