// Figtree (licence libre SIL OFL) : la police libre la plus proche de TT Norms, celle de la charte UGE.
// Intégrée au fichier final : aucune connexion nécessaire.
import '@fontsource-variable/figtree';
import './style.css';
import * as THREE from 'three';
import logoUrl from './assets/logo-uge-blanc.svg';
import site from './data/site.json';
import { EXTRAS } from './data/extras.js';
import { CONFIG } from './config.js';
import { siteUniforms } from './shading.js';
import { buildWorld } from './world.js';
import { createRenderer, createLights, Pipeline, TIERS } from './render.js';
import { createCameraRig, viewFromConfig } from './controls.js';
import { createUI } from './ui.js';
import { createLife } from './life/index.js';
import { CONTENU } from './data/contenu.js';
import { createPanels } from './panels.js';
import { createItineraries } from './itinerary.js';
import { createAttract } from './attract.js';
import { createPanoramaViewer } from './panorama.js';

const DEG = Math.PI / 180;
const ui = createUI();
document.getElementById('logo').src = logoUrl;
document.documentElement.style.setProperty('--logo-url', `url("${logoUrl}")`); // logo officiel recoloré par masque
document.body.classList.add(`theme-${CONFIG.theme}`);

// --- Kiosque : pas de menu contextuel, pas de zoom du navigateur ----------------------
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = createRenderer(canvas);
} catch (err) {
  ui.showMessage("Cet écran ne peut pas afficher la 3D (WebGL 2 indisponible).");
  throw err;
}
// Si le contexte graphique est perdu (pilote, veille…), on recharge la page.
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  setTimeout(() => location.reload(), 1500);
});

// Fréquence de l'écran (60 Hz, 30 Hz en 4K sur certaines télés…), mesurée avant de charger la scène.
const refreshMs = await measureRefreshInterval();

// --- Scène -----------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.colors.background);
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 2, 3000);
const sun = createLights(scene, renderer);
const world = buildWorld(site, EXTRAS);
scene.add(world.group);
const life = createLife(site, EXTRAS);
scene.add(life.group);

const params = new URLSearchParams(window.location.search);
const forcedTier = TIERS.findIndex((t) => t.name === params.get('q'));
const pipeline = new Pipeline(renderer, scene, camera, sun);
pipeline.setTier(forcedTier >= 0 ? forcedTier : 1);
renderer.info.autoReset = false;
if (params.has('debug')) ui.toggleDebug(true);

const rig = createCameraRig(camera, canvas);

// --- Vues prédéfinies, itinéraires, panneaux, mode veille (phase 4) -----------------------------
const views = Object.fromEntries(CONFIG.views.map((v) => [v.id, v.target ? viewFromConfig(v) : rig.home]));

/** Vue prédéfinie ; celles décrites par un rectangle (`fit`) sont cadrées pour l'écran du moment. */
function viewFor(id) {
  const v = CONFIG.views.find((view) => view.id === id);
  if (!v?.fit) return views[id];
  const [e0, n0, e1, n1] = v.fit;
  const corners = [[e0, n0], [e1, n0], [e1, n1], [e0, n1]].map(([e, n]) => new THREE.Vector3(e, 0, -n));
  return frameOnScreen(corners, (90 - v.elevation) * DEG, v.azimuth * DEG);
}
const itineraries = createItineraries(scene, EXTRAS, world.entrances[0]);
// Vue à 360° en plein écran ; le rendu 3D est suspendu tant qu'elle est ouverte.
const panorama = createPanoramaViewer();
const panels = createPanels({
  onView: (id) => goToView(id),
  onItinerary: (id) => showItinerary(id),
  onItineraryClose: () => clearItinerary(),
  onPanelClose: () => select(null),
  onPanorama: (key, label) => panorama.open(key, label),
});
panels.setRoutes(itineraries.routes);

/** Repère associé à une vue (CONFIG.views[].place) : entrée principale ou lieu de extras.places. */
function showViewPlace(id) {
  const place = CONFIG.views.find((v) => v.id === id)?.place;
  if (place === 'entree') itineraries.showEntrance();
  else if (place) itineraries.showPlace(EXTRAS.places?.find((p) => p.id === place));
}

function goToView(id) {
  clearItinerary();
  showViewPlace(id);
  select(null);
  panels.close();
  panels.setActiveView(id);
  rig.flyTo(viewFor(id), 1.8);
}

