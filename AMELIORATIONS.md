# 🧸 Améliorations proposées — Championnat des Peluches

Liste d'idées pour faire évoluer le projet, classées par thème et par impact/effort.

**Légende** : ✅ = fait et vérifié. Dernière vérification : **24 décembre 2026**. Les chiffres cités
(nombre de lignes des fichiers, nombre d'assertions des tests) sont ceux mesurés à cette date.
Une case ne se coche que si l'idée est réellement implémentée **et** vérifiée.

---

## 🎯 Priorité haute — fonctionnalités de jeu

### 1. Matchs avec prolongations et tirs au but en CDF/LDC
Actuellement, un match à égalité est départagé par tirs au but *aléatoires*.
- **Idée** : ajouter un mini-écran « Prolongations + Tirs au but » avec des boutons (ex. tir de chaque équipe, penalty raté/réussi).
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐⭐ (le suspense du jeu !)
- [ ] **Statut (7 nov. 2026)** : partiel. Le pile ou face est remplacé par une **séance de tirs au but simulée**
  (`simulatePenaltyShootout` : 5 tirs par équipe puis mort subite), avec un score réel enregistré
  (`penaltyScore1` / `penaltyScore2`) et affiché sur la carte (« aux tirs au but (4-3) »).
  La demie CDF à 3 clubs n'est plus départagée au hasard non plus (ordre du tirage conservé à égalité parfaite).
  Reste à faire : le mini-écran interactif « tir par tir » (le modèle existe dans les barrages).

### 2. Statistiques de saison par club (meilleur buteur, passeurs)
- **Idée** : pour chaque match saisi, demander les buteurs et ajouter un classement des buteurs dans chaque ligue (comme un Soulier d'Or des Peluches).
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐
- [x] **Statut (11 nov. 2026)** : onglet **Joueurs** livré — fiches joueurs avec photo, buteurs saisis match par match
  (2 buts pour l’un, 1 pour un autre, 0 pour le troisième), arrêts des gardiens calculés (`3,5 × matchs − buts encaissés`),
  filtres compétition/saison/club, fiche joueur, Soulier d'Or sous les classements L1/L2.
  Tout passe par Drive (aucun export fichier) : les feuilles de match sont regroupées par saison
  avec un sélecteur de saison et un compteur de matchs à renseigner par saison.
  Ajout d'un **Mur de la honte** (Savate de Plomb, Gant de Beurre) et de **bandeaux d'actus aléatoires**
  avec statistiques commentées en Ligue 1 et Ligue 2.

### 3. Calendrier complet en aller-retour
La L1/L2 semblent générer des journées de championnat ; vérifier que chaque équipe joue bien un aller **et** un retour (aller-retour), et afficher les résultats sur les deux journées.
- **Effort** : faible à moyen · **Impact** : ⭐⭐⭐⭐

### 4. Tirage CDF/LDC avec boules animées (comme la L3)
La L3 a une superbe **roulette canvas animée** ; le tirage CDF est automatique (texte) et le tirage LDC utilise des boules simples. On pourrait unifier l'expérience avec l'animation de la roulette.
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐

---

## 🏆 Palmarès & Classement

### 5. Filtre « seulement les médaillés » dans le Classement
- **Idée** : un bouton/checkbox pour n'afficher que les clubs ayant au moins 1 trophée (actuellement tout le monde apparaît, même avec 0).
- **Effort** : très faible · **Impact** : ⭐⭐⭐⭐

### 6. Lien vers le Classement dans le footer
Les autres onglets ont un lien `data-tab-link-footer` ; le Classement n'en a pas encore.
- **Effort** : très faible · **Impact** : ⭐⭐

### 7. Historique des champions par saison (Hall of Fame)
- **Idée** : dans le Palmarès, un sous-bloc listant, saison par saison, le champion L1, L2, LDC, CDF (avec logos).
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐ (très fun à regarder)

### 8. Export / import du palmarès en JSON manuellement
Un bouton « Exporter JSON » qui télécharge le palmarès (et un « Importer ») pour sauvegarder en local en plus de Drive.
- **Effort** : faible · **Impact** : ⭐⭐⭐

---

## 🎨 UI / UX

### 9. Mode sombre général
Le site est clair avec quelques sections sombres (palmarès). Un bouton bascule clair/sombre apporterait une vraie cohérence visuelle.
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐

### ✅ 10. Animations de célébration améliorées (confettis sur les trophées)
La DNCG utilise déjà des confettis ; on pourrait déclencher un **lâcher de confettis** à chaque trophée remporté (fin de saison, champion CDF/LDC).
- **Effort** : faible · **Impact** : ⭐⭐⭐
- [x] **Fait et vérifié (7 nov. 2026)** : `launchConfetti(trophyType)` avec une palette par compétition
  (`CONFETTI_PALETTES`) est appelée à l'attribution du trophée en Ligue 1, Ligue 2, CDF et LDC.
  CSS `.confetti` + `@keyframes confetti-fall` en place, réutilisés de l'ancienne section DNCG.

### 11. Sons / hymnes pour CDF et LDC
Il y a des hymnes pour L1 et L2 (`ligue1.mp3`, `ligue2.mp3`) ; l'hymne L3 a été supprimé (fichier introuvable) et le doublon `ligue3.mp3` a été retiré du dépôt le 7 nov. 2026.
- **Effort** : faible · **Impact** : ⭐⭐⭐
- [x] **Statut (7 nov. 2026)** : `ldc.mp3` (1 Mo) est désormais **joué par l'onglet LDC** — bouton « Hymne LDC »
  (`data-league-audio="ldc"`) et `<audio id="audio-ldc" src="ldc.mp3" loop preload="none">`, sur le modèle de L1 et L2.
  `champions.html` garde son propre lecteur.
- [x] **Statut (14 nov. 2026)** : bouton « Hymne CDF » dans l'onglet CDF (`data-league-audio="cdf"`)
  et `<audio id="audio-cdf">` branchés, lecture uniquement au clic. Une **fanfare originale de 35 s**
  (cuivres, timbales, caisse claire) a été composée et livrée dans `hymne-cdf.mp3` : l'hymne officiel
  reste une œuvre protégée, ce n'est donc pas l'enregistrement officiel.

### 12. Page mobile : défilement horizontal du tableau CDF
Vérifier que le bracket CDF/LDC (qui utilise `overflow-x: auto`) soit bien utilisable sur téléphone (déjà stylé, à tester).
- [ ] **Statut (7 nov. 2026)** : des ajustements mobiles ont été ajoutés (bloc `@media (max-width: 768px)` :
  bracket plus compact, tableaux de classement en 0,78 rem, modales scrollables à 88 vh) ;
  il reste à valider le rendu sur un vrai tél.

---

## 🛠️ Technique / robustesse

### ✅ 13. Découper le fichier `index.html` (17 038 lignes avant découpage)
Tout était dans un seul fichier (HTML + CSS + JS). Le découper en `style.css`, `app.js` et `index.html` réduit le risque de bugs et facilite la maintenance.
- **Effort** : élevé · **Impact** : ⭐⭐⭐⭐ (qualité de code)
- [x] **Fait et vérifié (5 déc. 2026)** : `index.html` ne garde que la structure (1 152 lignes, 73 Ko),
  le CSS est dans `style.css` (8 122 lignes) et le JavaScript dans `app.js` (7 416 lignes), chargé en
  script classique pour conserver les fonctions globales. Extraction sans changement de comportement :
  les 195 assertions passent, `index.html` est vérifié par les tests. Les ~165 lignes de JavaScript et ~55 lignes
  de CSS du rendu de la « Base des clubs » (onglet supprimé, `#base-clubs-grid` absent du DOM) ont été
  retirées, avec la modale de promotion restée sans appelant (158 lignes de JS, 17 de HTML, 8 règles CSS) ;
  `baseClubsData` reste, comme archive d'historique.

### ✅ 14. Créer un `.gitignore` avec `.freebuff/`
Le dossier `.freebuff/` (base de données interne de l'app) apparaît constamment en untracked. L'ajouter au `.gitignore` éviterait tout risque de le committer par erreur.
- **Effort** : très faible · **Impact** : ⭐⭐⭐
- [x] **Fait et vérifié (7 nov. 2026)** : `.gitignore` présent et suivi par git ; il ignore `.freebuff/`,
  `.DS_Store`, `Thumbs.db`, `*.tmp` et `*.log`.

### 15. Centraliser les données des équipes
Les clubs sont définis dans plusieurs endroits (données initiales, base clubs, GitHub logos). Une source de vérité unique (un seul objet `teams` par ligue + fallback logos GitHub) simplifierait les ajouts/suppressions.
- **Effort** : moyen · **Impact** : ⭐⭐⭐

### 16. Tests automatisés plus complets
Le fichier `cdf_format_test.js` teste déjà la CDF et le Classement. Étendre aux saisons (création, switch, suppression, migration) et à la LDC sécuriserait les évolutions futures.
- **Effort** : faible · **Impact** : ⭐⭐⭐⭐
- [ ] **Statut (20 déc. 2026)** : partiellement fait. La suite compte désormais **220 assertions**
  (et non 26) et couvre la CDF, la LDC (tirage, BYE, vainqueurs, trophée), le Classement, le tri,
  les swap, le catalogue de logos et l'univers des saisons passées. Restent à couvrir : création,
  bascule, suppression et migration d'une saison.

### 17. Gestion d'erreur Drive plus douce
Quand la session Drive expire, tout est protégé par des messages — mais les boutons restent actifs. Une déconnexion auto plus visible (ex. overlay) améliorerait l'expérience.
- **Effort** : faible · **Impact** : ⭐⭐⭐

---

## 🚀 Idées « ambitieuses » (au-delà du scope actuel)

### 18. Simulation automatique des matchs (IA)
Un bouton « Simuler la journée » qui génère des scores aléatoires réalistes (pondérés par la force des équipes) pour jouer toute une saison en quelques clics.
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐⭐ (transformerait le site en vrai simulateur)

### 19. Multijoueur / partage
Un lien public de lecture seule (ou édition partagée) pour montrer le championnat à des amis sans leur donner l'accès Drive.
- **Effort** : élevé · **Impact** : ⭐⭐⭐⭐

### 20. Génération d'un récapitulatif de fin de saison
Un « Journal de la saison » auto-généré : classements finaux, champions, meilleurs buteurs, montées/descentes, en mode récap imprimable.
- **Effort** : moyen · **Impact** : ⭐⭐⭐⭐

---

## ✅ Livrés hors feuille de route (5 déc. 2026)

### 21. Alléger les écussons PNG
Les 13 écussons PNG pesaient 4 954 883 octets (jusqu'à 1 051 201 pour `As_doudou_c.png`) et bloquaient le chargement mobile.
- **Fait et vérifié** : conversion en WebP 256 px (135 696 octets, −97,3 %), noms `.png` → `.webp` dans le
  catalogue, les données initiales et les tribunes. `LEGACY_LOGO_FILES` traduit les anciens noms encore
  présents dans les sauvegardes Drive, donc aucune sauvegarde ne casse.

### 22. Créer les écussons des clubs de Ligue 3
Peluches United, FC Doudou, Oursons FC et Nounours SC n'avaient aucun fichier d'écusson (monogrammes).
- **Fait et vérifié** : quatre écussons SVG dessinés (2 à 3 Ko chacun), déclarés dans `GITHUB_LOGOS_CATALOG`
  et dans les données initiales. `L3_CLUB_CRESTS` les applique aussi aux sauvegardes Drive sans logo,
  donc les monogrammes disparaissent partout. `champions.html` suit la conversion WebP.

## ✅ Livrés hors feuille de route (19 déc. 2026)

### 23. Intégrer des publicités fictives Ligue 1 et Apours TV
Deux campagnes maison dans le ton du site : un encart pour la Ligue 1 dans son onglet et une plateforme
de télé fictive, Apours TV, « l'Apple TV des ours ».
- **Fait et vérifié** : encart « Ligue 1 Peluches » dans l'onglet Ligue 1 (bandeau bleu nuit, trophée,
  scorebug, lien vers le classement et les clubs) ; bandeau Apours TV dans l'onglet Ligue 2 ; spot complet
  avant le pied de page (écran TV simulé, offre à 0 € payable en câlins, bouton qui affiche un message de
  plateforme fictive) ; pastille « Partenaires officiels » dans le pied de page. Logo pomme-ours croquée
  en quatre déclinaisons SVG (5,2 Ko au total) : icône, version claire, version sombre et tuile
  d'application. Rendus contrôlés à 1440 px et 390 px, console vide, 200 tests OK.

## ✅ Livrés hors feuille de route (20 déc. 2026)

### 24. Photos et noms des 48 joueurs peluches
Les photos des doudous prises par Paul (48 images) donnent un visage et un nom à l'onglet Joueurs.
- **Fait et vérifié** : 48 portraits carrés 256 px recadrés et convertis en WebP (`joueurs/<slug>.webp`,
  196 Ko au total) ; 48 noms drôles tirés de l'apparence de chaque doudou (Barnabé Grizzli, Polo Manchot,
  Zébulon Zorg, Anselme Museau…) ; effectif de base de 12 clubs de L1/L2 × 4 joueurs (1 gardien, 3
  attaquants) chargé au démarrage et fusionné sans perte avec Drive ; portraits ajoutés au sélecteur
  « Photo du joueur » ; textes alternatifs « Nom, allure du doudou » ; rendus contrôlés à 1440 px et
  390 px (0 débordement, filtres et fiche joueur OK), 220 tests OK.

## ✅ Livrés hors feuille de route (23 déc. 2026)

### 25. Modification des peluches, trophées redessinés et caractère de l'UI
Paul a demandé de remplacer les logos « Gant d'Or » et « Soulier d'Or », de pouvoir tout modifier sur
une peluche (nom, stats, stats par match…) et de donner plus de caractère à l'interface.
- **Fait et vérifié** : fiche « Fiche de la peluche » complète (identité, photo ou URL, allure, 6 stats
  manuelles avec retour au calcul par match, 24 derniers matchs avec accès direct à la feuille) ;
  feuille de match enrichie (buts et passes par attaquant, arrêts du gardien qui joue, gardiens au
  repos, contrôle du total des buts) ; nouvelle peluche et archivage ; trophées SVG 200 × 200
  (soulier à crampons et étoile, gant de gardien à sangle) avec rayons animés et mini-icône Soulier
  d'Or sous les classements ; onglet Joueurs habillé (hero, cartes chiffrées, podiums or/teal,
  tableau navy/or, badges maillot, couronne du leader, modales navy/or, responsive). Gardien désigné
  stable par match (`keeperIds` / `keeperSaves` prioritaires sur la rotation), lignes et podiums
  accessibles au clavier, textes éditables échappés. 247 tests OK, rendus contrôlés à 1440 px et
  390 px (0 débordement horizontal). Poussé sur `main` (commit `1267b5b`).

## ✅ Livrés hors feuille de route (24 déc. 2026)

### 26. Prix 0 € d'Apours TV et photo teddy-crowd
- **Fait et vérifié** : le prix « 0 € / mois » du spot Apours TV devient un bouton cliquable ; au clic,
  le bandeau annonce que l'argent a été transféré dans « la banane de Petitpottame ». La photo
  `teddy-crowd.jpeg` (original 1536 × 1024, 165 Ko) entre dans le dépôt à côté de sa version WebP.
  251 tests OK.

### 27. Scores dynamiques par journée, stats par saison, champs modernisés et halos d'équipe
- **Fait et vérifié** : score d'équipe éditable directement dans la feuille de match pour le championnat
  L1/L2 (la cible des buts, le total saisi, le classement et la saisie rapide suivent ; les coupes
  gardent leur logique de qualification/penalties) et bouton « Afficher les matchs sans score » dans
  « Feuilles de match » pour saisir un score depuis l'onglet Joueurs ; sur la fiche peluche,
  « Statistiques · total » + nouveau bloc « Statistiques par saison » (`seasonOverrides`, sous-total
  par saison, total ajusté en direct ou forcé à la main, bouton « Auto » par saison) ; champs de
  saisie modernisés (fond doux, coins arrondis, chevron custom pour les listes, flèches numériques
  masquées) ; logos d'équipe agrandis et cerclés d'un halo à la couleur du club (`CLUB_COLORS` +
  repli stable par hash) dans le calendrier L1/L2, la saisie rapide, la feuille de match et les
  avatars des joueurs. 272 tests OK, rendus contrôlés à 1440 px et 390 px.

### 28. Fiches peluches simplifiées, stats 100 % calculées par saison et gardiens distincts
- **Fait et vérifié** : suppression du numéro de joueur et du champ « allure de la peluche » (et du
  sélecteur / champ URL de photo : le portrait existant reste affiché, une nouvelle peluche prend
  `embleme-peluche.svg`) ; suppression du clean sheet et de toute la saisie manuelle des stats
  (`statsOverride`, `seasonOverrides`) : tout est calculé depuis les résultats saisis en fin de match,
  saison par saison, dans le championnat du club du joueur (Ligue 1 ou Ligue 2) — buts marqués des
  attaquants, buts encaissés et arrêts des gardiens, total = somme des saisons ; filtre « Compétition »
  renommé « Championnat (L1/L2) » (les coupes restent accessibles par filtre explicite) ; le gardien
  devient reconnaissable d'un coup d'œil : vert/teal et icône de main (badge de poste, anneau
  d'avatar, ligne de tableau teintée, podiums, flops, héros et cartes de stats de la fiche, cartes de
  saison, panneau gardien de la feuille de match) contre l'or et l'icône de ballon pour l'attaquant.
  Anciens champs Drive ignorés sans migration. 277 tests OK, rendus contrôlés à 1440 px et 390 px.

---

*Fichier généré pour servir de feuille de route. Les items sont classés par ordre d'impact décroissant dans chaque section — à toi de choisir ce qui te tente !*
