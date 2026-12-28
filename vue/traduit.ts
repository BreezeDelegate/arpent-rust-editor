// Traduit un texte français déjà écrit. Le programme reste écrit en français : la fenêtre et le connecteur IA passent leurs textes ici au dernier moment.
// Le dictionnaire (langues/xx.json) a des textes exacts, des textes à trous (« Ouvrir {0} ») et des mots à deux formes (« object|objects »).
export type Dico = Record<string, string>;
const UNITES = /^[−–\d\s\u202f\u00a0.,:;x×+\-/()°%²³]*(?:(?:mm|cm|km|m|s|ms|Mo|Go|Ko|h)[\s.,;)²³]*[−–\d\s\u202f\u00a0.,:;x×+\-/()°%²³]*)*$/;
/** « 1 234,5 Mo » devient « 1,234.5 MB ». */
export const nombres = (t: string) => t.replace(/(\d)[\u202f\u00a0 ](?=\d{3}(?!\d))/g, '$1\u0001').replace(/(\d),(?=\d{1,2}(?!\d))/g, '$1.').replaceAll('\u0001', ',').replace(/(\d)[\u202f\u00a0 ]%/g, '$1%').replace(/\bMo\b/g, 'MB').replace(/\bGo\b/g, 'GB').replace(/\bKo\b/g, 'KB');
const TOUCHES: Dico = { Maj: 'Shift', Suppr: 'Del', 'Échap': 'Esc', 'Entrée': 'Enter', Espace: 'Space', 'Flèches': 'Arrows', 'Retour arrière': 'Backspace', Haut: 'Up', Bas: 'Down', Gauche: 'Left', Droite: 'Right' };
export function traducteur(dico: Dico, noms: Dico = {}) {
  const exact = new Map<string, string>(), formes = new Map<string, string>(), trous: { rx: RegExp; no: number[]; vers: string; clef: string; poids: number }[] = [], memo = new Map<string, string>();
  for (const [a, b] of Object.entries(noms)) exact.set(a, b);
  for (const [a, b] of Object.entries(dico)) {
    const [un, deux] = b.split('|'); if (!/\{\d\}/.test(a)) { exact.set(a, un); if (deux) { formes.set(a, b); const p = a.split(' ').map(x => /s$/.test(x) ? x : x + 's').join(' '); formes.set(p, b); if (!exact.has(p)) exact.set(p, deux); } continue; }
    const no: number[] = [], m = a.split(/\{(\d)\}/), rx = m.map((x, i) => { if (i % 2) { no.push(+x); return '([^]*?)'; } return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join(''), L = m.filter((_, i) => i % 2 === 0); trous.push({ rx: new RegExp(`^${rx}$`), no, vers: b, clef: L.reduce((x, y) => y.length > x.length ? y : x, ''), poids: L.join('').length });
  }
  trous.sort((a, b) => b.poids - a.poids);
  const touches = (t: string) => /^[^\s+]+( arrière)?(\+[^\s+]+)*$/.test(t) && t.split('+').some(x => TOUCHES[x]) ? t.split('+').map(x => TOUCHES[x] ?? x).join('+') : undefined;
  /** undefined : aucun texte connu. */
  function cherche(t: string, n: number): string | undefined {
    const e = exact.get(t); if (e !== undefined) return e; const o = /^(\d{1,2}) h (\d\d)$/.exec(t); if (o) return `${o[1]}:${o[2]}`; if (UNITES.test(t)) return nombres(t); const k = touches(t); if (k) return k; if (n > 6) return;
    const q = /^(\d[\d\u202f\u00a0 ,]*)([ \u00a0])(\D+)$/.exec(t), f = q && formes.get(q[3]); if (f) { const c = q[1].trim(); return `${nombres(c)} ${f.split('|')[c === '1' ? 0 : 1]}`; }
    const g = /^\s*/.exec(t)![0], d = /\s*$/.exec(t)![0], s = t.trim();
    for (const p of trous) { if (!t.includes(p.clef)) continue; const m = p.rx.exec(t); if (m) return p.vers.replace(/\{(\d)\}/g, (_, i) => rend(m[1 + p.no.indexOf(+i)] ?? '', n + 1)); }
    if (s !== t) { const r = cherche(s, n + 1); return r === undefined ? undefined : g + r + d; }
    const bas = t[0]?.toLowerCase() + t.slice(1); if (bas !== t) { const r = exact.get(bas) ?? cherche1(bas); if (r) return r[0].toUpperCase() + r.slice(1); } else { const r = exact.get(t[0]?.toUpperCase() + t.slice(1)); if (r && t.length > 3) return r[0].toLowerCase() + r.slice(1); }
    const c = /^«\s(.+)\s»$/.exec(t); if (c && !c[1].includes('»')) return `“${/^[a-z_.]+$/.test(c[1]) ? c[1] : rend(c[1], n + 1)}”`;
    const i = /^« ([^»]+) » : ([^]+)$/.exec(t), ri = i && cherche(i[2], n + 1); if (ri) return `“${i[1]}”: ${ri}`;
    // plusieurs phrases : les plus longs morceaux connus d'abord
    const P = t.split(/(?<=[.!?…]) (?=[A-ZÀ-Ý«])/); if (P.length > 1 && P.length < 40) { const R: string[] = []; let vu = false; for (let a = 0; a < P.length;) { let b = P.length, r: string | undefined; for (; b > a; b--) { if (b - a === P.length) continue; const x = P.slice(a, b).join(' '), y = /^« ([^»]+) » : ([^]+)$/.exec(x), z = y && entier(y[2]); r = z ? `“${y[1]}”: ${z}` : entier(x); if (r !== undefined) break; } if (b === a) { r = cherche(P[a], n + 1); b = a + 1; } if (r !== undefined) vu = true; R.push(r ?? P[a]); a = b; } if (vu) return R.join(' '); }
    // rien d'entier : morceau par morceau
    for (const [sep, par] of [[/\n/, '\n'], [/ · /, ' · '], [/ ; /, '; '], [/ : /, ': '], [/, /, ', '], [/ \+ /, ' + '], [/ (?=\()/, ' ']] as [RegExp, string][]) { const M = t.split(sep); if (M.length < 2) continue; const R = M.map(x => cherche(x, n + 1)); if (R.some(x => x !== undefined)) return R.map((x, i) => x ?? M[i]).join(par); }
    const u = /^\((.+)\)$/.exec(t); if (u) { const r = cherche(u[1], n + 1); if (r !== undefined) return `(${r})`; }
  }
  function entier(t: string) { const e = exact.get(t); if (e !== undefined) return e; for (const p of trous) { if (p.poids < 6 || !t.includes(p.clef)) continue; const m = p.rx.exec(t); if (m) return p.vers.replace(/\{(\d)\}/g, (_, i) => rend(m[1 + p.no.indexOf(+i)] ?? '', 1)); } }
  const cherche1 = (t: string) => { const q = formes.get(t); return q?.split('|')[0]; };
  const rend = (t: string, n = 0): string => { if (!t) return t; const k = memo.get(t); if (k !== undefined) return k; const r = cherche(t, n) ?? t; if (memo.size > 60000) memo.clear(); if (!n || r !== t) memo.set(t, r); return r; };
  return (t: string) => rend(t);
}
