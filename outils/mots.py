"""Noms français et rubriques des objets du jeu. La première règle trouvée dans le nom donne le nom ; le chemin donne la rubrique si besoin."""
import re
from noms_en import nomme_en
# (morceau du nom, nom français, rubrique)
NOMS = [l.split('|') for l in '''
cannonball|Boulets de canon|Mer et bateaux
fire_alarm|Alarme incendie|Machines et outils
bed_pillow|Oreiller|Meubles
tower_fuel_tank|Réservoir de carburant|Machines et outils
tower_vacuum_machine|Aspirateur industriel|Machines et outils
decorplant_pine_a_tire|Pin dans un pneu|Décoration
bucket_excavator|Excavatrice à godets|Machines et outils
masterkey|Passe-partout|Équipement
cannon|Canon|Mer et bateaux
collectable|À ramasser|Petits objets
barrel_stack|Pile de tonneaux|Tonneaux et caisses
oilbarrel-fire|Baril en métal en feu|Tonneaux et caisses
tumblingfuelbarrel|Baril en métal|Tonneaux et caisses
hobobarrel|Brasero dans un baril en métal|Lumières et feux
hobo_barrel|Brasero dans un baril en métal|Lumières et feux
bent_barrel|Baril en métal couché, tordu|Tonneaux et caisses
dented_barrel|Baril en métal ouvert, cabossé|Tonneaux et caisses
empty_barrel|Baril en métal ouvert, vide|Tonneaux et caisses
fuel_barrel_black|Baril de carburant noir en métal|Tonneaux et caisses
fuel_barrel_red|Baril de carburant rouge en métal|Tonneaux et caisses
fuel_barrel_yellow|Baril de carburant jaune en métal|Tonneaux et caisses
diesel_barrel|Baril de gazole en métal|Tonneaux et caisses
lootbarrel_junk|Baril en métal rouillé|Tonneaux et caisses
radbarrel|Baril radioactif en métal|Tonneaux et caisses
boattownbarrel|Tonneau en bois|Tonneaux et caisses
divesite_barrel|Petit tonneau en bois|Tonneaux et caisses
waterbarrel|Baril d'eau|Tonneaux et caisses
water_barrel|Baril d'eau|Tonneaux et caisses
light_barrel_station|Lumière dans un bac|Lumières et feux
monumentblocker_barrels|Barrage de barils et gravats|Clôtures et défenses
cannon_barrel|Tube de canon|Mer et bateaux
storage_barrel_b|Tonneau de rangement debout|Tonneaux et caisses
storage_barrel_c|Tonneau de rangement couché|Tonneaux et caisses
storage_barrel|Tonneau de rangement|Tonneaux et caisses
barrel_sights|Viseur d'arme|Équipement
loot.barrel|Baril en métal à butin|Tonneaux et caisses
oil_barrel|Baril de pétrole en métal, à butin|Tonneaux et caisses
barrel|Baril|Tonneaux et caisses
crate_elite|Caisse à butin d'élite|Tonneaux et caisses
crate_normal|Caisse à butin|Tonneaux et caisses
crate_|Caisse|Tonneaux et caisses
crate|Caisse|Tonneaux et caisses
coffin|Cercueil|Tonneaux et caisses
chest|Coffre|Tonneaux et caisses
woodbox|Coffre en bois|Tonneaux et caisses
box.wooden|Coffre en bois|Tonneaux et caisses
storage|Rangement|Tonneaux et caisses
pallet|Palette|Tonneaux et caisses
bucket|Seau|Tonneaux et caisses
burlap|Sac de toile|Tonneaux et caisses
sack|Sac|Tonneaux et caisses
sandbag|Sacs de sable|Clôtures et défenses
barricade|Barricade|Clôtures et défenses
fence|Clôture|Clôtures et défenses
razor|Barbelés|Clôtures et défenses
barbed|Barbelés|Clôtures et défenses
gates.external|Grande porte d'enceinte|Clôtures et défenses
wall.external|Mur d'enceinte|Clôtures et défenses
rowboat|Barque|Mer et bateaux
kayak|Kayak|Mer et bateaux
rhib|Bateau à moteur|Mer et bateaux
tugboat|Remorqueur|Mer et bateaux
trawler|Chalutier|Mer et bateaux
cargo|Cargo|Mer et bateaux
boat|Bateau|Mer et bateaux
ship|Navire|Mer et bateaux
raft|Radeau|Mer et bateaux
buoy|Bouée|Mer et bateaux
anchor|Ancre|Mer et bateaux
fishing_net|Filet de pêche|Mer et bateaux
fishing|Pêche|Mer et bateaux
bollard|Bitte d'amarrage|Mer et bateaux
pier|Ponton|Mer et bateaux
dock|Quai|Mer et bateaux
mast|Mât|Mer et bateaux
sail|Voile|Mer et bateaux
rope|Corde|Mer et bateaux
palm_tree|Palmier|Arbres et plantes
driftwood|Bois flotté|Arbres et plantes
diftwood|Bois flotté|Arbres et plantes
dead_log|Tronc mort|Arbres et plantes
log_|Tronc|Arbres et plantes
stump|Souche|Arbres et plantes
bush|Buisson|Arbres et plantes
reeds|Roseaux|Arbres et plantes
fern|Fougère|Arbres et plantes
cactus|Cactus|Arbres et plantes
ivy|Lierre|Arbres et plantes
vine|Liane|Arbres et plantes
grass|Herbe|Arbres et plantes
flower|Fleurs|Arbres et plantes
mushroom|Champignon|Arbres et plantes
tree|Arbre|Arbres et plantes
coral|Corail|Arbres et plantes
kelp|Algues|Arbres et plantes
seaweed|Algues|Arbres et plantes
ice_|Glace|Rochers et falaises
iceberg|Iceberg|Rochers et falaises
cliff|Falaise|Rochers et falaises
rock|Rocher|Rochers et falaises
boulder|Rocher|Rochers et falaises
stalactite|Stalactite|Rochers et falaises
cave|Grotte|Rochers et falaises
rubble|Gravats|Ruines et débris
debris|Débris|Ruines et débris
junk|Ferraille|Ruines et débris
scrap|Ferraille|Ruines et débris
trash|Déchets|Ruines et débris
skull|Crâne|Ruines et débris
skeleton|Squelette|Ruines et débris
bone|Os|Ruines et débris
wreck|Épave|Ruines et débris
ruin|Ruine|Ruines et débris
grave|Tombe|Ruines et débris
cross|Croix|Ruines et débris
statue|Statue|Décoration
lantern|Lanterne|Lumières et feux
torch|Torche|Lumières et feux
candle|Bougie|Lumières et feux
chandelier|Lustre|Lumières et feux
campfire|Feu de camp|Lumières et feux
bonfire|Grand feu|Lumières et feux
skullfirepit|Foyer aux crânes|Lumières et feux
fireplace|Cheminée|Lumières et feux
furnace|Fourneau|Lumières et feux
fire|Feu|Lumières et feux
smoke|Fumée|Effets
spotlight|Projecteur|Lumières et feux
streetlight|Lampadaire|Lumières et feux
lamp|Lampe|Lumières et feux
light|Lumière|Lumières et feux
chair|Chaise|Meubles
stool|Tabouret|Meubles
bench|Banc|Meubles
sofa|Canapé|Meubles
couch|Canapé|Meubles
round_table|Table ronde|Meubles
table|Table|Meubles
desk|Bureau|Meubles
wardrobe|Armoire|Meubles
dresser|Commode|Meubles
bookshelf|Bibliothèque|Meubles
shelf|Étagère|Meubles
shelves|Étagères|Meubles
cabinet|Meuble de rangement|Meubles
locker|Casier|Meubles
hammock|Hamac|Meubles
bed|Lit|Meubles
mirror|Miroir|Décoration
frame|Cadre|Décoration
painting|Tableau|Décoration
trophy|Trophée|Décoration
rug|Tapis|Décoration
carpet|Tapis|Décoration
curtain|Rideau|Décoration
flag|Drapeau|Décoration
banner|Bannière|Décoration
tarp|Bâche|Décoration
sign|Panneau|Décoration
clock|Horloge|Décoration
mug|Tasse|Petits objets
bottle|Bouteille|Petits objets
plate|Assiette|Petits objets
bowl|Bol|Petits objets
book|Livre|Petits objets
card|Cartes à jouer|Petits objets
pot_|Pot|Petits objets
food|Nourriture|Petits objets
stairs|Escalier|Construction
ladder|Échelle|Construction
door|Porte|Construction
window|Fenêtre|Construction
roof|Toit|Construction
floor|Plancher|Construction
foundation|Fondation|Construction
pillar|Pilier|Construction
column|Colonne|Construction
beam|Poutre|Construction
wall|Mur|Construction
cube|Cube (à habiller)|Construction
walkway|Passerelle|Construction
bridge|Pont|Construction
tent|Tente|Bâtiments
cabin|Cabane|Bâtiments
shack|Cabane|Bâtiments
house|Maison|Bâtiments
tower|Tour|Bâtiments
building|Bâtiment|Bâtiments
workbench|Établi|Machines et outils
recycler|Recycleur|Machines et outils
research|Table de recherche|Machines et outils
vending|Distributeur|Machines et outils
slot_machine|Machine à sous|Machines et outils
generator|Générateur|Machines et outils
pump|Pompe|Machines et outils
crane|Grue|Machines et outils
pipe|Tuyau|Machines et outils
tank|Réservoir|Machines et outils
cart|Charrette|Véhicules
wagon|Wagon|Véhicules
train|Train|Véhicules
car|Voiture|Véhicules
truck|Camion|Véhicules
heli|Hélicoptère|Véhicules
road|Route|Routes et rails
rail|Rails|Routes et rails
trap|Piège|Clôtures et défenses
turret|Tourelle|Clôtures et défenses
ore|Minerai|Rochers et falaises
npc|Personnage|Personnages et animaux
scientist|Scientifique|Personnages et animaux
shark|Requin|Personnages et animaux
seagull|Mouette|Personnages et animaux
fish|Poisson|Personnages et animaux
'''.strip().split('\n')]
CHEMINS = [(r'/(trees|treessource|bushes|plants|overgrowth|v3_|field|grass)', 'Arbres et plantes'), (r'/(rock|cliff|cave|ice)', 'Rochers et falaises'), (r'/(boats?|ship|harbor|underwater|floating)', 'Mer et bateaux'), (r'/(roads|train_tunnels)', 'Routes et rails'),
           (r'/vehicle', 'Véhicules'), (r'/(npc|animals?|player)/', 'Personnages et animaux'), (r'/(building|structures|autospawn/(monument|decor|power))', 'Bâtiments'), (r'/light', 'Lumières et feux'), (r'/furniture', 'Meubles'), (r'/props/', 'Petits objets'), (r'/deployable/', 'Objets du joueur'), (r'/(fx|effects)/', 'Effets'), (r'/(clothes|clothing|weapons?|weapon mods|tools|ammo|food)', 'Équipement')]
