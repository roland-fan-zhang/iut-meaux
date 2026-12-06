// Réglages de la visualisation. Couleurs en sRGB, distances en mètres, angles en degrés.

// Palettes de couleurs. Le fondu des bords de la scène va vers `background`.
const THEMES = {
  clair: {
    background: '#eef0f3',
    ground: '#cdd1d6',
    sidewalk: '#dfe2e5',
    road: '#a9aeb6',
    parking: '#b1b6bd',
    plaza: '#e9ebee',
    lawn: '#d5d9d8',
    path: '#e2e5e8',
    marking: '#ffffff',
    markingDim: '#f3f4f6',
    water: '#c8d0d8',
    ballast: '#d2d5d9',
    rail: '#9aa0a7',
    iut: '#ffffff',
    concrete: '#eceef1', // béton du bâtiment ouest et de la passerelle
    neighbor: '#7b838c',
    glass: '#56616d',
    louver: '#b3b9c0', // brise-soleil de la verrière
    sign: '#5d6670',
    signGlow: 0,
    fence: '#fbfbfc',
    entranceMat: '#d3d7dc', // dallage devant l'entrée
    car: '#f5f6f8',
    carGlass: '#4f5964',
    wheel: '#5b616a',
    tailLight: '#a8312a',
    headLight: '#f2f0e8',
    signal: '#c77a1c',
    person: '#fbfbfc',
    personHead: '#ffffff',
    personLegs: '#c6cbd1',
    equipment: '#e6e9ec',
    tree: '#cfd3d8',
    trunk: '#a3a9b0',
    lamp: '#a3a9b0',
    accent: '#2f2a86', // bleu de la charte UGE : sélection, itinéraires, boutons
    scan: '#6d68c9',
  },
  sombre: {
    background: '#0b0d10',
    ground: '#121418',
    sidewalk: '#23272d',
    road: '#191c21',
    parking: '#1b1e23',
    plaza: '#2b2f35',
    lawn: '#1d2124',
    path: '#20242a',
    marking: '#e4e8ee',
    markingDim: '#8b929b',
    water: '#0d1218',
    ballast: '#1d2025',
    rail: '#6a717a',
    iut: '#f4f5f7',
    concrete: '#d6d9dd',
    neighbor: '#6c727a',
    glass: '#28303a',
    louver: '#8d939a',
    sign: '#f6f7f8',
    signGlow: 0.25,
    fence: '#e3e6ea',
    entranceMat: '#3a3f46',
    car: '#c3c8cf',
    carGlass: '#1f252c',
    wheel: '#2a2d32',
    tailLight: '#5c1612',
    headLight: '#e6e3d8',
    signal: '#6a4510',
    person: '#dde1e6',
    personHead: '#eef0f3',
    personLegs: '#aeb4bb',
    equipment: '#c3c8ce',
    tree: '#7d848c',
    trunk: '#5c6269',
    lamp: '#9aa1a9',
    accent: '#7e78e0', // bleu UGE éclairci pour rester lisible sur fond sombre
    scan: '#b3afee',
  },
};

function pickTheme(fallback) {
  try {
    const requested = new URLSearchParams(window.location.search).get('theme');
    if (requested && requested in THEMES) return requested;
  } catch {
    /* hors navigateur */
  }
  return fallback;
}

