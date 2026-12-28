// Tourne dans un processus à part, enfermé par Node : charge une extension, lui prête l'API, puis s'arrête. Rien d'autre de l'éditeur n'est ici.
import { pathToFileURL } from 'node:url';
type Msg = { t: string; [k: string]: any };
const envoie = (m: Msg) => new Promise<void>(ok => process.send!(m, () => ok())), attente = new Map<number, { ok: (v: unknown) => void; non: (e: Error) => void }>(); let num = 0;
/** L'erreur telle que l'auteur de l'extension peut la corriger : message, puis l'endroit dans son fichier. */
const erreur = (e: unknown, url: string) => { const x = e instanceof Error ? e : new Error(String(e)), ligne = String(x.stack ?? '').split('\n').find(l => l.includes(url)), ou = ligne ? /:(\d+):\d+\)?$/.exec(ligne)?.[1] : /index\.ts:(\d+)\r?\n/.exec(String(x.stack ?? ''))?.[1] /* faute de syntaxe */, refus = (x as { code?: string }).code === 'ERR_ACCESS_DENIED' ? 'Une extension n’a pas accès à ce fichier ou à ce programme' : x.message; return { texte: refus.slice(0, 600), ligne: ou ? +ou : undefined }; };
process.on('message', async (m: Msg) => {
  if (m.t === 'rep') { const a = attente.get(m.n); attente.delete(m.n); if (m.erreur !== undefined) a?.non(new Error(m.erreur)); else a?.ok(m.valeur); return; }
  if (m.t !== 'charge') return; const url = pathToFileURL(m.fichier).href;
  try {
    const x = (await import(url)).default; if (!x || !Array.isArray(x.commandes)) throw new Error('Le fichier index.ts doit finir par : export default { commandes: [...] } satisfies Extension;');
    if (!m.commande) { await envoie({ t: 'definition', commandes: x.commandes.map((c: any) => ({ ...c, faire: typeof c?.faire === 'function' })) }); process.exit(0); }
    const c = x.commandes.find((c: any) => c.nom === m.commande), etapes: { commande: string; arguments: object }[] = [];
    const api = {
      version: 1, infos: m.infos, dossier: m.dossier,
      lire: (commande: string, args: object = {}) => new Promise((ok, non) => { const n = ++num; attente.set(n, { ok, non }); void envoie({ t: 'lire', n, commande, args }); }),
      modifier: (commande: string, args: object) => { etapes.push({ commande, arguments: args }); if (etapes.length > 20000) throw new Error('Trop de modifications d’un coup : 20 000 au plus.'); },
      avance: (texte: string, part?: number) => { void envoie({ t: 'avance', texte: String(texte).slice(0, 120), part }); },
    };
    const valeur = await c.faire(api, m.args); await envoie({ t: 'fini', valeur: valeur === undefined ? null : JSON.parse(JSON.stringify(valeur)), etapes: JSON.parse(JSON.stringify(etapes)) });
  } catch (e) { await envoie({ t: 'rate', ...erreur(e, url) }); }
  process.exit(0);
});
process.send!({ t: 'pret' });