PRECIS = [('wood', 'en bois'), ('metal', 'en métal'), ('stone', 'en pierre'), ('brick', 'en brique'), ('concrete', 'en béton'), ('rusty', 'rouillé'), ('vintage', 'd’époque'), ('broken', 'cassé'), ('hanging', 'à suspendre'), ('small', 'petit'), ('medium', 'moyen'), ('large', 'grand'), ('huge', 'très grand'), ('short', 'court'), ('tall', 'haut'), ('burnt', 'brûlé'), ('snow', 'neige'), ('dead', 'mort'), ('open', 'ouvert'), ('black', 'noir'), ('white', 'blanc'), ('red', 'rouge'), ('blue', 'bleu'), ('green', 'vert'), ('yellow', 'jaune'), ('corner', 'd’angle'), ('double', 'double'), ('spiral', 'en colimaçon')]
NOMS.sort(key=lambda l: -len(l[0]))   # le mot le plus précis d'abord : « workbench » avant « bench »
RX = [(re.compile(r'(?<![a-z])'+re.escape(k) if len(k) < 5 else re.escape(k)), f, r) for k, f, r in NOMS]
FEM = set("""passerelle croix falaise grotte palette barque bouée ancre corde voile bitte souche fougère herbe liane caisse clôture barricade grande ferraille épave ruine tombe statue lanterne torche bougie cheminée fumée lampe lumière chaise table armoire commode bibliothèque étagère bannière bâche horloge tasse bouteille assiette nourriture échelle porte fenêtre fondation colonne poutre tente cabane maison tour machine pompe grue charrette voiture route tourelle glace barre boîte borne rame poule botte plante butte citrouille boule scie hache pioche pelle lance épée machette valise viande affiche roue antenne installation cage trappe rampe gouttière corniche tôle vitre dalle plateforme barrière pièce habitation banque base enceinte façade station barge île eau mine camionnette marque terre pierre toile clé planche remorque mousse rose télévision caméra arme poubelle aire boutique ruche friandise bordure coque mouette bouilloire zone radio pile""".split())
FEMININ = {'petit': 'petite', 'moyen': 'moyenne', 'grand': 'grande', 'très grand': 'très grande', 'court': 'courte', 'haut': 'haute', 'rouillé': 'rouillée', 'cassé': 'cassée', 'brûlé': 'brûlée', 'mort': 'morte', 'ouvert': 'ouverte', 'noir': 'noire', 'blanc': 'blanche', 'bleu': 'bleue', 'vert': 'verte'}
def accorde(f, q):
    """« Petite caisse en bois », pas « Caisse petit en bois » : accord et place des mots."""
    q = [p for p in q if (f, p) not in (('Pierre', 'en pierre'), ('Briques', 'en brique'), ('Tronc', 'en bois'), ('Planches', 'en bois'))]; f = {('Minerai', 'en métal'): 'Minerai de métal', ('Minerai', 'en pierre'): 'Minerai de pierre'}.get((f, q[0] if q else ''), f); q = [p for p in q if not (f.startswith('Minerai de') and p.startswith('en '))]
    un = f.split()[0].lower(); fem = un in FEM; plu = un[-1] in 'sx' and un not in ('croix', 'bras', 'os', 'tapis', 'cactus', 'cargo', 'bois', 'panneaux')
    def a(p):
        if p.startswith(('en ', 'd’', 'à ', 'neige')): return p if p != 'neige' else 'sous la neige'
        p = FEMININ.get(p, p) if fem else p; return p+'s' if plu and p[-1] not in 'sx' else p
    av = [p for p in q if p in ('petit', 'grand', 'très grand')][:1]; ap = [a(p) for p in q if p not in av and p not in ('petit', 'grand', 'très grand')]; ap.sort(key=lambda p: not p.startswith('en '))
    if av and not f.startswith(('Petit', 'Grand')): t = a(av[0]); f = t[0].upper()+t[1:]+' '+(f[0].lower()+f[1:])
    return ' '.join([f]+ap)
