// La langue de la fenêtre. Le code écrit en français ; tout ce qui arrive à l'écran est traduit ici, juste avant d'être dessiné.
// data-brut : ce que la personne a nommé elle-même (carte, groupe, écran) ne se traduit pas.
import { traducteur, type Dico } from './traduit.ts';
const lu: { langue: string; textes?: Dico; noms?: Dico } = await (await fetch('/langue')).json();
export const LANGUE = lu.langue, LOCALE = LANGUE === 'fr' ? 'fr-FR' : 'en-US', tr: (t: string) => string = lu.textes ? traducteur(lu.textes, lu.noms) : t => t;
export const LANGUES: [string, string][] = [['fr', 'Français'], ['en', 'English']];
export async function changeLangue(l: string) { const r = await fetch('/langue?l=' + l, { method: 'POST' }); if (r.ok) location.reload(); }
if (lu.textes) {
  const ATT = ['title', 'placeholder', 'aria-label', 'alt'], fait = new WeakMap<Node, string>(), faitA = new WeakMap<Element, Record<string, string>>(), brut = (e: Element | null) => !e || !!e.closest('[data-brut],script,style,textarea');
  const texte = (n: Node) => { const t = n.nodeValue!; if (fait.get(n) === t || !/\S/.test(t) || brut(n.parentElement)) return; const r = tr(t === 'Annuler' && n.parentElement?.closest('dialog button') ? 'Annuler la demande' /* fermer une question, pas défaire une action */ : t); fait.set(n, r); if (r !== t) n.nodeValue = r; };
  const attribut = (e: Element, a: string) => { const t = e.getAttribute(a); if (!t || brut(e)) return; const d = faitA.get(e) ?? {}; if (d[a] === t) return; const r = tr(t); d[a] = r; faitA.set(e, d); if (r !== t) e.setAttribute(a, r); };
  const passe = (n: Node) => { if (n.nodeType === 3) { texte(n); return; } if (n.nodeType !== 1) return; const w = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); for (let q: Node | null = n; q; q = w.nextNode()) if (q.nodeType === 3) texte(q); else for (const a of ATT) attribut(q as Element, a); };
  passe(document.documentElement); new MutationObserver(L => { for (const m of L) if (m.type === 'childList') m.addedNodes.forEach(passe); else if (m.type === 'attributes') attribut(m.target as Element, m.attributeName!); else texte(m.target); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATT }); document.documentElement.lang = LANGUE;
}
