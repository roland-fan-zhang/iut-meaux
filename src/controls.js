import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from './config.js';

const DEG = Math.PI / 180;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Vue décrite en degrés (config) → vue en coordonnées sphériques Three.js. */
export function viewFromConfig({ target, distance, elevation, azimuth }) {
  return {
    target: new THREE.Vector3(...target),
    radius: distance,
    phi: (90 - elevation) * DEG,
    theta: azimuth * DEG,
  };
}

/**
 * Caméra tactile façon « vue garée » :
 * 1 doigt = tourner autour du site, 2 doigts = zoom + déplacement, avec inertie et limites.
 */
export function createCameraRig(camera, element) {
  const cfg = CONFIG.camera;
  const controls = new OrbitControls(camera, element);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.9;
  controls.screenSpacePanning = false; // le déplacement reste parallèle au sol
  controls.zoomToCursor = true; // on zoome vers les doigts
  controls.minDistance = cfg.minDistance;
  controls.maxDistance = cfg.maxDistance;
  controls.minPolarAngle = (90 - cfg.maxElevation) * DEG;
  controls.maxPolarAngle = (90 - cfg.minElevation) * DEG;
  controls.maxTargetRadius = cfg.maxTargetRadius; // impossible de « perdre » le site
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

  const home = viewFromConfig(cfg.home);
  const spherical = new THREE.Spherical();
  const offset = new THREE.Vector3();
  let animation = null;

  function currentView() {
    offset.copy(camera.position).sub(controls.target);
    spherical.setFromVector3(offset);
    return { target: controls.target.clone(), radius: spherical.radius, phi: spherical.phi, theta: spherical.theta };
  }

  function applyView(view) {
    controls.target.copy(view.target);
    offset.setFromSphericalCoords(view.radius, view.phi, view.theta);
    camera.position.copy(view.target).add(offset);
    camera.lookAt(view.target);
  }

  // Annule l'élan en cours pour qu'il ne reprenne pas après une animation.
  function stopInertia() {
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  }

  function flyTo(view, duration = 1.6) {
    stopInertia();
    const from = currentView();
    let dTheta = view.theta - from.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta)); // plus court chemin
    animation = { from, to: { ...view, theta: from.theta + dTheta }, t: 0, duration };
    controls.enabled = false;
  }

  function update(dt) {
    if (!animation) {
      controls.update(dt); // dt : rotation automatique (mode veille) à vitesse constante quel que soit l'écran
      return;
    }
    animation.t = Math.min(1, animation.t + dt / animation.duration);
    const k = easeInOutCubic(animation.t);
    const { from, to } = animation;
    applyView({
      target: from.target.clone().lerp(to.target, k),
      radius: THREE.MathUtils.lerp(from.radius, to.radius, k),
      phi: THREE.MathUtils.lerp(from.phi, to.phi, k),
      theta: THREE.MathUtils.lerp(from.theta, to.theta, k),
    });
    if (animation.t >= 1) {
      animation = null;
      controls.enabled = true;
      controls.update();
    }
  }

  return {
    controls,
    home,
    applyView,
    flyTo,
    goHome: (duration = 1.4) => flyTo(home, duration),
    update,
    get animating() {
      return animation !== null;
    },
  };
}
