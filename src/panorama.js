import Marzipano from 'marzipano';
import hallUrl from './assets/hall-360.jpg';
import entreeUrl from './assets/entree-360.jpg';
import amphiLuxembourgUrl from './assets/amphi-luxembourg-360.jpg';
import amphiBossuetUrl from './assets/amphi-bossuet-360.jpg';
import courUrl from './assets/cour-360.jpg';

// Vues à 360° (photos équirectangulaires 2:1), affichées en plein écran avec Marzipano :
// on regarde autour en glissant, on zoome en pinçant, et la vue tourne seule quand personne ne touche.
// yaw / pitch : direction regardée à l'ouverture (radians ; yaw 0 = milieu de la photo, + vers la droite,
// pitch + vers le bas) ; fov : champ vertical à l'ouverture, en degrés (75 par défaut).
// liens : flèches posées dans la photo pour passer à une autre vue ; yaw / pitch : position de la flèche,
// vers : vue d'arrivée, texte : étiquette de la flèche, titre : titre affiché à l'arrivée,
// arrivee : direction regardée en arrivant par cette flèche ({ yaw, pitch, fov } ; sinon celle d'ouverture).
// Depuis un point (x, y) de la photo en pixels : yaw = (x / largeur − 0,5) × 2π ; pitch = (y / hauteur − 0,5) × π.
export const PANORAMAS = {
  hall: {
    url: hallUrl,
    width: 2000,
    yaw: 1.56,
    pitch: 0,
    fov: 98, // face à la banque d'accueil, l'écran au-dessus, vue large
    // Flèche sur la porte double vitrée, à gauche du gros poteau (x ≈ 318 px, y ≈ 527 px dans la photo).
    // En sortant, on regarde l'allée qui longe le bâtiment de béton, dos aux portes.
    liens: [
      {
        vers: 'entree',
        yaw: -2.14,
        pitch: 0.08,
        texte: "Revenir à l'entrée",
        titre: 'Entrée principale',
        arrivee: { yaw: -1.63, pitch: -0.035 },
      },
      // Flèche dans le passage derrière les panneaux d'affichage, à droite de la poubelle (x ≈ 99 px, y ≈ 528 px).
      {
        vers: 'amphiLuxembourg',
        yaw: -2.83,
        pitch: 0.09,
        texte: 'Amphithéâtre Luxembourg',
        titre: 'Amphithéâtre Luxembourg',
      },
      // Flèche dans le passage derrière le poteau blanc, à gauche de la colonne ronde (x ≈ 881 px, y ≈ 520 px).
      { vers: 'amphiBossuet', yaw: -0.375, pitch: 0.06, texte: 'Amphithéâtre Bossuet', titre: 'Amphithéâtre Bossuet' },
      // Flèche sur la porte vitrée à droite de l'accueil, devant la poubelle blanche (x ≈ 1680 px, y ≈ 522 px).
      { vers: 'cour', yaw: 2.14, pitch: 0.07, texte: 'Cour', titre: 'Cour' },
    ],
  },
  entree: {
    url: entreeUrl,
    width: 2000,
    yaw: 1.6,
    pitch: -0.07,
    fov: 85, // centré face aux portes, sous l'enseigne de l'IUT
    // Flèche sur la porte double (x ≈ 1480 px, y ≈ 515 px dans la photo).
    liens: [{ vers: 'hall', yaw: 1.5, pitch: 0.05, texte: 'Entrer dans le hall', titre: "Hall d'accueil" }],
  },
  amphiLuxembourg: {
    url: amphiLuxembourgUrl,
    width: 2000,
    yaw: 0,
    pitch: -0.05,
    fov: 85, // depuis les gradins, face à l'écran
    // Flèche sur la porte de sortie en haut des gradins, celle au panneau sens interdit (x ≈ 1755 px, y ≈ 452 px).
    // En revenant, on voit le hall en grand : le poteau blanc, la colonne ronde et les distributeurs.
    liens: [
      {
        vers: 'hall',
        yaw: 2.37,
        pitch: -0.15,
        texte: 'Revenir au hall',
        titre: "Hall d'accueil",
        arrivee: { yaw: -0.32, pitch: 0.02 },
      },
    ],
  },
  amphiBossuet: {
    url: amphiBossuetUrl,
    width: 2000,
    yaw: 0.75,
    pitch: -0.05,
    fov: 85, // depuis les gradins, face à l'écran
    // Flèche sur la porte de sortie en haut des gradins, celle au hublot (x ≈ 432 px, y ≈ 450 px).
    // En revenant, on voit le hall côté panneaux d'affichage et passage vers l'amphithéâtre Luxembourg.
    liens: [
      {
        vers: 'hall',
        yaw: -1.78,
        pitch: -0.16,
        texte: 'Revenir au hall',
        titre: "Hall d'accueil",
        arrivee: { yaw: 3.07, pitch: 0.01 },
      },
    ],
  },
  cour: {
    url: courUrl,
    width: 2000,
    yaw: 0.05,
    pitch: 0,
    fov: 85, // face à la pelouse, ses bancs et ses tables, devant le bâtiment voisin
    // Flèche dans le renfoncement éclairé, à côté des poubelles : la porte du hall (x ≈ 1712 px, y ≈ 512 px).
    // En revenant, on voit le gros poteau, les portes de l'entrée et le comptoir en bois.
    liens: [
      {
        vers: 'hall',
        yaw: 2.24,
        pitch: 0.05,
        texte: 'Revenir au hall',
        titre: "Hall d'accueil",
        arrivee: { yaw: -1.55, pitch: 0.01 },
      },
    ],
  },
};

