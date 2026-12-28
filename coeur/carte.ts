// Lecture et écriture des fichiers .map de Rust (format 10).
// Règle : tout ce qui n'est pas modifié ressort octet pour octet, y compris ce que l'éditeur ne comprend pas.
import { Souci } from './erreurs.ts'; import fs from 'node:fs'; import { nomLisible, nomChiffre } from './couches.ts'; import { ecritVoie, imageVoie, lisVoie, type Voie } from './voies.ts';

export type V3 = [number, number, number];
export interface Objet { no: number; categorie: string; prefab: number; position: V3; rotation: V3; echelle: V3 }
interface Brut { objet: number; octets: Uint8Array; image: string }
interface BrutVoie { voie: number; octets: Uint8Array; image: string }
type Bloc = { octets: Uint8Array; couche?: string } | Brut | BrutVoie;

const dec = new TextDecoder(), enc = new TextEncoder();

export class Lecteur {
  o = 0; b: Uint8Array; v: DataView;
  constructor(b: Uint8Array) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  get fini() { return this.o >= this.b.length; }
  entier() { let r = 0, m = 1; for (let i = 0; i < 10; i++) { const x = this.b[this.o++]; if (x === undefined) throw new Error('fichier coupé'); r += (x & 127) * m; if (x < 128) return r; m *= 128; } throw new Error('nombre invalide'); }
  bloc() { const n = this.entier(), a = this.o; this.o += n; if (this.o > this.b.length) throw new Error('fichier coupé'); return this.b.subarray(a, this.o); }
  saute(type: number) { if (type === 0) this.entier(); else if (type === 1) this.o += 8; else if (type === 2) this.bloc(); else if (type === 5) this.o += 4; else throw new Error('type inconnu ' + type); }
}
function varint(n: number, s: number[]) { while (n >= 128) { s.push(n % 128 | 128); n = Math.floor(n / 128); } s.push(n); }

/** « s » : garde ce qui a été relu même si la suite est abîmée ; l'erreur dit alors jusqu'où (« ou »). */
export function lz4Decompresse(e: Uint8Array, taille: number, s = new Uint8Array(taille)) {
  let i = 0, j = 0; const abime = () => { throw Object.assign(new Error('compression abîmée'), { ou: Math.min(j, taille) }); };
  while (i < e.length) {
    const t = e[i++]; let n = t >> 4;
    if (n === 15) { let x; do { x = e[i++]; n += x; } while (x === 255); }
    if (!(j + n <= taille)) abime(); s.set(e.subarray(i, i + n), j); i += n; j += n; if (i >= e.length) break;
    const d = e[i] | e[i + 1] << 8; i += 2; let m = t & 15; if (m === 15) { let x; do { x = e[i++]; m += x; } while (x === 255); } m += 4;
    if (!d || d > j || !(j + m <= taille)) abime();
    if (d >= m) { s.copyWithin(j, j - d, j - d + m); j += m; } else for (let k = 0; k < m; k++, j++) s[j] = s[j - d];
  }
  if (j !== taille) abime();
  return s;
}
export function lz4Compresse(e: Uint8Array) {
  const n = e.length, s = new Uint8Array(n + Math.ceil(n / 255) + 16), T = new Int32Array(65536).fill(-1); let i = 0, a = 0, j = 0;
  const suite = (x: number) => { while (x >= 255) { s[j++] = 255; x -= 255; } s[j++] = x; };
  const sortie = (fin: number, d: number, m: number) => {
    const l = fin - a, q = j++; s[q] = Math.min(l, 15) << 4; if (l >= 15) suite(l - 15); s.set(e.subarray(a, fin), j); j += l;
    if (m) { s[j++] = d & 255; s[j++] = d >> 8; m -= 4; s[q] |= Math.min(m, 15); if (m >= 15) suite(m - 15); }
  };
  while (i < n - 12) {
    const x = (e[i] | e[i + 1] << 8 | e[i + 2] << 16 | e[i + 3] << 24) >>> 0, h = Math.imul(x, 2654435761) >>> 16, r = T[h]; T[h] = i;
    if (r >= 0 && i - r < 65535 && e[r] === e[i] && e[r + 1] === e[i + 1] && e[r + 2] === e[i + 2] && e[r + 3] === e[i + 3]) {
      let m = 4; while (i + m < n - 5 && e[r + m] === e[i + m]) m++;
      sortie(i, i - r, m); i += m; a = i;
    } else i++;
  }
  sortie(n, 0, 0); return s.slice(0, j);
}

