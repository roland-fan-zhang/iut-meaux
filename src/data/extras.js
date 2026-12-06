// Éléments absents de la BD TOPO, relevés sur la photo aérienne de l'IGN (BD ORTHO®)
// et sur des vues de rue publiques (Mapillary). À affiner avec les photos du site.
// Coordonnées en mètres : x vers l'est, y vers le nord, même origine que site.json.

export const EXTRAS = {
  parkings: [
    {
      name: "Parking de l'IUT",
      polygon: [[-40.5, 35], [-1, 35], [-1, 3], [-40.5, 3]],
      // Rangées de places : côté ouvert sur l'allée (from → to), profondeur vers le fond de la place
      // (+ vers le nord, − vers le sud), nombre de places.
      rows: [
        { from: [-37.5, 26.5], to: [-8, 26.5], depth: 5.5, count: 13 },
        { from: [-39.3, 22], to: [-8, 22], depth: -5, count: 14 },
        { from: [-39.3, 12], to: [-8, 12], depth: 5, count: 14 },
      ],
    },
  ],

  plazas: [
    // Parvis entre le parking et le navire, qui passe sous la passerelle et rejoint l'allée au sud.
    {
      name: 'Parvis',
      pedestrian: true, // zone piétonne : aucune voiture n'y circule
      polygon: [
        [-1, 35.5], [14.2, 35.5], [9.9, -15.6], [10.1, -23.3], [11.2, -41], [-2.3, -41], [-2.3, -32.5],
        [-2.8, -25.7], [2.2, -25.4], [1.9, -19.4], [-10.5, -20.2], [-11, -9], [-1, -9],
      ],
    },
    { name: 'Place de Valmy', polygon: [[-50, -41], [2, -41], [2, -62], [-50, -62]] },
  ],

  lawns: [
    { name: 'Pelouse du parking', polygon: [[-18, 3], [-2, 3], [-2, -3], [-18, -3]] },
    // Cour est : bande de pelouse le long du bâtiment voisin, coin nord coupé.
    { name: 'Pelouse de la cour est', polygon: [[34.57, -4.1], [35.51, -2.9], [40.95, -2.9], [43.06, -38.5], [35.89, -38.5]] },
  ],

  // Cour est, entre le navire et le bâtiment voisin, relevée sur une photo à 360° : sol coulé
  // (même gris que le parvis), pelouse bordée le long du voisin avec arbres et tables de pique-nique,
  // bancs tournés vers le navire, lampadaires à chapeau plat, portail au nord (vers la cour de service),
  // muret surmonté d'une grille au sud. La photo donne ~18 m entre les façades, les contours IGN
  // n'en laissent que 13,3 : les positions en travers sont ramenées à cette largeur, celles le long
  // de la cour (37 m du portail au muret) sont celles de la photo.
  courts: [
    {
      name: 'Cour est',
      polygon: [[27.83, -38.5], [28.34, -31.84], [28.54, -26.34], [28.24, -19.44], [27.11, -1.5], [41.06, -1.5], [43.24, -38.5]],
    },
  ],
  // Bordures de béton : ligne, largeur, hauteur.
  curbs: [{ line: [[40.84, -2.9], [35.51, -2.9], [34.57, -4.1], [35.89, -38.5]], width: 0.15, height: 0.12 }],
  // Bancs (pieds de béton, assise et dossier en lattes) : face = direction du regard une fois assis
  // (degrés, 0 = est, 90 = nord). Ceux de la cour est longent la bordure, dos à la pelouse.
  benches: [
    { at: [34.31, -11.6], face: 183.4 },
    { at: [34.56, -15.7], face: 183.4 },
    { at: [34.87, -21.1], face: 183.4 },
    { at: [35.09, -25.5], face: 183.4 },
  ],
  // Tables de pique-nique en béton (plateau et deux bancs) : cap = direction de la longueur.
  picnicTables: [
    { at: [37.6, -9], cap: 93.4 },
    { at: [37.06, -15.5], cap: 93.4 },
    { at: [37.27, -31], cap: 93.4 },
  ],
  // Lampadaires de jardin (mât de 4,4 m, chapeau plat) : [x, y].
  gardenLamps: [[33.56, -13.6], [33.97, -23.2], [33.96, -32.6]],
  // Corbeilles sur poteau : [x, y].
  bins: [[36.16, -19.7]],

  // Arbres : [x, y, rayon de la couronne, hauteur du tronc (facultative)]
  trees: [
    // Bas du parking
    [-30.2, 5.5, 3.0], [-21.7, 6.0, 2.8], [-11.3, 7.0, 3.8], [-1.8, 7.5, 4.0],
    [-7.7, -4.2, 1.6], [-6.0, -9.8, 1.8],
    // Cour de service à l'est du navire
    [32.0, 18.0, 3.0], [31.8, 13.5, 2.4],
    // Cour est, dans la pelouse le long du voisin : trois grands têtards, jeunes arbres entre eux
    [38.53, -6.5, 1.5, 5.2], [39.22, -18.1, 1.5, 5.2], [39.79, -27, 1.5, 5.2],
    [39.08, -3.5, 0.8, 3.2], [39.58, -9.5, 0.8, 3.2], [40.39, -13.5, 0.8, 3.2],
    [40.18, -22.2, 0.8, 3.2], [39.35, -30.7, 0.8, 3.2], [40.35, -37.8, 0.8, 3.2],
    // Alignement au sud du bâtiment ouest
    [-36, -41.8, 2.6], [-29, -41.8, 2.6], [-20.5, -41, 2.6], [-12.5, -41, 2.6], [-4.5, -40, 2.6],
    // Allée entre la place et le navire (pas d'arbre devant l'entrée : il masquait la porte)
    [4.6, -45.5, 2.4], [4.4, -51, 2.4], [4.2, -59, 2.4],
    // Place de Valmy
    [-44, -53.5, 2.5], [-36, -53.5, 2.5], [-28, -53.5, 2.5], [-20, -53.5, 2.5], [-12, -53.5, 2.5], [-4, -53.5, 2.5],
    [-44, -62, 2.5], [-36, -62, 2.5], [-28, -62, 2.5], [-20, -62, 2.5], [-12, -62, 2.5], [-4, -62, 2.5],
  ],

  // Lampadaires : [x, y]. Ceux du parking sont hors des allées et des places :
  // le long du grillage (derrière la rangée du haut) et sur la ligne entre les deux rangées dos à dos.
  lamps: [
    [-32.0, 33.6], [-20.5, 33.6], [-9.0, 33.6],
    [-32.6, 17.0], [-21.4, 17.0], [-10.2, 17.0],
    [6.5, 33.8], [7.8, 15],
  ],

  // Équipements techniques sur les toits : rectangle [x0, y0, x1, y1], base (hauteur du toit), hauteur.
  roofBoxes: [
    // Navire (toit à 15,0 m sous l'acrotère)
    { rect: [17, 0, 20, 7], base: 15.0, height: 1.6 },
    { rect: [16.8, -19, 20, -7], base: 15.0, height: 1.6 },
    // Bâtiment ouest (toit à 15,6 m)
    { rect: [-26, -25, -24.5, -15], base: 15.6, height: 1.3 },
    { rect: [-19, -24.5, -12, -22.5], base: 15.6, height: 1.0 },
    { rect: [-7, -24.5, -5.5, -23.5], base: 15.6, height: 1.0 },
  ],

  // Auvents : rectangle, hauteur, épaisseur, poteaux (aucun pour l'instant).
  canopies: [],

  // Entrées : point sur la façade (le mur IUT le plus proche est retrouvé automatiquement),
  // largeur et hauteur des portes. Entrée principale :
  // façade ouest du navire, juste au sud de la passerelle.
  // panorama : vue à 360° ouverte par le bouton de l'étiquette (clé de src/panorama.js).
  entrances: [{ name: 'Entrée principale', at: [10.4, -28.5], width: 4.0, height: 3.0, panorama: 'entree' }],

  // Grillage du parking : le long de la rue Jablinot (de l'entrée, au nord-ouest, jusqu'au parvis),
  // puis clôture blanche à barreaudage le long du parvis.
  fences: [
    { line: [[-31.5, 35.0], [-1.2, 35.0], [-1.2, -8.5]], height: 1.2 },
    // Rue Jablinot : grille blanche de la pointe du navire au bâtiment voisin, droite, parallèle à la
    // façade nord du navire ; elle ferme la cour de service (d'après photo).
    { line: [[15.56, 33.8], [38.6, 35.26]], height: 1.8 },
    // Cour est : portail blanc vers la cour de service (poteaux et lisses, sans barreaux), ouvert
    // sur 2,2 m côté navire pour le passage ; muret de béton surmonté d'une grille au sud.
    { line: [[27.41, -1.5], [30.1, -1.5]], height: 1.2, bars: false },
    { line: [[32.3, -1.5], [40.76, -1.5]], height: 1.2, bars: false },
    { line: [[28.13, -38.5], [42.94, -38.5]], height: 1.1, wall: 0.5 },
  ],

  // Pointe du navire (« pique ») : creuse en réalité (d'après photos). Le volume plein du bâtiment
  // s'arrête à la base de la pointe. À la place : un socle plein dont le dessus est une terrasse avec
  // garde-corps, un niveau ouvert sur poteaux (on y voit la façade vitrée en retrait), puis un étage
  // couvert (plancher, murs de béton minces, toit) : balcon ouvert côté est, avec garde-corps ; côté ouest,
  // mur plus haut que l'étage (il descend sous le plancher), percé d'une longue fente jusqu'au bâtiment.
  // Le bout de la proue reste plein. s = distance le long du contour (m).
  hollowTips: [
    {
      building: 'BATIMENT0000000336688541',
      outline: [[16.44, 18.86], [15.54, 34.16], [14.34, 29.36], [13.54, 25.96], [12.24, 18.66]], // base est → proue → base ouest
      // Terrasse et balcon calés sur les étages de la façade vitrée (8 m et 11,5 m, voir CONFIG.facades).
      podium: 7.8, // dessus du socle = terrasse
      railing: 1.0,
      floor: 11.3, // dessous du plancher de l'étage (dessus à 11,6 m)
      thickness: 0.3, // murs et dalles
      openings: [
        { s0: 0.5, s1: 11.0, railing: true }, // côté est : balcon couvert, du plancher au toit
        { s0: 18.0, s1: 31.2, y0: 12.2, y1: 13.1 }, // côté ouest : longue fente jusqu'au bâtiment
      ],
      skirts: [{ s0: 15.3, s1: 31.2, bottom: 10.4 }], // côté ouest : le mur descend sous le plancher
      columns: [7.0, 12.5, 19.5, 27.5], // poteaux sous l'étage
    },
  ],

  // Repères montrés avec certaines vues (anneau qui pulse + étiquette), voir `place` dans CONFIG.views.
  places: [
    // Ouverture du grillage au coin nord-ouest du parking, sur la rue Jablinot (entrée et sortie).
    { id: 'parking', name: 'Entrée du parking', at: [-37.0, 35.4] },
  ],

  // Fenêtres relevées sur la photo de la façade nord du bâtiment en béton (vue depuis le parking).
  // wall : extrémités du mur dans le sens du contour IGN ; chaque fenêtre = [u0, u1, y0, y1(, vitres)] en mètres,
  // u mesuré le long du mur depuis son premier point, y depuis le sol.
  facadeWindows: [
    {
      // Navire, façade nord à côté de la pointe (vue de la rue Jablinot) : deux fenêtres par étage,
      // rez-de-chaussée derrière le portail ; bandeau bas au 2e étage, grandes baies sous l'auvent en haut.
      building: 'BATIMENT0000000336688541',
      wall: [[25.74, 25.06], [17.84, 24.56]],
      windows: [
        [0.85, 3.6, 5.5, 6.8, 1],
        [4.4, 7.5, 5.5, 6.8, 1],
        [0.85, 3.6, 9.3, 10.1, 1],
        [4.4, 7.5, 9.3, 10.1, 1],
        [0.85, 3.6, 11.8, 14.5, 1],
        [4.4, 7.5, 11.8, 14.5, 1],
      ],
    },
    {
      // Bâtiment ouest, face sud au pied de la passerelle : une haute fenêtre étroite (d'après photo).
      building: 'BATIMENT0000000336689157',
      wall: [[-2.76, -25.74], [2.24, -25.44]],
      windows: [[0.35, 1.85, 4.0, 7.6]],
    },
    {
      // Bâtiment ouest sous la passerelle, face à l'allée : rez-de-chaussée vitré.
      building: 'BATIMENT0000000336689157',
      wall: [[2.24, -25.44], [2.14, -23.24]],
      windows: [[0.1, 2.1, 0.3, 5.0]],
    },
    {
      building: 'BATIMENT0000000336689157',
      wall: [[2.14, -23.24], [1.94, -19.44]],
      windows: [[0.1, 3.7, 0.3, 5.0]],
    },
    {
      // Passerelle, face sud (côté entrée) : deux grandes baies d'un seul tenant, alignées, une par étage.
      building: 'BATIMENT0000002498210998',
      wall: [[2.24, -25.44], [10.36, -24.48]],
      windows: [
        [3.0, 7.4, 8.3, 10.9, 1],
        [3.0, 7.4, 12.0, 14.3, 1],
      ],
    },
    {
      // Mur de l'enseigne (à côté de la passerelle) : colonne de fenêtres côté ouest, rez-de-chaussée vitré.
      building: 'BATIMENT0000000336689157',
      wall: [[1.9, -19.4], [-10.5, -20.2]],
      windows: [
        [9.7, 12.2, 11.7, 14.4],
        [9.7, 12.2, 8.4, 11.3],
        [9.7, 12.2, 1.8, 6.4],
        [1.1, 6.6, 0.6, 2.8],
      ],
    },
    {
      // Volume central : deux bandeaux de quatre fenêtres en haut, bandeaux plus courts en bas.
      building: 'BATIMENT0000000336689157',
      wall: [[-11.0, -13.4], [-25.4, -14.4]],
      windows: [
        [0.6, 13.2, 12.5, 15.0],
        [0.6, 13.2, 8.8, 11.3],
        [7.4, 14.1, 5.0, 7.5],
        [7.1, 14.1, 1.2, 3.1],
      ],
    },
    {
      // Volume ouest : deux fenêtres isolées au dernier étage, bandeaux en dessous, entrée vitrée au sol.
      building: 'BATIMENT0000000336689157',
      wall: [[-25.9, -7.4], [-41.1, -8.4]],
      windows: [
        [1.75, 5.0, 13.1, 15.4],
        [9.6, 12.3, 13.0, 15.4],
        [7.5, 14.5, 9.3, 11.25],
        [4.25, 14.5, 5.9, 7.7],
        [4.25, 6.25, 2.5, 4.2],
        [7.0, 14.5, 0.1, 2.2],
      ],
    },
  ],

  // Arrière du bâtiment en béton (façade sud, côté place de Valmy), d'après photo : à chaque étage,
  // une dalle en débord avec garde-corps devant le vitrage continu, et un toit en auvent.
  balconies: [
    {
      building: 'BATIMENT0000000336689157',
      wall: [[-39.3, -34.9], [-2.3, -32.5]], // façade sud, dans le sens du contour IGN
      levels: [4.2, 8.0, 11.8], // planchers des étages (m)
      depth: 1.2, // débord des dalles
      railing: 1.0, // hauteur des garde-corps
      roof: { depth: 1.6, thickness: 0.45 },
    },
  ],

  // Enseigne au bout du parvis, sur le bâtiment en béton, à côté de la passerelle.
  signs: [
    {
      // « DE » se place à gauche de la barre : les initiales I, U, T s'alignent juste après.
      lines: ['INSTITUT', 'UNIVERSITAIRE', { before: 'DE', text: 'TECHNOLOGIE' }],
      wall: [[1.9, -19.4], [-10.5, -20.2]], // mur du bâtiment, dans le sens du contour IGN
      // Agrandie d'un tiers pour être lisible de loin ; elle s'arrête avant la colonne de fenêtres (u = 9,7 m).
      from: 0.5, // distance depuis le début du mur (côté passerelle)
      width: 8.9,
      bottom: 8.6,
      height: 4.6,
    },
    {
      // « IUT » en lettres en relief en haut de la proue, sur sa face est, côté rue Jablinot (d'après photo).
      text: 'IUT',
      wall: [[16.44, 18.86], [15.54, 34.16]], // face est de la pointe (hollowTips), de la base vers la proue
      from: 11.6, // partie pleine du mur, entre le balcon (s = 11) et la proue (s = 15,3) : le mot y est centré
      width: 3.0,
      bottom: 14.5,
      height: 0.8, // hauteur des lettres
      relief: 0.1, // saillie sur le mur
    },
  ],

  // Tronçons IGN qui sont en réalité des passages piétons :
  // dessinés comme des allées dallées, sans marquage, et fermés aux voitures.
  // name = partie du nom IGN ; near = [x, y] pour ne retenir que le tronçon qui passe près de ce point.
  footways: [
    { name: 'ALL BERCHENY' }, // le long du parvis, sous la passerelle, puis le long du navire
    { name: "ALL DE L'ABBAYE" }, // derrière le navire, vers l'est
    { name: 'ALL FRANCOISE DOLTO' }, // prolongement vers le sud
    { name: 'PL DE VALMY', near: [-40, -39] }, // le long des arbres, au nord de la place de Valmy
  ],

  // --- Animation (phase 3) ------------------------------------------------------------

  // Accès au parking : entrée et sortie au coin nord-ouest, sur la rue Jablinot.
  // Les voitures descendent le long du bord ouest jusqu'à l'allée du haut ; l'allée du bas
  // se rejoint par la liaison nord-sud côté est.
  parkingAccess: {
    entryX: -39.0, // couloir d'entrée, le long du bord ouest du parking
    turnFromWest: [-37.6, 38.3], // virage à droite depuis la voie qui va vers l'est
    turnFromEast: [-36.8, 39.8], // virage à gauche depuis la voie qui va vers l'ouest
    gate: [-39.0, 33.0], // passage du portail
    exit: [-37.4, 38.2], // sortie vers la rue (on tourne à droite, vers l'est)
    aisles: [24.25, 9.75], // allée du haut, allée du bas
    linkX: -4.6, // liaison entre les deux allées
    lot: [-41, 2.5, -1, 35.2], // emprise du parking [x0, y0, x1, y1]
  },

  // Stationnement en long côté sud de la rue Jablinot.
  streetParking: [{ from: [-32, 36.75], to: [-9.5, 38.2], count: 4 }],

  // Voitures garées dans la cour de service (cap : 0 = vers l'est, 90 = vers le nord).
  parkedCars: [
    { at: [31, 30], heading: -90 },
    { at: [34.5, 3], heading: 90 },
  ],

  // Parcours des piétons (dans un sens ou dans l'autre ; weight = fréquence).
  pedestrianRoutes: [
    // `itinerary` : le parcours est proposé comme itinéraire bleu jusqu'à l'entrée (phase 4).
    {
      name: 'Rue Jablinot (passage piéton) → entrée',
      itinerary: 'Depuis la rue Jablinot',
      weight: 3,
      points: [[-70, 41.5], [-30, 44.0], [-2, 45.4], [-1, 38.0], [3.5, 33.0], [4.6, 10], [5.0, -12], [5.6, -21], [7.6, -26.8], [9.3, -28.5]],
    },
    // Depuis le parking (grillagé côté rue et parvis), on rejoint le parvis par le sud, au bout de la clôture.
    {
      name: 'Parking (allée du haut) → entrée',
      weight: 1,
      points: [[-26, 24.3], [-6.5, 24.3], [-5.5, 16], [-6.0, 9.8], [-3.0, 5.0], [-3.0, -9.8], [0.0, -11.8], [5.0, -15.0], [5.6, -21], [7.6, -26.8], [9.3, -28.5]],
    },
    {
      name: 'Parking (allée du bas) → entrée',
      weight: 1,
      points: [[-30, 9.8], [-6.0, 9.8], [-3.0, 5.0], [-3.0, -9.8], [0.0, -11.8], [5.0, -15.0], [5.6, -21], [7.6, -26.8], [9.3, -28.5]],
    },
    {
      name: 'Place de Valmy → entrée',
      weight: 3,
      points: [[-45, -51], [-20, -46], [-3, -43.5], [4.2, -38], [7.8, -30.6], [9.3, -28.5]],
    },
    {
      name: 'Rue Jablinot (est) → entrée',
      itinerary: 'Depuis la rue Jablinot, côté est',
      weight: 2,
      points: [[80, 46.2], [33, 39.6], [12, 37.6], [6, 35.8], [4.6, 30], [4.6, 10], [5.0, -12], [5.6, -21], [7.6, -26.8], [9.3, -28.5]],
    },
    {
      // Gare de Meaux (arrêt ferré IDFM, Lambert-93 ≈ 690721 / 6872970) → entrée : chemin piéton
      // calculé par le service d'itinéraire de l'IGN (BD TOPO), 685 m : parvis de la gare, rue des
      // Trinitaires, rue de Condé, place de Valmy, allée Bercheny. La gare est hors de la zone affichée :
      // seule la fin du trajet (à moins de 100 m du site) est tracée ; walkLength donne le temps total.
      name: 'Gare de Meaux → entrée',
      itinerary: 'Depuis la gare de Meaux',
      start: 'Gare de Meaux (580 m)', // étiquette « Départ » au bord de la zone affichée
      walkLength: 685,
      weight: 2,
      points: [[-89.0, -46.6], [-84.8, -46.3], [-85.5, -41.9], [-78.9, -41.9], [7.3, -35.0], [7.6, -30.8], [9.3, -28.5]],
    },
    {
      // Arrêt de bus « Médiathèque » : données ouvertes Île-de-France Mobilités (arrêt 10819,
      // Lambert-93 691148 / 6872731), sur le trottoir ouest de la rue Cornillon, contre la médiathèque.
      // Puis l'allée de l'Abbaye (axe IGN) au sud de la médiathèque, le tour du navire par le sud
      // et l'allée Bercheny jusqu'à l'entrée.
      name: 'Arrêt de bus Médiathèque → entrée',
      itinerary: "Depuis l'arrêt Médiathèque",
      start: 'Arrêt de bus Médiathèque', // étiquette « Départ » sur le premier point
      weight: 1,
      points: [
        [89.5, -31.3], [91.4, -33.5], [91.7, -44.3], [87.4, -44.6], [58.3, -46.6], [43.6, -48.1], [32.0, -49.2],
        [27.9, -66.1], [12.1, -67.9], [9.2, -68.7], [8.2, -52.0], [7.4, -38.0], [8.2, -32.0], [9.3, -28.5],
      ],
    },
    {
      name: 'Passants, trottoir nord de la rue Jablinot',
      weight: 2,
      reverseChance: 0.5,
      points: [[-95, 38.3], [-40, 42.2], [-2, 44.9], [6, 47.9], [33, 50.4], [80, 57.0]],
    },
  ],

  // Petits groupes immobiles qui discutent.
  standingGroups: [
    { at: [6.8, -31.2], count: 3, radius: 0.75 }, // devant l'entrée
    { at: [5.2, 22.0], count: 2, radius: 0.5 }, // sur le parvis
    { at: [-8, -44.5], count: 3, radius: 0.8 }, // place de Valmy
  ],

  // Passages piétons : centre, longueur des bandes, largeur de chaussée traversée (span)
  // et rue concernée (nom IGN) ; l'orientation suit la rue.
  crosswalks: [{ at: [-1, 42.5], length: 4, span: 6.5, street: 'JABLINOT' }],
};
