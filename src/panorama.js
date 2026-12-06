import Marzipano from 'marzipano';
import hallUrl from './assets/hall-360.jpg';
import entreeUrl from './assets/entree-360.jpg';
import amphiLuxembourgUrl from './assets/amphi-luxembourg-360.jpg';
import amphiBossuetUrl from './assets/amphi-bossuet-360.jpg';

// Vues à 360° (photos équirectangulaires 2:1), affichées en plein écran avec Marzipano :
// on regarde autour en glissant, on zoome en pinçant, et la vue tourne seule quand personne ne touche.
// yaw / pitch : direction regardée à l'ouverture (radians ; yaw 0 = milieu de la photo, + vers la droite) ;
// fov : champ vertical à l'ouverture, en degrés (75 par défaut).
export const PANORAMAS = {
  hall: { url: hallUrl, width: 2000, yaw: 0.35, pitch: 0 }, // colonne, distributeurs et banque d'accueil
  entree: { url: entreeUrl, width: 2000, yaw: 1.2, pitch: 0.14, fov: 85 }, // face aux portes, sous l'enseigne de l'IUT
  amphiLuxembourg: { url: amphiLuxembourgUrl, width: 2000, yaw: 0, pitch: -0.05, fov: 85 }, // depuis les gradins, face à l'écran
  amphiBossuet: { url: amphiBossuetUrl, width: 2000, yaw: 0.75, pitch: -0.05, fov: 85 }, // depuis les gradins, face à l'écran
};

const DEG = Math.PI / 180;

export function createPanoramaViewer({ onOpen, onClose } = {}) {
  const overlay = document.getElementById('pano');
  const stage = document.getElementById('pano-stage');
  const title = document.getElementById('pano-title');
  const hint = document.getElementById('pano-hint');
  let viewer = null;
  let currentView = null;

  document.getElementById('pano-close').addEventListener('click', () => api.close());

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
      const pano = PANORAMAS[key];
      if (!pano) return;
      if (viewer) viewer.destroy();
      overlay.hidden = false;
      title.textContent = label;
      hint.classList.remove('is-hidden');
      setTimeout(() => hint.classList.add('is-hidden'), 5000);

      viewer = new Marzipano.Viewer(stage, { controls: { mouseViewMode: 'drag' } });
      // Zoom limité entre 35° et 100° de champ vertical : la photo reste nette sans effet « fish-eye ».
      const limiter = Marzipano.util.compose(
        Marzipano.RectilinearView.limit.vfov(35 * DEG, 100 * DEG),
        Marzipano.RectilinearView.limit.hfov(35 * DEG, 140 * DEG),
        Marzipano.RectilinearView.limit.pitch(-80 * DEG, 80 * DEG),
      );
      const fov = (pano.fov ?? 75) * DEG;
      const view = new Marzipano.RectilinearView({ yaw: pano.yaw, pitch: pano.pitch, fov }, limiter);
      currentView = view;
      const scene = viewer.createScene({
        source: Marzipano.ImageUrlSource.fromString(pano.url),
        geometry: new Marzipano.EquirectGeometry([{ width: pano.width }]),
        view,
        pinFirstLevel: true,
      });
      scene.switchTo({ transitionDuration: 0 });
      // Sans contact pendant 4 s, la vue tourne lentement, comme une visite guidée.
      viewer.setIdleMovement(4000, Marzipano.autorotate({ yawSpeed: 0.05, targetPitch: 0, targetFov: fov }));
      onOpen?.();
    },

    close() {
      if (!viewer && overlay.hidden) return;
      if (viewer) {
        viewer.destroy(); // libère la mémoire graphique : la borne tourne toute la journée
        viewer = null;
      }
      overlay.hidden = true;
      onClose?.();
    },
  };
  return api;
}
