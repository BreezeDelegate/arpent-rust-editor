# Commandes pour les extensions (API 1)

Écrit par outils/genere-sdk.ts, ne pas modifier. Mètres et degrés, Y vers le haut.

## Lire : `await api.lire(nom, arguments)`

### mesure.distance
Distance entre des points, en mètres : directe, à plat et en hauteur.

- `points` : `[number, number, number][]`

### mesure.vide
Au-dessus d’un point : distance jusqu’au premier obstacle (plafond, porte, branche). Un joueur debout a besoin d’environ 1,8 m.

- `point` : `[number, number, number]`

### carte.objets
Cherche parmi les objets posés sur la carte, par nom français ou nom du jeu, par rubrique, groupe ou état. Sans rien : les rubriques et les groupes avec leur nombre.

- `texte` (facultatif) : `string`. par défaut ""
- `rubrique` (facultatif) : `string`
- `groupe` (facultatif) : `number`
- `etat` (facultatif) : `"masques" | "verrouilles"`
- `max` (facultatif) : `number`. par défaut 100, au plus 1000
- `depuis` (facultatif) : `number`. par défaut 0, au moins 0

### carte.resume
Taille, nombre d’objets, objets les plus fréquents, historique.

### objet.decrire
Position, rotation, taille et boîte englobante d’objets.

- `objets` : `number[]`. numéros des objets

### zone.decrire
Liste les objets autour d’un point, du plus proche au plus loin.

- `centre` : `[number, number, number]`
- `rayon` : `number`. au plus 200
- `max` (facultatif) : `number`. par défaut 60, au plus 300
- `filtre` (facultatif) : `string`

### rayon.lancer
Dit quelle surface un rayon touche en premier : c’est ce que fait un clic.

- `origine` : `[number, number, number]`
- `direction` : `[number, number, number]`
- `reperes` (facultatif) : `boolean`. peut toucher les objets invisibles en jeu, par défaut false
- `sauf` (facultatif) : `number[]`. par défaut []

### catalogue.chercher
Cherche dans tous les objets du jeu installé, en français ou avec le nom du jeu. Les fautes de frappe sont corrigées, et « corrige » le dit. « paye » signale un pack payant, « pret » un modèle déjà lu.

- `texte` (facultatif) : `string`. par défaut ""
- `rubrique` (facultatif) : `string`
- `max` (facultatif) : `number`. par défaut 30, au plus 500
- `depuis` (facultatif) : `number`. par défaut 0, au moins 0
- `tout` (facultatif) : `boolean`. montre aussi les objets invisibles ou pas faits pour être posés, par défaut false

### carte.controler
Cherche ce qui cloche : compat (objet que Rust n’a plus, taille négative ou nulle, objet trop loin de la carte, terre jusqu’au bord : compat.corriger en règle une partie), air (objets en l’air), traverse (objets qui se traversent), scintille (surfaces au même niveau, doublons), sens (objets à l’envers), eau (bateaux dans trop peu d’eau), trou (fentes par où on voit à travers un mur ou un plancher, sol percé), regles (terre émergée que le jeu croit encore sous la mer), relief (sol en pointes, ou paroi d’une case où l’image s’étire : sol.sculpter « adoucir » corrige), riviere (eau qui remonte, tracé à l’envers, eau salée, lit à sec, eau au-dessus de ses rives), assise (barrière ou meuble dont un bout entre dans la pente : objet.epouser corrige), chevauche (murs ou clôtures qui se recouvrent sur la même ligne : objet.coller corrige). Seulement si on le demande, falaise (pente raide sans rocher : paysage.habiller en propose). Toute la carte ou une zone. Ce sont des soupçons : regarde avant de corriger.

- `genres` (facultatif) : `("compat" | "air" | "traverse" | "scintille" | "sens" | "eau" | "trou" | "regles" | "relief" | "riviere" | "assise" | "chevauche" | "falaise")[]`. par défaut ["compat","air","traverse","scintille","sens","eau","trou","regles","relief","riviere","assise","chevauche"]
- `centre` (facultatif) : `[number, number, number]`
- `rayon` (facultatif) : `number`. par défaut 150, au plus 6000
- `max` (facultatif) : `number`. par défaut 200, au plus 20000