function showItinerary(id, { fromAttract = false } = {}) {
  const frame = itineraries.show(id);
  if (!frame) return;
  if (!fromAttract) {
    panels.close();
    select(null);
  }
  panels.setActiveView(null);
  panels.showRouteChip(itineraries.current.label, frame.minutes);
  // Cadrage : tout le trajet et l'entrée (avec son étiquette), vus de haut depuis le sud-ouest :
  // l'entrée donne à l'ouest, sous la passerelle, c'est de ce côté qu'on la voit le mieux.
  // Un départ nommé (arrêt de bus) reste dans le cadre, même s'il est loin dans le fondu.
  const { start, points: route } = itineraries.current;
  const points = start ? route.map(([e, n]) => new THREE.Vector3(e, 0, -n)) : visiblePart(route);
  const anchor = itineraries.entranceAnchor();
  if (anchor) points.push(anchor.setY(anchor.y + 4));
  const startAnchor = itineraries.startAnchor();
  if (startAnchor) points.push(startAnchor.setY(startAnchor.y + 4));
  rig.flyTo(frameOnScreen(points, 22 * DEG, -35 * DEG), 2.0);
}

// Le début des trajets qui viennent de loin se perd dans le fondu : on ne cadre que la partie nette.
function visiblePart(route, radius = CONFIG.fade.start + 25) {
  const points = [];
  for (let i = 0; i < route.length - 1; i++) {
    const [ae, an] = route[i];
    const [be, bn] = route[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(be - ae, bn - an) / 2));
    for (let s = 0; s <= steps; s++) {
      const e = ae + ((be - ae) * s) / steps;
      const n = an + ((bn - an) * s) / steps;
      if (Math.hypot(e, n) <= radius) points.push(new THREE.Vector3(e, 0, -n));
    }
  }
  return points;
}

// Zone de l'écran laissée libre par l'interface (coordonnées normalisées −1…1) :
// en haut le logo et le bandeau de l'itinéraire, en bas le dock et les consignes.
const FREE_AREA = { x0: -0.84, x1: 0.84, y0: -0.56, y1: 0.62 };
const fitCamera = camera.clone();

/** Vue (cible + distance) qui fait tenir tous les points dans la zone libre, pour un angle donné. */
function frameOnScreen(points, phi, theta) {
  fitCamera.copy(camera);
  const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3()).setY(0);
  const offset = new THREE.Vector3();
  const right = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const p = new THREE.Vector3();
  const tanV = Math.tan((fitCamera.fov * DEG) / 2);
  const tanH = tanV * fitCamera.aspect;
  let radius = 120;
  for (let k = 0; k < 10; k++) {
    offset.setFromSphericalCoords(radius, phi, theta);
    fitCamera.position.copy(target).add(offset);
    fitCamera.lookAt(target);
    fitCamera.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const q of points) {
      p.copy(q).project(fitCamera);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    // Recentre : un écart à l'écran devient un déplacement de la cible au sol.
    const dx = (x0 + x1 - FREE_AREA.x0 - FREE_AREA.x1) / 2;
    const dy = (y0 + y1 - FREE_AREA.y0 - FREE_AREA.y1) / 2;
    right.setFromMatrixColumn(fitCamera.matrixWorld, 0).setY(0).normalize();
    ahead.set(-offset.x, 0, -offset.z).normalize();
    target.addScaledVector(right, dx * radius * tanH);
    target.addScaledVector(ahead, (dy * radius * tanV) / Math.max(Math.cos(phi), 0.2));
    // Rapproche ou éloigne pour remplir la zone libre (la taille à l'écran varie comme 1/distance).
    const fill = Math.max((x1 - x0) / (FREE_AREA.x1 - FREE_AREA.x0), (y1 - y0) / (FREE_AREA.y1 - FREE_AREA.y0));
    radius = THREE.MathUtils.clamp(radius * fill, 70, CONFIG.camera.maxDistance);
  }
  return { target, radius, phi, theta };
}

function clearItinerary() {
  itineraries.hide();
  panels.hideRouteChip();
}

const attract = createAttract({
  rig,
  viewFor,
  routes: itineraries.routes,
  showItinerary,
  hideItinerary: clearItinerary,
  showViewPlace,
  replayIntro: () => startIntro(),
  onEnter: () => {
    panorama.close();
    select(null);
    panels.close();
    panels.setActiveView(null);
    ui.hideHint();
    panels.showAttract();
  },
  onExit: () => {
    panels.hideAttract();
    clearItinerary();
  },
});

// Accès depuis la console pendant le développement uniquement.
if (import.meta.env.DEV) window.__iut = { THREE, renderer, scene, camera, rig, pipeline, siteUniforms, world, life, itineraries, attract, panels, panorama, intro: () => intro };

// --- Apparition par balayage --------------------------------------------------------------
const intro = { t: 0, active: false };

function startIntro() {
  select(null);
  ui.hideHint();
  intro.t = 0;
  intro.active = true;
  siteUniforms.uReveal.value = 0;
  siteUniforms.uScanStrength.value = 1;
  renderer.shadowMap.autoUpdate = true;
  const i = CONFIG.camera.intro;
  rig.applyView({
    target: rig.home.target.clone(),
    radius: i.distance,
    phi: (90 - i.elevation) * DEG,
    theta: rig.home.theta + i.azimuthOffset * DEG,
  });
  rig.flyTo(rig.home, CONFIG.reveal.duration + 1.0);
}

