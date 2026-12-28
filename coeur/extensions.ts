// Les extensions : du code écrit par quelqu'un d'autre, qui ajoute des commandes. Chaque appel tourne dans un processus enfermé, puis ses modifications passent par la même porte que la souris.
import fs from 'node:fs'; import path from 'node:path'; import { fork, spawn, type ChildProcess, type ForkOptions } from 'node:child_process'; import { z } from 'zod';
import type { Commande, Editeur, Pas } from './commandes.ts';
export const API = 1, MO = 512; const SDK = path.join(import.meta.dirname, '..', 'sdk');
/** Ce qu'une extension peut demander. Rien ici n'ouvre un fichier, ne change l'historique ou ne bouge la fenêtre. */
export const LISIBLES = new Set(['carte.resume', 'carte.objets', 'carte.controler', 'jeu.changements', 'objet.decrire', 'zone.decrire', 'rayon.lancer', 'mesure.distance', 'mesure.vide', 'catalogue.chercher', 'sol.lire', 'prefab.lister', 'prefab.decrire', 'trace.lister', 'trace.essayer', 'interface.lire', 'interface.controler', 'vie.lister', 'fil.prises', 'fil.controler']);
export const MODIFIABLES = new Set(['objet.deplacer', 'objet.tourner', 'objet.redimensionner', 'objet.dupliquer', 'objet.supprimer', 'objet.ajouter', 'objet.poser', 'objet.masquer', 'objet.aligner', 'objet.repartir', 'objet.remplacer', 'groupe.creer', 'groupe.defaire', 'groupe.renommer', 'prefab.creer', 'prefab.poser', 'prefab.appliquer', 'prefab.remettre', 'prefab.detacher', 'prefab.renommer', 'prefab.actualiser', 'interface.creer', 'interface.ajouter', 'interface.placer', 'interface.regler', 'interface.ordonner', 'interface.dupliquer', 'interface.supprimer', 'interface.modifier', 'interface.retirer', 'sol.sculpter', 'sol.eroder', 'sol.peindre', 'sol.percer', 'sol.climat', 'sol.regler', 'sol.accorder', 'trace.tracer', 'trace.modifier', 'trace.retirer', 'vie.regler', 'vie.renaitre', 'fil.relier', 'fil.regler', 'fil.couper', 'compat.corriger']);

// ---- ce que l'auteur écrit, vérifié ici
const ID = /^[a-z][a-z0-9-]{1,30}$/, texte = (n: number) => z.string().trim().min(1).max(n), nb = z.number().finite();
const base = { titre: texte(40), aide: z.string().max(200).optional() };
const Param = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('nombre'), ...base, defaut: nb, min: nb.optional(), max: nb.optional(), entier: z.boolean().optional(), unite: z.string().max(8).optional() }),
  z.strictObject({ type: z.literal('texte'), ...base, defaut: z.string().max(2000).default('') }), z.strictObject({ type: z.literal('ouinon'), ...base, defaut: z.boolean().default(false) }),
  z.strictObject({ type: z.literal('choix'), ...base, choix: z.record(z.string(), texte(60)).refine(c => Object.keys(c).length > 0, 'donne au moins un choix'), defaut: z.string().optional() }),
  z.strictObject({ type: z.literal('point'), ...base }), z.strictObject({ type: z.literal('objets'), ...base }),
]).superRefine((p, c) => { if (p.type === 'nombre' && !(p.defaut >= (p.min ?? -Infinity) && p.defaut <= (p.max ?? Infinity))) c.addIssue({ code: 'custom', message: 'defaut doit être entre min et max' }); if (p.type === 'choix' && p.defaut !== undefined && !Object.hasOwn(p.choix, p.defaut)) c.addIssue({ code: 'custom', message: 'defaut doit être un des choix' }); });
export type Parametre = z.infer<typeof Param>;
const Def = z.array(z.strictObject({ nom: z.string().regex(ID, 'lettres minuscules, chiffres et tirets'), titre: texte(60), description: texte(600), icone: z.string().max(40).optional(), touche: z.string().regex(/^(Ctrl\+)?(Maj\+)?F([2-9]|1[0-2])$/, 'de F2 à F12, avec Ctrl ou Maj devant').optional(), lecture: z.boolean().default(false), parametres: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,30}$/), Param).default({}), faire: z.literal(true, 'il manque la fonction faire') })).min(1).max(50);
const Fiche = z.object({ nom: texte(60), version: z.string().max(20).default('1.0.0'), auteur: z.string().max(60).default(''), description: texte(300), api: z.number().int(), permissions: z.array(z.enum(['internet'])).default([]) });
type Fiche = z.infer<typeof Fiche>; type Def = z.infer<typeof Def>;
const lit = <T>(s: z.ZodType<T>, v: unknown, ou: string): T => { const r = s.safeParse(v); if (r.success) return r.data; throw new Error(`${ou} : ` + r.error.issues.slice(0, 4).map(i => (i.path.length ? `« ${i.path.join('.')} » ` : '') + i.message).join(' ; ')); };
/** Les réglages d'une commande d'extension, vérifiés comme ceux des autres. */
export function schema(P: Record<string, Parametre>) {
  const un = (p: Parametre): z.ZodType => { switch (p.type) { case 'nombre': { let n = p.entier ? z.number().int() : z.number().finite(); if (p.min !== undefined) n = n.min(p.min); if (p.max !== undefined) n = n.max(p.max); return n.default(p.defaut); } case 'texte': return z.string().max(2000).default(p.defaut); case 'ouinon': return z.boolean().default(p.defaut); case 'choix': { const k = Object.keys(p.choix) as [string, ...string[]]; return z.enum(k).default(p.defaut ?? k[0]); } case 'point': return z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]); case 'objets': return z.array(z.number().int().nonnegative()).min(1).max(20000); } };
  return z.object(Object.fromEntries(Object.entries(P).map(([k, p]) => [k, un(p).describe([p.titre, p.aide, p.type === 'choix' ? Object.entries(p.choix).map(([a, b]) => `${a} = ${b}`).join(', ') : p.type === 'objets' ? 'numéros des objets' : ''].filter(Boolean).join('. '))])));
}