### jeu.changements
Ce que la dernière mise à jour de Rust a changé : objets disparus, renommés (avec leur nouveau chemin), nouveaux, et ceux dont la taille ou le contenu a changé. « surCarte » dit combien d’objets de la carte ouverte sont touchés : carte.controler (genre compat) les montre, compat.corriger remet les renommés. « connu » est faux tant que l’éditeur n’a vu qu’une seule version du jeu.

- `max` (facultatif) : `number`. par défaut 60, au moins 1, au plus 500

### prefab.lister
Les préfabs maison : ceux de cette carte et ceux de la bibliothèque. « autreVersion » : la bibliothèque a une version différente, faite depuis une autre carte (prefab.actualiser la prend).

- `texte` (facultatif) : `string`. par défaut ""

### prefab.decrire
Les pièces d’un préfab et ses copies sur la carte, avec ce qui a été changé à la main dans chacune. Donne le préfab, ou une de ses copies.

- `prefab` (facultatif) : `string`. numéro ou nom du préfab
- `copie` (facultatif) : `number`

### interface.lire
Sans argument : la liste des écrans. Avec un écran : tous ses éléments, leur place depuis le coin haut gauche de leur support, et leur style.

- `ecran` (facultatif) : `string`. écran : son numéro ou son nom

### interface.controler
Cherche les boutons qui ne répondent pas, ce qui dépasse, les textes coupés, les images manquantes et les menus sans sortie, sur plusieurs formats d’écran.

- `ecran` (facultatif) : `string`. écran : son numéro ou son nom

### sol.lire
Hauteur, pente, matières, climat et règles du jeu en un point. Avec « jusque », le profil en 20 points entre les deux.

- `point` : `[number, number]`
- `jusque` (facultatif) : `[number, number]`

### trace.lister
Les routes, chemins, rivières, voies ferrées et lignes électriques de la carte, avec leur longueur. Avec « trace », tous ses points.

- `genre` (facultatif) : `"route" | "chemin" | "riviere" | "rail" | "ligne"`
- `trace` (facultatif) : `number`. au moins 0

### trace.essayer
Calcule une route, un chemin, une rivière ou une voie ferrée sans rien changer : longueur, pente, terre à creuser ou à ajouter, avis (trop raide, virage serré, pont à poser) et objets posés en travers (« obstacles »). À faire avant trace.tracer.

- `genre` : `"route" | "chemin" | "riviere" | "rail"`
- `points` : `[number, number][]`. par où passer : [x, z] en mètres. Peu de points suffisent, la courbe est faite entre eux
- `largeur` (facultatif) : `number`. mètres. Rivière : largeur à la source, le jeu l’élargit ensuite, au moins 2, au plus 40
- `boucle` (facultatif) : `boolean`. revient à son départ, par défaut false

### vie.lister
Tout ce que Rust gère seul sur une carte maison : points où naissent et reviennent caisses, minerais, animaux et scientifiques, zones (sûre, sans construction, radiations, chaud, froid, dégâts), nom de lieu, point de réveil. Donne aussi ceux déjà sur la carte. Pour en poser un : objet.ajouter avec son chemin, puis vie.regler.

- `presents` (facultatif) : `boolean`. par défaut true

### fil.prises
Les prises d’appareils de la carte (électricité, eau, mécanique, tuyaux d’objets) : numéro, nom, place, et le fil déjà branché. Sans objets : toutes les prises de tous les modèles du jeu.

- `objets` (facultatif) : `number[]`

### fil.controler
Tous les fils, et ce qui ne marchera pas en jeu : appareil relié à rien qui fasse du courant, fils qui tournent en rond.

## Modifier : `api.modifier(nom, arguments)`

Les modifications partent toutes ensemble à la fin de `faire`.

### objet.deplacer
Déplace des objets : soit une position exacte pour un seul objet, soit un décalage en mètres pour plusieurs.

- `objets` : `number[]`. numéros des objets
- `position` (facultatif) : `[number, number, number]`
- `decalage` (facultatif) : `[number, number, number]`