function updateIntro(dt) {
  if (!intro.active) return;
  intro.t += dt;
  const k = Math.min(intro.t / CONFIG.reveal.duration, 1);
  const eased = 1 - Math.pow(1 - k, 2.4);
  siteUniforms.uReveal.value = eased * (CONFIG.fade.end + CONFIG.reveal.scanWidth + 10);
  siteUniforms.uScanStrength.value = 1 - THREE.MathUtils.smoothstep(k, 0.7, 1);
  if (k >= 1) {
    intro.active = false;
    siteUniforms.uReveal.value = 1e6;
    siteUniforms.uScanStrength.value = 0;
    renderer.shadowMap.autoUpdate = false; // scène fixe : l'ombre n'est plus recalculée
    renderer.shadowMap.needsUpdate = true;
    ui.showHint();
  }
}

// --- Sélection d'un bâtiment ----------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const labelPos = new THREE.Vector3();
let selected = null;

// Seuls les bâtiments de l'IUT réagissent au toucher ; un voisin placé devant les masque.
function pick(x, y) {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  for (const hit of raycaster.intersectObjects(world.buildingMeshes, false)) {
    if (Math.hypot(hit.point.x, hit.point.z) > CONFIG.fade.end - 25) continue; // presque invisible
    const bid = hit.object.geometry.attributes.aBid.getX(hit.face.a);
    const info = world.infos[bid];
    return info?.iut ? info : null;
  }
  return null;
}

function select(info) {
  selected = info;
  siteUniforms.uSelected.value = info ? info.index : -1;
  if (info) {
    const entry = CONTENU.batiments[info.id];
    ui.showLabel(info, entry?.nom);
    // Fiche seulement s'il y a quelque chose à raconter (la passerelle n'a que son nom).
    if (entry?.description || entry?.points?.length) panels.showBuilding(info, entry);
    else if (panels.kind === 'building') panels.close();
    panels.setActiveView(null);
  } else {
    ui.hideLabel();
    if (panels.kind === 'building') panels.close();
  }
}

function updateStartLabel() {
  const anchor = itineraries.startAnchor();
  if (!anchor) return panels.placeStartLabel(0, 0, false);
  anchor.project(camera);
  const visible = anchor.z < 1 && Math.abs(anchor.x) < 1.05 && Math.abs(anchor.y) < 1.05;
  panels.placeStartLabel(((anchor.x + 1) / 2) * window.innerWidth, ((1 - anchor.y) / 2) * window.innerHeight, visible, itineraries.current.start);
}

function updateEntranceLabel() {
  const anchor = itineraries.markerVisible ? itineraries.markerAnchor() : null;
  if (!anchor) return panels.placeEntranceLabel(0, 0, false);
  anchor.project(camera);
  const visible = anchor.z < 1 && Math.abs(anchor.x) < 1.05 && Math.abs(anchor.y) < 1.05;
  panels.placeEntranceLabel(((anchor.x + 1) / 2) * window.innerWidth, ((1 - anchor.y) / 2) * window.innerHeight, visible, Boolean(itineraries.current), itineraries.markerName, itineraries.markerPanorama);
}

function updateLabel() {
  if (!selected) return;
  labelPos.set(selected.cx, selected.h + 2.5, -selected.cy).project(camera);
  const visible = labelPos.z < 1 && Math.abs(labelPos.x) < 1.1 && Math.abs(labelPos.y) < 1.1;
  ui.placeLabel(((labelPos.x + 1) / 2) * window.innerWidth, ((1 - labelPos.y) / 2) * window.innerHeight, visible);
}

// --- Gestes : toucher = sélectionner, double toucher = revenir à la vue d'accueil -----------
const pointers = new Map();
let gesturePointers = 0;
let lastTap = null;
let lastActivity = performance.now();

function onActivity() {
  lastActivity = performance.now();
  ui.hideHint();
  attract.exit();
}

// Tout contact (scène ou boutons) compte comme une activité et réveille l'écran.
window.addEventListener('pointerdown', onActivity, { capture: true });

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 });
  gesturePointers = Math.max(gesturePointers, pointers.size);
  onActivity();
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (p) p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x, e.clientY - p.y));
});
function onPointerEnd(e) {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  pointers.delete(e.pointerId);
  const isTap = e.type === 'pointerup' && gesturePointers === 1 && p.moved < 12 && performance.now() - p.t < 450;
  if (pointers.size === 0) gesturePointers = 0;
  if (!isTap || intro.active) return;

  const now = performance.now();
  if (lastTap && now - lastTap.t < 340 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 60) {
    lastTap = null;
    select(null);
    clearItinerary();
    panels.setActiveView('ensemble');
    rig.goHome();
    return;
  }
  lastTap = { t: now, x: e.clientX, y: e.clientY };
  const info = pick(e.clientX, e.clientY);
  select(info && info !== selected ? info : null);
}
canvas.addEventListener('pointerup', onPointerEnd);
canvas.addEventListener('pointercancel', onPointerEnd);
canvas.addEventListener('wheel', onActivity, { passive: true });

