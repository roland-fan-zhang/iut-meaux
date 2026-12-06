import * as THREE from 'three';
import { CONFIG } from './config.js';
import { polyline } from './life/paths.js';

// Itinéraires bleus, à la manière de la trajectoire prévue d'une voiture autonome :
// un ruban qui se dessine depuis le point de départ, parcouru de chevrons jusqu'à l'entrée.

const VERTEX = /* glsl */ `
attribute float aU;
attribute float aSide;
varying float vU;
varying float vSide;
void main() {
  vU = aU;
  vSide = aSide;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uDraw;
uniform float uLength;
uniform float uOpacity;
uniform vec3 uColor;
uniform float uDim;
varying float vU;
varying float vSide;
void main() {
  float front = uDraw * uLength;
  if (vU > front) discard;
  float side = abs(vSide);
  float edge = 1.0 - smoothstep(0.7, 1.0, side);
  // Chevrons qui avancent vers l'entrée.
  float phase = fract((vU - uTime * 3.5) / 3.2 + side * 0.18); // pointe au milieu, en avant
  float chevron = smoothstep(0.0, 0.06, phase) * (1.0 - smoothstep(0.28, 0.36, phase));
  // Tête lumineuse pendant que le tracé se dessine.
  float head = (1.0 - smoothstep(0.0, 6.0, front - vU)) * step(uDraw, 0.999);
  float alpha = edge * (0.55 + 0.4 * chevron + 0.4 * head) * uOpacity * uDim;
  gl_FragColor = vec4(uColor * (1.0 + 0.35 * chevron + 0.5 * head), alpha);
}
`;

/**
 * Remplace chaque angle du tracé par un arc de cercle (rayon `radius`, réduit quand les segments
 * voisins sont courts) : sans cela, le ruban s'amincit dans les virages serrés.
 */