### objet.tourner
Tourne des objets : rotation exacte (degrés, ordre du jeu) ou angle ajouté autour d'un axe du monde, autour du centre du groupe.

- `objets` : `number[]`. numéros des objets
- `rotation` (facultatif) : `[number, number, number]`
- `axe` (facultatif) : `"x" | "y" | "z"`
- `angle` (facultatif) : `number`

### objet.redimensionner
Taille exacte (echelle) ou multiplication de la taille actuelle (facteur). Avec un facteur égal sur les trois axes, un groupe garde sa disposition et reste au même niveau.

- `objets` : `number[]`. numéros des objets
- `echelle` (facultatif) : `[number, number, number]`
- `facteur` (facultatif) : `[number, number, number]`

### objet.dupliquer
Copie des objets en décalant les copies. Rend les numéros des copies. Une copie entière de préfab reste liée à son préfab.

- `objets` : `number[]`. numéros des objets
- `decalage` (facultatif) : `[number, number, number]`. par défaut [1,0,0]

### objet.supprimer
Retire des objets de la carte (annulable).

- `objets` : `number[]`. numéros des objets

### objet.ajouter
Ajoute un objet du jeu (chemin rendu par catalogue.chercher). La première fois, son modèle est lu dans le jeu : cela prend quelques secondes. Un objet de pack payant est refusé sauf si payant vaut true.

- `chemin` : `string`
- `position` : `[number, number, number]`
- `rotation` (facultatif) : `[number, number, number]`. par défaut [0,0,0]
- `echelle` (facultatif) : `[number, number, number]`. 1 par défaut ; une zone du jeu arrive à une taille utile
- `poser` (facultatif) : `boolean`. se pose intelligemment selon sa famille, par défaut false
- `payant` (facultatif) : `boolean`. par défaut false

### objet.poser
Pose intelligente selon la famille de l'objet : sur le sol, enfoui, contre un mur, suspendu, sur l'eau. Signale ce qui reste dans le vide au lieu de tricher. Donne « famille » pour corriger le choix ; avec retenir, l'éditeur s'en souvient pour ce type d'objet. Pour un assemblage (objets tenus entre eux), « ensemble » le descend ou le remonte d'un bloc, sans le défaire.

- `objets` : `number[]`. numéros des objets
- `angleMax` (facultatif) : `number`. limite en degrés ; sinon choisie selon l’objet, au moins 0, au plus 45
- `famille` (facultatif) : `"sol" | "enterre" | "mur" | "suspendu" | "eau"`
- `retenir` (facultatif) : `boolean`. par défaut false
- `detail` (facultatif) : `boolean`. par défaut false
- `ensemble` (facultatif) : `boolean`. pose les objets d’un seul bloc, sans changer leur disposition, par défaut false

### objet.masquer
Cache des objets dans l'éditeur pour voir derrière, ou les remontre avec masquer : false. Ils restent dans la carte et dans le jeu.

- `objets` (facultatif) : `number[]`. numéros des objets ; vide : toute la carte
- `masquer` (facultatif) : `boolean`. par défaut true

### groupe.creer
Range des objets dans un groupe nommé. Un objet n’est que dans un groupe à la fois.

- `objets` : `number[]`. numéros des objets
- `nom` (facultatif) : `string`

### groupe.defaire
Défait un groupe. Les objets restent à leur place.

- `groupe` : `number`

### groupe.renommer
Change le nom d’un groupe.

- `groupe` : `number`
- `nom` : `string`

### objet.aligner
Met des objets sur la même ligne, d’après leur boîte : le côté le plus bas (min), le milieu ou le côté le plus haut (max) sur un axe. Y est la hauteur.

- `objets` : `number[]`. numéros des objets
- `axe` : `"x" | "y" | "z"`
- `sur` (facultatif) : `"min" | "milieu" | "max"`. par défaut "milieu"

### objet.repartir
Espace régulièrement au moins trois objets sur un axe. Les deux extrêmes ne bougent pas.

