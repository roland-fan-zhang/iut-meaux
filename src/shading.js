import * as THREE from 'three';
import { CONFIG, FACADE_STYLES } from './config.js';

// Paramètres des styles de façade, rangés dans l'ordre de FACADE_STYLES (index 0 = sans fenêtres).
function facadeUniformArrays() {
  const A = [], B = [], C = [];
  for (const name of FACADE_STYLES) {
    const f = CONFIG.facades[name];
    if (!f) {
      A.push(new THREE.Vector4(3, 3, 1, 2));
      B.push(new THREE.Vector4(1, 0, 0, 1));
      C.push(new THREE.Vector4(0, 0.5, 0, 0));
      continue;
    }
    A.push(new THREE.Vector4(f.ground, f.floor, f.sill, f.head));
    B.push(new THREE.Vector4(f.bay, f.window, f.mullion, f.topMargin));
    C.push(new THREE.Vector4(f.strength, f.groundSill, f.louver ?? 0, f.louverHeight ?? 0));
  }
  return { A, B, C };
}
const facades = facadeUniformArrays();

// Uniformes partagés par tous les matériaux du site : modifier une valeur ici
// met à jour toute la scène (balayage d'apparition, fondu, sélection).
export const siteUniforms = {
  uCenter: { value: new THREE.Vector2(0, 0) },
  uReveal: { value: 0 }, // rayon déjà « détecté » (m)
  uScanWidth: { value: CONFIG.reveal.scanWidth },
  uScanStrength: { value: 1 },
  uScanColor: { value: new THREE.Color(CONFIG.colors.scan) },
  uFadeStart: { value: CONFIG.fade.start },
  uFadeEnd: { value: CONFIG.fade.end },
  uBg: { value: new THREE.Color(CONFIG.colors.background) },
  uSelected: { value: -1 },
  uAccent: { value: new THREE.Color(CONFIG.colors.accent) },
  uGlass: { value: new THREE.Color(CONFIG.colors.glass) },
  uLouver: { value: new THREE.Color(CONFIG.colors.louver) },
  uFacA: { value: facades.A },
  uFacB: { value: facades.B },
  uFacC: { value: facades.C },
};

const STYLE_COUNT = FACADE_STYLES.length;

const VERT_HEAD = /* glsl */ `
varying vec3 vSiteWorld;
#ifdef SITE_BUILDING
attribute float aBid;
attribute float aHeight;
attribute float aU;
attribute float aBay;
attribute float aWall;
attribute float aStyle;
varying float vBid;
varying float vRelH;
varying float vBH;
varying float vU;
varying float vBay;
varying float vWall;
varying float vStyle;
#endif
`;

const VERT_BODY = /* glsl */ `
vec4 sitePos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
sitePos = instanceMatrix * sitePos;
#endif
vSiteWorld = (modelMatrix * sitePos).xyz;
#ifdef SITE_BUILDING
vBid = aBid;
vBH = aHeight;
vRelH = clamp(transformed.y / max(aHeight, 0.5), 0.0, 1.0);
vU = aU;
vBay = aBay;
vWall = aWall;
vStyle = aStyle;
#endif
`;

