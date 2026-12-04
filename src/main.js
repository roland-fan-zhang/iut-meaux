import './style.css';
import * as THREE from 'three';
import logoUrl from './assets/logo-uge-blanc.svg';
import site from './data/site.json';
import { EXTRAS } from './data/extras.js';
import { CONFIG } from './config.js';
import { siteUniforms } from './shading.js';
import { buildWorld } from './world.js';
import { createRenderer, createLights, Pipeline, TIERS } from './render.js';
import { createCameraRig } from './controls.js';
import { createUI } from './ui.js';
import { createLife } from './life/index.js';

const DEG = Math.PI / 180;
const ui = createUI();
document.getElementById('logo').src = logoUrl;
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

// Accès depuis la console pendant le développement uniquement.
if (import.meta.env.DEV) window.__iut = { THREE, renderer, scene, camera, rig, pipeline, siteUniforms, world, life, intro: () => intro };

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
  if (info) ui.showLabel(info);
  else ui.hideLabel();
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
}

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
  switch (e.key.toLowerCase()) {
    case 'r': select(null); rig.goHome(); break;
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
  rig.update(dt);
  updateLabel();
  pipeline.render();
  trackPerformance(frameMs);

  if (!intro.active && now - lastActivity > CONFIG.idleHintSeconds * 1000) ui.showHint();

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