function roundCorners(pts, radius = 2.5, step = 0.35) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const d1 = [(bx - ax) / l1, (by - ay) / l1], d2 = [(cx - bx) / l2, (cy - by) / l2];
    const turn = Math.acos(THREE.MathUtils.clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1));
    if (turn < 0.05) {
      out.push(pts[i]);
      continue;
    }
    const tanHalf = Math.tan(turn / 2);
    const t = Math.min(radius * tanHalf, l1 / 2, l2 / 2); // du sommet aux points de tangence
    const r = t / tanHalf;
    const s = Math.sign(d1[0] * d2[1] - d1[1] * d2[0]) || 1; // 1 : virage à gauche
    const p1 = [bx - d1[0] * t, by - d1[1] * t];
    const center = [p1[0] - d1[1] * s * r, p1[1] + d1[0] * s * r];
    const a0 = Math.atan2(p1[1] - center[1], p1[0] - center[0]);
    const a1 = Math.atan2(by + d2[1] * t - center[1], bx + d2[0] * t - center[0]);
    let da = a1 - a0;
    if (s > 0 && da < 0) da += 2 * Math.PI;
    if (s < 0 && da > 0) da -= 2 * Math.PI;
    const n = Math.max(2, Math.ceil((Math.abs(da) * r) / step));
    for (let k = 0; k <= n; k++) {
      const a = a0 + (da * k) / n;
      out.push([center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function createItineraries(scene, extras, entrance) {
  const routes = (extras.pedestrianRoutes ?? [])
    .filter((r) => r.itinerary)
    .map((r) => {
      const pl = polyline(r.points);
      // Temps de marche à 1,3 m/s ; walkLength : longueur totale quand le trajet n'est tracé qu'en partie.
      const minutes = Math.max(1, Math.round((r.walkLength ?? pl.length) / 1.3 / 60));
      return { id: r.itinerary, label: r.itinerary, start: r.start, points: r.points, pl, minutes };
    });

  const uniforms = {
    uTime: { value: 0 },
    uDraw: { value: 0 },
    uLength: { value: 1 },
    uOpacity: { value: 0 },
    uColor: { value: new THREE.Color(CONFIG.colors.accent) },
  };
  const makeMaterial = (dim, depthFunc) =>
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...uniforms, uDim: { value: dim } }, // mêmes valeurs animées pour les deux passes
      transparent: true,
      depthWrite: false,
      depthFunc,
      side: THREE.DoubleSide, // le ruban se voit quel que soit le sens de ses triangles
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  // Le tracé, puis en transparence ce qu'il en reste de caché (sous la passerelle, derrière un arbre).
  const materials = [makeMaterial(1, THREE.LessEqualDepth), makeMaterial(0.3, THREE.GreaterDepth)];

  const group = new THREE.Group();
  group.name = 'itinéraire';
  scene.add(group);

  // Anneau qui pulse devant la porte d'arrivée.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.55, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: CONFIG.colors.accent, transparent: true, depthWrite: false, opacity: 0 }),
  );
  const entranceRing = new THREE.Vector3();
  if (entrance) {
    const [e, n] = entrance.point;
    const [oe, on] = entrance.normal;
    entranceRing.set(e + oe * 1.8, 0.1, -(n + on * 1.8));
    ring.position.copy(entranceRing);
  }
  const entranceAnchor = () => (entrance ? new THREE.Vector3(entrance.point[0], 3.6, -entrance.point[1]) : null);
  ring.visible = false;
  group.add(ring);

  let mesh = null;
  let current = null;
  let fadeOut = false;
  let marker = false; // repère : anneau qui pulse + étiquette
  let markerAlpha = 0;
  let place = null; // lieu désigné par le repère (entrée du parking…) ; null : entrée principale

  function buildMesh(route) {
    // Virages arrondis, puis décalage en onglet : le ruban garde sa largeur dans les angles.
    const pts = roundCorners(route.points);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const half = 1.0;
    const position = [], u = [], side = [];
    const rightNormal = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      return [dy / len, -dx / len]; // à droite du sens de marche
    };
    const offsets = pts.map((p, i) => {
      const n1 = rightNormal(pts[Math.max(i - 1, 0)], i > 0 ? p : pts[1]);
      const n2 = rightNormal(i < pts.length - 1 ? p : pts[i - 1], pts[Math.min(i + 1, pts.length - 1)]);
      let mx = n1[0] + n2[0], my = n1[1] + n2[1];
      const ml = Math.hypot(mx, my) || 1;
      mx /= ml; my /= ml;
      const miter = 1 / Math.max(0.5, mx * n1[0] + my * n1[1]); // au plus ×2
      return [mx * miter, my * miter];
    });
    const vertex = (i, s) => {
      const [re, rn] = offsets[i];
      position.push(pts[i][0] + re * half * s, 0.12, -(pts[i][1] + rn * half * s));
      u.push(cum[i]);
      side.push(s);
    };
    for (let i = 0; i < pts.length - 1; i++) {
      vertex(i, -1); vertex(i + 1, -1); vertex(i + 1, 1);
      vertex(i, -1); vertex(i + 1, 1); vertex(i, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    const ribbon = new THREE.Group();
    for (const material of materials) {
      const m = new THREE.Mesh(g, material);
      m.renderOrder = 2;
      m.frustumCulled = false;
      ribbon.add(m);
    }
    ribbon.userData.length = cum[cum.length - 1];
    return ribbon;
  }

  return {
    routes,
    get current() {
      return current;
    },

    /** Affiche un itinéraire ; renvoie une vue qui le cadre (centre et taille). */
    show(id) {
      const route = routes.find((r) => r.id === id);
      if (!route) return null;
      if (mesh) {
        group.remove(mesh);
        mesh.children[0].geometry.dispose();
      }
      mesh = buildMesh(route);
      group.add(mesh);
      current = route;
      fadeOut = false;
      uniforms.uDraw.value = 0;
      uniforms.uOpacity.value = 1;
      uniforms.uLength.value = mesh.userData.length;
      marker = true;
      place = null;
      ring.position.copy(entranceRing);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [e, n] of route.points) {
        x0 = Math.min(x0, e); x1 = Math.max(x1, e); y0 = Math.min(y0, n); y1 = Math.max(y1, n);
      }
      return {
        center: [(x0 + x1) / 2, (y0 + y1) / 2],
        size: Math.max(x1 - x0, y1 - y0),
        minutes: route.minutes,
        length: route.pl.length,
      };
    },

    /** Efface l'itinéraire et le repère de l'entrée. */
    hide() {
      if (current) fadeOut = true;
      marker = false;
    },

    /** Repère seul de l'entrée (vue « Entrée »), sans itinéraire. */
    showEntrance() {
      if (current) fadeOut = true;
      marker = Boolean(entrance);
      place = null;
      ring.position.copy(entranceRing);
    },

    /** Repère d'un autre lieu ({ name, at: [x, y] }), par exemple l'entrée du parking. */
    showPlace(p) {
      if (!p) return;
      if (current) fadeOut = true;
      marker = true;
      place = p;
      ring.position.set(p.at[0], 0.1, -p.at[1]);
    },

    /** L'étiquette du repère doit-elle être affichée ? */
    get markerVisible() {
      return marker;
    },

    /** Vue à 360° du lieu désigné par le repère (clé de src/panorama.js), s'il y en a une. */
    get markerPanorama() {
      return place ? place.panorama ?? null : extras.entrances?.[0]?.panorama ?? null;
    },

    /** Nom affiché sur l'étiquette du repère. */
    get markerName() {
      return place ? place.name : 'Entrée principale';
    },

    /** Point 3D au-dessus du repère, pour placer son étiquette. */
    markerAnchor() {
      return place ? new THREE.Vector3(place.at[0], 2.4, -place.at[1]) : entranceAnchor();
    },

    update(dt) {
      uniforms.uTime.value += dt;
      markerAlpha = THREE.MathUtils.clamp(markerAlpha + (marker ? dt : -dt) * 2.5, 0, 1);
      ring.visible = markerAlpha > 0;
      if (ring.visible) {
        // Pendant le tracé d'un itinéraire, l'anneau attend que le ruban arrive à la porte.
        const ready = !current || fadeOut || uniforms.uDraw.value >= 1;
        const pulse = (uniforms.uTime.value * 0.8) % 1;
        ring.scale.setScalar(1 + pulse * 0.9);
        ring.material.opacity = ready ? (1 - pulse) * 0.85 * markerAlpha : 0;
      }
      if (!current) return;
      uniforms.uDraw.value = Math.min(1, uniforms.uDraw.value + dt / 1.8);
      if (fadeOut) {
        uniforms.uOpacity.value = Math.max(0, uniforms.uOpacity.value - dt * 2.5);
        if (uniforms.uOpacity.value <= 0) {
          group.remove(mesh);
          mesh.children[0].geometry.dispose();
          mesh = null;
          current = null;
        }
      }
    },

    /** Point 3D au-dessus du départ (arrêt de bus…) quand l'itinéraire affiché en nomme un. */
    startAnchor() {
      if (!current?.start || fadeOut) return null;
      const [e, n] = current.points[0];
      return new THREE.Vector3(e, 3.0, -n);
    },

    /** Point 3D au-dessus de l'entrée, pour placer l'étiquette « Entrée principale ». */
    entranceAnchor,
  };
}
