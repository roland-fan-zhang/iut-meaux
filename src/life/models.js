import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';
import { applySiteShading } from '../shading.js';

// Modèles originaux, construits par le code : voitures et piétons stylisés, gris clair.
// Repère local : x = vers l'avant, y = vers le haut, z = vers la droite.

// Profils latéraux (x, y en mètres) : carrosserie et vitrage. `weight` = fréquence dans la scène.
export const CAR_TYPES = [
  {
    name: 'citadine', length: 3.9, width: 1.72, wheelbase: 2.45, wheelRadius: 0.3, weight: 0.35,
    body: [[-1.95, 0.3], [1.95, 0.3], [1.97, 0.72], [1.1, 0.92], [0.35, 1.45], [-1.6, 1.46], [-1.9, 1.05], [-1.95, 0.9]],
    glass: [[1.02, 0.95], [0.38, 1.39], [-1.52, 1.4], [-1.82, 1.03]],
  },
  {
    name: 'berline', length: 4.6, width: 1.8, wheelbase: 2.75, wheelRadius: 0.32, weight: 0.3,
    body: [[-2.3, 0.3], [2.3, 0.3], [2.32, 0.72], [1.3, 0.9], [0.4, 1.42], [-1.0, 1.44], [-1.95, 0.98], [-2.3, 0.92]],
    glass: [[1.2, 0.93], [0.43, 1.36], [-0.98, 1.38], [-1.85, 0.99]],
  },
  {
    name: 'suv', length: 4.5, width: 1.86, wheelbase: 2.7, wheelRadius: 0.36, weight: 0.25,
    body: [[-2.25, 0.36], [2.25, 0.36], [2.27, 0.92], [1.35, 1.08], [0.55, 1.66], [-1.75, 1.68], [-2.2, 1.22], [-2.25, 1.05]],
    glass: [[1.27, 1.12], [0.58, 1.6], [-1.66, 1.62], [-2.08, 1.22]],
  },
  {
    name: 'utilitaire', length: 5.0, width: 1.96, wheelbase: 3.2, wheelRadius: 0.34, weight: 0.1,
    body: [[-2.5, 0.32], [2.5, 0.32], [2.52, 1.0], [2.0, 1.2], [1.35, 2.05], [-2.5, 2.1]],
    glass: [[1.97, 1.25], [1.42, 1.94], [0.95, 1.94], [0.95, 1.24]],
  },
];

export function pickCarType() {
  let r = Math.random() * CAR_TYPES.reduce((t, c) => t + c.weight, 0);
  for (let i = 0; i < CAR_TYPES.length; i++) {
    r -= CAR_TYPES[i].weight;
    if (r <= 0) return i;
  }
  return 0;
}

/** Géométrie non indexée, sans UV, avec une couleur par sommet et des attributs constants. */
function prepare(geometry, color, attributes = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  const count = g.attributes.position.count;
  const c = new THREE.Color(color);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  for (const [name, value] of Object.entries(attributes)) {
    const size = Array.isArray(value) ? value.length : 1;
    const data = new Float32Array(count * size);
    for (let i = 0; i < count; i++) {
      if (size === 1) data[i] = value;
      else data.set(value, i * size);
    }
    g.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  g.clearGroups();
  return g;
}

function extrudeProfile(points, width, bevel) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const depth = Math.max(width - 2 * bevel, 0.01);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel, // l'arrondi reste dans le profil : le vitrage n'est pas recouvert
    bevelSegments: 2,
    steps: 1,
    curveSegments: 1,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Voiture : carrosserie arrondie, vitrage sombre, roues, feux (aLightId : 1 stop, 2 clignotant gauche, 3 droit, 4 phares). */
export function createCarGeometry(type) {
  const C = CONFIG.colors;
  const L = type.length, W = type.width;
  const parts = [];
  parts.push(prepare(extrudeProfile(type.body, W, 0.07), C.car, { aLightId: 0 }));

  // Vitrage : légèrement agrandi et plus large pour affleurer la carrosserie sans scintiller.
  const cx = type.glass.reduce((t, p) => t + p[0], 0) / type.glass.length;
  const cy = type.glass.reduce((t, p) => t + p[1], 0) / type.glass.length;
  const glass = type.glass.map(([x, y]) => [cx + (x - cx) * 1.03, cy + (y - cy) * 1.03]);
  parts.push(prepare(extrudeProfile(glass, W + 0.04, 0), C.carGlass, { aLightId: 0 }));

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // Face extérieure 2,5 cm au-delà du flanc : dans le même plan que la carrosserie, elle scintillait.
      const wheel = new THREE.CylinderGeometry(type.wheelRadius, type.wheelRadius, 0.24, 14)
        .rotateX(Math.PI / 2)
        .translate((sx * type.wheelbase) / 2, type.wheelRadius, sz * (W / 2 - 0.12 + 0.025));
      parts.push(prepare(wheel, C.wheel, { aLightId: 0 }));
    }
  }

  const xs = type.body.map((p) => p[0]);
  const rearTop = Math.max(...type.body.filter((p) => p[0] <= Math.min(...xs) + 0.05).map((p) => p[1]));
  const frontTop = Math.max(...type.body.filter((p) => p[0] >= Math.max(...xs) - 0.05).map((p) => p[1]));
  const tailY = rearTop - 0.14;
  const headY = frontTop - 0.1;
  const box = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
  for (const side of [-1, 1]) {
    parts.push(prepare(box(0.05, 0.13, 0.32, -L / 2 - 0.08, tailY, side * (W / 2 - 0.32)), C.tailLight, { aLightId: 1 }));
    parts.push(prepare(box(0.05, 0.1, 0.3, L / 2 + 0.08, headY, side * (W / 2 - 0.32)), C.headLight, { aLightId: 4 }));
  }
  for (const [side, id] of [[-1, 2], [1, 3]]) {
    parts.push(prepare(box(0.05, 0.08, 0.12, -L / 2 - 0.08, tailY, side * (W / 2 - 0.1)), C.signal, { aLightId: id }));
    parts.push(prepare(box(0.05, 0.08, 0.12, L / 2 + 0.08, headY, side * (W / 2 - 0.1)), C.signal, { aLightId: id }));
  }
  return mergeGeometries(parts);
}

