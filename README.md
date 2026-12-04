# IUT de Meaux : visualisation 3D tactile

Vue 3D de l'IUT et de son quartier, au rendu blanc et gris sur fond sombre, faite pour un grand écran tactile.

## Utiliser la version finale (sans internet)

1. Copier le dossier `dist` sur le PC relié à l'écran.
2. Double-cliquer sur `Lancer-plein-ecran.bat` (plein écran verrouillé avec Edge ; Alt+F4 pour quitter).
   On peut aussi ouvrir `index.html` dans Chrome ou Edge, puis appuyer sur F11.

## Gestes

- Un doigt : tourner autour du site.
- Deux doigts : zoomer et se déplacer.
- Toucher un bâtiment : il passe en bleu et son numéro s'affiche.
- Double toucher : retour à la vue d'accueil.

## Touches (tests)

| Touche | Effet |
|---|---|
| R | Vue d'accueil |
| I | Rejouer l'apparition |
| F | Plein écran |
| D | Infos techniques (images/s, qualité, identifiant du bâtiment touché) |
| Q | Changer le niveau de qualité |

Paramètres d'adresse : `?q=ultra`, `haute`, `moyenne`, `basse` ou `minimale` fixe la qualité ; `?debug` affiche les infos techniques.

## Développement

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # produit dist/index.html (un seul fichier, environ 1 Mo)
npm run data     # retélécharge les données IGN dans src/data/site.json
```

- `src/config.js` : couleurs, fondu, caméra, bâtiments de l'IUT (identifiants IGN) et styles de façade
  (hauteur des étages, taille des fenêtres, acrotère).
- `src/data/extras.js` : parking, parvis, place de Valmy, arbres, lampadaires, équipements de toit,
  auvent d'entrée et passage piéton, relevés sur la photo aérienne.
- `tools/ref/` : photo aérienne de référence (non utilisée par l'application).

## Sources

- Bâtiments, rues, voie ferrée, eau : IGN, BD TOPO®, Licence Ouverte Etalab 2.0.
- Repérage du parking, des arbres et des toits : IGN, BD ORTHO®, Licence Ouverte Etalab 2.0.
- Style des façades : vues de rue Mapillary (CC BY-SA), consultées comme repère, non intégrées à l'application.
- Logo : Université Gustave Eiffel (fichier officiel, non modifié).
- Police : Figtree (Erik Kennedy, SIL Open Font License 1.1), proche de TT Norms, la police de la charte UGE.
