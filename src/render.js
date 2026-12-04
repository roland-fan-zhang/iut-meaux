import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { N8AOPass } from 'n8ao';

// Niveaux de qualité, du plus beau au plus léger. L'application descend toute seule
// d'un niveau si l'écran n'arrive plus à suivre.
export const TIERS = [
  { name: 'ultra', scale: 1.0, ao: 'High', halfRes: false, shadow: 4096 },
  { name: 'haute', scale: 1.0, ao: 'Medium', halfRes: true, shadow: 4096 },
  { name: 'moyenne', scale: 0.8, ao: 'Low', halfRes: true, shadow: 2048 },
  { name: 'basse', scale: 0.75, ao: null, shadow: 2048 },
  { name: 'minimale', scale: 0.55, ao: null, shadow: 1024 },
];

const MAX_PIXELS = 3840 * 2160; // on ne calcule jamais plus qu'une image 4K

// Sur un écran plus étroit que le 16:9 (ou en portrait), on élargit le champ vertical
// pour garder à peu près la même largeur de scène visible.
function fitFov(baseFov, aspect) {
  const halfH = Math.tan((baseFov * Math.PI) / 360) * (16 / 9);
  const fov = (Math.atan(halfH / aspect) * 360) / Math.PI;
  return THREE.MathUtils.clamp(fov, baseFov, 62);
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

/** Éclairage « maquette » : lumière d'ambiance douce + un soleil qui projette des ombres. */
export function createLights(scene, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(-175, 235, 70); // depuis l'ouest-sud-ouest, assez haut
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  const cam = sun.shadow.camera;
  cam.left = -270;
  cam.right = 270;
  cam.top = 270;
  cam.bottom = -270;
  cam.near = 60;
  cam.far = 760;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.12;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  return sun;
}

/** Chaîne de rendu : occlusion ambiante (N8AO) + anti-crénelage + sortie couleur. */
export class Pipeline {
  constructor(renderer, scene, camera, sun) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.sun = sun;
    this.composer = null;
    this.tierIndex = 1;
    this.baseFov = camera.fov; // champ vertical prévu pour un écran 16:9
  }

  get tier() {
    return TIERS[this.tierIndex];
  }

  setTier(index) {
    this.tierIndex = THREE.MathUtils.clamp(index, 0, TIERS.length - 1);
    const tier = this.tier;
    if (this.sun.shadow.mapSize.x !== tier.shadow) {
      this.sun.shadow.mapSize.set(tier.shadow, tier.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cap = Math.sqrt(MAX_PIXELS / (w * h));
    const pixelRatio = Math.min(dpr * this.tier.scale, cap);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = fitFov(this.baseFov, w / h);
    this.camera.updateProjectionMatrix();
    this.buildComposer(w, h, pixelRatio);
  }

  buildComposer(w, h, pixelRatio) {
    if (this.composer) {
      for (const pass of this.composer.passes) pass.dispose?.();
      this.composer.dispose();
    }
    const tier = this.tier;
    this.ao = null;
    if (tier.ao) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(w, h);
      const ao = new N8AOPass(this.scene, this.camera, w * pixelRatio, h * pixelRatio);
      const c = ao.configuration;
      c.gammaCorrection = false; // la sortie couleur est faite par OutputPass
      c.aoRadius = 4.5;
      c.distanceFalloff = 1.0;
      c.intensity = 2.6;
      c.halfRes = tier.halfRes;
      ao.setQualityMode(tier.ao);
      this.ao = ao;
      this.composer.addPass(ao);
      this.composer.addPass(new SMAAPass());
      this.composer.addPass(new OutputPass());
    } else {
      const target = new THREE.WebGLRenderTarget(w * pixelRatio, h * pixelRatio, {
        samples: 4,
        type: THREE.HalfFloatType,
      });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new OutputPass());
    }
  }

  render() {
    this.composer.render();
  }
}