# Mots entiers, regardés seulement quand la liste du dessus n'a rien donné : « nom du jeu | nom français | rubrique ». L'ordre de la liste décide quand plusieurs mots sont connus.
MOTS2 = {m: (f, r) for f, r, L in ((l.split('|')[1], l.split('|')[2], l.split('|')[0].split()) for l in '''
steeringwheel|Barre de navire|Mer et bateaux
steering|Volant|Machines et outils
sleepingbag|Sac de couchage|Meubles
sleeping|Sac de couchage|Meubles
seagull|Mouette|Personnages et animaux
mailbox mailboxes|Boîte aux lettres|Objets du joueur
planks plank|Planches|Construction
spikes spike|Pieux|Clôtures et défenses
collider colliders|Mur invisible|Autres
sphere safezonesphere volume|Zone invisible|Autres
moonshine still|Alambic|Machines et outils
kettle|Bouilloire|Petits objets
paper papers letter blueprint|Papiers|Petits objets
bigwheelbettingterminal|Borne de paris de la grande roue|Machines et outils
big_wheel bigwheel|Grande roue de casino|Machines et outils
chipstack chipstacks chip chips|Jetons de casino|Petits objets
thinbook|Livre fin|Petits objets
hangingsalmon salmon|Saumon|Personnages et animaux
hangingcatfish catfish|Poisson-chat|Personnages et animaux
cage|Cage|Tonneaux et caisses
chicken|Poule|Personnages et animaux
hay|Botte de foin|Petits objets
oar oars paddle|Rame|Mer et bateaux
coal charcoal|Charbon|Petits objets
bricks brick|Briques|Construction
fumes vent_fumes|Vapeur|Effets
lake|Lac|Autres
beech|Hêtre|Arbres et plantes
birch|Bouleau|Arbres et plantes
oak|Chêne|Arbres et plantes
pine pines|Pin|Arbres et plantes
douglas fir|Sapin|Arbres et plantes
palm|Palmier|Arbres et plantes
sapling seedling|Jeune pousse|Arbres et plantes
roots root|Racines|Arbres et plantes
trunk trunks|Tronc|Arbres et plantes
strangler fig|Figuier étrangleur|Arbres et plantes
ocotillo|Ocotillo (plante du désert)|Arbres et plantes
monstera|Monstera (grande feuille)|Arbres et plantes
bromeliad|Broméliacée|Arbres et plantes
orchid|Orchidée|Arbres et plantes
berrybush berry|Buisson à baies|Arbres et plantes
hura crepitans|Hura (arbre tropical)|Arbres et plantes
mauritia|Palmier des marais|Arbres et plantes
reed|Roseau|Arbres et plantes
hemp|Chanvre|Arbres et plantes
potato|Pomme de terre|Arbres et plantes
pumpkin|Citrouille|Arbres et plantes
corn|Maïs|Arbres et plantes
decorplant plant plants clump creeping|Plante|Arbres et plantes
seed seeds|Graines|Arbres et plantes
leaves leaf|Feuilles|Arbres et plantes
mound mounds formation|Butte de terre|Rochers et falaises
stalagmite stalagmites|Stalagmite|Rochers et falaises
icicles icicle|Stalactites de glace|Rochers et falaises
crystal crystals|Cristal|Rochers et falaises
snowballs snowball|Boule de neige|Petits objets
mussel mussels|Moules|Mer et bateaux
barnacle barnacles|Balanes|Mer et bateaux
handsaw saw|Scie|Équipement
hammer|Marteau|Équipement
shears|Cisailles|Équipement
hatchet axe|Hache|Équipement
pickaxe|Pioche|Équipement
rake|Râteau|Équipement
shovel|Pelle|Équipement
screwdriver|Tournevis|Équipement
spear|Lance|Équipement
longsword sword|Épée|Équipement
machete|Machette|Équipement
sulphur sulfur|Soufre|Petits objets
woodenshield shield|Bouclier|Équipement
cloth rags|Tissu|Petits objets
backpack|Sac à dos|Équipement
suitcase briefcase|Valise|Petits objets
swimwear suit costume mummywraps hat wearable torso legs head|Vêtement|Équipement
projectile projectiles predicted grenade cal|Projectile|Équipement
missile rocket|Missile|Équipement
mannequin|Mannequin|Décoration
frankensteins frankenstein monster|Monstre de Frankenstein|Personnages et animaux
ragdoll corpse|Corps|Personnages et animaux
horse|Cheval|Personnages et animaux
dog|Chien|Personnages et animaux
bear|Ours|Personnages et animaux
wolf|Loup|Personnages et animaux
worms worm|Vers|Personnages et animaux
egg eggs rustigeegg|Œuf|Petits objets
cake|Gâteau|Petits objets
meat|Viande|Petits objets
present|Cadeau|Petits objets
xmas|Décor de Noël|Décoration
poster posters|Affiche|Décoration
balloon|Ballon|Décoration
planter planters|Bac à plantes|Objets du joueur
cupboard|Armoire à outils|Objets du joueur
weaponrack rack|Râtelier|Meubles
counter kitchen|Meuble de cuisine|Meubles
oven stove|Four|Machines et outils
fridge refrigerator|Réfrigérateur|Machines et outils
bbq|Barbecue|Lumières et feux
sink|Évier|Meubles
bathroom toilet|Sanitaires|Meubles
tea|Service à thé|Petits objets
poker|Poker|Petits objets
engine|Moteur|Machines et outils
wheel tire tires|Roue|Machines et outils
elevator lift|Ascenseur|Machines et outils
satellite dish|Antenne parabolique|Machines et outils
electric electrical wiring substation|Installation électrique|Machines et outils
cable cables powerline|Câble électrique|Machines et outils
vent duct|Conduit d'air|Machines et outils
tube|Tube|Machines et outils
control panel panels|Panneau de commande|Machines et outils
computer monitor|Ordinateur|Machines et outils
accum accumulator|Accumulateur|Machines et outils
chimney|Cheminée d'usine|Bâtiments
scaffolding|Échafaudage|Construction
hatch|Trappe|Construction
stairwell staircase stair|Cage d'escalier|Construction
ramp|Rampe|Construction
gutter|Gouttière|Construction
awning canopy|Auvent|Construction
shutter shutters|Volet|Construction
cornice|Corniche|Construction
corrugated sheet|Tôle|Construction
plywood boarding|Contreplaqué|Construction
rebar|Fers à béton|Construction
glass|Vitre|Construction
tile tiles|Carrelage|Construction
slab slabs|Dalle|Construction
platform platforma|Plateforme|Construction
gate|Portail|Clôtures et défenses
barrier barriers embrasure|Barrière|Clôtures et défenses
corridor|Couloir|Bâtiments
room|Pièce|Bâtiments
dwelling|Habitation|Bâtiments
apartment apartments|Appartement|Bâtiments
bunker|Bunker|Bâtiments
silo|Silo|Bâtiments
supermarket|Supermarché|Bâtiments
bank|Banque|Bâtiments
casino|Casino|Bâtiments
office|Bureaux|Bâtiments
oilrig|Plateforme pétrolière|Bâtiments
launchsite|Base de lancement|Bâtiments
compound|Enceinte|Bâtiments
ziggurat|Ziggourat|Bâtiments
underwaterlab|Laboratoire sous-marin|Bâtiments
facade bld|Façade|Bâtiments
terminal station|Station|Bâtiments
well|Puits|Bâtiments
submarine|Sous-marin|Mer et bateaux
barge|Barge|Mer et bateaux
ferry|Ferry|Mer et bateaux
harbor|Port|Mer et bateaux
moonpool|Bassin de sous-marin|Mer et bateaux
island floatingcity|Île|Mer et bateaux
water|Eau|Autres
drain drainwall sewer|Égout|Routes et rails
tunnel tnl|Tunnel|Routes et rails
pavement|Trottoir|Routes et rails
path trail|Chemin|Routes et rails
intersection junction|Carrefour|Routes et rails
mine|Mine|Rochers et falaises
container|Conteneur|Tonneaux et caisses
box|Boîte|Tonneaux et caisses
van|Camionnette|Véhicules
sedan|Voiture|Véhicules
decal decals|Marque au sol ou au mur|Décoration
greeble greebles|Détail de façade|Construction
clutter pile|Tas d'objets|Ruines et débris
footstep footsteps|Bruit de pas|Effets
glow|Lueur|Effets
dirt terrain sand|Terre|Autres
stone|Pierre|Petits objets
jerrycan|Jerrican|Tonneaux et caisses
cobweb|Toile d'araignée|Décoration
knife cleaver|Couteau|Équipement
microwave|Micro-ondes|Machines et outils
speaker boombox radio connectedspeaker|Radio|Machines et outils
tray|Plateau|Petits objets
jar milkjar|Bocal|Petits objets
spanner wrench|Clé à molette|Équipement
surfboard boogieboard|Planche de surf|Petits objets
parasol|Parasol|Décoration
banana coconut apple|Fruit|Petits objets
trailer|Remorque|Véhicules
kapok schizolobium|Kapokier|Arbres et plantes
shrub|Arbuste|Arbres et plantes
moss|Mousse|Arbres et plantes
algae|Algues|Arbres et plantes
wheat|Blé|Arbres et plantes
rose|Rose|Arbres et plantes
plantpot|Pot de fleurs|Décoration
washingline|Corde à linge|Décoration
washingmachine|Machine à laver|Machines et outils
telephone phonebooth|Téléphone|Machines et outils
oldtv tv|Télévision|Machines et outils
cctv|Caméra de surveillance|Machines et outils
jackhammer chainsaw|Outil à moteur|Équipement
rifle shotgun smg pistol revolver rpg explosive|Arme|Équipement
landmine|Mine|Clôtures et défenses
turnstile|Tourniquet|Clôtures et défenses
binbag rubbish skip|Poubelle|Ruines et débris
ashtrayblack ashtrayred ashtrayyellow ashtray cigarette cigarettesscatter|Cendrier|Petits objets
hangar|Hangar|Bâtiments
shop marketplace|Boutique|Bâtiments
playground sandbox|Aire de jeux|Bâtiments
lorry|Camion|Véhicules
caboose workcart minecart|Wagonnet|Véhicules
beehive|Ruche|Objets du joueur
snowman|Bonhomme de neige|Décoration
candy cane chocolateegg|Friandise|Petits objets
cauldron cursedcauldron|Chaudron|Lumières et feux
hitchingpost|Barre d'attache pour chevaux|Objets du joueur
trough|Abreuvoir|Objets du joueur
excavator quarry mining|Excavatrice|Machines et outils
mattress oldsinglemattress|Matelas|Meubles
seat|Siège|Meubles
powerbox fusebox|Boîtier électrique|Machines et outils
kerb|Bordure de trottoir|Routes et rails
hull|Coque|Mer et bateaux
rig|Plateforme|Construction
'''.strip().split('\n')) for m in L}
ANGLAIS = {}   # nom français rendu par nomme : le même en anglais, rempli au passage
def rend(f, q):
    t = accorde(f, q); ANGLAIS[t] = nomme_en(f, q); return t
