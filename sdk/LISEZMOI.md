# Écrire une extension pour Arpent Rust Editor (API 1)

Une extension ajoute des commandes. Elles apparaissent seules dans le menu Extensions, et l'IA connectée les voit aussi.

## Commencer
1. Dans l'éditeur : menu Extensions, « Nouvelle extension ». L'IA peut aussi appeler `extension_creer`.
2. Le dossier créé contient `extension.json` (la fiche), `index.ts` (le code), `arpent.ts` et `commandes.ts` (les types, à ne pas modifier).
3. Active l'extension dans le menu Extensions. Seul l'utilisateur peut le faire, jamais l'IA.
4. Modifie `index.ts` : l'éditeur la relit à chaque enregistrement. Une erreur s'affiche avec sa ligne.

Rien à installer : l'éditeur lit le TypeScript directement. Il faut du TypeScript simple : pas de `enum`, pas de `namespace`, et `import type` pour les types.

## La fiche : extension.json
| champ | sens |
|---|---|
| `nom`, `description` | montrés à l'utilisateur |
| `version`, `auteur` | facultatifs |
| `api` | `1` |
| `permissions` | `[]`, ou `["internet"]` |

Le nom du dossier est l'identifiant : minuscules, chiffres, tirets.

## Le code : index.ts
```ts
import type { Extension, V3 } from './arpent.ts';

export default {
  commandes: [{
    nom: 'poser', titre: 'Poser un tonneau', description: 'Pose un tonneau à l’endroit choisi.',
    parametres: { ou: { type: 'point', titre: 'Où' } },
    async faire(api, r: { ou: V3 }) {
      const [t] = (await api.lire('catalogue.chercher', { texte: 'tonneau bois', max: 1 })).objets;
      api.modifier('objet.ajouter', { chemin: t.chemin, position: r.ou, poser: true });
      return 'Posé.';
    },
  }],
} satisfies Extension;
```

- `await api.lire(commande, arguments)` pose une question. La carte ne bouge pas.
- `api.modifier(commande, arguments)` prévoit une modification. Tout part à la fin de `faire` : tout ou rien, une seule annulation. Tu ne peux donc pas relire le résultat d'une modification dans le même appel.
- `api.avance('12 sur 40', 0.3)` dit où en est un long calcul.
- `return 'texte'` montre une phrase à l'utilisateur. `throw new Error('phrase claire')` aussi, et rien ne change.
- `console.log` s'écrit dans le journal : fenêtre des extensions, ou `extension_lister` pour l'IA.

Types de `parametres` : `nombre`, `texte`, `ouinon`, `choix`, `point`, `objets`. Voir `arpent.ts`.
Toutes les commandes : [COMMANDES.md](COMMANDES.md).

## Ce qu'une extension ne peut pas faire
- Lire un fichier hors de son dossier, écrire hors de `donnees` (`api.dossier`), lancer un programme.
- Aller sur internet sans la permission `internet`, acceptée par l'utilisateur.
- Enregistrer ou ouvrir une carte, toucher à l'historique, déverrouiller un objet, confirmer un objet payant.
- Rester muette plus de 60 secondes, durer plus de 10 minutes, prendre plus de 512 Mo.

Chaque appel tourne dans un processus séparé : si l'extension plante, l'éditeur et la carte ne bougent pas. Rien ne reste en mémoire entre deux appels, garde ce qu'il faut dans `api.dossier`.

Ces limites viennent du modèle de permissions de Node. Il évite les accidents et les abus courants, mais Node ne le garantit pas contre un code fait exprès pour en sortir. N'active que des extensions dont tu connais la source.

## Exemples
Dans le dossier `extensions` : `cloture` (deux endroits), `eparpiller` (objets choisis, long calcul), `bilan` (lecture seule, fichier gardé).
