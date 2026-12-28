// Voir la carte dans le vrai Rust : un serveur officiel sur ce PC seulement, une copie de la carte, puis le jeu qui s'y connecte à l'endroit regardé.
import { spawn, execFile, type ChildProcess } from 'node:child_process'; import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import { createHash, randomBytes } from 'node:crypto'; import { z } from 'zod';
import { CACHE, chercheRust, rust } from './lieux.ts'; import { Carte, type V3 } from './carte.ts'; import { COUCHE, ecritFils } from './fils.ts'; import type { Commande, Editeur } from './commandes.ts';

const RACINE = process.env.ARPENT_SERVEUR ?? path.join(CACHE, 'serveur-rust', 'server'), EXE = path.join(RACINE, 'RustDedicated.exe'), DOSSIER = path.join(CACHE, 'visite'), JOURNAL = path.join(DOSSIER, 'serveur.log'), IDENTITE = 'arpent-visite', ARRIVEE = 'assets/bundled/prefabs/modding/volumes_and_triggers/spawn_point.prefab', GO = 2 ** 30;
export type EtatVisite = { etat: 'aucune' | 'prepare' | 'demarre' | 'prete' | 'joueur' | 'fermee' | 'echec'; texte: string; adresse?: string; depuis?: number; joueurs?: number; absents?: number };
type Ecoute = (m: EtatVisite) => void;
let p: ChildProcess | null = null, etat: EtatVisite = { etat: 'aucune', texte: 'Aucune visite en cours.' }, carte = '', rcon: WebSocket | null = null, veille: NodeJS.Timeout | undefined, dit: Ecoute = () => {}, num = 0; const attente = new Map<number, (t: string) => void>();
const change = (e: EtatVisite) => { etat = e; dit(e); };
export const fichierVisite = (nom: string) => carte && path.basename(carte) === nom ? carte : null;

/** Un port libre en TCP et en UDP est rarement pris ailleurs : on demande au système. */
const libre = () => new Promise<number>((ok, non) => { const s = net.createServer(); s.on('error', non); s.listen(0, '127.0.0.1', () => { const n = (s.address() as net.AddressInfo).port; s.close(() => ok(n)); }); });
const enMarche = (nom: string) => new Promise<boolean>(ok => execFile('tasklist', ['/FI', `IMAGENAME eq ${nom}`, '/NH'], { windowsHide: true }, (_, t) => ok(String(t).toLowerCase().includes(nom.toLowerCase()))));
/** Le programme de Rust, dans n'importe quelle bibliothèque Steam. */
export function dossierRust(steam?: string[]) { const d = steam ? chercheRust(steam) : rust(); return d && d + '/RustClient.exe'; }

