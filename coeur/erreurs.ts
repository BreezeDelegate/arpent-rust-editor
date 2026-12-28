// Les pannes de l'ordinateur dites en français, avec quoi faire. Le détail technique part dans la console.
export class Souci extends Error { code: string; plus: object; constructor(code: string, texte: string, plus: object = {}) { super(texte); this.code = code; this.plus = plus; } }
const SENS: Record<string, string> = {
  ENOSPC: 'Disque plein, rien n’a changé. Libère de la place, puis recommence.', EDQUOT: 'Disque plein, rien n’a changé. Libère de la place, puis recommence.',
  EACCES: 'Windows refuse d’écrire ici, rien n’a changé. Le fichier est peut-être ouvert ailleurs ou protégé.', EPERM: 'Windows refuse d’écrire ici, rien n’a changé. Le fichier est peut-être ouvert ailleurs ou protégé.', EROFS: 'Ce disque est protégé en écriture, rien n’a changé.',
  EBUSY: 'Un autre programme utilise ce fichier, rien n’a changé. Ferme-le, puis recommence.', ENOENT: 'Un fichier attendu a disparu, rien n’a changé. Rouvre la carte depuis le menu Fichier.', EIO: 'Le disque ne répond pas bien, rien n’a changé. Vérifie qu’il est branché.', EMFILE: 'Trop de fichiers ouverts sur ce PC, rien n’a changé. Ferme quelques programmes.',
};
/** Une erreur prête à montrer. Nos propres messages passent tels quels. */
export function clair(e: unknown): Error {
  if (e instanceof Souci) return e; const x = e as NodeJS.ErrnoException, s = x?.code && SENS[x.code]; if (s) { console.error(e); return new Souci(x.code!, s); }
  if (e instanceof Error && e.constructor === Error && !x.code) return e; console.error(e); return new Souci('interne', 'Quelque chose a coincé dans l’éditeur, rien n’a changé. Recommence ; si ça revient, ferme et rouvre l’éditeur, ton travail est gardé.');
}
