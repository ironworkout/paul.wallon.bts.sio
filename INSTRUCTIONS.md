# 🧸 INSTRUCTIONS — Championnat des Peluches

Document de travail à lire avant toute intervention sur ce dépôt.
Créé le **7 novembre 2026**, après une vérification complète du dépôt et du clone local (voir § 1).

---

## 1. Le dépôt (valeurs vérifiées, pas supposées)

| Élément | Valeur constatée le 7 nov. 2026 |
|---|---|
| Dépôt | `https://github.com/ironworkout/paul.wallon.bts.sio` |
| Visibilité | publique |
| Branches | `main` uniquement (branche par défaut) |
| Tête de `main` | voir `git log --oneline -1` (dernière vérification : 24 déc. 2026) |
| `index.html` | 81 418 octets, **1 249 lignes** (structure seule ; mise à jour du 24 déc. 2026) |
| `style.css` | 281 467 octets, **10 417 lignes** (feuille de style complète ; mise à jour du 24 déc. 2026) |
| `app.js` | 426 248 octets, **7 925 lignes** (application, script classique ; mise à jour du 24 déc. 2026) |
| Suite de tests | `cdf_format_test.js` → **277 réussis, 0 échec** |
| Taille du dépôt | ~11 Mo (dont 196 Ko de portraits joueurs dans `joueurs/`) |
| Build | **aucun** (pas de bundler) ; Node ne sert qu'aux tests |

Le dossier de travail doit être un clone de `main`. Il ne l'était pas au départ : il ne contenait qu'un
prototype de juin 2025 (index.html de 60 Ko, sans CDF ni LDC). Ce prototype a été archivé dans
`.freebuff/_ancien_proto_2025/` (dossier ignoré par git) avant d'installer le vrai clone.

Contrôle d'intégrité du clone : `git diff --stat origin/main` doit être vide.

---

## 2. Protocole avant d'écrire du code

À dérouler dans cet ordre, à chaque tâche :

1. **Suis-je dans le dépôt ?** `pwd`, `git remote -v`, `git status -sb`, `git log --oneline -1`.
   Si `fatal: not a git repository` → ne rien coder, localiser ou installer le clone d'abord.
2. **L'arbre est-il propre ?** `git status --porcelain` vide (sinon identifier ce qui traîne avant).
3. **Le clone est-il à jour ?** comparer `git hash-object <fichier>` au blob de `origin/main`.
4. **La base est-elle verte ?** `node cdf_format_test.js` **avant** toute modification.
5. **La fonctionnalité existe-t-elle déjà ?** grep des marqueurs précis avant d'écrire
   (ex. `data-theme`, `data-tab-link-footer="classement"`, `Blob`, `FileReader`, `medaill`).
6. **Les noms que je vais appeler existent-ils ?** grep des fonctions/ids concernés
   (`startCDFDraw`, `advanceLDCWinner`, `getSeasonTeamUniverse`…). Jamais de fonction inventée.