export const CONFIG = {
  // Bâtiments de l'IUT (identifiants IGN « cleabs »), à confirmer sur le prototype :
  // toucher un bâtiment affiche son numéro, la touche D affiche son identifiant.
  //  - facade : style de façade (voir `facades` plus bas) ; tone : teinte (blanc ou béton)
  //  - parapet : hauteur de l'acrotère autour du toit plat (m)
  //  - clearance : passage libre sous le bâtiment (passerelle), en m
  //  - rules : façades particulières, testées dans l'ordre. Critères possibles :
  //      northOf / southOf (y du milieu du mur), eastOf / westOf (x du milieu du mur),
  //      facing ('north', 'south', 'east', 'west'),
  //      near: [x, y, rayon] ; hull: true ajoute la coque de béton au pied du mur.
  iutBuildings: {
    // Le « navire » : long bâtiment en forme de bateau, proue vers la rue Jablinot.
    // Côté parvis : grande verrière à bandeaux horizontaux posée sur une coque de béton.
    BATIMENT0000000336688541: {
      facade: 'navire',
      tone: 'iut',
      parapet: 0.9,
      rules: [
        // La pointe (« pique », au nord de y = 18,5 et à l'ouest de x = 17) est un voile de béton
        // aveugle ; le socle en coque continue jusqu'au bout côté parvis (d'après photo).
        { northOf: 18.5, westOf: 17, facing: 'west', facade: 'aucune', hull: true },
        { northOf: 18.5, westOf: 17, facade: 'aucune' },
        // Façade nord à côté de la pointe (côté rue Jablinot) : enduit blanc, deux fenêtres par étage,
        // relevées sur photo (extras.facadeWindows).
        { near: [21.8, 24.8, 3], facing: 'north', facade: 'aucune' },
        { northOf: 17, facade: 'verriere' },
        { facing: 'west', northOf: -19.5, facade: 'coque', hull: true },
      ],
    },
    // Bâtiment en béton derrière le parking, avec l'enseigne au bout du parvis.
    // Ses trois façades nord (côté parking) reçoivent les fenêtres relevées sur photo
    // (extras.facadeWindows) : on n'y dessine donc pas de fenêtres automatiques.
    BATIMENT0000000336689157: {
      facade: 'beton',
      tone: 'concrete',
      parapet: 0.8,
      rules: [
        { near: [-4.3, -19.8, 7], facing: 'north', facade: 'aucune' },
        { near: [-18.2, -13.9, 8], facing: 'north', facade: 'aucune' },
        { near: [-33.5, -7.9, 8], facing: 'north', facade: 'aucune' },
        // Côté allée Bercheny, au pied de la passerelle (d'après photo) : béton presque aveugle,
        // une haute fenêtre et un rez-de-chaussée vitré sous la passerelle (extras.facadeWindows).
        { near: [-2.5, -29.1, 4], facing: 'east', facade: 'aucune' },
        { near: [-0.26, -25.59, 3], facing: 'south', facade: 'aucune' },
        { near: [2.1, -22.4, 4], facing: 'east', facade: 'aucune' },
        // Arrière (côté place de Valmy) : vitrage continu, dalles en débord (extras.balconies).
        { facing: 'south', facade: 'continu' },
      ],
    },
    // Passerelle (couloir) entre les deux : on passe dessous à pied. Deux étages seulement,
    // alignés sur les deux derniers niveaux du bâtiment en béton : le passage fait donc 8 m de haut.
    // joinTo : dans les données IGN, elle s'arrête à 0,9 m du navire ; ses bouts sont prolongés jusqu'à sa façade.
    BATIMENT0000002498210998: {
      facade: 'pont',
      tone: 'concrete',
      parapet: 0.8,
      clearance: 8.0,
      joinTo: ['BATIMENT0000000336688541'],
      // Face sud : deux grandes fenêtres côté navire, relevées sur photo (extras.facadeWindows).
      rules: [{ facing: 'south', facade: 'aucune' }],
    },
  },

  // Coque de béton au pied de la verrière du navire : hauteur côté sud et côté proue, débord en tête.
  hull: { southHeight: 3.8, northHeight: 5.4, southY: -19.5, northY: 30, overhang: 1.0 },

  // Styles de façade (fenêtres dessinées par le shader, sans géométrie en plus).
  //  ground / floor : hauteur du rez-de-chaussée / des étages
  //  sill / head    : allège et linteau des fenêtres, mesurés depuis le plancher
  //  bay            : largeur d'une travée ; window : largeur d'une fenêtre (0 = bandeau continu)
  //  mullion        : largeur des montants entre vitres ; topMargin : bande pleine sous le toit
  //  groundSill     : allège du rez-de-chaussée ; strength : contraste des vitres (0 à 1)
  //  louver / louverHeight : bandeau horizontal (brise-soleil) dans chaque étage (hauteur 0 = aucun)
  facades: {
    navire: { ground: 4.5, floor: 3.5, sill: 0.9, head: 2.9, bay: 1.6, window: 0, mullion: 0.14, topMargin: 1.2, groundSill: 0.35, strength: 1, louver: 0, louverHeight: 0 },
    verriere: { ground: 4.5, floor: 3.5, sill: 0.15, head: 3.3, bay: 1.5, window: 0, mullion: 0.1, topMargin: 1.0, groundSill: 0.1, strength: 1, louver: 0, louverHeight: 0 },
    coque: { ground: 4.5, floor: 3.5, sill: 0.1, head: 3.4, bay: 1.5, window: 0, mullion: 0.1, topMargin: 1.0, groundSill: 0.1, strength: 1, louver: 2.7, louverHeight: 0.55 },
    beton: { ground: 4.2, floor: 3.8, sill: 0.9, head: 2.9, bay: 4.0, window: 2.6, mullion: 0, topMargin: 1.2, groundSill: 0.9, strength: 1, louver: 0, louverHeight: 0 },
    pont: { ground: 4.2, floor: 3.8, sill: 0.9, head: 2.9, bay: 7.0, window: 2.6, mullion: 0, topMargin: 0.8, groundSill: 0.9, strength: 1, louver: 0, louverHeight: 0 },
    voisin: { ground: 3.2, floor: 2.9, sill: 0.95, head: 2.25, bay: 3.0, window: 1.1, mullion: 0, topMargin: 0.8, groundSill: 0.95, strength: 0.45, louver: 0, louverHeight: 0 },
    // Vitrage continu d'une dalle à l'autre (arrière du bâtiment en béton).
    continu: { ground: 4.2, floor: 3.8, sill: 0.1, head: 3.45, bay: 1.5, window: 0, mullion: 0.06, topMargin: 1.0, groundSill: 0.1, strength: 1, louver: 0, louverHeight: 0 },
    // Fenêtre relevée sur photo : vitrage sur toute la surface, découpé en carreaux de `bay` mètres.
    vitre: { ground: 1000, floor: 1000, sill: 0, head: 1000, bay: 2.1, window: 0, mullion: 0.09, topMargin: -100, groundSill: -1, strength: 1, louver: 0, louverHeight: 0 },
  },

  // Thème choisi (voir THEMES plus bas) : 'clair' (fondu blanc, comme la visualisation FSD de jour)
  // ou 'sombre'. On peut aussi forcer le thème dans l'adresse : ?theme=sombre
  theme: pickTheme('clair'),
  get colors() {
    return THEMES[this.theme];
  },

  // Fondu radial : la scène s'efface vers la couleur de fond autour du site.
  fade: { start: 40, end: 112 },

  // Apparition par balayage au démarrage.
  reveal: { duration: 3.2, scanWidth: 14 },

  camera: {
    fov: 34,
    // Azimut : 0 = vu depuis le sud, 90 = depuis l'est, 180 = depuis le nord, -90 = depuis l'ouest.
    home: { target: [-2, 0, -4], distance: 180, elevation: 35, azimuth: -140 },
    intro: { distance: 330, elevation: 66, azimuthOffset: -55 },
    minDistance: 28,
    maxDistance: 380,
    minElevation: 7,
    maxElevation: 86,
    maxTargetRadius: 90,
  },

  // Vues prédéfinies (boutons en bas de l'écran). Sans `target` ni `fit`, c'est la vue d'accueil.
  // target en 3D : [x vers l'est, y hauteur, z vers le sud (= −y du plan)] ; angles comme pour `camera`.
  // fit : rectangle du plan [x0, y0, x1, y1] à faire tenir à l'écran (distance calculée selon l'écran).
  // place : repère montré avec la vue : 'entree' (entrée principale) ou un id de extras.places.
  views: [
    { id: 'ensemble', label: "Vue d'ensemble", icon: 'ensemble' },
    { id: 'entree', label: 'Entrée', icon: 'porte', target: [9, 2, 27], distance: 56, elevation: 44, azimuth: -38, place: 'entree' },
    { id: 'parvis', label: 'Parvis', icon: 'parvis', target: [5, 4, -4], distance: 62, elevation: 26, azimuth: 172 },
    { id: 'parking', label: 'Parking', icon: 'parking', fit: [-41, 1, 0, 39], elevation: 42, azimuth: -150, place: 'parking' }, // parking + son entrée
    { id: 'dessus', label: 'Vue de dessus', icon: 'plan', fit: [-44, -65, 29, 37], elevation: 87, azimuth: 180 }, // sud en haut
  ],

  // Mode veille : après ce délai sans contact, la caméra se promène seule entre les vues.
  attract: { idleSeconds: 60, stepSeconds: 11, rotateSpeed: 0.35 },

  // Le message d'aide revient après ce délai sans interaction (s).
  idleHintSeconds: 25,

  // Animation de la scène (phase 3) : à augmenter ou réduire selon l'effet voulu.
  life: {
    movingCars: 9, // voitures qui circulent en même temps
    pedestrians: 26, // piétons qui marchent en même temps (hors groupes immobiles)
    parkingFill: 0.6, // part des places occupées au démarrage
    parkingInterval: [12, 26], // une arrivée ou un départ au parking toutes les 12 à 26 s
  },
};

// Ordre des styles dans le shader (l'index 0 = mur sans fenêtres).
export const FACADE_STYLES = ['aucune', 'navire', 'verriere', 'coque', 'beton', 'pont', 'voisin', 'vitre', 'continu'];