/** Matériau des voitures : effets du site + feux pilotés par voiture (aLights = stop, gauche, droite). */
export function createCarMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
  applySiteShading(material);
  const siteHook = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    siteHook(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aLightId;
attribute vec3 aLights;
varying vec3 vCarLight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vCarLight = vec3(0.0);
if (aLightId > 0.5 && aLightId < 1.5) vCarLight = vec3(1.0, 0.06, 0.04) * aLights.x * 2.6;
else if (aLightId > 1.5 && aLightId < 2.5) vCarLight = vec3(1.0, 0.5, 0.05) * aLights.y * 2.4;
else if (aLightId > 2.5 && aLightId < 3.5) vCarLight = vec3(1.0, 0.5, 0.05) * aLights.z * 2.4;
else if (aLightId > 3.5) vCarLight = vec3(1.0, 0.96, 0.86) * step(0.05, aLights.x) * 0.9;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCarLight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vCarLight;');
  };
  material.customProgramCacheKey = () => 'site-car';
  return material;
}

/**
 * Piéton (1,75 m, regard vers +x) : buste galbé, cou, tête, bras et jambes en deux segments
 * (épaule–coude–main, hanche–genou–pied) pour une marche plus naturelle, sac à dos facultatif.
 * aLimb : 0 corps ; 1-2 cuisses ; 3-4 jambes et pieds ; 5-6 bras ; 7-8 avant-bras et mains ; 9 sac.
 * Impair = côté gauche (z < 0). aPivot : hanche ou épaule ; aPivot2 : genou ou coude.
 */
