# 🧸 Championnat des Peluches

Simulateur de championnat de football de peluches : un site **statique**, sans build, sans dépendance,
où l'on saisit les scores et où le site calcule classements, tableaux à élimination directe et palmarès.

**Site en ligne :** <https://ironworkout.github.io/paul.wallon.bts.sio/> (GitHub Pages, branche `main`, racine du dépôt)

---

## Compétitions

Navigation par onglets, une page unique :

| Onglet | Contenu |
|---|---|
| Ligue 1 / Ligue 2 / Ligue 3 | Championnats avec saisie rapide de journée, classements (forme, flèches, série, courbe) et fiches club au clic |
| LDC | Coupe à 32 clubs (32es → finale), complétée à 32 par des BYE résolus automatiquement |
| CDF | Coupe à 12 clubs : 8es (6 matchs) → quarts (3) → demie **à 3 clubs** → finale |
| Barrages | Accession / maintien, avec échanges de places entre ligues et tirs au but interactifs |
| Palmarès | Trophées par club, Hall of Fame des saisons imprimable et records all-time |
| Classement | Classement général, triable (officiel, total, par compétition) |
| Joueurs | Effectif de 48 joueurs (portrait, nom, club, poste), statistiques calculées automatiquement par saison (L1 ou L2 selon l'équipe), fiches modifiables (nom, poste, club), feuilles de match (buteurs, passes, arrêts), Soulier d'Or et Gant d'Or, gardiens en vert / attaquants en or |

Saisons séparées pour la CDF et la LDC (sélecteur de saison par compétition).

En fin de saison, l’assistant vérifie les scores manquants, attribue le trophée du champion,
propose les montées/descentes, archive la saison et peut créer la suivante sans perdre l’historique.

## Effectif et photos des joueurs

L'onglet **Joueurs** démarre avec un effectif de base de **48 joueurs** : les 12 clubs de Ligue 1 et
Ligue 2, chacun avec un gardien et trois attaquants. Chaque joueur porte le
portrait de son doudou, recadré en carré 256 px dans `joueurs/` (WebP q80, nom kebab-case tiré du nom
du joueur, ex. `joueurs/barnabe-grizzli.webp`), et un nom choisi d'après l'apparence de la peluche
(couleur, animal, accessoire) : Barnabé Grizzli, Polo Manchot, Anselme Museau, Zébulon Zorg…

- `DEFAULT_PLAYERS` (dans `app.js`) décrit les 48 joueurs de base ; `buildDefaultPlayersData()` les
transforme en fiches joueurs et `mergeDefaultPlayers()` les fusionne avec le fichier Drive
`peluches_joueurs.json` sans jamais écraser un joueur enregistré (ni son archivage).
- La photo d'une peluche n'est plus modifiable depuis la fiche : le portrait existant reste affiché
  et une nouvelle peluche reçoit `embleme-peluche.svg`.
- Chaque portrait a pour texte alternatif le nom du joueur (« Barnabé Grizzli »).

### Modifier une peluche

- Chaque peluche s'ouvre au clic (ligne du tableau, podium, carte) dans la **Fiche de la peluche** :
  nom, poste et club (plus de numéro, d'allure ni de photo à changer), statistiques totales et bloc
  « Statistiques par saison » en lecture seule, puis « Par match » (24 derniers matchs, dont le crayon
  ouvre la feuille de match correspondante). Toutes les statistiques sont **calculées
  automatiquement** depuis les résultats des matchs de championnat : buts marqués pour les attaquants,
  buts encaissés et arrêts pour les gardiens. Chaque saison est calculée avec les matchs de Ligue 1 ou
  de Ligue 2 du club du joueur, puis les saisons s'additionnent (le % d'arrêts est recalculé sur le
  total). Aucune statistique ne se saisit à la main et le clean sheet n'existe plus ; les anciens
  champs Drive (`number`, `look`, `statsOverride`, `seasonOverrides`) sont ignorés.
- Repérage immédiat du poste : gardien en **vert/teal** avec l'icône de main (badge « Gardien »,
  anneau d'avatar, ligne de tableau teintée, fiche teal) et attaquant en **or** avec l'icône de ballon
  (badge « Attaquant », anneau d'avatar doré).
- La **Feuille de match** permet de saisir les buts et les passes par attaquant, ainsi que les arrêts
  du gardien qui joue (les autres gardiens sont marqués « Au repos (rotation) »). Le total des buts doit
  égaler le score de l'équipe. Le bouton « Ajouter une peluche » crée une nouvelle fiche ; « Archiver »
  la sort des effectifs actifs sans l'effacer.
- Tout est enregistré dans `peluches_joueurs.json` (joueurs) et dans les fichiers de compétition
  (matchs : `scorers`, `assists`, `keeperSaves`, `keeperIds` pour le gardien désigné), via Drive.
- Le Soulier d'Or et le Gant d'Or sont dessinés en SVG (médailles 200 × 200, rayons animés) ; une
  mini-icône de soulier accompagne le titre « Soulier d'Or » sous les classements L1/L2.

## Publicités fictives

Deux campagnes maison, intégrées à l’album et étiquetées « Pub » :

- **Ligue 1 Peluches** : encart dans l’onglet Ligue 1 (bandeau bleu nuit, trophée, scorebug
  « Valenciennes FC 1 — 1 PSG Peluches »), avec renvoi vers le classement et les clubs.
- **Apours TV**, la télé des ours (parodie de plateforme de streaming) : bandeau dans l’onglet
  Ligue 2, spot complet avant le pied de page (écran TV simulé, offre à 0 € payable en câlins)
  et pastille « Partenaires officiels » dans le pied de page. Le bouton « Essayer Apours TV »
  affiche un message : la plateforme est fictive. Le prix « 0 € / mois » est cliquable :
  il annonce que l’argent a été transféré dans « la banane de Petitpottame ».
- **Logos Apours TV** : `apours-tv-icon.svg` (pomme-ours croquée), `apours-tv.svg` (version
  claire), `apours-tv-dark.svg` (version sombre) et `apours-tv-app.svg` (tuile d’application).

## Lancer le site en local

Aucune installation ni build : `index.html` charge `style.css` et `app.js`, servis par n'importe quel
serveur statique.

```bash
python3 -m http.server 8000
# puis http://localhost:8000
```

Un serveur local est préférable à une ouverture directe du fichier (`file://`), qui bloque certaines
requêtes et la lecture des ressources audio.

## Tests

```bash
node cdf_format_test.js
```

Le script charge `app.js` (le JavaScript réellement servi par `index.html`) et l'exécute dans un contexte
simulé. Il vérifie aussi que `index.html` référence bien `style.css` et `app.js`, puis affiche :

```
RESULTAT: 277 reussis, 0 echecs
```

Il sort en **code 1** dès qu'une assertion échoue, et tourne automatiquement en CI
(`.github/workflows/tests.yml`) à chaque push et pull request sur `main`.
À lancer après toute modification touchant la CDF, la LDC, le classement, le palmarès, les saisons,
l'effectif de base, les portraits des joueurs, les feuilles de match, l'édition des peluches ou les logos.

## Structure du dépôt

```
index.html            # Structure de la page (81 Ko, 1 249 lignes)
style.css             # Feuille de style complète (281 Ko, 10 417 lignes)
app.js                # Application : données, rendus, Drive, roulette (426 Ko, 7 925 lignes)
cdf_format_test.js    # Suite de tests Node (277 assertions), charge app.js
illustrations/        # Affiche officielle 2026 (WebP 1392 et 800 px)
icons/                # Icônes d'écran d'accueil et favicons
joueurs/              # 48 portraits carrés des joueurs (WebP 256 px, kebab-case, 196 Ko)
favicon.ico           # Favicon multi-tailles
site.webmanifest      # Manifeste d'installation (nom court, couleurs, icônes)
AMELIORATIONS.md      # Feuille de route : 28 idées, cases cochées quand c'est fait
INSTRUCTIONS.md       # Consignes de travail : conventions, modèle de données, vérifications
VISUELS.md            # Direction artistique LDC/CDF et prompts des visuels à produire
.github/workflows/    # CI : tests à chaque push
*.webp / *.svg        # Écussons des clubs (WebP 256 px, SVG pour la L3), illustrations et logos Apours TV
teddy-crowd.jpeg      # Photo d'accueil d'origine (1536 × 1024), version WebP servie par la page
*.png                 # Visuels non convertis (photo teddy-shooting, OIP, logo L2)
*.mp3                 # Hymnes (ligue1.mp3, ligue2.mp3, ldc.mp3, hymne-cdf.mp3)
```

Deux pages annexes subsistent, non liées depuis `index.html` : `champions.html` (page historique) et
`dgfip.html` (guide de préparation d'entretien DGFiP, sans rapport avec le championnat).
Les anciens `style.css` et `app.js` orphelins (jamais chargés) ont été retirés le 7 nov. 2026 ; les
fichiers portant ces noms aujourd'hui sont les vrais fichiers de la page. `server.py`, `index2.html`,
`truc.html`, `envahissement.jpg` et le doublon `ligue3.mp3` ont aussi été retirés (l'historique git les conserve).

## Données et sauvegarde

- L'état vit en mémoire dans la page (`leagueDataStore`, `cdfData`, `ldcData`, `palmaresData`, saisons).
- La sauvegarde passe par **Google Drive** (`saveDataToDrive`, `saveCompToDrive`, `saveLDCToDrive`),
  après connexion (`googleAccessToken`), protégée par `isSavingDriveData`.
- Aucun fichier `data/*.json` n'est versionné : il n'existe pas de dossier `data/` dans ce dépôt.
- Les modifications de logos sont enregistrées puis poussées en ligne, et persistent au rechargement.

## Conventions de code

- **Trois fichiers séparés** : `index.html` (structure), `style.css`, `app.js`. Toute règle CSS va dans
  `style.css`, tout script dans `app.js` ; ne pas réintroduire de bloc `<style>` ou `<script>` inline.
- `app.js` est un **script classique** (pas un module ES) : les fonctions restent globales pour les
  attributs `onclick` / `onchange` du HTML et pour `cdf_format_test.js`.
- Réutiliser les variables CSS déjà définies dans `:root` plutôt que recoder des couleurs.
- Onglets : `data-tab-link="…"` / conteneurs `#<id>-content` / classe `.tab-content-active`.
- Ne jamais committer `.freebuff/` (ignoré par git).

## Feuille de route

Les idées d'évolution et leur avancement sont dans **[AMELIORATIONS.md](AMELIORATIONS.md)** ;
les consignes de travail (modèle de données, pièges, protocole de vérification) dans
**[INSTRUCTIONS.md](INSTRUCTIONS.md)**.

## Poids du dépôt

Les médias pèsent ~11 Mo : WebP pour les illustrations et les écussons, SVG pour la Ligue 3, MP3 pour les hymnes.
Les 48 portraits des joueurs (20 déc. 2026) pèsent 196 Ko (WebP 256 × 256 px, q80).
Les 6 illustrations ont été converties en WebP le 7 novembre 2026 (11,8 Mo → 0,7 Mo, −94 %).
Les 13 écussons PNG ont été convertis en WebP 256 px le 5 décembre 2026 (4 954 883 octets → 135 696 octets, −97 %).
L'affiche de clôture 2026 est livrée en deux tailles WebP (1392 px, 206 Ko ; 800 px, 59 Ko).
Les quatre déclinaisons du logo Apours TV (19 déc. 2026) pèsent 5,2 Ko à elles quatre.
La photo d'accueil d'origine `teddy-crowd.jpeg` (1536 × 1024) est versionnée en JPEG (165 Ko) ;
la page sert sa version WebP.
Toute nouvelle image doit arriver en WebP compressé (`cwebp -q 80`), jamais en PNG de plusieurs Mo.
