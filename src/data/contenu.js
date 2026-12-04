// Textes affichés dans l'application : à modifier librement, sans toucher au reste du code.
// Les noms des bâtiments sont provisoires.

export const CONTENU = {
  // Fiches des bâtiments de l'IUT (clé = identifiant IGN du bâtiment).
  batiments: {
    BATIMENT0000000336688541: {
      nom: 'Bâtiment principal',
      description: "Le grand bâtiment en forme de navire, ouvert en 1992. Sa pointe s'avance vers la rue Jablinot.",
      points: [
        'Entrée principale côté allée Bercheny, juste au sud de la passerelle',
        'Grande verrière à bandeaux côté parvis',
        'Relié au bâtiment ouest par une passerelle',
      ],
    },
    BATIMENT0000000336689157: {
      nom: 'Bâtiment ouest',
      description: "Le bâtiment en béton qui porte l'enseigne de l'IUT, entre le parking et la place de Valmy.",
      points: [
        "Enseigne « Institut universitaire de technologie » au bout du parvis",
        'Façade vitrée et balcons côté place de Valmy',
        'Relié au bâtiment principal par une passerelle',
      ],
    },
    // Sans description ni points, toucher le bâtiment affiche seulement son nom, sans fiche.
    BATIMENT0000002498210998: {
      nom: 'Passerelle',
    },
  },

  // Formations du site de Meaux, d'après https://iut.univ-gustave-eiffel.fr/but (consulté le 4 décembre 2026).
  // À compléter : les parcours proposés à Meaux et les licences professionnelles ne sont pas précisés
  // sur le site officiel. Pistes trouvées dans d'autres sources, à confirmer avant de les afficher :
  //  - MMI : parcours « Développement web et dispositifs interactifs »
  //  - GEA : parcours « Gestion comptable, fiscale et financière » ; « Gestion et pilotage des RH » en apprentissage
  //  - TC : parcours « Stratégie de marque et événementiel » et « Business développement et management de la relation client »
  formations: {
    titre: 'Formations sur le site de Meaux',
    intro: "Trois Bachelors universitaires de technologie (BUT), en trois ans après le bac.",
    scan: 'Touchez une formation pour afficher son QR code.',
    consigneQr: "Scannez ce code avec l'appareil photo de votre téléphone pour ouvrir la fiche de la formation.",
    // lien : fiche de la formation sur formations.univ-gustave-eiffel.fr, affichée en QR code
    // en grand au centre de l'écran quand on touche la formation.
    liste: [
      {
        sigle: 'BUT MMI',
        intitule: "Métiers du multimédia et de l'internet",
        resume: 'Créer des sites et des applications web, des contenus multimédias et la communication numérique.',
        parcours: [],
        lien: 'https://formations.univ-gustave-eiffel.fr/bachelor-universitaire-de-technologie/detail/metiers-du-multimedia-de-linternet-site-de-champs-264',
      },
      {
        sigle: 'BUT GEA',
        intitule: 'Gestion des entreprises et des administrations',
        resume: "Gérer une organisation : comptabilité, contrôle de gestion, ressources humaines et pilotage par les données.",
        parcours: [],
        lien: 'https://formations.univ-gustave-eiffel.fr/bachelor-universitaire-de-technologie/detail/gestion-des-entreprises-des-administrations-gea-11',
      },
      {
        sigle: 'BUT TC',
        intitule: 'Techniques de commercialisation',
        resume: 'Vendre, négocier et communiquer : marketing, relation client et développement commercial.',
        parcours: [],
        lien: 'https://formations.univ-gustave-eiffel.fr/bachelor-universitaire-de-technologie/detail/techniques-de-commercialisation-tc-site-de-meaux-262',
      },
    ],
    pied: 'Plus d’informations : iut.univ-gustave-eiffel.fr',
  },

  itineraires: {
    titre: "Venir jusqu'à l'entrée",
    intro: "Choisissez un point de départ : le chemin s'affiche en bleu jusqu'à la porte principale.",
  },

  veille: {
    message: "Touchez l'écran pour découvrir l'IUT",
  },
};