function vecteur(b: Uint8Array): V3 { const l = new Lecteur(b), r: V3 = [0, 0, 0]; while (!l.fini) { const t = l.entier(); if ((t & 7) === 5) { const k = (t >> 3) - 1; if (k < 3) r[k] = l.v.getFloat32(l.o, true); l.o += 4; } else l.saute(t & 7); } return r; }
export function lisObjet(no: number, b: Uint8Array): Objet {
  const l = new Lecteur(b), o: Objet = { no, categorie: '', prefab: 0, position: [0, 0, 0], rotation: [0, 0, 0], echelle: [0, 0, 0] };
  while (!l.fini) { const t = l.entier(), c = t >> 3; if (c === 1) o.categorie = dec.decode(l.bloc()); else if (c === 2) o.prefab = l.entier(); else if (c === 3) o.position = vecteur(l.bloc()); else if (c === 4) o.rotation = vecteur(l.bloc()); else if (c === 5) o.echelle = vecteur(l.bloc()); else throw new Error('champ inconnu dans un objet : ' + c); }
  return o;
}
function ecritObjet(o: Objet) {
  const s: number[] = [], c = enc.encode(o.categorie); s.push(10); varint(c.length, s); s.push(...c, 16); varint(o.prefab, s);
  [o.position, o.rotation, o.echelle].forEach((v, i) => { s.push(26 + 8 * i, 15); v.forEach((x, k) => { const b = new Uint8Array(new Float32Array([x]).buffer); s.push(13 + 8 * k, ...b); }); });
  return Uint8Array.from(s);
}
const image = (o: Objet) => o.categorie + '|' + o.prefab + '|' + [...o.position, ...o.rotation, ...o.echelle].map(Math.fround).join();