- `objets` : `number[]`. numéros des objets
- `axe` : `"x" | "y" | "z"`

### objet.remplacer
Met un autre objet du jeu à la place de ceux donnés : même endroit, même rotation, même taille.

- `objets` : `number[]`. numéros des objets
- `chemin` : `string`
- `payant` (facultatif) : `boolean`. par défaut false

### compat.corriger
Corrige ce que carte.controler (genre compat) a trouvé : objets que Rust a changés de dossier (remis au nouvel endroit), tailles négatives (remises à l’endroit). Avec retirer : enlève aussi les objets disparus sans remplaçant et ceux trop loin de la carte. Sans objets : toute la carte. Une seule annulation.

- `objets` (facultatif) : `number[]`
- `retirer` (facultatif) : `boolean`. par défaut false

### prefab.creer
Fait d’un assemblage d’objets un préfab maison, à poser autant de fois qu’on veut avec prefab.poser. Les objets donnés deviennent sa première copie. Il va aussi dans la bibliothèque, pour les autres cartes.

- `objets` : `number[]`. numéros des objets
- `nom` : `string`

### prefab.poser
Pose une copie d’un préfab maison. « position » est le point du sol, au milieu de l’assemblage. Rend le numéro de la copie et de ses objets.

- `prefab` : `string`. numéro ou nom du préfab
- `position` : `[number, number, number]`
- `angle` (facultatif) : `number`. degrés autour de la verticale, par défaut 0
- `taille` (facultatif) : `number`. par défaut 1, au moins 0.05, au plus 50
- `payant` (facultatif) : `boolean`. par défaut false

### prefab.appliquer
Prend une copie telle qu’elle est maintenant comme nouveau modèle, et met à jour toutes les autres copies. Un objet supprimé de la copie disparaît partout ; « ajouter » y fait entrer des objets de la carte. Un objet réglé à la main dans une autre copie garde son réglage.

- `copie` : `number`
- `ajouter` (facultatif) : `number[]`. numéros des objets

### prefab.remettre
Efface les différences d’une copie : elle redevient comme son modèle, à la même place. Les objets supprimés reviennent.

- `copie` : `number`

### prefab.detacher
Les objets de ces copies redeviennent des objets ordinaires. Ils ne bougent pas et ne suivent plus le préfab.

- `copies` : `number[]`

### prefab.renommer
Change le nom d’un préfab maison.

- `prefab` : `string`. numéro ou nom du préfab
- `nom` : `string`

### prefab.actualiser
Le modèle a été changé depuis une autre carte : les copies de cette carte prennent cette nouvelle version.

- `prefab` : `string`. numéro ou nom du préfab

### interface.creer
Crée un écran du jeu. « menu » : fenêtre avec titre, bouton Fermer et souris. « affichage » : toujours visible, sans souris. « vide » : rien dedans. Repère : 1280 de large, 720 de haut, y vers le bas.

- `nom` : `string`
- `modele` (facultatif) : `"menu" | "affichage" | "vide"`. par défaut "menu"

### interface.ajouter
Ajoute un panneau, un texte, un bouton ou une image. x et y partent du coin haut gauche du support (« dans »), ou de l’écran. Mets un texte de bouton avec « texte », jamais avec un texte posé dessus : il bloquerait la souris.

- `ecran` : `string`. écran : son numéro ou son nom
- `genre` : `"panneau" | "texte" | "bouton" | "image"`
- `dans` (facultatif) : `number`. élément qui le contient
- `x` : `number`. au moins -5000, au plus 5000
- `y` : `number`. au moins -5000, au plus 5000
- `largeur` : `number`. au moins 1, au plus 5000
- `hauteur` : `number`. au moins 1, au plus 5000
- `accroche` (facultatif) : `"haut gauche" | "haut" | "haut droite" | "gauche" | "centre" | "droite" | "bas gauche" | "bas" | "bas droite" | "étirer" | "largeur" | "hauteur"`. bord ou coin suivi quand l’écran change de format
- `texte` (facultatif) : `string`
- `taille` (facultatif) : `number`. taille du texte, au moins 4, au plus 200
- `police` (facultatif) : `"normale" | "grasse" | "marqueur" | "machine"`
- `alignement` (facultatif) : `"haut gauche" | "haut" | "haut droite" | "gauche" | "centre" | "droite" | "bas gauche" | "bas" | "bas droite"`
- `couleur` (facultatif) : `string`. du fond, de l’image, ou du texte pour un texte
- `couleurTexte` (facultatif) : `string`. texte d’un bouton
- `opacite` (facultatif) : `number`. au moins 0, au plus 1
- `survol` (facultatif) : `string`. couleur du bouton sous la souris
- `action` (facultatif) : `{ genre: "fermer" | "ouvrir" | "commande" | "chat" | "rien"; valeur?: string }`
- `image` (facultatif) : `string`