export function createPersonGeometry() {
  const C = CONFIG.colors;
  const shoe = new THREE.Color(C.personLegs).multiplyScalar(0.78);
  const bag = new THREE.Color(C.personLegs).multiplyScalar(0.9);
  const parts = [];
  const add = (geometry, color, limb = 0, pivot = [0, 0, 0], pivot2 = [0, 0, 0]) =>
    parts.push(prepare(geometry, color, { aLimb: limb, aPivot: pivot, aPivot2: pivot2 }));

  // Buste et bassin : profil de révolution, aplati d'avant en arrière.
  const torso = [
    [0, 0.84], [0.1, 0.845], [0.148, 0.9], [0.152, 0.98], [0.138, 1.06], [0.15, 1.17],
    [0.168, 1.28], [0.18, 1.36], [0.165, 1.43], [0.1, 1.47], [0, 1.48],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(torso, 12).scale(0.62, 1, 1), C.person);
  add(new THREE.CylinderGeometry(0.043, 0.05, 0.12, 10).translate(0, 1.5, 0), C.personHead);
  add(new THREE.SphereGeometry(0.1, 14, 10).scale(1.02, 1.14, 0.94).translate(0.012, 1.625, 0), C.personHead);

  for (const [side, odd] of [[-1, 1], [1, 0]]) {
    const z = side * 0.09;
    const hip = [0, 0.9, z], knee = [0, 0.5, z];
    add(new THREE.CapsuleGeometry(0.068, 0.32, 3, 8).translate(0, 0.7, z), C.personLegs, 2 - odd, hip);
    add(new THREE.CapsuleGeometry(0.052, 0.34, 3, 8).translate(0, 0.3, z), C.personLegs, 4 - odd, hip, knee);
    add(new THREE.CapsuleGeometry(0.042, 0.15, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.85, 1.05).translate(0.055, 0.042, z), shoe, 4 - odd, hip, knee);

    const za = side * 0.212;
    const shoulder = [0, 1.39, za], elbow = [0, 1.11, za];
    add(new THREE.SphereGeometry(0.056, 10, 8).translate(0, 1.39, za), C.person, 6 - odd, shoulder);
    add(new THREE.CapsuleGeometry(0.045, 0.22, 3, 8).translate(0, 1.25, za), C.person, 6 - odd, shoulder);
    add(new THREE.CapsuleGeometry(0.038, 0.2, 3, 8).translate(0, 0.99, za), C.person, 8 - odd, shoulder, elbow);
    add(new THREE.SphereGeometry(0.043, 8, 6).scale(0.9, 1.15, 0.8).translate(0, 0.835, za), C.personHead, 8 - odd, shoulder, elbow);
  }

  // Sac à dos (visible chez une partie des piétons, voir aVariant).
  add(new THREE.CapsuleGeometry(0.11, 0.16, 3, 8).scale(0.62, 1, 1.15).translate(-0.17, 1.2, 0), bag, 9);
  return mergeGeometries(parts);
}

/**
 * Matériau des piétons : la marche est animée dans le shader (aGait = fréquence, phase, amplitude) :
 * balancement des cuisses et des bras, flexion du genou pendant la phase d'oscillation, coude
 * légèrement plié, petit rebond du corps. aVariant (par piéton) : 1 = sac à dos.
 */
export function createPersonMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  applySiteShading(material);
  const siteHook = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    siteHook(shader, renderer);
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aLimb;
attribute vec3 aPivot;
attribute vec3 aPivot2;
attribute vec3 aGait;
attribute float aVariant;
uniform float uTime;
float personPhase() { return uTime * aGait.x * 6.2831853 + aGait.y; }
// x : angle à la hanche ou à l'épaule ; y : angle au genou ou au coude (radians, + = vers l'avant).
vec2 personAngles() {
  float limb = floor(aLimb + 0.5);
  if (limb < 0.5 || limb > 8.5) return vec2(0.0);
  float amp = aGait.z;
  float ph = personPhase() + (1.0 - mod(limb, 2.0)) * 3.14159265; // côté droit en opposition
  if (limb < 4.5) {
    float knee = max(0.0, cos(ph + 0.35));
    return vec2(0.42 * amp * sin(ph), limb > 2.5 ? -1.05 * amp * knee * knee : 0.0);
  }
  return vec2(-0.32 * amp * sin(ph), limb > 6.5 ? 0.18 + amp * (0.12 + 0.3 * max(0.0, -sin(ph))) : 0.0);
}
vec3 personRotate(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}
bool personTwoJoints() { return (aLimb > 2.5 && aLimb < 4.5) || (aLimb > 6.5 && aLimb < 8.5); }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
vec2 personAng = personAngles();
if (personTwoJoints()) objectNormal = personRotate(objectNormal, personAng.y);
objectNormal = personRotate(objectNormal, personAng.x);`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
if (personTwoJoints()) transformed = personRotate(transformed - aPivot2, personAng.y) + aPivot2;
transformed = personRotate(transformed - aPivot, personAng.x) + aPivot;
if (aLimb > 8.5 && aVariant < 0.5) transformed = vec3(-0.1, 1.2, 0.0); // pas de sac : sommets confondus
transformed.y += (abs(cos(personPhase())) - 1.0) * 0.045 * aGait.z; // le corps descend jambes écartées`,
      );
  };
  material.customProgramCacheKey = () => 'site-person';
  return material;
}

/** Ombres de contact : taches sombres et floues posées sous les voitures et les piétons. */
export function createBlobMesh(capacity) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(0,0,0,0.6)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, map: texture, transparent: true, depthWrite: false });
  applySiteShading(material);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, capacity);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}