# les monuments du jeu : dossier et nom de fichier | français | anglais (les noms anglais sont ceux que le jeu affiche)
MONUMENTS = [(re.compile(a), b, c) for a, b, c in (l.split('|') for l in r"""xlarge/launch_site|Site de lancement|Launch Site
harbor/harbor_1|Port 1|Harbor 1
harbor/harbor_2|Port 2|Harbor 2
harbor/ferry_terminal|Terminal de ferry|Ferry Terminal
medium/apartments_complex|Quartier d'immeubles|Apartment complex
large/powerplant|Centrale électrique|Power Plant
large/trainyard|Gare de triage|Train Yard
large/water_treatment|Station d'épuration|Water Treatment Plant
large/airfield|Aérodrome|Airfield
large/military_tunnel|Tunnels militaires|Military Tunnels
large/excavator|Excavatrice géante|Giant Excavator Pit
medium/compound|Avant-poste|Outpost
medium/bandit_town|Camp des bandits|Bandit Camp
medium/nuclear_missile|Silo à missiles|Missile Silo
medium/junkyard|Casse automobile|Junkyard
medium/radtown_small|Égouts|Sewer Branch
roadside/radtown|Radtown, village irradié|Radtown
roadside/supermarket|Supermarché abandonné|Abandoned Supermarket
roadside/gas_station|Station-service|Oxum's Gas Station
roadside/warehouse|Avant-poste minier|Mining Outpost
offshore/oilrig_1|Grande plateforme pétrolière|Large Oil Rig
offshore/oilrig_2|Plateforme pétrolière|Oil Rig
arctic_bases/|Base arctique|Arctic Research Base
small/sphere_tank|Dôme|The Dome
small/satellite|Paraboles|Satellite Dish
small/stables_a|Écurie, ranch|Ranch
small/stables_b|Écurie, grande grange|Large Barn
small/mining_quarry_a|Carrière de soufre|Sulfur Quarry
small/mining_quarry_b|Carrière de pierre|Stone Quarry
small/mining_quarry_c|Carrière de métal de haute qualité|HQM Quarry
fishing_village/fishing_village_a|Grand village de pêcheurs|Large Fishing Village
fishing_village/|Village de pêcheurs|Fishing Village
cave/cave_large|Grande grotte|Large cave
cave/cave_medium|Grotte moyenne|Medium cave
cave/cave_small|Petite grotte|Small cave
swamp/swamp_c|Cabanes abandonnées|Abandoned Cabins
swamp/|Marais|Wild Swamp
jungle_ruins/jungle_ziggurat|Ziggourat de la jungle|Jungle Ziggurat
jungle_ruins/|Ruines de la jungle|Jungle ruins
military_bases/|Base militaire abandonnée|Abandoned Military Base
lighthouse/|Phare|Lighthouse
tiny/water_well|Puits|Water Well
ice_lakes/|Lac gelé|Ice Lake
underwater_lab/|Laboratoire sous-marin|Underwater Lab
power substations/|Poste électrique|Power substation
tunnel-entrance/|Entrée du métro|Train tunnel entrance
unique_environment/lake/|Lac naturel|Natural lake
unique_environment/oasis/|Oasis|Oasis
unique_environment/canyon/|Canyon|Canyon
unique_environment/jungle/|Marais de la jungle|Jungle swamp
autospawn/mountain/|Montagne|Mountain""".split('\n'))]
def monument(chemin):
    if not chemin.startswith('assets/bundled/prefabs/autospawn/'): return None
    for r, fr, en in MONUMENTS:
        if r.search(chemin):
            v = re.search(r'_([a-e])\.prefab$', chemin) if fr in ('Village de pêcheurs', 'Marais', 'Ruines de la jungle', 'Base militaire abandonnée', 'Puits', 'Laboratoire sous-marin', 'Entrée du métro', 'Lac naturel', 'Oasis', 'Canyon') else re.search(r'_(\d)\.prefab$', chemin) if fr in ('Lac gelé', 'Montagne') else re.search(r'_((?:easy|medium|hard|sewers_hard))\.prefab$', chemin) if 'rotte' in fr else None
            s = f" {v[1].upper()}" if v and len(v[1]) == 1 else {'easy': ' facile', 'medium': ' normale', 'hard': ' difficile', 'sewers_hard': ' et égouts'}[v[1]] if v else ''
            if fr == 'Poste électrique': s = (' grand' if '/big/' in chemin else ' petit')+' '+re.search(r'_(\d)\.prefab$', chemin)[1]
            e = s if s[1:2].isupper() or not s or s[1:].isdigit() else {' facile': ', easy', ' normale': ', normal', ' difficile': ', hard', ' et égouts': ' with sewers'}.get(s) or s.replace('grand', 'large').replace('petit', 'small')
            t = fr+s; ANGLAIS[t] = en+e; return t, 'Monuments'
    return None
def nomme(chemin):
    m = monument(chemin)
    if m: return m
    n = chemin.split('/')[-1].replace('.prefab', ''); n = n if n == 'boattownbarrel' else n.replace('boattown', '')
    for rx, f, r in RX:
        if rx.search(n):
            q = [p for k, p in PRECIS if re.search(r'(?<![a-z])'+k if len(k) < 6 else k, n) and p not in f][:2]; return rend(f, q), r
    e = [x for x in re.split(r'[^a-z]+', n.lower()) if x]; c = ['_'.join(e[i:i+2]) for i in range(len(e)-1)]+e; m = next((x for x in MOTS2 if x in c), None)
    if m: f, r = MOTS2[m]; q = [p for k, p in PRECIS if any(x.startswith(k) for x in e) and p not in f][:2]; return rend(f, q), r
    for rx, r in CHEMINS:
        if re.search(rx, chemin): return n.replace('_', ' ').replace('.', ' '), r
    return n.replace('_', ' ').replace('.', ' '), 'Autres'