### interface.placer
Déplace ou redimensionne des éléments. Valeurs depuis le coin haut gauche du support. « decaler » ajoute aux valeurs actuelles.

- `elements` : `number[]`. numéros des éléments
- `x` (facultatif) : `number`. au moins -5000, au plus 5000
- `y` (facultatif) : `number`. au moins -5000, au plus 5000
- `largeur` (facultatif) : `number`. au moins 1, au plus 5000
- `hauteur` (facultatif) : `number`. au moins 1, au plus 5000
- `decaler` (facultatif) : `[number, number]`
- `tour` (facultatif) : `number`. degrés, au moins -360, au plus 360

### interface.regler
Change le texte, les couleurs, la police, l’action ou l’accroche d’éléments. L’accroche ne les fait pas bouger : elle dit quel bord ils suivent quand l’écran change de format.

- `elements` : `number[]`. numéros des éléments
- `accroche` (facultatif) : `"haut gauche" | "haut" | "haut droite" | "gauche" | "centre" | "droite" | "bas gauche" | "bas" | "bas droite" | "étirer" | "largeur" | "hauteur"`
- `texte` (facultatif) : `string`
- `taille` (facultatif) : `number`. taille du texte, au moins 4, au plus 200
- `police` (facultatif) : `"normale" | "grasse" | "marqueur" | "machine"`
- `alignement` (facultatif) : `"haut gauche" | "haut" | "haut droite" | "gauche" | "centre" | "droite" | "bas gauche" | "bas" | "bas droite"`
- `couleur` (facultatif) : `string`. du fond, de l’image, ou du texte pour un texte
- `couleurTexte` (facultatif) : `string`. texte d’un bouton
- `opacite` (facultatif) : `number`. au moins 0, au plus 1
- `survol` (facultatif) : `string`. couleur du bouton sous la souris
- `action` (facultatif) : `{ genre: "fermer" | "ouvrir" | "commande" | "chat" | "rien"; valeur?: string }`
- `image` (facultatif) : `string`

### interface.ordonner
Passe des éléments devant ou derrière leurs voisins, ou les range dans un autre élément (« dans », 0 pour les sortir). Ils ne bougent pas à l’écran.

- `elements` : `number[]`. numéros des éléments
- `ou` (facultatif) : `"devant" | "derriere" | "avancer" | "reculer"`
- `dans` (facultatif) : `number`. au moins 0

### interface.dupliquer
Copie des éléments avec tout ce qu’ils contiennent, un peu décalés.

- `elements` : `number[]`. numéros des éléments
- `decaler` (facultatif) : `[number, number]`. par défaut [12,12]

### interface.supprimer
Retire des éléments d’un écran, avec tout ce qu’ils contiennent.

- `elements` : `number[]`. numéros des éléments

### interface.modifier
Nom de l’écran, quand il s’affiche (toujours, ou par une commande), et s’il est réservé aux joueurs autorisés.

- `ecran` : `string`. écran : son numéro ou son nom
- `nom` (facultatif) : `string`
- `affichage` (facultatif) : `"commande" | "toujours"`
- `commande` (facultatif) : `string | ""`. tapée dans le chat après la barre oblique
- `reserve` (facultatif) : `boolean`

### interface.retirer
Retire un écran entier du projet. Annulable.

- `ecran` : `string`. écran : son numéro ou son nom

