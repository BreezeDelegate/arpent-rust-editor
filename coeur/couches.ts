// Certaines couches (circuits, chemins ancrés, mot de passe) portent un nom chiffré avec le nombre d'objets de la carte.
// Fait de format, constaté sur nos cartes : clé = nombre d'objets en texte, PBKDF2-SHA1 mille tours, puis AES-256-CBC sur le nom en UTF-16.
// Conséquence : un objet de plus ou de moins, et le jeu ne retrouve plus la couche. Il faut alors refaire le nom.
import { createCipheriv, createDecipheriv, pbkdf2Sync } from 'node:crypto';
const SEL = Buffer.from([73, 118, 97, 110, 32, 77, 101, 100, 118, 101, 100, 101, 118]);
const cle = (n: number) => { const k = pbkdf2Sync(String(n), SEL, 1000, 48, 'sha1'); return [k.subarray(0, 32), k.subarray(32)] as const; };
export function nomChiffre(clair: string, nombre: number) { const [k, v] = cle(nombre), c = createCipheriv('aes-256-cbc', k, v); return Buffer.concat([c.update(clair, 'utf16le'), c.final()]).toString('base64'); }
/** undefined : nom ordinaire. null : nom chiffré, mais pas avec ce nombre. Sinon le nom en clair. */
export function nomLisible(nom: string, nombre: number): string | null | undefined {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(nom) || nom.length % 4 || nom.length < 24) return undefined; const b = Buffer.from(nom, 'base64'); if (b.length % 16) return undefined;
  try { const [k, v] = cle(nombre), d = createDecipheriv('aes-256-cbc', k, v), t = Buffer.concat([d.update(b), d.final()]).toString('utf16le'); return /^[\x20-\x7e]{2,80}$/.test(t) && nomChiffre(t, nombre) === nom ? t : null; } catch { return null; }
}
