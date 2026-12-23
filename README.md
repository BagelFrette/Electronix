# Électronix

Inventaire de composants électroniques, en app mobile : recherche, familles, kits, favoris, seuils de stock bas, import et export Excel.

Ce dépôt contient seulement le code. Il n'y a ni inventaire ni quantités ici : l'app démarre vide.

## Utilisation

1. Ouvre `index.html` dans un navigateur.
2. Touche « Importer un Excel » et choisis ton fichier. Il faut au moins une colonne « Composant » ; les colonnes « Quantité », « Référence », « Famille », « Kit », « Seuil », etc. sont reconnues si elles existent.
3. Modifie ton inventaire dans l'app. Chaque changement est enregistré.
4. Le menu ⋯ permet d'exporter un Excel à jour, ou d'en importer un autre. L'import ajoute les nouvelles lignes et met à jour celles que l'app reconnaît, y compris les quantités. Il ne supprime rien.

## Où sont les données

- **Ouverte depuis ce code**, l'app garde l'inventaire dans le navigateur utilisé. Il ne se synchronise pas entre appareils, et effacer les données du navigateur l'efface aussi : exporte un Excel de temps en temps.
- **Dans l'artifact claude.ai**, l'inventaire est dans la base de l'artifact, pas dans ce dépôt.

Le module Excel et les polices se chargent depuis Internet.

## Code

Tout est dans `index.html`, sans étape de build. Les icônes des familles et des pièces sont en pixel art : chaque dessin est une grille de caractères dans `GRIDS`.
