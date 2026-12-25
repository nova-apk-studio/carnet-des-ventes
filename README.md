# Le Carnet des Ventes

Suivi des ventes de bijoux du Crédit Municipal de Paris : catalogue, photos, poids d'or estimé, simulateur d'enchère.

## Sur ce PC

Double-cliquez sur **Lancer.cmd**. Aucune installation. La mise à jour se fait dans une seconde fenêtre (quelques minutes) ; rechargez la page quand elle se ferme.

## En ligne avec GitHub (mise à jour automatique chaque matin)

1. Créez un compte sur github.com et installez [GitHub Desktop](https://desktop.github.com).
2. GitHub Desktop : *File → Add local repository* → choisissez **ce dossier `APPLICATION_WEB`** → *create a repository* → *Publish repository*. Décochez *Keep this code private* (GitHub Pages gratuit exige un dépôt public). La branche doit s'appeler `main`.
3. Sur github.com, dans le dépôt : *Settings → Pages → Source* : **GitHub Actions**.
4. *Actions → Mise à jour des ventes → Run workflow*. L'adresse de l'application s'affiche à la fin.

Ensuite tout est automatique. Pour forcer une vente précise, saisissez son code (le nombre à la fin de son adresse) dans *Run workflow*.

**Public = visible par tous** : le code et les données de catalogue. Vos corrections, favoris, budgets et achats ne sont **jamais** envoyés : ils restent dans votre navigateur (*Réglages → Exporter mes données* pour les sauvegarder). Ceux saisis via Lancer.cmd et ceux saisis en ligne sont séparés ; passez par Exporter / Importer.

## Comment le poids d'or est estimé

1. **Déductions** : poids brut moins pierres (1 ct = 0,2 g), perles et boules (diamètre × densité), mouvement, cuir, autres métaux.
2. **Ratio habituel** du type d'article, calculé indépendamment.
3. **Cohérence physique** : fourchette et compatibilité avec le poids brut. Pour les pièces, le poids officiel est comparé au catalogue.

Ventes « Lots d'or » : la composition titre par titre écrite au catalogue est lue directement, et la somme des titres est comparée au poids du lot. Sans détail des pierres, un poids « brut » est diminué de 6 %.

Confiance *Basse* = à peser ou à regarder à l'exposition (filtre « À vérifier »). Ces contrôles partent tous du texte du catalogue : ils détectent les incohérences, ils ne remplacent pas la balance.

## Relecture par Claude ou ChatGPT

Dans la fiche d'un lot, les boutons ouvrent l'assistant avec la question préparée (aucune clé API). Collez la réponse dans la fiche : elle préremplit la correction, que vous validez vous-même.

## Modifier

| Quoi | Où |
|---|---|
| Un lot (catégorie, poids, note, budget) | fiche du lot → *Corriger / annoter* |
| Frais, marge, cours, platine | bouton *Réglages* |
| Règles de calcul | `js/engine.js` |
| Couleurs et style | haut de `css/style.css` |
| Heure de mise à jour | `.github/workflows/update.yml` |

## Si la collecte s'arrête

Le robot (`scripts/update.ps1`) lit les pages publiques de creditmunicipal.fr et les cours de rachat de changevivienne.com, sans les adresses interdites par leur `robots.txt`. Si l'un des sites change de présentation, les anciennes données sont conservées et la date « Dernière collecte » ou celle des cours cesse d'avancer.

## Installer sur le téléphone

Ouvrir le site en ligne, puis :
- Android (Chrome) : menu ⋮ > « Installer l'application » ou « Ajouter à l'écran d'accueil ».
- iPhone (Safari) : bouton Partager > « Sur l'écran d'accueil ».

Une connexion Internet reste nécessaire. Sur iPhone, l'application installée garde ses saisies à part de Safari.

## Montres, joaillerie, maroquinerie

Le robot suit aussi ces ventes, et garde les deux dernières ventes passées de chaque type comme références de prix.

Pour ces objets, la mise maximale vient du marché :
1. le « prix de revente constaté » saisi sur la fiche, moins les frais de revente (Réglages, 15 % par défaut), votre marge et les frais acheteur ;
2. sinon, la médiane des adjudications comparables (même marque, modèle, type et métal), moins votre marge.

Sans l'un ni l'autre, le lot est « À estimer au marché ». Les liens Chrono24, eBay et Vestiaire Collective aident à relever le prix ; l'application ne lit pas ces sites elle-même.

## Mode Live

- Sur téléphone, balayer vers la gauche pour le lot suivant, vers la droite pour le précédent.
- Le montant se saisit directement dans le cadre coloré, ou avec les boutons ±10 à ±1000.
- Le bouton « retour » du téléphone ferme l'écran ouvert (fiche, puis mode Live).
- « Adjugé à moi » enregistre le montant affiché ; « Adjugé à un autre » note que le lot est parti. Toucher à nouveau pour annuler.
- Saisir le « Budget max » de la vente : la dépense (frais compris) et le reste se mettent à jour.

Bouton « Mode Live » : les lots dans l'ordre de la vente, avec Précédent / Suivant (ou flèches du clavier) et un champ « Lot n° ».
Saisissez l'enchère en cours : le cadre est vert (rentable), ambre (limite) ou rouge (non rentable).

- **Automatique** : la mise maximale suit le cours de rachat du jour, moins les frais et votre marge.
- **Mon budget** : elle part de votre prix au gramme (Réglages, ou « Corriger / annoter » pour un lot).

## Mise à jour des cours

Dans Réglages :

- **Automatique** : cours relevés chaque jour sur changevivienne.com.
- **Semi-automatique** : choisissez un site, ouvrez-le, copiez la page, collez-la ; les tarifs lus sont proposés et ne s'appliquent qu'après votre validation. Vous pouvez ajouter d'autres sites.

Pièces et lingots : le robot relève leur cours de rachat sur changevivienne.com et acheter-or-argent.fr et garde le plus bas. Les bijoux au titre suivent changevivienne.com (l'autre site ne les cote pas).
