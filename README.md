# Électronix

Inventaire de composants électroniques, en app mobile : recherche, familles, kits, favoris, seuils de stock bas, import et export Excel.

Ce dépôt contient seulement le code. Il n'y a ni inventaire ni quantités ici : l'app démarre vide.

## Utilisation

1. Ouvre https://bagelfrette.github.io/Electronix/ (GitHub Pages, branche `main`). Sur iPhone : dans Safari, Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite l'app par son icône avant d'importer, car elle ne partage pas ses données avec Safari.
2. Touche « Importer un Excel » et choisis ton fichier. Il faut au moins une colonne « Composant » ; les colonnes « Quantité », « Référence », « Valeur / format », « Famille », « Kit », « Emplacement », « Seuil », etc. sont reconnues si elles existent.
3. Modifie ton inventaire dans l'app. Chaque changement est enregistré. Pour créer un kit : onglet Kits, « Nouveau kit », un nom, puis les pièces à cocher. Une pièce peut aller dans plusieurs kits, avec un nombre pour chacun, tant que le total ne dépasse pas son stock. Une « pièce de développement » (case à cocher dans sa fiche) n'est pas réservée : elle peut servir dans autant de kits que voulu. Dans l'Excel, la colonne Kit s'écrit « Horloge ×2; Robot ×1 ».
4. Le menu ⋯ permet d'exporter un Excel à jour, ou d'en importer un autre. L'import ajoute les nouvelles lignes et met à jour celles que l'app reconnaît, y compris les quantités. Il ne supprime aucun composant. Une case « Valeur », « Emplacement », « Kit » ou « Seuil » vide n'efface pas ce qui est dans l'app, sauf si la ligne porte l'ID d'un export.

## Où sont les données

- **Ouverte depuis ce code**, l'app garde l'inventaire sur l'appareil, dans le navigateur ou l'app installée. Il ne se synchronise pas entre appareils, et effacer les données du navigateur l'efface aussi : exporte un Excel de temps en temps.
- **Dans l'artifact claude.ai**, l'inventaire est dans la base de l'artifact, pas dans ce dépôt.

Le module Excel est dans `lib/` (SheetJS 0.18.5, licence Apache 2.0). Les polices se chargent depuis Google Fonts.

## Code

Tout est dans `index.html`, sans étape de build. Les icônes des familles et des pièces sont en pixel art : chaque dessin est une grille de caractères dans `GRIDS`.