const FRAG_HEAD = /* glsl */ `
uniform vec2 uCenter;
uniform float uReveal;
uniform float uScanWidth;
uniform float uScanStrength;
uniform vec3 uScanColor;
uniform float uFadeStart;
uniform float uFadeEnd;
uniform vec3 uBg;
uniform float uSelected;
uniform vec3 uAccent;
varying vec3 vSiteWorld;
#ifdef SITE_BUILDING
uniform vec3 uGlass;
uniform vec3 uLouver;
uniform vec4 uFacA[${STYLE_COUNT}];
uniform vec4 uFacB[${STYLE_COUNT}];
uniform vec4 uFacC[${STYLE_COUNT}];
varying float vBid;
varying float vRelH;
varying float vBH;
varying float vU;
varying float vBay;
varying float vWall;
varying float vStyle;

// Brise-soleil : bandeau horizontal continu dans chaque étage (au-dessus du rez-de-chaussée).
float siteLouvers() {
  if (vWall < 0.5 || vStyle < 0.5) return 0.0;
  int si = int(vStyle + 0.5);
  vec4 fa = uFacA[si];
  vec4 fc = uFacC[si];
  if (fc.w <= 0.0) return 0.0;
  float y = vSiteWorld.y;
  if (y < fa.x) return 0.0;
  float yl = mod(y - fa.x, fa.y);
  float aaY = fwidth(y) + 1e-4;
  float band = smoothstep(fc.z - aaY, fc.z + aaY, yl) * (1.0 - smoothstep(fc.z + fc.w - aaY, fc.z + fc.w + aaY, yl));
  float topEdge = vBH - uFacB[si].w;
  float top = 1.0 - smoothstep(topEdge - aaY, topEdge + aaY, y);
  float detail = 1.0 - smoothstep(0.3, 0.8, aaY / max(fc.w, 0.1));
  return mix(fc.w / fa.y, band, detail) * top;
}

// Fenêtres procédurales : 1 = vitre, 0 = mur. Au loin, on passe à une teinte moyenne
// pour éviter le moirage sur les grands écrans.
float siteWindows() {
  if (vWall < 0.5 || vStyle < 0.5) return 0.0;
  int si = int(vStyle + 0.5);
  vec4 fa = uFacA[si];
  vec4 fb = uFacB[si];
  vec4 fc = uFacC[si];
  float y = vSiteWorld.y;
  bool groundLevel = y < fa.x;
  float yl = groundLevel ? y : mod(y - fa.x, fa.y);
  float sill = groundLevel ? fc.y : fa.z;
  float head = groundLevel ? fa.x - (fa.y - fa.w) : fa.w;
  float bay = max(vBay, 0.3);
  float du = abs(mod(vU, bay) - 0.5 * bay);
  float halfW = fb.y > 0.0 ? 0.5 * fb.y : 0.5 * (bay - fb.z);
  float aaU = fwidth(vU) + 1e-4;
  float aaY = fwidth(y) + 1e-4;
  float mx = 1.0 - smoothstep(halfW - aaU, halfW + aaU, du);
  float my = smoothstep(sill - aaY, sill + aaY, yl) * (1.0 - smoothstep(head - aaY, head + aaY, yl));
  float topEdge = vBH - fb.w;
  float top = 1.0 - smoothstep(topEdge - aaY, topEdge + aaY, y);
  float m = mx * my * top;
  float coverage = clamp(2.0 * halfW / bay, 0.0, 1.0) * clamp((head - sill) / (groundLevel ? fa.x : fa.y), 0.0, 1.0) * top;
  float detail = 1.0 - smoothstep(0.3, 0.8, max(aaU / bay, aaY / 1.2));
  return mix(coverage * 0.8, m, detail) * fc.x;
}
#endif
`;

// Début du fragment : on masque ce qui n'est pas encore « détecté » et ce qui est hors du site.
const FRAG_DISCARD = /* glsl */ `
float siteD = length(vSiteWorld.xz - uCenter);
if (siteD > uReveal || siteD > uFadeEnd + 4.0) discard;
`;

// Couleur de base : fenêtres, dégradé vertical (pied plus sombre), sélection en bleu.
const FRAG_COLOR = /* glsl */ `
#ifdef SITE_BUILDING
float siteGlass = siteWindows();
diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, siteGlass);
float siteLouver = siteLouvers();
diffuseColor.rgb = mix(diffuseColor.rgb, uLouver, siteLouver);
siteGlass *= 1.0 - siteLouver;
diffuseColor.rgb *= mix(0.68, 1.0, smoothstep(0.0, 0.85, vRelH));
float siteSel = 1.0 - step(0.5, abs(vBid - uSelected));
diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, siteSel * 0.62);
#endif
`;

// Les vitres sont plus brillantes que le béton.
const FRAG_ROUGHNESS = /* glsl */ `
#ifdef SITE_BUILDING
roughnessFactor = mix(roughnessFactor, 0.2, siteGlass);
#endif
`;

// Fin du fragment : liseré lumineux du balayage, puis fondu vers le fond.
const FRAG_OUTPUT = /* glsl */ `
float siteScan = (1.0 - smoothstep(0.0, uScanWidth, uReveal - siteD)) * uScanStrength;
gl_FragColor.rgb = mix(gl_FragColor.rgb, uScanColor, clamp(siteScan * 0.7, 0.0, 1.0));
#ifdef SITE_BUILDING
gl_FragColor.rgb += uAccent * siteSel * 0.10;
#endif
gl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, smoothstep(uFadeStart, uFadeEnd, siteD));
`;

/**
 * Branche les effets du site (balayage, fondu, sélection, fenêtres) sur un matériau Three.js.
 * `building` active les attributs propres aux bâtiments (aBid, aHeight, aU, aBay, aWall, aStyle).
 */
export function applySiteShading(material, { building = false } = {}) {
  if (building) material.defines = { ...(material.defines || {}), SITE_BUILDING: '' };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, siteUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAG_DISCARD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGHNESS}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${FRAG_OUTPUT}`);
  };
  material.customProgramCacheKey = () => (building ? 'site-building' : 'site');
  return material;
}

/** Matériau d'ombre qui respecte le balayage (les ombres apparaissent avec les objets). */
export function siteDepthMaterial() {
  return applySiteShading(new THREE.MeshDepthMaterial());
}

export function siteMaterial(color, { building = false, ...params } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...params });
  return applySiteShading(material, { building });
}
