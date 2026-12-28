// Ce qu'une mise à jour de Rust a changé. À chaque version du jeu, on garde une photo légère de ses objets, puis on compare avec la précédente.
import fs from 'node:fs'; import path from 'node:path';
/** contenu : [morceaux visibles, lumières, effets, géré par le jeu] ; boites : coins des modèles déjà lus sur ce PC */
export interface Photo { version: string; date: string; objets: Record<string, string>; contenu: Record<string, number[]>; guids: Record<string, string>; boites: Record<string, number[]> }
export interface MiseAJour { avant: string; version: string; date: string; disparus: string[]; renommes: { avant: string; apres: string }[]; nouveaux: string[]; /** numéro de l'objet, et ce qui a changé, en clair */ changes: Map<number, string> }
const GARDE = 6, lis = (f: string): Photo | null => { try { const p = JSON.parse(fs.readFileSync(f, 'utf8')); return p?.objets && p.version ? p : null; } catch { return null; } };
const m = (v: number) => (Math.abs(v) < 10 ? v.toFixed(2) : v.toFixed(1)).replace('.', ',');
/** Toutes les photos lisibles, de la plus récente à la plus ancienne. Une photo abîmée est ignorée. */
export function photos(dossier: string): Photo[] { if (!fs.existsSync(dossier)) return []; return fs.readdirSync(dossier).filter(f => /^\d+\.json$/.test(f)).map(f => lis(path.join(dossier, f))).filter(p => !!p).sort((a, b) => Number(b.version) - Number(a.version)); }
export function compare(a: Photo, b: Photo): MiseAJour {
  const R: MiseAJour = { avant: a.version, version: b.version, date: b.date, disparus: [], renommes: [], nouveaux: [], changes: new Map() }, parGuid = new Map(Object.entries(b.guids).map(([n, g]) => [g, n])), arrives = new Set<string>();
  for (const [n, p] of Object.entries(a.objets)) {
    if (!b.objets[n]) { const k = a.guids[n] && parGuid.get(a.guids[n]); if (k && b.objets[k]) { R.renommes.push({ avant: p, apres: b.objets[k] }); arrives.add(k); } else R.disparus.push(p); continue; }
    const T: string[] = [], x = a.boites[n], y = b.boites[n], c = a.contenu[n], d = b.contenu[n];
    if (x && y) { const t = (q: number[]) => [q[3] - q[0], q[4] - q[1], q[5] - q[2]], u = t(x), v = t(y), seuil = Math.max(.05, Math.max(...u) * .01); if (u.some((w, i) => Math.abs(w - v[i]) > seuil)) T.push(`il mesurait ${u.map(m).join(' × ')} m, il mesure ${v.map(m).join(' × ')} m`); else if (x.some((w, i) => Math.abs(w - y[i]) > seuil)) T.push('son point d’accroche a bougé'); }
    if (c && d) { if (c[0] && !d[0]) T.push('il n’a plus rien de visible'); if (c[1] !== d[1]) T.push(d[1] ? `${d[1]} lumière${d[1] > 1 ? 's' : ''} au lieu de ${c[1]}` : 'il n’éclaire plus'); if (!!c[3] !== !!d[3]) T.push(d[3] ? 'le jeu le gère maintenant comme un objet vivant' : 'le jeu ne le gère plus comme un objet vivant'); }
    if (T.length) R.changes.set(Number(n), `Cet objet a changé (${T.join(', ')})`);
  }
  for (const [n, p] of Object.entries(b.objets)) if (!a.objets[n] && !arrives.has(n)) R.nouveaux.push(p); return R;
}
/** Met à jour la photo de la version installée, et rend ce qui a changé depuis la précédente. null : une seule version connue. Ne bloque jamais l'ouverture. */
export function suitVersions(cache: string): MiseAJour | null {
  try {
    const D = path.join(cache, 'versions'), k = JSON.parse(fs.readFileSync(path.join(cache, 'numeros.json'), 'utf8')), cat = JSON.parse(fs.readFileSync(path.join(cache, 'catalogue-complet.json'), 'utf8')); if (!/^\d+$/.test(k.version) || cat.version !== k.version) return null;
    const f = path.join(D, k.version + '.json'), deja = lis(f), n: Photo = { version: k.version, date: deja?.date ?? new Date().toISOString(), objets: k.jeu, guids: k.guids ?? {}, contenu: {}, boites: { ...deja?.boites } }; for (const x of cat.objets) n.contenu[x.id] = [x.f, x.l ?? 0, x.e ?? 0, x.v ?? 0];
    try { const p = JSON.parse(fs.readFileSync(path.join(cache, 'paquet', 'paquet.json'), 'utf8')); if (p.version === k.version) for (const x of p.modeles) n.boites[x.id] = [...x.min, ...x.max].map((v: number) => Math.round(v * 1000) / 1000); } catch { /* aucun modèle lu pour l'instant */ }
    const s = JSON.stringify(n); if (!deja || s !== JSON.stringify(deja)) { fs.mkdirSync(D, { recursive: true }); fs.writeFileSync(f + '.partiel', s); fs.renameSync(f + '.partiel', f); }
    const L = photos(D); for (const v of L.slice(GARDE)) fs.rmSync(path.join(D, v.version + '.json'), { force: true }); const av = L.find(p => Number(p.version) < Number(k.version)); return av ? compare(av, n) : null;
  } catch (e) { console.error('versions du jeu :', (e as Error).message); return null; }
}