function ecritCouche(nom: string, d: Uint8Array) { const n = enc.encode(nom), a = [10]; varint(n.length, a); a.push(...n, 18); varint(d.length, a); const b = [18]; varint(a.length + d.length, b); return Buffer.concat([Uint8Array.from(b), Uint8Array.from(a), d]); }
export class Carte {
  taille = 0; fichier = ''; couches = new Map<string, Uint8Array>(); objets = new Map<number, Objet>(); suivant = 0; /** routes, rivières, rails */ voies = new Map<number, Voie>(); voieSuivante = 0;
  /** Nombre d'objets à l'ouverture : la clé des noms de couches RustEdit. */
  nombre0 = 0; private blocs: Bloc[] = []; private tete!: Uint8Array;
  /** Couches du sol modifiées : leur contenu d'origine. Le contenu courant est modifié sur place, donc écrit tel quel à l'enregistrement. */
  origines = new Map<string, Uint8Array>();
  garde(nom: string) { if (!this.origines.has(nom)) this.origines.set(nom, this.couches.get(nom)!.slice()); }
  /** La couche telle que dans le fichier de départ. */
  origine(nom: string) { return this.origines.get(nom) ?? this.couches.get(nom); }
  get couchesChangees() { return [...this.origines].filter(([k, v]) => Buffer.compare(v, this.couches.get(k)!) !== 0).map(x => x[0]); }
  /** Nos propres couches, mises ou retirées (null) à l'enregistrement. */
  ajouts = new Map<string, Uint8Array | null>();
  private neuve = false;
  /** Une carte sans fichier, faite de ses seules couches. À écrire avec « enregistre ». */
  static neuve(taille: number, couches: Map<string, Uint8Array>) { const c = new Carte(); c.taille = taille; c.neuve = true; c.tete = new Uint8Array(12); c.tete[0] = 10; const t = [8]; varint(taille, t); c.blocs.push({ octets: Uint8Array.from(t) }); for (const [nom, d] of couches) { c.couches.set(nom, d); c.blocs.push({ octets: ecritCouche(nom, d), couche: nom }); } return c; }
  static ouvre(fichier: string) {
    const b = new Uint8Array(fs.readFileSync(fichier)); if (!b.length) throw new Souci('carte-abimee', 'Ce fichier de carte est vide. Reprends une copie, ou télécharge-la à nouveau.');
    try { return Carte.decode(b, fichier); } catch (e) { if (e instanceof Souci) throw e; throw new Souci('carte-abimee', 'Ce fichier n’est pas une carte de Rust, ou il est abîmé : je ne peux pas le lire en entier. Reprends une copie, ou télécharge-le à nouveau. Sinon, je peux récupérer ce qui se lit encore. Rien n’a été modifié.', { detail: String((e as Error).message) }); }
  }
  private static decode(b: Uint8Array<ArrayBuffer>, fichier: string) {
    const c = new Carte(), version = b.length < 4 ? 0 : new DataView(b.buffer).getUint32(0, true); c.fichier = fichier; c.tete = b.slice(0, 12); if (version === 9) c.tete.set([10]); // l'ancien format n'a pas la date : le jeu lit les deux, nous écrivons le nouveau
    if (version !== 10 && version !== 9) throw new Souci('carte-abimee', 'Ce fichier n’est pas une carte de Rust, ou elle vient d’une version du jeu que l’éditeur ne connaît pas.');
    const l = new Lecteur(b.subarray(version === 9 ? 4 : 12)), P: Uint8Array[] = []; let n = 0;
    while (!l.fini) { const f = l.entier(), t = l.entier(), z = f & 1 ? l.entier() : t, x = l.b.subarray(l.o, l.o + z); l.o += z; const y = f & 1 ? lz4Decompresse(x, t) : x; P.push(y); n += t; }
    const d = new Uint8Array(n); n = 0; for (const p of P) { d.set(p, n); n += p.length; }
    const r = new Lecteur(d);
    while (!r.fini) {
      const a = r.o, t = r.entier(), ch = t >> 3;
      if (ch === 1) c.taille = r.entier();
      else if (ch === 2) { const m = new Lecteur(r.bloc()); let nom = '', don = new Uint8Array(); while (!m.fini) { const k = m.entier() >> 3; if (k === 1) nom = dec.decode(m.bloc()); else don = m.bloc() as Uint8Array<ArrayBuffer>; } c.couches.set(nom, don); c.blocs.push({ octets: d.subarray(a, r.o), couche: nom }); continue; }
      else if (ch === 3) { const o = lisObjet(c.suivant++, r.bloc()); c.objets.set(o.no, o); c.blocs.push({ objet: o.no, octets: d.subarray(a, r.o), image: image(o) }); continue; }
      else if (ch === 4 && (t & 7) === 2) { const b = r.bloc(); let v: Voie | null = null; try { v = lisVoie(c.voieSuivante, b); } catch { /* illisible : gardé tel quel */ } if (v) { c.voies.set(v.no, v); c.voieSuivante++; c.blocs.push({ voie: v.no, octets: d.subarray(a, r.o), image: imageVoie(v) }); continue; } }
      else r.saute(t & 7);
      c.blocs.push({ octets: d.subarray(a, r.o) });
    }
    if (!(c.taille > 0) || !['terrain', 'splat', 'alpha'].every(k => c.couches.get(k)?.length)) throw new Error('relief absent'); const q = Math.sqrt(c.couches.get('terrain')!.length / 2), p = Math.sqrt(c.couches.get('alpha')!.length); if (!Number.isInteger(q) || !Number.isInteger(p)) throw new Error('relief abîmé'); for (const o of c.objets.values()) if (![...o.position, ...o.rotation, ...o.echelle].every(Number.isFinite)) throw new Error('objet à une place impossible');
    c.nombre0 = c.objets.size; return c;
  }
  /** Couches dont le nom est chiffré avec le nombre d'objets. `clair` vide : illisible, donc impossible à renommer. */
  couchesLiees() { return [...this.couches.keys()].map(nom => ({ nom, clair: nomLisible(nom, this.nombre0) })).filter(c => c.clair !== undefined) as { nom: string; clair: string | null }[]; }
  /** Écrit une NOUVELLE carte. Refuse d'écraser un fichier existant, donc jamais l'original. Relit le résultat avant de l'annoncer. */
  enregistre(fichier: string, source = this.fichier) {
    if (fs.existsSync(fichier)) throw new Error('Ce fichier existe déjà : choisis un autre nom.');
    const vus = new Set<number>(), vuesV = new Set<number>(), P: Uint8Array[] = []; let traces = 0, modifies = 0, ajoutes = 0, retires = 0; const n = this.objets.size, renoms = new Map<string, string>();
    if (n !== this.nombre0) for (const c of this.couchesLiees()) {
      if (c.clair === null) throw new Error(`Enregistrement refusé : la couche « ${c.nom.slice(0, 12)}… » est liée au nombre d'objets et je ne sais pas la lire. Ajouter ou retirer un objet la rendrait inutilisable. Reviens à ${this.nombre0} objets (il y en a ${n}) pour pouvoir enregistrer.`);
      renoms.set(c.nom, nomChiffre(c.clair, n));
    }
    const met = (o: Objet) => { const b = ecritObjet(o), t = [26]; varint(b.length, t); P.push(Uint8Array.from(t), b); };
    const metV = (v: Voie) => { const b = ecritVoie(v), t = [34]; varint(b.length, t); P.push(Uint8Array.from(t), b); };
    const nous = new Map([...this.ajouts].filter(([k, d]) => { const v = this.couches.get(k); return d ? !v || Buffer.compare(v, d) !== 0 : !!v; }));
    let der = this.blocs.length - 1; while (der >= 0 && !('objet' in this.blocs[der])) der--;
    const neufs = () => { for (const o of this.objets.values()) if (!vus.has(o.no)) { met(o); ajoutes++; } };
    this.blocs.forEach((b, i) => {
      if ('objet' in b) { vus.add(b.objet); const o = this.objets.get(b.objet); if (!o) retires++; else if (image(o) === b.image) P.push(b.octets); else { met(o); modifies++; } }
      else if ('voie' in b) { vuesV.add(b.voie); const v = this.voies.get(b.voie); if (v && imageVoie(v) === b.image) P.push(b.octets); else { traces++; if (v) metV(v); } }
      else { if (b.couche !== undefined && nous.has(b.couche)) return; const r = b.couche !== undefined && renoms.get(b.couche); P.push(r ? renomme(b.octets, r) : b.octets); }
      if (i === der) neufs();
    });
    if (der < 0) neufs(); for (const v of this.voies.values()) if (!vuesV.has(v.no)) { metV(v); traces++; } for (const [k, d] of nous) if (d) P.push(ecritCouche(k, d)); const tmp = fichier + '.partiel', sol = this.couchesChangees, rien = !this.neuve && !modifies && !ajoutes && !retires && !sol.length && !traces && !nous.size;
    try {
      if (rien) fs.copyFileSync(source, tmp); // aucun changement : le même fichier, octet pour octet
      else {
        const d = Buffer.concat(P), S: Uint8Array[] = [], tete = Buffer.from(this.tete); tete.writeBigUInt64LE(BigInt(Date.now()), 4); S.push(tete);
        for (let i = 0; i < d.length; i += 1 << 20) { const x = d.subarray(i, i + (1 << 20)), z = lz4Compresse(x), t: number[] = [], petit = z.length < x.length; varint(petit ? 1 : 0, t); varint(x.length, t); if (petit) varint(z.length, t); S.push(Uint8Array.from(t), petit ? z : x); }
        const h = fs.openSync(tmp, 'w'); try { fs.writeSync(h, Buffer.concat(S)); fs.fsyncSync(h); } finally { fs.closeSync(h); }
      }
      this.verifie(Carte.ouvre(tmp), renoms); fs.renameSync(tmp, fichier);
    } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
    return { fichier, modifies, ajoutes, retires, intacts: n - modifies - ajoutes, identique: rien, tracesModifies: traces, couchesModifiees: sol, couchesRenommees: [...renoms.keys()].length };
  }
  /** Ce qui vient d'être écrit doit rendre exactement ce qu'on a en mémoire. */
  private verifie(b: Carte, renoms: Map<string, string>) {
    const non = (q: string) => { throw new Error(`La carte écrite ne se relit pas correctement (${q}). Elle a été effacée, ton travail est intact : réessaie, puis signale-le.`); };
    if (b.taille !== this.taille || b.objets.size !== this.objets.size) non("nombre d'objets"); const A = [...this.ordre()], B = b.objets.values(); for (const o of A) if (image(o) !== image(B.next().value!)) non('objet n° ' + o.no);
    { const V = [...this.ordreVoies()], W = [...b.voies.values()]; if (V.length !== W.length || V.some((v, i) => imageVoie(v) !== imageVoie(W[i]))) non('tracés'); }
    for (const [k, d] of this.ajouts) { const w = b.couches.get(k); if (d ? !w || Buffer.compare(d, w) : w) non('fils'); } for (const [k, v] of this.couches) { if (this.ajouts.has(k)) continue; const w = b.couches.get(renoms.get(k) ?? k); if (!w || Buffer.compare(v, w)) non('couche ' + k); } for (const c of b.couchesLiees()) if (c.clair === null && !this.couchesLiees().some(x => x.clair === null)) non('nom de couche');
  }
  private *ordreVoies() { const vus = new Set<number>(); for (const b of this.blocs) if ('voie' in b) { vus.add(b.voie); const v = this.voies.get(b.voie); if (v) yield v; } for (const v of this.voies.values()) if (!vus.has(v.no)) yield v; }
  /** Les objets dans l'ordre du fichier : ceux d'origine, puis les ajouts. */
  *ordre() { const vus = new Set<number>(); for (const b of this.blocs) if ('objet' in b) { vus.add(b.objet); const o = this.objets.get(b.objet); if (o) yield o; } for (const o of this.objets.values()) if (!vus.has(o.no)) yield o; }
}
/** Différences entre deux listes d'objets portant les mêmes numéros. */
export function differences(avant: Map<number, Objet>, apres: Map<number, Objet>) {
  const L: { no: number; genre: 'modifié' | 'ajouté' | 'retiré'; avant: Objet | null; apres: Objet | null }[] = [];
  for (const [n, a] of avant) { const b = apres.get(n); if (!b) L.push({ no: n, genre: 'retiré', avant: a, apres: null }); else if (image(a) !== image(b)) L.push({ no: n, genre: 'modifié', avant: a, apres: b }); }
  for (const [n, b] of apres) if (!avant.has(n)) L.push({ no: n, genre: 'ajouté', avant: null, apres: b }); return L;
}
function renomme(octets: Uint8Array, nom: string) {
  const m = new Lecteur(new Lecteur(octets.subarray(1)).bloc()), S: Uint8Array[] = []; // garde tous les champs, ne change que le nom
  while (!m.fini) { const a = m.o, t = m.entier(); if (t >> 3 === 1) { m.bloc(); const c = enc.encode(nom), h = [10]; varint(c.length, h); S.push(Uint8Array.from(h), c); } else { m.saute(t & 7); S.push(m.b.subarray(a, m.o)); } }
  const d = Buffer.concat(S), h = [octets[0]]; varint(d.length, h); return Buffer.concat([Uint8Array.from(h), d]);
}