### sol.sculpter
Change le relief le long d’un chemin. « monter » et « baisser » : force en mètres, « hauteur » est la limite à ne pas dépasser. « aplanir » : vers « hauteur » (sinon celle du premier point). « lisser » : adoucit tout. « adoucir » : étale seulement les parois trop raides et les pointes, le reste ne bouge pas. « pente » : rampe régulière du premier au dernier point. Pour aplanir, lisser et pente, force va de 0 à 1. La roche apparaît d’elle-même sur les pentes fortes, sauf roche : false. Les arbres et rochers libres suivent le sol (suivre) ; les constructions, groupes, préfabs et objets verrouillés ne bougent pas : carte.controler dit ce qui flotte.

- `outil` : `"monter" | "baisser" | "lisser" | "aplanir" | "pente" | "adoucir"`
- `points` : `[number, number][]`. chemin du pinceau : [x, z] en mètres
- `rayon` : `number`. au moins 0.5, au plus 300
- `force` (facultatif) : `number`. 2 m, ou 1, par défaut, au plus 200
- `doux` (facultatif) : `number`. 0 : bord net, 1 : tout en douceur, par défaut 1, au moins 0, au plus 1
- `hauteur` (facultatif) : `number`. au moins -499, au plus 499
- `ou` (facultatif) : `{ pente?: [number, number]; hauteur?: [number, number] }`. n’agir que sur certaines pentes ou hauteurs ; les bords sont fondus
- `roche` (facultatif) : `boolean`. par défaut true
- `suivre` (facultatif) : `boolean`. les arbres et rochers posés là montent et descendent avec le sol, par défaut true
- `regles` (facultatif) : `boolean`. les règles du jeu suivent : falaise, mer, plage, par défaut true

### sol.eroder
Vieillit le relief comme la pluie : elle creuse des ravines dans les pentes et dépose la terre en bas. Le long d’un chemin (points et rayon), ou sur toute la carte (partout). Le sol sous les constructions, les routes, les rails et les rivières ne bouge pas. « force » : de 0 à 1 ; au plus, la pluie creuse de 1 + 7 x force mètres. Même « graine », même résultat ; une autre en donne un autre.

- `points` (facultatif) : `[number, number][]`. chemin du pinceau : [x, z] en mètres
- `rayon` (facultatif) : `number`. au moins 0.5, au plus 300
- `partout` (facultatif) : `boolean`. par défaut false
- `force` (facultatif) : `number`. par défaut 0.5, au plus 1
- `doux` (facultatif) : `number`. 0 : bord net, 1 : tout en douceur, par défaut 1, au moins 0, au plus 1
- `ou` (facultatif) : `{ pente?: [number, number]; hauteur?: [number, number] }`. n’agir que sur certaines pentes ou hauteurs ; les bords sont fondus
- `graine` (facultatif) : `number`. par défaut 1, au moins 0
- `roche` (facultatif) : `boolean`. par défaut true
- `suivre` (facultatif) : `boolean`. par défaut true
- `regles` (facultatif) : `boolean`. par défaut true

### sol.peindre
Peint une matière du jeu sur le sol le long d’un chemin. On peut ne peindre que certaines pentes (degrés) ou hauteurs (mètres).

- `matiere` : `"terre" | "neige" | "sable" | "roche" | "herbe" | "foret" | "cailloux" | "gravier"`
- `points` : `[number, number][]`. chemin du pinceau : [x, z] en mètres
- `rayon` : `number`. au moins 0.5, au plus 300
- `force` (facultatif) : `number`. par défaut 1, au plus 1
- `doux` (facultatif) : `number`. 0 : bord net, 1 : tout en douceur, par défaut 0.5, au moins 0, au plus 1
- `pente` (facultatif) : `[number, number]`
- `hauteur` (facultatif) : `[number, number]`

### sol.percer
Ouvre un trou dans le sol, pour une entrée de grotte ou une cave, ou le rebouche. L’herbe et les buissons s’arrêtent au bord. On passe vraiment au travers : l’éditeur pose lui-même les volumes invisibles que Rust demande, sous le trou et 1 m autour. Une cave plus large que son ouverture a besoin d’un volume de plus : ajoute « terrain_trigger_noenv » à sa taille, sous le relief. Il doit y avoir un objet dessous (grotte, plancher), sinon on tombe sous la carte : carte.controler le signale.