const DEG = Math.PI / 180;

// Zoom limité entre 35° et 100° de champ vertical : la photo reste nette sans effet « fish-eye ».
const LIMITER = Marzipano.util.compose(
  Marzipano.RectilinearView.limit.vfov(35 * DEG, 100 * DEG),
  Marzipano.RectilinearView.limit.hfov(35 * DEG, 140 * DEG),
  Marzipano.RectilinearView.limit.pitch(-80 * DEG, 80 * DEG),
);

const ARROW =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5.5"/><path d="m5.8 11.5 6.2-6.2 6.2 6.2"/></svg>';

export function createPanoramaViewer({ onOpen, onClose } = {}) {
  const overlay = document.getElementById('pano');
  const stage = document.getElementById('pano-stage');
  const title = document.getElementById('pano-title');
  const hint = document.getElementById('pano-hint');
  let viewer = null;
  let scenes = {}; // vues déjà chargées dans le visualiseur ouvert, par clé
  let currentView = null;
  let moving = false; // passage d'une vue à l'autre en cours

  document.getElementById('pano-close').addEventListener('click', () => api.close());

  /** Vue `key` dans le visualiseur ouvert (créée au premier besoin, avec ses flèches). */
  function sceneFor(key) {
    if (scenes[key]) return scenes[key];
    const pano = PANORAMAS[key];
    const scene = viewer.createScene({
      source: Marzipano.ImageUrlSource.fromString(pano.url),
      geometry: new Marzipano.EquirectGeometry([{ width: pano.width }]),
      view: new Marzipano.RectilinearView({ yaw: pano.yaw, pitch: pano.pitch, fov: (pano.fov ?? 75) * DEG }, LIMITER),
      pinFirstLevel: true, // charge toute la photo tout de suite
    });
    scenes[key] = scene;
    for (const link of pano.liens ?? []) {
      if (PANORAMAS[link.vers]) scene.hotspotContainer().createHotspot(linkHotspot(link), { yaw: link.yaw, pitch: link.pitch });
    }
    return scene;
  }

  /** Flèche ronde et son étiquette ; la toucher fait passer à la vue liée. */
  function linkHotspot(link) {
    const el = document.createElement('div');
    el.className = 'pano-link';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pano-link-btn';
    button.innerHTML = `<span class="pano-link-icon">${ARROW}</span><span class="pano-link-text"></span>`;
    button.querySelector('.pano-link-text').textContent = link.texte;
    el.append(button);
    // Toucher la flèche ne doit pas faire glisser la vue en même temps.
    for (const type of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) el.addEventListener(type, (e) => e.stopPropagation());
    button.addEventListener('click', () => follow(link));
    return el;
  }

  /**
   * Affiche la vue `key`, face à `start` ({ yaw, pitch, fov }, par défaut sa direction d'ouverture),
   * en fondu sur `transitionDuration` ms.
   */
  function show(key, label, { start, transitionDuration = 0, done } = {}) {
    const pano = PANORAMAS[key];
    const scene = sceneFor(key);
    const { yaw, pitch, fov: fovDeg = pano.fov ?? 75 } = start ?? pano;
    const fov = fovDeg * DEG;
    scene.view().setParameters({ yaw, pitch, fov });
    scene.switchTo({ transitionDuration }, done);
    currentView = scene.view();
    title.textContent = label;
    // Sans contact pendant 4 s, la vue tourne lentement, comme une visite guidée.
    viewer.setIdleMovement(4000, Marzipano.autorotate({ yawSpeed: 0.05, targetPitch: 0, targetFov: fov }));
    // Vues où mènent les flèches chargées à l'avance : pas d'écran noir pendant le fondu.
    for (const link of pano.liens ?? []) if (PANORAMAS[link.vers]) sceneFor(link.vers);
  }

  /** La vue suivante apparaît en fondu par-dessus la vue actuelle, qui ne bouge pas. */
  function follow(link) {
    if (moving || !viewer) return;
    moving = true;
    show(link.vers, link.titre, { start: link.arrivee, transitionDuration: 700, done: () => (moving = false) });
  }

  const api = {
    get isOpen() {
      return !overlay.hidden;
    },

    /** Vue Marzipano en cours (réglages, tests). */
    get view() {
      return currentView;
    },

    /** Ouvre la vue 360° `key` (voir PANORAMAS) avec son titre. */
    open(key, label = '') {
      if (!PANORAMAS[key]) return;
      if (viewer) viewer.destroy();
      overlay.hidden = false;
      hint.classList.remove('is-hidden');
      setTimeout(() => hint.classList.add('is-hidden'), 5000);
      viewer = new Marzipano.Viewer(stage, { controls: { mouseViewMode: 'drag' } });
      scenes = {};
      moving = false;
      show(key, label);
      onOpen?.();
    },

    close() {
      if (!viewer && overlay.hidden) return;
      if (viewer) {
        viewer.destroy(); // libère la mémoire graphique : la borne tourne toute la journée
        viewer = null;
      }
      scenes = {};
      moving = false;
      overlay.hidden = true;
      onClose?.();
    },
  };
  return api;
}
