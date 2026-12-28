// Les écrans du jeu (menus et affichages) : place de chaque élément, ordre d'affichage, clics. Partagé avec la fenêtre, sans dépendance : ce qu'on voit est ce qui est contrôlé.
// Un élément reste au format du jeu (CUI) : un écran ouvert puis exporté sans changement ressort identique.
export interface Composant { type: string; [k: string]: unknown }
export interface Element { name?: string; parent?: string; components: Composant[]; [k: string]: unknown }
export interface Piece { id: number; ecran: string; rang: number; e: Element }
export interface Ecran { id: string; nom: string; affichage: 'commande' | 'toujours'; commande: string; reserve: boolean; images: Record<string, string> }
/** x0, y0, x1, y1, depuis le coin bas gauche de l'écran, comme dans le jeu. */
export type Rect = [number, number, number, number];
export interface Place { piece: Piece; r: Rect; tour: number; parent: Place | null; enfants: Place[]; coupes: Rect[]; sourde: boolean }
/** Du dessous vers le dessus. */
export const COUCHES = ['Under', 'Hud', 'Inventory', 'Crafting', 'Contacts', 'Clans', 'TechTree', 'Map', 'Hud.Menu', 'Overlay', 'OverlayNonScaled', 'Overall'];
export const GRAPHES = ['Image', 'RawImage', 'Text', 'Button', 'InputField'];
export const comp = (e: Element, n: string) => e.components.find(c => c.type === n || c.type.endsWith('.' + n));
const nb = (s: unknown, d: number[]) => { const v = typeof s === 'string' ? s.trim().split(/\s+/).map(Number) : []; return d.map((x, i) => Number.isFinite(v[i]) ? v[i] : x); };
export const faux = (v: unknown) => String(v).toLowerCase() === 'false';
/** Une unité d'interface vaut un point sur un écran de 720 de haut, réglage normal du jeu. */
export const toile = (format = 16 / 9, echelle = 1): [number, number] => [720 / echelle * format, 720 / echelle];
export const ancres = (e: Element) => { const t = comp(e, 'RectTransform') ?? {} as Composant; return { min: nb(t.anchormin, [0, 0]), max: nb(t.anchormax, [1, 1]), bas: nb(t.offsetmin, [0, 0]), haut: nb(t.offsetmax, [0, 0]) }; };
export function rect(e: Element, p: Rect): Rect { const a = ancres(e), w = p[2] - p[0], h = p[3] - p[1]; return [p[0] + a.min[0] * w + a.bas[0], p[1] + a.min[1] * h + a.bas[1], p[0] + a.max[0] * w + a.haut[0], p[1] + a.max[1] * h + a.haut[1]]; }
/** Tous les éléments d'un écran, placés, dans l'ordre où le jeu les dessine. */
export function dispose(pieces: Iterable<Piece>, W: number, H: number): Place[] {
  const L = [...pieces].sort((a, b) => a.rang - b.rang), par = new Map<string, Place>(), racines: Place[] = [], tout: Place[] = [], ecran: Rect = [0, 0, W, H];
  for (const piece of L) { const n = piece.e.parent ?? 'Overlay', p = par.get(n) ?? null, q: Place = { piece, r: ecran, tour: 0, parent: p, enfants: [], coupes: [], sourde: false }; (p ? p.enfants : racines).push(q); if (piece.e.name) par.set(piece.e.name, q); }
  const va = (q: Place) => { const p = q.parent, e = q.piece.e; q.r = rect(e, p ? p.r : ecran); q.tour = Number(comp(e, 'RectTransform')?.rotation ?? 0) || 0; const coupe = p && ['Mask', 'RectMask2D', 'ScrollView'].some(k => comp(p.piece.e, k)); q.coupes = p ? coupe ? [...p.coupes, p.r] : p.coupes : []; q.sourde = !!p?.sourde || faux(comp(e, 'CanvasGroup')?.blocksRaycasts); tout.push(q); };
  const pile = racines.map((q, i) => ({ q, i })).sort((a, b) => couche(a.q) - couche(b.q) || a.i - b.i).map(x => x.q).reverse(); while (pile.length) { const q = pile.pop()!; va(q); for (let i = q.enfants.length - 1; i >= 0; i--) pile.push(q.enfants[i]); }
  return tout;
}
const couche = (q: Place) => { const i = COUCHES.indexOf(q.piece.e.parent ?? 'Overlay'); return i < 0 ? 1 : i; };
export const dans = (r: Rect, x: number, y: number) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
/** Cet élément arrête-t-il la souris ? Même transparent, un texte ou une image l'arrête. */
export function arrete(q: Place) { if (q.sourde) return false; const g = q.piece.e.components.filter(c => GRAPHES.includes(c.type.split('.').at(-1)!)); return g.length > 0 && !g.every(c => faux(c.blocksRaycast) || faux(c.raycastTarget)); }
export function touche(L: Place[], x: number, y: number, tous = false) { for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if ((tous || arrete(q)) && dans(q.r, x, y) && q.coupes.every(c => dans(c, x, y))) return q; } return null; }
export const agit = (q: Place) => { const b = comp(q.piece.e, 'Button'), i = comp(q.piece.e, 'InputField'); return !!(b && (b.command || b.close)) || !!(i && String(i.readOnly).toLowerCase() !== 'true'); };
/** Le bouton qui reçoit le clic : l'élément touché, ou le premier parent qui en est un. */
export function repond(q: Place | null): Place | null { for (; q; q = q.parent) if (agit(q)) return q; return null; }
const plein = (q: Place, W: number, H: number) => q.r[0] <= 0 && q.r[1] <= 0 && q.r[2] >= W && q.r[3] >= H;
/** Boutons qu'un autre élément empêche de cliquer. */
export function bouches(L: Place[], W: number, H: number) {
  const R: { bouton: Place; par: Place | null; ou: string }[] = [], P: [number, number, string][] = [[.5, .5, 'centre'], [.15, .5, 'gauche'], [.85, .5, 'droite'], [.5, .2, 'haut'], [.5, .8, 'bas']];
  const voile = L.findIndex(q => comp(q.piece.e, 'Button') && agit(q) && plein(q, W, H)), rang = new Map(L.map((q, i) => [q, i]));
  for (const b of L) { if (!agit(b)) continue; const r = b.r;
    if (plein(b, W, H)) { if (![[.02, .5], [.98, .5], [.5, .02], [.5, .98], [.02, .02], [.98, .98]].some(([x, y]) => repond(touche(L, x * W, y * H)) === b)) R.push({ bouton: b, par: touche(L, W / 2, H / 2), ou: 'partout' }); continue; }
    for (const [px, py, ou] of P) { const x = r[0] + (r[2] - r[0]) * px, y = r[3] - (r[3] - r[1]) * py; if (x < 0 || x > W || y < 0 || y > H || !b.coupes.every(c => dans(c, x, y))) continue;
      const h = touche(L, x, y), c = repond(h); if (c === b || c && plein(c, W, H)) continue; if (voile >= 0 && h && rang.get(b)! < voile && voile < rang.get(h)!) continue; // une question posée par-dessus
      if (c && ou !== 'centre' && r[0] - .5 <= c.r[0] && r[1] - .5 <= c.r[1] && c.r[2] <= r[2] + .5 && c.r[3] <= r[3] + .5) continue; R.push({ bouton: b, par: h, ou }); break; } }
  return R;
}
// ---- changer un élément sans toucher au reste
const dit = (v: number) => String(+v.toFixed(3) || 0), avec = (e: Element, type: string, plus: Record<string, unknown>): Element => { const i = e.components.findIndex(c => c.type === type || c.type.endsWith('.' + type)); const L = [...e.components], c: Composant = { ...(i < 0 ? { type: type === 'RectTransform' || type === 'NeedsCursor' ? type : 'UnityEngine.UI.' + type } : L[i]), ...plus }; for (const k of Object.keys(plus)) if (plus[k] === undefined) delete c[k]; if (i < 0) L.push(c); else L[i] = c; return { ...e, components: L }; };
export const change = avec;
/** Met l'élément à cette place en gardant son accroche. */
export function pose(e: Element, r: Rect, p: Rect): Element { const a = ancres(e), w = p[2] - p[0], h = p[3] - p[1]; return avec(e, 'RectTransform', { anchormin: a.min.map(dit).join(' '), anchormax: a.max.map(dit).join(' '), offsetmin: dit(r[0] - p[0] - a.min[0] * w) + ' ' + dit(r[1] - p[1] - a.min[1] * h), offsetmax: dit(r[2] - p[0] - a.max[0] * w) + ' ' + dit(r[3] - p[1] - a.max[1] * h) }); }
export const ACCROCHES: Record<string, [number, number, number, number]> = { 'haut gauche': [0, 1, 0, 1], haut: [.5, 1, .5, 1], 'haut droite': [1, 1, 1, 1], gauche: [0, .5, 0, .5], centre: [.5, .5, .5, .5], droite: [1, .5, 1, .5], 'bas gauche': [0, 0, 0, 0], bas: [.5, 0, .5, 0], 'bas droite': [1, 0, 1, 0], 'étirer': [0, 0, 1, 1], largeur: [0, 1, 1, 1], hauteur: [0, 0, 0, 1] };
/** Change l'accroche sans que l'élément bouge à l'écran. */
export function accroche(e: Element, nom: string, r: Rect, p: Rect): Element { const a = ACCROCHES[nom]; return pose(avec(e, 'RectTransform', { anchormin: `${a[0]} ${a[1]}`, anchormax: `${a[2]} ${a[3]}` }), r, p); }
export const accrocheDe = (e: Element) => { const a = ancres(e), v = [...a.min, ...a.max]; return Object.keys(ACCROCHES).find(k => ACCROCHES[k].every((x, i) => Math.abs(x - v[i]) < 1e-4)) ?? 'proportionnelle'; };
// ---- couleurs et textes
export const versHex = (c: unknown): [string, number] => { const v = nb(c, [1, 1, 1, 1]); return ['#' + v.slice(0, 3).map(x => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join(''), Math.min(1, Math.max(0, v[3]))]; };
export const deHex = (h: string, a: number) => [1, 3, 5].map(i => dit(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ') + ' ' + dit(a);
export const nu = (t: string) => t.replace(/<\/?(?:b|i|size|color|material|quad)(?:=[^>]*)?>/gi, '');
/** Coupe un texte en lignes comme le jeu : aux espaces, puis au milieu d'un mot trop long. */
export function lignes(t: string, large: number, mesure: (s: string) => number) { const L: string[] = []; for (const par of t.replace(/\r/g, '').split('\n')) { let l = ''; for (const mot of par.split(/(?<= )/)) { if (l && mesure((l + mot).trimEnd()) > large + .01) { L.push(l.trimEnd()); l = ''; } l += mot; while (l.length > 1 && mesure(l.trimEnd()) > large + .01) { let k = l.length - 1; while (k > 1 && mesure(l.slice(0, k)) > large) k--; L.push(l.slice(0, k)); l = l.slice(k); } } L.push(l); } return L; }
export const INTERLIGNE = 1.172;
export const NATURE = (e: Element) => comp(e, 'InputField') ? 'champ' : comp(e, 'Button') ? 'bouton' : comp(e, 'Text') ? 'texte' : comp(e, 'RawImage') ? 'image' : comp(e, 'Image')?.itemid ? 'objet' : comp(e, 'Image') ? 'panneau' : 'cadre';
export const nomDe = (q: { e: Element }, L?: Piece[]) => { const t = comp(q.e, 'Text')?.text ?? (comp(q.e, 'Button') && L?.find(p => p.e.parent === q.e.name && comp(p.e, 'Text')) ? comp(L.find(p => p.e.parent === q.e.name && comp(p.e, 'Text'))!.e, 'Text')!.text : undefined); const s = typeof t === 'string' ? nu(t).replace(/\s+/g, ' ').trim() : ''; return s ? s.slice(0, 40) : { champ: 'Champ', bouton: 'Bouton', texte: 'Texte vide', image: 'Image', objet: 'Objet du jeu', panneau: 'Panneau', cadre: 'Cadre' }[NATURE(q.e)]!; };