- `points` : `[number, number][]`. chemin du pinceau : [x, z] en mètres
- `rayon` : `number`. au moins 0.5, au plus 300
- `reboucher` (facultatif) : `boolean`. par défaut false

### sol.climat
Peint un climat du jeu le long d’un chemin : il décide de la température, des animaux, de l’herbe, des arbres et de la teinte du sol. Il ne pose ni neige ni sable : pour cela, peins aussi la matière (sol.peindre).

- `climat` : `"aride" | "tempere" | "toundra" | "arctique" | "jungle"`
- `points` : `[number, number][]`. chemin du pinceau : [x, z] en mètres
- `rayon` : `number`. au moins 0.5, au plus 300
- `force` (facultatif) : `number`. par défaut 1, au plus 1
- `doux` (facultatif) : `number`. 0 : bord net, 1 : tout en douceur, par défaut 0.5, au moins 0, au plus 1

### sol.regler
Dit à Rust ce qui a le droit de se passer à cet endroit. « vide » : Ni herbe, ni arbre, ni ressource. On peut toujours y construire. « interdit » : Les joueurs ne peuvent pas y poser de base. Rien n’y pousse non plus. « prairie » : Herbe et fleurs, chanvre, animaux, quelques arbres. « foret » : Arbres, champignons, troncs. Demande aussi un sol peint en « Sol de forêt ». « minerai » : Pierre, métal et soufre apparaissent ici, comme au pied des falaises. Demande un sol de terre, roche, cailloux ou gravier. « plage » : Bois flotté et caisses de rivage. « origine » : comme dans la carte de départ. Pour un réglage fin, « ajouter » et « retirer » prennent les règles du jeu une par une. La mer, les lacs et les rivières gardent les leurs, sauf avec ajouter et retirer.

- `regle` (facultatif) : `"origine" | "vide" | "interdit" | "prairie" | "foret" | "minerai" | "plage"`
- `ajouter` (facultatif) : `("champ" | "falaise" | "sommet" | "bordplage" | "plage" | "foret" | "bordforet" | "mer" | "bordmer" | "decor" | "monument" | "route" | "bordroute" | "marais" | "riviere" | "bordriviere" | "lac" | "bordlac" | "large" | "rail" | "bordrail" | "batiment" | "bordfalaise" | "montagne" | "fouillis" | "autre" | "tier0" | "tier1" | "tier2" | "continent" | "colline")[]`
- `retirer` (facultatif) : `("champ" | "falaise" | "sommet" | "bordplage" | "plage" | "foret" | "bordforet" | "mer" | "bordmer" | "decor" | "monument" | "route" | "bordroute" | "marais" | "riviere" | "bordriviere" | "lac" | "bordlac" | "large" | "rail" | "bordrail" | "batiment" | "bordfalaise" | "montagne" | "fouillis" | "autre" | "tier0" | "tier1" | "tier2" | "continent" | "colline")[]`
- `points` : `[number, number][]`. chemin du pinceau : [x, z] en mètres
- `rayon` : `number`. au moins 0.5, au plus 300

### sol.accorder
Remet les règles du jeu d’accord avec le relief : falaises (plus de 30°), mer et terre. Utile pour une carte dont le relief a été changé dans un autre logiciel. Sans zone, toute la carte. sol.sculpter le fait déjà tout seul là où il passe.

- `centre` (facultatif) : `[number, number]`
- `rayon` (facultatif) : `number`. au moins 1, au plus 10000

### trace.tracer
Ajoute une route, un chemin de terre, une rivière ou une voie ferrée. Rust fabrique la route, les rails ou l’eau au chargement. L’éditeur aplanit ou creuse le sol, le peint et met les règles, comme le jeu sur ses propres cartes (sol : false pour n’y pas toucher). Les constructions ne bougent pas. « degager » retire les arbres et rochers libres sur le passage. « fondu » : sur combien de mètres le sol rejoint le relief d’origine (25 pour une rivière ; 64 fait de larges vallées, comme les cartes du jeu).