interface Ext { id: string; fiche: Fiche | null; defs: Def; active: boolean; erreur?: string; journal: string; empreinte: string }
interface Outils { ajoute(c: Commande): void; retire(nom: string): void; pris(prefixe: string): boolean; etape<T>(i: number, L: { commande: string }[], f: () => T): T }
type Accord = Record<string, { permissions: string[] }>;
const plans = new WeakMap<object, { valeur: unknown; etapes: { commande: string; arguments: object }[]; tete: Pas | undefined; futur: number }>();

export class Extensions {
  liste = new Map<string, Ext>(); dossier: string; private o: Outils; private dire: (m: object) => void; private courant: () => Editeur | undefined; private cours = new Map<number, { p: ChildProcess; id: string; arret: (t: string) => void }>(); private num = 0; private veille: fs.FSWatcher | null = null; private aRelire = new Set<string>(); private tr: NodeJS.Timeout | undefined; private file: Promise<unknown> = Promise.resolve();
  /** temps sans aucune nouvelle, puis temps total, avant d'arrêter une extension */
  silence = 60_000; total = 600_000;
  constructor(dossier: string, o: Outils, dire: (m: object) => void, courant: () => Editeur | undefined) { this.dossier = dossier; this.o = o; this.dire = dire; this.courant = courant; fs.mkdirSync(dossier, { recursive: true }); }
  private get accords(): Accord { try { return JSON.parse(fs.readFileSync(path.join(this.dossier, 'actives.json'), 'utf8')); } catch { return {}; } }
  private set accords(a: Accord) { const f = path.join(this.dossier, 'actives.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(a, null, 1)); fs.renameSync(f + '.tmp', f); }
  /** Lit le dossier et suit les changements : un fichier modifié recharge son extension tout seul. */
  async demarre() {
    await this.relis(); try { this.veille = fs.watch(this.dossier, { recursive: true }, (_, f) => { const [id, x] = String(f ?? '').split(/[\\/]/); if (!id || !x && /\.(json|tmp)$/.test(id) || x === 'donnees') return; this.aRelire.add(id); clearTimeout(this.tr); this.tr = setTimeout(() => { const L = [...this.aRelire]; this.aRelire.clear(); const N = L.filter(id => this.empreinte(id) !== (this.liste.get(id)?.empreinte ?? '')); if (N.length) void this.relis(N); }, 300); }); this.veille.on('error', () => { this.veille = null; }); } catch { /* sans veille, « Relire » reste là */ }
  }
  /** Ce que contient le dossier d'une extension, sans ce qu'elle y a écrit : Windows signale aussi des dossiers où rien n'a changé. */
  private empreinte(id: string) { try { const d = path.join(this.dossier, id); return fs.readdirSync(d, { recursive: true, encoding: 'utf8' }).filter(f => !/^donnees([\\/]|$)/.test(f)).sort().map(f => { const s = fs.statSync(path.join(d, f)); return s.isFile() ? `${f} ${s.size} ${s.mtimeMs}` : f; }).join('|') || ' '; } catch { return ''; } }
  ferme() { this.veille?.close(); clearTimeout(this.tr); for (const c of this.cours.values()) c.arret('L’éditeur se ferme.'); }
  relis(ids?: string[]) { return this.file = this.file.then(() => this.relis1(ids), () => this.relis1(ids)); }
  private async relis1(ids?: string[]) {
    const ici = fs.readdirSync(this.dossier, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); const A = this.accords;
    await Promise.all([...new Set(ids ?? [...ici, ...this.liste.keys()])].map(async id => {
      const avant = this.liste.get(id); for (const c of this.cours.values()) if (c.id === id) c.arret('Cette extension vient de changer. Recommence.'); if (!ici.includes(id)) { if (avant) this.eteint(avant); this.liste.delete(id); return; }
      const x: Ext = { id, fiche: null, defs: [], active: false, journal: '', empreinte: this.empreinte(id) }; try {
        if (!ID.test(id)) throw new Error('Le nom du dossier doit être en lettres minuscules, chiffres et tirets.'); if (!avant?.active && this.o.pris(id)) throw new Error(`« ${id} » est déjà un nom de l’éditeur : renomme le dossier.`);
        const f = path.join(this.dossier, id, 'extension.json'); if (!fs.existsSync(f)) throw new Error('Il manque le fichier extension.json.'); let j: unknown; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { throw new Error('extension.json n’est pas un JSON valide.'); }
        x.fiche = lit(Fiche, j, 'extension.json'); if (x.fiche.api !== API) throw new Error(`Cette extension est faite pour l’API ${x.fiche.api}, cet éditeur a l’API ${API}.`); if (!fs.existsSync(path.join(this.dossier, id, 'index.ts'))) throw new Error('Il manque le fichier index.ts.');
        const a = A[id]; if (a) { if (x.fiche.permissions.some(p => !a.permissions.includes(p))) throw new Error('Cette extension demande maintenant l’accès à internet : active-la de nouveau si tu es d’accord.'); x.defs = await this.definitions(x); x.active = true; }
      } catch (e) { x.erreur = (e as Error).message; }
      if (avant) this.eteint(avant); if (x.active) for (const d of x.defs) this.o.ajoute(this.commande(x, d)); this.liste.set(id, x);
    })); this.dire({ type: 'extensions' });
  }
  private eteint(x: Ext) { for (const d of x.defs) this.o.retire(`${x.id}.${d.nom}`); }
  /** Seule la personne devant l'écran active une extension : jamais l'IA, jamais une autre extension. */
  async active(id: string, oui: boolean, permissions: string[] = []) { const x = this.liste.get(id); if (!x) throw new Error('Cette extension n’existe pas.'); if (oui && x.fiche?.permissions.some(p => !permissions.includes(p))) throw new Error('Cette extension demande internet : il faut l’accepter.'); const A = this.accords; if (oui) A[id] = { permissions: x.fiche?.permissions ?? [] }; else delete A[id]; this.accords = A; await this.relis([id]); return this.etat().find(e => e.id === id); }
  etat() { return [...this.liste.values()].sort((a, b) => a.id.localeCompare(b.id)).map(x => ({ id: x.id, nom: x.fiche?.nom ?? x.id, version: x.fiche?.version, auteur: x.fiche?.auteur, description: x.fiche?.description, permissions: x.fiche?.permissions ?? [], active: x.active, erreur: x.erreur, journal: x.journal || undefined, commandes: x.defs.map(({ faire: _, ...d }) => ({ ...d, commande: `${x.id}.${d.nom}` })) })); }
  /** Un dossier neuf qui marche déjà, à modifier. */
  async cree(nom: string) { const id = nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 28).replace(/-+$/, ''); if (!ID.test(id)) throw new Error('Donne un nom avec au moins deux lettres.'); let k = id, n = 2; while (fs.existsSync(path.join(this.dossier, k)) || this.o.pris(k)) k = `${id}-${n++}`; const d = path.join(this.dossier, k), M = path.join(SDK, 'modele'); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'extension.json'), JSON.stringify({ nom, version: '1.0.0', auteur: '', description: 'À décrire en une phrase.', api: API, permissions: [] }, null, 2)); fs.writeFileSync(path.join(d, 'index.ts'), fs.readFileSync(path.join(M, 'index.ts'))); fs.copyFileSync(path.join(SDK, 'arpent.ts'), path.join(d, 'arpent.ts')); fs.copyFileSync(path.join(SDK, 'commandes.ts'), path.join(d, 'commandes.ts')); await this.relis([k]); return { id: k, dossier: d, guide: path.join(SDK, 'LISEZMOI.md') }; }
  arrete(id?: string) { let n = 0; for (const c of this.cours.values()) if (!id || c.id === id) { c.arret('Arrêté. Rien n’a changé.'); n++; } return n; }
  montre(id?: string) { const d = id && this.liste.has(id) ? path.join(this.dossier, id) : this.dossier; spawn('explorer.exe', [d], { detached: true, stdio: 'ignore' }).unref(); }

  /** Lance le processus enfermé. Il ne lit que son dossier, n'écrit que dans « donnees », ne lance aucun programme. */
  private lance(x: Ext, m: object, recoit: (m: any, p: ChildProcess) => void): Promise<any> {
    const d = path.join(this.dossier, x.id), donnees = path.join(d, 'donnees'), hote = path.join(SDK, 'hote.ts'); fs.mkdirSync(donnees, { recursive: true });
    return new Promise((ok, non) => {
      const env = { ...Object.fromEntries(['HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER', 'PATH', 'TEMP', 'USERDOMAIN', 'USERNAME', 'USERPROFILE'].map(k => [k, '-'])) /* sinon Windows les remplit avec le nom de la personne */, ...Object.fromEntries(['SystemRoot', 'windir', 'SystemDrive', 'TZ', 'LANG'].flatMap(k => process.env[k] ? [[k, process.env[k]!]] : [])) }, net = !!x.fiche?.permissions.includes('internet');
      const o: ForkOptions = { cwd: d, env, serialization: 'json', stdio: ['ignore', 'pipe', 'pipe', 'ipc'], execArgv: ['--permission', `--allow-fs-read=${hote}`, `--allow-fs-read=${path.join(d, '*')}`, `--allow-fs-write=${path.join(donnees, '*')}`, ...(net ? ['--allow-net'] : []), `--max-old-space-size=${MO}`, '--no-warnings'] }; Object.assign(o, { windowsHide: true });
      const p = fork(hote, [], o), n = ++this.num; let fini = false, calme: NodeJS.Timeout, sortie = '';
      const fin = (e: string | null, v?: unknown) => { if (fini) return; fini = true; clearTimeout(calme); clearTimeout(tot); this.cours.delete(n); x.journal = sortie.slice(-4000); p.kill(); if (e === null) ok(v); else non(new Error(e)); }, vit = () => { clearTimeout(calme); calme = setTimeout(() => fin(`« ${x.fiche?.nom ?? x.id} » ne répond plus : arrêtée, rien n’a changé.`), this.silence); }, tot = setTimeout(() => fin(`« ${x.fiche?.nom ?? x.id} » dure trop longtemps : arrêtée, rien n’a changé.`), this.total); vit();
      this.cours.set(n, { p, id: x.id, arret: fin }); for (const s of [p.stdout!, p.stderr!]) s.on('data', b => { sortie = (sortie + b).slice(-8000); });
      p.on('error', () => fin('L’extension n’a pas pu démarrer.')); p.on('exit', c => setTimeout(() => fin(/heap out of memory/i.test(sortie) ? `« ${x.fiche?.nom ?? x.id} » a pris trop de mémoire (${MO} Mo au plus) : arrêtée, rien n’a changé.` : `« ${x.fiche?.nom ?? x.id} » s’est arrêtée toute seule (code ${c}), rien n’a changé.`), 50));
      p.on('message', (r: any) => { if (fini || !r || typeof r !== 'object') return; vit(); if (r.t === 'pret') p.send({ t: 'charge', fichier: path.join(d, 'index.ts'), dossier: donnees, ...m }, () => {}); else if (r.t === 'rate') fin(`${String(r.texte).slice(0, 600)}${r.ligne ? ` (index.ts, ligne ${Number(r.ligne)})` : ''}`); else if (r.t === 'definition' || r.t === 'fini') fin(null, r); else recoit(r, p); });
    });
  }
  private async definitions(x: Ext) { const r = await this.lance(x, {}, () => {}), D = lit(Def, r.commandes, 'index.ts'); if (new Set(D.map(d => d.nom)).size < D.length) throw new Error('index.ts : deux commandes ont le même nom.'); return D; }

  private commande(x: Ext, d: Def[number]): Commande {
    const s = schema(d.parametres), moi = this, nom = `${x.id}.${d.nom}`;
    return { nom, titre: d.titre, description: `${d.description} (extension « ${x.fiche!.nom} »)`, schema: s, lecture: d.lecture, touche: d.touche, seule: true,
      async avant(e, a) {
        const tete = e.passe.at(-1), futur = e.futur.length, r = await moi.lance(x, { commande: d.nom, args: a, infos: { taille: e.carte.taille, objets: e.carte.objets.size, choisis: e.choisis, nom: e.projet?.nom ?? '' } }, (q, p) => {
          if (q.t === 'avance') moi.dire({ type: 'extension', id: x.id, texte: String(q.texte).slice(0, 120), part: typeof q.part === 'number' ? Math.min(1, Math.max(0, q.part)) : undefined });
          else if (q.t === 'lire') void (async () => { let m: object; try { const c = String(q.commande).replace('_', '.'); if (!LISIBLES.has(c)) throw new Error(MODIFIABLES.has(c) ? `« ${c} » change la carte : utilise api.modifier.` : `Une extension ne peut pas demander « ${c} ». Possible : ${[...LISIBLES].join(', ')}.`); m = { valeur: (await e.executer(c, q.args, x.fiche!.nom)).resultat ?? null }; } catch (y) { m = { erreur: (y as Error).message }; } if (p.connected) p.send({ t: 'rep', n: q.n, ...m }, () => {}); })();
        });
        const L = lit(z.array(z.object({ commande: z.string(), arguments: z.record(z.string(), z.unknown()) })).max(20000), r.etapes, 'modifications').map(s => ({ ...s, commande: s.commande.replace('_', '.') }));
        if (d.lecture && L.length) throw new Error('Cette commande se dit « lecture » mais veut changer la carte. Mets lecture : false.');
        for (const k of L) { if (!MODIFIABLES.has(k.commande)) throw new Error(`Une extension ne peut pas faire « ${k.commande} ».`); if (k.arguments.payant) throw new Error('Une extension ne peut pas confirmer à ta place un objet payant.'); }
        const chemins = new Set(L.filter(k => typeof k.arguments.chemin === 'string').map(k => (k.arguments.chemin as string).toLowerCase())); for (const c of chemins) { const f = e.catalogue?.fiche(c); if (f?.paye) throw new Error(`« ${f.nom} » vient d’un pack payant ou de la boutique (${f.paye[1]}). Une extension ne peut pas le confirmer à ta place.`); } if (chemins.size) await e.prepare([...chemins].filter(c => !e.catalogue || e.catalogue.fiche(c)));
        if (moi.courant() && moi.courant() !== e) throw new Error('Une autre carte a été ouverte pendant le calcul. Rien n’a changé.'); plans.set(a, { valeur: r.valeur, etapes: L, tete, futur });
      },
      faire(e, a) {
        const p = plans.get(a); if (!p) throw new Error(`« ${d.titre} » vient d’une extension : elle se lance seule, pas dans un lot.`); if (p.etapes.length && (e.passe.at(-1) !== p.tete || e.futur.length !== p.futur)) throw new Error('La carte a changé pendant le calcul. Rien n’a été fait : relance.');
        const neufs = e.carte.suivant; p.etapes.forEach((s, i) => moi.o.etape(i, p.etapes, () => e.dedans(s.commande, s.arguments))); const poses: number[] = []; for (let n = neufs; n < e.carte.suivant && poses.length < 300; n++) if (e.carte.objets.has(n)) poses.push(n); return { valeur: p.valeur, modifications: p.etapes.length, ...(poses.length ? { poses } : {}) };
      } };
  }
}
export function commandesExtension(commande: <S extends z.ZodObject>(c: Commande<S>) => void) {
  const X = (e: Editeur) => { if (!e.extensions) throw new Error('Les extensions ne sont pas disponibles ici.'); return e.extensions; };
  commande({ nom: 'extension.lister', titre: 'Extensions', lecture: true, description: 'Les extensions présentes : actives ou non, leurs commandes, leur dernière erreur et ce qu’elles ont écrit avec console.log. Rend aussi le dossier et le guide.', schema: z.object({}), faire: e => ({ dossier: X(e).dossier, guide: path.join(SDK, 'LISEZMOI.md'), extensions: X(e).etat() }) });
  commande({ nom: 'extension.creer', titre: 'Nouvelle extension', lecture: true, description: 'Crée un dossier d’extension prêt à modifier (TypeScript). Écris ensuite dans index.ts : l’éditeur la relit seul à chaque changement. Seul l’utilisateur peut l’activer, dans le menu Extensions.', schema: z.object({ nom: z.string().trim().min(2).max(60) }), faire: (e, a) => X(e).cree(a.nom) });
}