7. **Quelle est la cible exacte de l'édition ?** lire la fenêtre de lignes autour de l'ancre.
8. **Ai-je besoin de demander ?** seulement si l'action est destructive ou irréversible pour le dépôt
   (écraser un fichier local, réécrire l'historique, pousser). Sinon, avancer et annoncer l'hypothèse.

---

## 3. Règles de code

- **Le site est découpé en trois fichiers** : `index.html` (structure), `style.css` (styles), `app.js`
  (application). Ne pas réintroduire de bloc `<style>` ou `<script>` inline, ni de bundler : le dépôt
  reste sans build. `app.js` est un script classique, chargé sans `type="module"`, pour que les fonctions
  restent globales (attributs `onclick` du HTML, `cdf_format_test.js`).
- **Navigation par onglets** : liens `data-tab-link="ligue1|ligue2|ligue3|ldc|cdf|barrages|palmares|classement|joueurs"`,
  conteneurs `#<id>-content`, classe `.tab-content.active`, liens de pied de page `data-tab-link-footer`.
- **CSS** : réutiliser les variables déjà définies dans `:root` (`--bg-color`, `--card-bg`, `--text-color-dark`,
  `--border-color`, couleurs par onglet) au lieu de recoder des couleurs.
- **`.freebuff/` est ignoré par git** : ne jamais le committer (il contient aussi la sauvegarde de l'ancien prototype).
- **Pas de nouvelle image lourde non compressée** (le dépôt pèse déjà ~11 Mo).
- **`main` uniquement**, et **pas de `git push` sans demande explicite**.
- Ne pas casser les données existantes : toute évolution de structure (`cdfData`, `ldcData`, `seasons`,
  `palmarès`) doit rester lisible par les sauvegardes déjà présentes (migration douce).

---

## 4. Vérification obligatoire

```
node cdf_format_test.js
```

Doit finir par **`RESULTAT: 277 reussis, 0 echecs`** (référence du 24 déc. 2026).
À relancer après **toute** modification touchant CDF, LDC, classement, palmarès, saisons, logos,
l'effectif de base, les portraits des joueurs, les feuilles de match, l'édition des peluches ou le
découpage HTML/CSS/JS. Le test charge `app.js` et l'exécute dans un contexte simulé : il fournit
`googleAccessToken = 'fake-token'` mais **aucun `fetch`**, donc les appels Drive échouent silencieusement
et ne doivent jamais toucher le vrai Drive.

Ne jamais « faire passer » un test en l'affaiblissant : si une assertion casse, c'est le code qu'on corrige.

---

## 5. Modèle de données (vérifié dans le code et les tests)

- `cdfData = { participants, currentRound, rounds, champion, _trophyAwarded, seasons, active_season_id }`
  - `rounds[0]` 8es (6 matchs), `rounds[1]` quarts (3), `rounds[2]` demie **à 3 clubs**
    (`team1..team3`, `score1..score3`, `finalists`), `rounds[3]` finale.
  - Match : `{ team1, team2, score1, score2, winner }`.
  - Fonctions : `startCDFDraw`, `buildCDFDemies`, `resolveCDFDemies`, `advanceCDFWinner`,
    `updateCDFScore(round, idx, slot, value)`, `renderCDFBracket`, `populateCDF`.
- `ldcData` : même schéma, `rounds[0..4]` = 32es → Finale, `LDC_ROUND_NAMES` (5 tours),
  `LDC_TARGET_CLUBS = 32`, BYE résolu par `resolveLDCByeMatch`, `startLDCDraw`, `renderLDCBracket`,
  `advanceLDCWinner(round, idx, winner)`.
- Saisons par compétition : `seasons[]` + `active_season_id`, via `syncActiveCompSeason`,
  `loadCompSeason`, `ensureCompActiveSeason`, `deleteCompSeason` ; sélecteurs `#cdf-season-selector`
  / `#ldc-season-selector` (`data-comp`).
- `palmaresData[club] = { 'Ligue 1': n, 'Ligue 2': n, 'LDC': n, 'CDF': n }` ; `_trophyAwarded` évite le double comptage.
- Classement : `getClassementData()`, `sortClassementBy('official'|'total'|'Ligue 1'|…)`,
  `populateClassement()`, tableau `.classement-table`, cellule `.classement-total`.
- Ligues : `leagueDataStore.l1.teams`, `.l2.teams`, `.l3.clubs` ; saisons avec `fixtures[][]`
  (`{home, away, scoreHome, scoreAway}`) et `standings`. Le score d'un match de championnat L1/L2 se
  modifie dans la feuille de match (`saveLeagueMatchScoreFromSheet`, `matchSidesScored`,
  `matchScorersFilled` accepte `scorers: {}` pour un 0-0) ; `collectEditableMatches({ includeUnscored: true })`
  alimente le bouton « Afficher les matchs sans score » de l'onglet Joueurs (masqué par défaut,
  `playersUIState.showUnscored`). `CLUB_COLORS` / `clubColorFor(nom)` donnent la couleur d'équipe
  (repli stable par hash) utilisée par la variable CSS `--club-color` des halos de logos et d'avatars.
- Joueurs : `playersData = { players: [{ id, name, position: 'ATT'|'GB', clubId, photo, active, createdAt }], clubs }`,
  fichier Drive `peluches_joueurs.json` ; seuls `name`, `position` et `clubId` sont éditables dans la
  fiche (`savePlayerFromModal`) : plus de numéro, d'allure (`look`), de photo modifiable
  (sélecteur/URL) ni de statistiques manuelles. `normalisePlayersData` ignore les anciens champs
  Drive `number`, `look`, `statsOverride`, `seasonOverrides` (migration douce, sans réécriture).
  **Toutes les statistiques sont calculées automatiquement** depuis les résultats saisis en fin de
  match, saison par saison : `computePlayerStats({ comp, season, club })` regroupe les feuilles par
  couple `comp|seasonId` (championnat : `comp: 'all'` = L1 et L2 seulement ; les coupes ne passent
  que par `comp: 'cdf'` ou `'ldc'`), finalise chaque saison (`finalisePlayerRecord` : arrêts =
  `max(0, round(3,5 × matchs) − encaissés)`, `% arrêts`), puis additionne les saisons
  (`mergePlayerTotals` : total = somme des saisons, `% arrêts` recalculé sur le total). Plus de clean
  sheet. `playerSeasonAutoStats(playerId)` renvoie les entrées `{ comp, leagueLabel, seasonId,
  seasonName, stats }` de L1 (puis L2) où le joueur a joué ; la fiche peluche affiche les stats
  totales, « Statistiques par saison » en lecture seule et « Par match » (`collectPlayerMatchBreakdown`,
  matchs de championnat uniquement). Sur les matchs : `match.scorers` (buts), `match.assists`
  (passes), `match.keeperSaves` (arrêts par gardien et par match) et `match.keeperIds[clubId]`
  (gardien désigné pour ce match). `designatedKeeper(clubId, round, matchIndex, match)` est la source
  unique : `keeperIds`, sinon `keeperSaves`, sinon rotation `(round + matchIndex) % gardiens`.
  Fonctions : `computePlayerStats`, `playerStatsFor`, `playerSeasonAutoStats`,
  `playerPositionTag(position)` avec `PLAYER_POSITION_ICONS` (`ATT` = `fas fa-futbol` or, `GB` =
  `fas fa-hand-paper` teal), `collectPlayerMatchSheets`, `collectPlayerMatchBreakdown`,
  `freezeMatchScorers`, `savePlayersToDrive`, `openPlayerModal` / `savePlayerFromModal` /
  `archivePlayerFromModal`, `openScorersModal` / `saveScorersFromModal`, `designatedKeeper`,
  `TROPHY_BOOT_SVG` / `TROPHY_GLOVE_SVG` / `TROPHY_BOOT_ICON_SVG`, `renderPlayerFlops` (anti-trophées)
  et `buildActuItems` / `refreshActuTickers` (bandeaux L1-L2).
  Effectif de base (20 déc. 2026) : `DEFAULT_PLAYERS` = 48 joueurs (12 clubs L1/L2 × 1 GB + 3 ATT,
  sans numéro ni allure), `DEFAULT_PLAYER_CREATED_AT`, `buildDefaultPlayersData()` (ids stables
  `p_<nom>_<clubId>`), `mergeDefaultPlayers()` (fusion douce avec les joueurs Drive, sans écraser un
  joueur ni son archivage), `playerPhotoAlt(player)` (texte alternatif = nom du joueur, repli
  `embleme-peluche.svg` pour la photo). Les 48 portraits sont des WebP carrés 256 px (q80, 196 Ko au
  total) et ne sont plus proposés dans un sélecteur.
- Utilitaires : `showMessage(msg, durée, estErreur)`, `resolveLogoUrl(logo, label)`, `BASE_URL`, `FALLBACK_LOGO`,
  `clubMonogramDataUri(nom)`, `getClubLogo`, `getClubTrophiesHTML`, `getSeasonTeamUniverse`, `calculateStandings` ;
  Drive via `googleAccessToken` + `saveDataToDrive` / `saveCompToDrive(compId)` / `saveLDCToDrive`, protégé par `isSavingDriveData`.
- Logos : `resolveLogoUrl(logo, nom)` reste la source unique de l'écusson ; `resolveLogoFile(logo, nom)`
  donne le nom de fichier réellement utilisable (pour l'écriture et la roulette).
  - `LEGACY_LOGO_FILES` traduit les anciens noms des sauvegardes Drive : écussons PNG passés en WebP
    (`vafc.png` → `vafc.webp`, 13 entrées) et anciens noms disparus (`pu.png` → `peluches-united.svg`, etc.).
  - `L3_CLUB_CRESTS` associe chaque club de Ligue 3 à son écusson SVG, utilisé aussi quand la sauvegarde
    ne contient aucun logo : les quatre clubs n'affichent donc plus de monogramme par défaut.
  - `clubMonogramDataUri(nom)` reste le repli pour un club vraiment sans écusson (initiales dorées en SVG),
    et `FALLBACK_LOGO = 'embleme-peluche.svg'` le secours générique quand aucun nom n'est connu.
  - La roulette garde ses propres initiales dessinées en canvas si aucun fichier n'est résolu.
  - Le catalogue (`GITHUB_LOGOS_CATALOG`, 27 entrées) et les clubs L3 ne listent que des fichiers présents :
    un test vérifie que chaque fichier cité existe, dans le catalogue comme dans `LEGACY_LOGO_FILES`.
- Publicités (19 déc. 2026) : deux campagnes fictives dans `index.html` — `#pub-ligue1` (onglet Ligue 1),
  `#pub-apours-l2` (bandeau compact dans l'onglet Ligue 2), `#apours-tv-pub` (spot avant le pied de page)
  et `#footer-partenaires`. Styles dans le bloc « Régie publicitaire » en fin de `style.css` ;
  `openApoursTvOffer()` dans `app.js` affiche le message de plateforme fictive ; le prix « 0 € / mois »
  est un bouton qui appelle `openApoursTvBanana()` (« la banane de Petitpottame »). Visuels : `apours-tv.svg`
  (clair), `apours-tv-dark.svg` (sombre), `apours-tv-icon.svg` (icône) et `apours-tv-app.svg` (tuile).
  Neuf assertions de `cdf_format_test.js` vérifient les quatre SVG, les fonctions globales et le bouton 0 €.

---

## 6. Pièges connus

- Le classement d'une saison passée doit rester basé sur **son propre** univers de clubs
  (`getSeasonTeamUniverse`), jamais sur l'effectif actuel.
- Demie CDF = 1 match à **3 clubs** ; la finale se construit dès la saisie du 3e score.
- CDF : 12 clubs réels, aucun BYE ; LDC : complétée à 32 avec BYE résolus automatiquement.
- Drive : le sandbox de test fournit `googleAccessToken = 'fake-token'` sans `fetch` : ne jamais compter
  sur un succès Drive pendant les tests, et ne jamais déclencher d'écriture vers le vrai compte.
- Un match à égalité en CDF/LDC est aujourd'hui départagé **aléatoirement** (idée 1 de la feuille de route).
- Certaines cartes (`.cdf-match-card`) ont des couleurs codées en dur (blanc, `#f8f9fa`,
  `#f1f3f5`) : à convertir avant, ou pendant, la mise en place du mode sombre.
- Effectif de base : `normalisePlayersData()` ne fusionne pas les 48 joueurs de base (les tests
  l'utilisent sur des listes réduites) ; c'est `mergeDefaultPlayers()` qui le fait, après
  `rebuildClubRegistry()` dans `loadAllDataFromDrive()`. Un joueur Drive de même id garde la priorité
  (y compris `active: false`) et la fusion est idempotente.
- Statistiques des joueurs : aucune saisie manuelle n'est plus lue (les anciens `statsOverride` /
  `seasonOverrides` d'un fichier Drive sont ignorés sans être supprimés du fichier tant qu'un autre
  enregistrement n'a pas eu lieu). Un gardien ne reçoit que les matchs où `designatedKeeper` le
  désigne ; un attaquant cumule les buts de son club distribués par `distributeClubGoals` (ou
  `match.scorers` quand ils sont figés). Le total des buts de la feuille de match doit toujours
  égaler le score, sinon l'enregistrement est refusé ; pour un 0-0, `scorers: {}` suffit.
- Couleurs d'équipe : `CLUB_COLORS` couvre les 20 clubs connus ; un nom inconnu reçoit une couleur
  stable dérivée par hash. Le halo se pose avec `box-shadow: 0 0 0 2px var(--club-color), 0 0 18px …`
  sur les logos (`.team-logo--club`, `.matchday-team__logo`, `.scorer-side__logo`) et les avatars
  `.scorer-row .joueurs-avatar`.
- Feuille de match : le score d'équipe (champ `[data-side-score]`) n'existe que pour les matchs de
  championnat L1/L2 ; les coupes gardent l'affichage figé et leur logique de qualification/penalties.
- Total toutes saisons d'un gardien : chaque saison est finalisée séparément (arrêts estimés
  arrondis par saison), puis les saisons sont additionnées (`mergePlayerTotals`, total = somme des
  cartes de saison, `% arrêts` recalculé sur le total). C'est ce qui rend le total cohérent avec les
  cartes « Statistiques par saison ». Un joueur d'un club de L2 reste dans le périmètre L2 même si
  son nom apparaît dans d'autres vues.
- La règle globale `header { background-color: var(--primary-color); position: sticky; … }` s'applique
  à tous les `<header>` du site : tout en-tête de section ou de carte doit remettre
  `position: static; background: transparent; padding: 0; box-shadow: none;` (voir
  `.joueurs-podium__head`, `.flops-head`, `.player-modal-section__head`, `.scorer-side header`).
- Les textes éditables (nom du joueur, club) sont injectés via `escapeStandingsHTML`
  avant d'être concaténés dans du HTML.

---

## 7. Feuille de route et suivi

`AMELIORATIONS.md` contient 28 idées numérotées (1 à 23 + livrés hors feuille de route 24 à 28) ; les cases se cochent **uniquement** quand l'idée
est réellement implémentée et vérifiée. Ordre de travail recommandé (dépendances) :

1. Mode sombre (tokeniser les couleurs une fois pour toutes) — idée 9.
2. Prolongations + tirs au but en CDF/LDC — idée 1.
3. Calendrier aller-retour L1/L2 — idée 3.
4. Statistiques de saison par club (buteurs) — idée 2, dépend du moteur de match.
5. Tirage animé unifié CDF/LDC — idée 4.
6. Hall of Fame par saison — idée 7.
7. Export/import étendu — idée 8, format à figer en dernier.
8. Items rapides : filtre médaillés (5), lien de pied de page Classement (6).

Après chaque chantier : cocher l'idée concernée dans `AMELIORATIONS.md` et mettre à jour ce fichier
si une règle ou une valeur de référence change (nombre de tests, taille de `index.html`, tête de `main`).