- `genre` : `"route" | "chemin" | "riviere" | "rail"`
- `points` : `[number, number][]`. par où passer : [x, z] en mètres. Peu de points suffisent, la courbe est faite entre eux
- `largeur` (facultatif) : `number`. mètres. Rivière : largeur à la source, le jeu l’élargit ensuite, au moins 2, au plus 40
- `boucle` (facultatif) : `boolean`. revient à son départ, par défaut false
- `sol` (facultatif) : `boolean`. par défaut true
- `degager` (facultatif) : `boolean`. par défaut false
- `fondu` (facultatif) : `number`. au moins 2, au plus 100

### trace.modifier
Change un tracé : « points » refait tout son parcours, « deplacer » tire un endroit vers un autre et le reste suit sur « rayon » mètres, « retourner » inverse son sens (le courant d’une rivière), « largeur » le change. Le sol est refait sous le nouveau parcours ; sous l’ancien, les règles sont retirées mais le relief et la peinture restent.

- `trace` : `number`. au moins 0
- `points` (facultatif) : `[number, number][]`. par où passer : [x, z] en mètres. Peu de points suffisent, la courbe est faite entre eux
- `deplacer` (facultatif) : `{ de: [number, number]; vers: [number, number]; rayon?: number }`
- `retourner` (facultatif) : `boolean`. par défaut false
- `largeur` (facultatif) : `number`. mètres. Rivière : largeur à la source, le jeu l’élargit ensuite, au moins 2, au plus 40
- `sol` (facultatif) : `boolean`. par défaut true

### trace.retirer
Enlève une route, une rivière ou une voie ferrée, et les règles qu’elle avait mises dans le sol. Le relief et la peinture restent comme ils sont.

- `trace` : `number`. au moins 0

### vie.regler
Règle en mètres une zone du jeu : rayon pour une boule, cotes (largeur, hauteur, profondeur) pour une boîte. Ou le nom d’un lieu, écrit sur la carte du jeu.

- `objets` : `number[]`
- `rayon` (facultatif) : `number`. au moins 0.5, au plus 3000
- `cotes` (facultatif) : `number[]`
- `nom` (facultatif) : `string`

### vie.renaitre
Change des caisses, minerais, animaux ou scientifiques posés directement (ils n’existent qu’une fois) en points d’apparition : même endroit, et ils reviennent. Ce qui n’a pas de point d’apparition est laissé et rendu dans « laisses ».

- `objets` : `number[]`

### fil.relier
Tire un fil d’un appareil (de) vers un autre (vers) : générateur vers interrupteur, interrupteur vers lampe. Sans numéro de prise, prend la première libre qui convient, dans le bon sens. Une prise ne prend qu’un fil : pour partager le courant, passe par un répartiteur. En jeu, les fils sont branchés par le plugin ArpentMenus.

- `de` : `number`
- `vers` : `number`
- `sortie` (facultatif) : `number`. au moins 0, au plus 31
- `entree` (facultatif) : `number`. au moins 0, au plus 31
- `couleur` (facultatif) : `"gris" | "rouge" | "vert" | "bleu" | "jaune" | "rose" | "violet" | "orange" | "blanc" | "bleu clair" | "invisible"`. par défaut "gris"
- `points` (facultatif) : `number[][]`. où passe le fil entre les deux appareils, dans l’ordre ; vide : tout droit, par défaut []

### fil.regler
Change la couleur d’un fil, ou les points où il passe.

- `fils` : `number[]`
- `couleur` (facultatif) : `"gris" | "rouge" | "vert" | "bleu" | "jaune" | "rose" | "violet" | "orange" | "blanc" | "bleu clair" | "invisible"`
- `points` (facultatif) : `number[][]`. où passe le fil entre les deux appareils, dans l’ordre ; vide : tout droit

### fil.couper
Enlève des fils, ou tous ceux d’un appareil.

- `fils` (facultatif) : `number[]`
- `objets` (facultatif) : `number[]`