/** Où poser les pieds : ce qu'il y a sous l'œil, sinon sous le point regardé. Jamais dans l'eau ni en l'air. */
export function arrivee(e: Editeur, oeil?: V3, cible?: V3): V3 | null {
  for (const q of [oeil, cible]) { if (!q) continue; const s = e.monde.hauteurSol(q[0], q[2], true) ?? -1, i = e.monde.rayon([q[0], q[1] + .5, q[2]], [0, -1, 0], 2000), y = Math.max(s, i ? i.point[1] : -1); if (y > .3 && Math.abs(q[0]) < e.carte.taille / 2 && Math.abs(q[2]) < e.carte.taille / 2) return [q[0], y + .15, q[2]]; } return null;
}
/** Une copie de la carte telle qu'elle est à l'écran, avec un point d'arrivée. La carte ouverte n'est pas touchée. */
export function copie(e: Editeur, dossier: string, ou: V3 | null) {
  fs.mkdirSync(dossier, { recursive: true }); for (const n of fs.readdirSync(dossier)) if (/^arpent-visite.*\.map/.test(n)) fs.rmSync(path.join(dossier, n), { force: true });
  e.carte.ajouts.set(COUCHE, ecritFils(e)); const a = path.join(dossier, 'arpent-visite-base.map'); e.carte.enregistre(a); let f = a;
  const no = e.catalogue?.fiche(ARRIVEE)?.id; if (ou && no) try { const c = Carte.ouvre(a); for (const o of [...c.objets.values()]) if (o.prefab === no) c.objets.delete(o.no); c.objets.set(c.suivant, { no: c.suivant, categorie: 'Decor', prefab: no, position: ou, rotation: [0, 0, 0], echelle: [1, 1, 1] }); c.suivant++; const b = path.join(dossier, 'arpent-visite-lieu.map'); c.enregistre(b); f = b; } catch { ou = null; /* carte dont le nombre d'objets est verrouillé : on arrivera ailleurs */ }
  const h = createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 10), fin = path.join(dossier, `arpent-visite-${h}.map`); fs.renameSync(f, fin); if (f !== a) fs.rmSync(a, { force: true }); return { fichier: fin, arrivee: ou };
}
/** Ordre envoyé au serveur de la visite, avec sa réponse. */
export const ordre = (t: string) => new Promise<string>((ok, non) => { if (rcon?.readyState !== 1) return non(new Error('Le serveur de la visite ne répond pas.')); const id = ++num, m = setTimeout(() => { attente.delete(id); non(new Error('Le serveur de la visite ne répond pas.')); }, 8000); attente.set(id, r => { clearTimeout(m); ok(r); }); rcon.send(JSON.stringify({ Identifier: id, Message: t, Name: 'Arpent' })); });
function raison() { let t = ''; try { t = fs.readFileSync(JOURNAL, 'utf8').slice(-60000); } catch { /* rien d'écrit */ } return /out of memory|could not allocate/i.test(t) ? 'Le PC n’a plus assez de mémoire libre. Ferme des logiciels et réessaie.' : /couldn't (load|download)|failed to (load|download).*map|world file.*(invalid|fail)/i.test(t) ? 'Rust n’a pas réussi à charger cette carte.' : 'Le serveur de Rust s’est arrêté tout seul.'; }

export async function visite(e: Editeur, a: { oeil?: V3; cible?: V3; heure: number; ouvrirRust: boolean }, ecoute: Ecoute) {
  if (p) throw new Error('Une visite est déjà en cours. Termine-la avant d’en lancer une autre.');
  if (!fs.existsSync(EXE)) throw new Error('Il manque le serveur officiel de Rust (gratuit, environ 6 Go, fourni par Steam). Il faut l’installer une fois avant la première visite.');
  const jeu = dossierRust(); if (a.ouvrirRust && !jeu) throw new Error('Je ne trouve pas Rust sur ce PC. Il faut l’avoir installé avec Steam.'); if (a.ouvrirRust && await enMarche('RustClient.exe')) throw new Error('Rust est déjà ouvert. Ferme-le, puis relance la visite.');
  const reste = os.freemem() / GO; if (reste < 7) throw new Error(`Il faut environ 7 Go de mémoire libre pour le serveur, et autant pour le jeu. Il en reste ${reste.toFixed(1).replace('.', ',')} : ferme des logiciels et réessaie.`);
  dit = ecoute; change({ etat: 'prepare', texte: 'Je prépare une copie de la carte.' }); let c: ReturnType<typeof copie>; try { c = copie(e, DOSSIER, arrivee(e, a.oeil, a.cible)); } catch (x) { change({ etat: 'echec', texte: (x as Error).message }); throw x; } carte = c.fichier;
  const [port, question, pr] = await Promise.all([libre(), libre(), libre()]), mdp = randomBytes(18).toString('hex'), t0 = Date.now(); fs.rmSync(path.join(RACINE, 'server', IDENTITE), { recursive: true, force: true }); fs.rmSync(JOURNAL, { force: true });
  const q = p = spawn(EXE, ['-batchmode', '-nographics', '-logfile', JOURNAL, '+server.ip', '127.0.0.1', '+server.port', `${port}`, '+server.queryport', `${question}`, '+rcon.ip', '127.0.0.1', '+rcon.port', `${pr}`, '+rcon.web', '1', '+rcon.password', mdp, '+server.levelurl', `${process.env.EDITEUR_ADRESSE ?? 'http://127.0.0.1:28140/'}visite/${path.basename(carte)}`, '+server.hostname', 'Visite Arpent', '+server.identity', IDENTITE, '+server.maxplayers', '4', '+server.saveinterval', '36000', '+app.port', '-1', '+server.autoUploadMapImages', 'false', '+server.secure', '0', '+server.encryption', '0'], { cwd: RACINE, stdio: 'ignore', windowsHide: true });
  change({ etat: 'demarre', texte: 'Le serveur de Rust démarre, en général en moins d’une minute.', depuis: t0 }); q.on('error', x => { p = null; change({ etat: 'echec', texte: 'Le serveur de Rust n’a pas démarré : ' + x.message }); }); q.on('exit', () => { if (p === q) { p = null; ferme(); change({ etat: 'echec', texte: raison() }); } });
  void suit(q, pr, mdp, port, a.heure, a.ouvrirRust ? jeu : null, t0); return { etat: etat.etat, texte: etat.texte, arrivee: c.arrivee, adresse: `127.0.0.1:${port}` };
}
async function suit(q: ChildProcess, pr: number, mdp: string, port: number, heure: number, jeu: string | null, t0: number) {
  while (p === q && rcon?.readyState !== 1) { if (Date.now() - t0 > 12 * 60000) { fin('echec', 'Le serveur de Rust met trop longtemps à démarrer. Je l’ai arrêté.'); return; } await new Promise(r => setTimeout(r, 2000)); await new Promise<void>(ok => { const s = new WebSocket(`ws://127.0.0.1:${pr}/${mdp}`); s.onopen = () => { rcon = s; ok(); }; s.onerror = () => ok(); s.onmessage = m => { try { const r = JSON.parse(String(m.data)); attente.get(r.Identifier)?.(String(r.Message)); attente.delete(r.Identifier); } catch { /* ligne de journal */ } }; }); }
  // la console répond avant que la carte soit prête : on attend que le serveur accepte les joueurs
  const pret = async () => { try { return /"?Restarting"?/.test(await ordre('serverinfo')) && /Server startup complete/i.test(fs.readFileSync(JOURNAL, 'utf8')); } catch { return false; } }; while (p === q && !await pret()) { if (Date.now() - t0 > 12 * 60000) { fin('echec', 'Le serveur de Rust met trop longtemps à démarrer. Je l’ai arrêté.'); return; } await new Promise(r => setTimeout(r, 1500)); } if (p !== q) return;
  for (const o of [`env.time ${heure}`, 'env.progresstime false', 'weather.load Clear', 'server.radiation false']) await ordre(o).catch(() => ''); const adresse = `127.0.0.1:${port}`;
  change({ etat: 'prete', texte: jeu ? 'Le serveur est prêt, j’ouvre Rust.' : `Le serveur est prêt : ${adresse}.`, adresse, depuis: t0 }); if (jeu) spawn(jeu, ['+connect', adresse], { cwd: path.dirname(jeu), detached: true, stdio: 'ignore' }).on('error', x => change({ ...etat, texte: 'Rust ne s’est pas ouvert : ' + x.message })).unref();
  let vu = 0, seul = Date.now(); const connus = new Set<string>(); veille = setInterval(async () => { let L: { SteamID: string }[]; try { L = JSON.parse(await ordre('playerlist')); } catch { return; } if (p !== q) return;
    for (const j of L) if (!connus.has(j.SteamID)) { connus.add(j.SteamID); await ordre(`ownerid ${j.SteamID} visiteur`).catch(() => ''); } if (L.length) seul = Date.now(); if (L.length !== vu) { vu = L.length; change(vu ? { etat: 'joueur', texte: 'Tu es dans ta carte. Pour voler dans le jeu : F1, puis « noclip ».', adresse, joueurs: vu, depuis: t0 } : { etat: 'prete', texte: 'Plus personne dans la carte. Le serveur s’arrêtera tout seul.', adresse, joueurs: 0, depuis: t0 }); }
    if (Date.now() - seul > (connus.size ? 2 : 15) * 60000) fin('fermee', 'Visite terminée : plus personne dans la carte, j’ai arrêté le serveur.'); }, 4000);
}
function ferme() { clearInterval(veille); try { rcon?.close(); } catch { /* déjà fermé */ } rcon = null; for (const f of attente.values()) f(''); attente.clear(); }
function fin(e: 'fermee' | 'echec', texte: string) { const q = p; p = null; ferme(); q?.kill(); change({ etat: e, texte }); }
export const arrete = () => { if (!p) return { arretee: false }; fin('fermee', 'Visite terminée, le serveur est arrêté.'); return { arretee: true }; };
process.on('exit', () => p?.kill());

const v3 = z.tuple([z.number(), z.number(), z.number()]);
export function commandesVisite(commande: <S extends z.ZodObject>(c: Commande<S>) => void) {
  commande({ nom: 'jeu.visiter', titre: 'Voir dans Rust', lecture: true, description: 'Ouvre une copie de la carte dans le vrai jeu, sur ce PC seulement : démarre le serveur officiel de Rust puis Rust lui-même, à l’endroit donné. Prend une à trois minutes et beaucoup de mémoire ; demande d’abord à l’utilisateur. Suis l’avancement avec jeu.visite.', schema: z.object({ oeil: v3.optional().describe('où arriver ; d’habitude la position de la caméra'), cible: v3.optional().describe('point regardé, pris si rien n’est sous l’œil'), heure: z.number().min(0).max(24).default(11), ouvrirRust: z.boolean().default(true).describe('false : seulement le serveur, sans ouvrir le jeu') }), faire: (e, a) => visite(e, a, m => e.dire({ type: 'visite', ...m })) });
  commande({ nom: 'jeu.visite', titre: 'Où en est la visite', lecture: true, description: 'Dit si la visite dans Rust se prépare, est prête ou est finie.', schema: z.object({}), faire: () => ({ ...etat, ...(etat.depuis ? { secondes: Math.round((Date.now() - etat.depuis) / 1000) } : {}), installe: fs.existsSync(EXE) }) });
  commande({ nom: 'jeu.quitter', titre: 'Terminer la visite', lecture: true, description: 'Arrête le serveur de la visite. Rust reste ouvert, c’est à l’utilisateur de le fermer.', schema: z.object({}), faire: () => arrete() });
}