// --- Clavier (réglages, tests) ------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  onActivity();
  switch (e.key.toLowerCase()) {
    case 'r': goToView('ensemble'); break;
    case 'escape':
      if (panorama.isOpen) panorama.close();
      else { select(null); panels.close(); clearItinerary(); }
      break;
    case 'v': lastActivity = -Infinity; break; // passer tout de suite en mode veille (test)
    case 'i': startIntro(); break;
    case 'f': toggleFullscreen(); break;
    case 'd': ui.toggleDebug(); break;
    case 'q':
      quality.auto = false;
      pipeline.setTier((pipeline.tierIndex + 1) % TIERS.length);
      break;
  }
});

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

window.addEventListener('resize', () => pipeline.resize());

// --- Qualité automatique ----------------------------------------------------------------------
const quality = { auto: forcedTier < 0, samples: [], badWindows: 0 };

function trackPerformance(frameMs) {
  if (!quality.auto || intro.active || frameMs > 250) return;
  quality.samples.push(frameMs);
  if (quality.samples.length < 120) return;
  const avg = quality.samples.reduce((s, v) => s + v, 0) / quality.samples.length;
  quality.samples.length = 0;
  // Objectif : la fréquence de l'écran, sans viser plus de 60 images/s (écrans 120–240 Hz).
  const targetMs = Math.max(refreshMs, 1000 / 60);
  quality.badWindows = avg > targetMs * 1.3 ? quality.badWindows + 1 : 0;
  if (quality.badWindows >= 2 && pipeline.tierIndex < TIERS.length - 1) {
    pipeline.setTier(pipeline.tierIndex + 1);
    quality.badWindows = 0;
  }
}

// --- Boucle de rendu -----------------------------------------------------------------------------
let last = performance.now();
let debugTimer = 0;
let fpsFrames = 0;

renderer.setAnimationLoop((now) => {
  const frameMs = now - last;
  const dt = Math.min(frameMs / 1000, 0.1);
  last = now;

  renderer.info.reset();
  updateIntro(dt);
  life.update(dt, now / 1000);
  itineraries.update(dt);
  attract.update(dt);
  rig.update(dt);
  updateLabel();
  updateEntranceLabel();
  updateStartLabel();
  if (!panorama.isOpen) {
    pipeline.render();
    trackPerformance(frameMs);
  }

  const idle = now - lastActivity;
  if (!intro.active && !attract.active && idle > CONFIG.idleHintSeconds * 1000) ui.showHint();
  if (!intro.active && !attract.active && idle > CONFIG.attract.idleSeconds * 1000) attract.enter();

  fpsFrames++;
  debugTimer += dt;
  if (debugTimer >= 0.5) {
    if (ui.debugVisible) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      ui.setDebug(
        [
          `${(fpsFrames / debugTimer).toFixed(0)} i/s · écran ${(1000 / refreshMs).toFixed(0)} Hz`,
          `qualité : ${pipeline.tier.name}${quality.auto ? ' (auto)' : ''}`,
          `image : ${size.x}×${size.y}`,
          `appels : ${renderer.info.render.calls} · triangles : ${(renderer.info.render.triangles / 1000).toFixed(0)} k`,
          life.stats(),
          selected ? `bâtiment ${selected.num} : ${selected.id}` : 'aucun bâtiment sélectionné',
        ].join('\n'),
      );
    }
    debugTimer = 0;
    fpsFrames = 0;
  }
});

startIntro();

// Intervalle médian entre deux images, mesuré sur une quarantaine d'images « à vide ».
// Si la page est masquée (écran en veille, onglet caché), on n'attend pas plus d'1,5 s : 60 Hz par défaut.
function measureRefreshInterval() {
  return new Promise((resolve) => {
    const times = [];
    const fallback = setTimeout(() => resolve(1000 / 60), 1500);
    const step = (t) => {
      times.push(t);
      if (times.length < 40) {
        requestAnimationFrame(step);
        return;
      }
      clearTimeout(fallback);
      const intervals = times.slice(1).map((v, i) => v - times[i]).slice(5).sort((a, b) => a - b);
      resolve(intervals[Math.floor(intervals.length / 2)] || 1000 / 60);
    };
    requestAnimationFrame(step);
  });
}
