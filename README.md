# Électronix

Inventaire de composants électroniques, en app mobile : recherche, familles, kits, favoris, seuils de stock bas, import et export Excel.
L'app est publiée comme artifact claude.ai. Les composants sont dans la base de l'artifact, pas dans ce dépôt.

## Fichiers

- `index.html` : la page.
- `js/app.js` : l'app (vues, feuilles, écritures, Excel).
- `js/icones.js` : icônes pixel des familles et icônes au trait.
- `js/ds.js`, `css/ds.css`, `fonts/` : design system « Mon budget perso », repris tel quel. Seul changement : la nuit s'active avec `data-night`.
- `css/tokens.css` : généré depuis `outils/tokens.json` par `node outils/tokens-css.mjs`.
- `css/app.css` : les composants propres à Électronix, faits avec les tokens.

Il n'y a pas d'étape de build. Ouverte hors de claude.ai, la page affiche un message à la place de l'inventaire, car la base n'y est pas disponible.

## Humeur du perso

| Humeur | Stock |
| --- | --- |
| Rayonnant | aucun composant bas ni épuisé |
| Content | 1 à 3 composants bas |
| Neutre | plus de 3 composants bas |
| Inquiet | 1 à 3 composants épuisés |
| Malade | plus de 3 composants épuisés |
