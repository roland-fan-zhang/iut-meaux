import * as THREE from 'three';

// Outils de construction de géométrie à partir des données 2D du site.
// Données : [est, nord] en mètres. Three.js : x = est, y = hauteur, z = −nord.

/** Accumule des triangles non indexés, avec des attributs supplémentaires optionnels. */
export class GeometryBuilder {
  constructor(extraAttributes = []) {
    this.position = [];
    this.normal = [];
    this.extra = Object.fromEntries(extraAttributes.map((name) => [name, []]));
  }

  vertex(x, y, z, nx, ny, nz, extra) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    for (const name in this.extra) this.extra[name].push(extra?.[name] ?? 0);
  }

  // Triangle horizontal à la hauteur y, orienté vers le haut (ou vers le bas). Points en [x, z].
  flatTriangle(a, b, c, y, extra, down = false) {
    const cross = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    const [p, q, r] = cross >= 0 !== down ? [a, b, c] : [a, c, b];
    const ny = down ? -1 : 1;
    this.vertex(p[0], y, p[1], 0, ny, 0, extra);
    this.vertex(q[0], y, q[1], 0, ny, 0, extra);
    this.vertex(r[0], y, r[1], 0, ny, 0, extra);
  }

  // Quadrilatère plan quelconque (points [x, y, z]), orienté du côté de `facing`.
  quad(p0, p1, p2, p3, facing, extra) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    let pts = [p0, p1, p2, p0, p2, p3];
    if (nx * facing[0] + ny * facing[1] + nz * facing[2] < 0) {
      pts = [p0, p2, p1, p0, p3, p2];
      nx = -nx; ny = -ny; nz = -nz;
    }
    for (const p of pts) this.vertex(p[0], p[1], p[2], nx, ny, nz, extra);
  }

  get isEmpty() {
    return this.position.length === 0;
  }

  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    for (const name in this.extra) g.setAttribute(name, new THREE.Float32BufferAttribute(this.extra[name], 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export const toXZ = ([e, n]) => [e, -n];

/** Surface plane d'un polygone [extérieur, ...trous] (coordonnées est/nord) à la hauteur y. */
export function addFlatPolygon(builder, polygon, y, extra, down = false) {
  const contour = polygon[0].map(([e, n]) => new THREE.Vector2(e, n));
  const holes = polygon.slice(1).map((ring) => ring.map(([e, n]) => new THREE.Vector2(e, n)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
  const points = contour.concat(...holes);
  for (const [i, j, k] of faces) {
    const a = points[i], b = points[j], c = points[k];
    if (!a || !b || !c) continue;
    builder.flatTriangle([a.x, -a.y], [b.x, -b.y], [c.x, -c.y], y, extra, down);
  }
}

function leftNormal(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

/** Anneau fermé en sens trigo (est/nord), décalé de `t` mètres vers l'intérieur. */
export function insetRing(ring, t) {
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = ring[(i - 1 + n) % n], p1 = ring[i], p2 = ring[(i + 1) % n];
    const a = leftNormal(p0, p1), b = leftNormal(p1, p2);
    let mx = a[0] + b[0], my = a[1] + b[1];
    const len = Math.hypot(mx, my);
    if (len < 1e-6) {
      out.push([p1[0] + a[0] * t, p1[1] + a[1] * t]);
      continue;
    }
    mx /= len; my /= len;
    const scale = Math.min(1 / Math.max(mx * a[0] + my * a[1], 0.25), 4);
    out.push([p1[0] + mx * t * scale, p1[1] + my * t * scale]);
  }
  return out;
}

/**
 * Bâtiment détaillé : murs (avec coordonnées de façade pour dessiner les fenêtres),
 * toit plat, acrotère optionnel, et passage libre dessous pour une passerelle.
 *  - styleFor([x, y], [nx, ny]) : index du style de façade d'un mur, d'après son milieu
 *    et sa normale extérieure (est/nord) ; 0 = sans fenêtres
 *  - bayFor(style) : largeur de travée souhaitée pour ce style
 *  - clearance : hauteur du passage sous le bâtiment (0 = posé au sol)
 */
export function addBuilding(builder, polygon, height, { bid, styleFor, bayFor, parapet = 0, clearance = 0, minWall = 1.2 }) {
  const base = { aBid: bid, aHeight: height, aU: 0, aBay: 1, aWall: 0, aStyle: 0 };
  const y0 = clearance;

  for (const ring of polygon) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const [e1, n1] = ring[i];
      const [e2, n2] = ring[(i + 1) % n];
      let nx = n2 - n1, nz = e2 - e1;
      const len = Math.hypot(nx, nz);
      if (len < 1e-6) continue;
      nx /= len; nz /= len;
      const style = len >= minWall ? styleFor([(e1 + e2) / 2, (n1 + n2) / 2], [nx, -nz]) : 0;
      const bays = Math.max(1, Math.round(len / bayFor(style)));
      const start = { ...base, aBay: len / bays, aWall: style > 0 ? 1 : 0, aStyle: style };
      const end = { ...start, aU: len };
      const x1 = e1, z1 = -n1, x2 = e2, z2 = -n2;
      builder.vertex(x1, y0, z1, nx, 0, nz, start);
      builder.vertex(x2, y0, z2, nx, 0, nz, end);
      builder.vertex(x2, height, z2, nx, 0, nz, end);
      builder.vertex(x1, y0, z1, nx, 0, nz, start);
      builder.vertex(x2, height, z2, nx, 0, nz, end);
      builder.vertex(x1, height, z1, nx, 0, nz, start);
    }
  }

  // Sous-face de la passerelle, visible depuis le passage.
  if (clearance > 0) addFlatPolygon(builder, polygon, clearance, base, true);

  if (!(parapet > 0) || polygon.length !== 1) {
    addFlatPolygon(builder, polygon, height, base);
    return;
  }

  // Toit plat entouré d'un acrotère : toit abaissé, face intérieure, couronnement.
  const outer = polygon[0];
  const inner = insetRing(outer, 0.3);
  const roofY = height - parapet;
  addFlatPolygon(builder, [outer], roofY, base);
  for (let i = 0; i < inner.length; i++) {
    const [e1, n1] = inner[i];
    const [e2, n2] = inner[(i + 1) % inner.length];
    let nx = -(n2 - n1), nz = -(e2 - e1);
    const len = Math.hypot(nx, nz);
    if (len < 1e-6) continue;
    nx /= len; nz /= len;
    const x1 = e1, z1 = -n1, x2 = e2, z2 = -n2;
    builder.vertex(x1, roofY, z1, nx, 0, nz, base);
    builder.vertex(x2, height, z2, nx, 0, nz, base);
    builder.vertex(x2, roofY, z2, nx, 0, nz, base);
    builder.vertex(x1, roofY, z1, nx, 0, nz, base);
    builder.vertex(x1, height, z1, nx, 0, nz, base);
    builder.vertex(x2, height, z2, nx, 0, nz, base);
  }
  addFlatPolygon(builder, [outer, [...inner].reverse()], height, base);
}

function rightNormal(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dy / len, -dx / len];
}

/**
 * Coque de béton au pied d'une façade : surface qui s'évase vers l'extérieur en montant,
 * comme la coque d'un bateau, puis un rebord horizontal jusqu'au mur.
 *  - ring : anneau extérieur du bâtiment (sens trigo, est/nord)
 *  - selected[i] : vrai si le mur i → i+1 reçoit la coque
 *  - heightAt(y) : hauteur de la coque selon la position nord-sud
 */
export function addHull(builder, ring, selected, heightAt, overhang, extra) {
  const n = ring.length;
  const outward = ring.map((p1, i) => {
    const a = rightNormal(ring[(i - 1 + n) % n], p1);
    const b = rightNormal(p1, ring[(i + 1) % n]);
    let mx = a[0] + b[0], my = a[1] + b[1];
    const len = Math.hypot(mx, my);
    if (len < 1e-6) return a;
    mx /= len; my /= len;
    const scale = Math.min(1 / Math.max(mx * a[0] + my * a[1], 0.3), 3);
    return [mx * scale, my * scale];
  });
  for (let i = 0; i < n; i++) {
    if (!selected[i]) continue;
    const j = (i + 1) % n;
    const A = ring[i], B = ring[j];
    const own = rightNormal(A, B);
    const oa = selected[(i - 1 + n) % n] ? outward[i] : own;
    const ob = selected[j] ? outward[j] : own;
    const hA = heightAt(A[1]), hB = heightAt(B[1]);
    const A1 = [A[0] + oa[0] * overhang, A[1] + oa[1] * overhang];
    const B1 = [B[0] + ob[0] * overhang, B[1] + ob[1] * overhang];
    const facing = [own[0], -0.3, -own[1]];
    builder.quad([A[0], 0, -A[1]], [B[0], 0, -B[1]], [B1[0], hB, -B1[1]], [A1[0], hA, -A1[1]], facing, extra);
    builder.quad([A1[0], hA, -A1[1]], [B1[0], hB, -B1[1]], [B[0], hB, -B[1]], [A[0], hA, -A[1]], [0, 1, 0], extra);
  }
}

/** Prisme droit sur un contour convexe (est/nord), de `base` à `base + height`. */
export function addPrism(builder, ring, base, height, extra) {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area += x1 * y2 - x2 * y1;
  }
  if (area < 0) ring = [...ring].reverse(); // les murs doivent regarder vers l'extérieur
  const top = base + height;
  for (let i = 0; i < ring.length; i++) {
    const [e1, n1] = ring[i];
    const [e2, n2] = ring[(i + 1) % ring.length];
    let nx = n2 - n1, nz = e2 - e1;
    const len = Math.hypot(nx, nz);
    if (len < 1e-9) continue;
    nx /= len; nz /= len;
    builder.vertex(e1, base, -n1, nx, 0, nz, extra);
    builder.vertex(e2, base, -n2, nx, 0, nz, extra);
    builder.vertex(e2, top, -n2, nx, 0, nz, extra);
    builder.vertex(e1, base, -n1, nx, 0, nz, extra);
    builder.vertex(e2, top, -n2, nx, 0, nz, extra);
    builder.vertex(e1, top, -n1, nx, 0, nz, extra);
  }
  addFlatPolygon(builder, [ring], top, extra);
  addFlatPolygon(builder, [ring], base, extra, true); // dessous (visible sous les dalles en débord)
}

/** Boîte posée au sol ou sur un toit : rectangle [x0, y0, x1, y1] (est/nord), de `base` à `base + height`. */
export function addBox(builder, [x0, y0, x1, y1], base, height, extra) {
  const ring = [[Math.min(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.max(y0, y1)], [Math.min(x0, x1), Math.max(y0, y1)]];
  addPrism(builder, ring, base, height, extra);
}

/**
 * Boîte orientée : centre [x, y], direction `along` (unitaire, est/nord),
 * demi-longueur le long de cette direction, demi-épaisseur en travers.
 */
export function addOrientedBox(builder, [ce, cn], [de, dn], halfAlong, halfAcross, base, height, extra) {
  const pe = dn, pn = -de; // perpendiculaire (à droite de `along`)
  const corner = (sa, sc) => [ce + de * halfAlong * sa + pe * halfAcross * sc, cn + dn * halfAlong * sa + pn * halfAcross * sc];
  addPrism(builder, [corner(-1, 1), corner(-1, -1), corner(1, -1), corner(1, 1)], base, height, extra);
}

/** Garde-corps ou clôture à barreaudage le long d'une ligne : poteaux, barreaux fins, lisses haute et basse. */
export function addRailing(builder, line, height, base = 0, extra, barSpacing = 0.25) {
  for (let i = 0; i < line.length - 1; i++) {
    const [e1, n1] = line[i];
    const [e2, n2] = line[i + 1];
    const len = Math.hypot(e2 - e1, n2 - n1);
    if (len < 0.1) continue;
    const de = (e2 - e1) / len, dn = (n2 - n1) / len;
    const posts = Math.max(1, Math.round(len / 2));
    for (let k = 0; k <= posts; k++) {
      const e = e1 + (e2 - e1) * (k / posts), n = n1 + (n2 - n1) * (k / posts);
      addBox(builder, [e - 0.04, n - 0.04, e + 0.04, n + 0.04], base, height, extra);
    }
    const bars = barSpacing > 0 ? Math.max(1, Math.round(len / barSpacing)) : 0; // 0 = pas de barreaux
    for (let k = 1; k < bars; k++) {
      const e = e1 + (e2 - e1) * (k / bars), n = n1 + (n2 - n1) * (k / bars);
      addBox(builder, [e - 0.012, n - 0.012, e + 0.012, n + 0.012], base + 0.05, height - 0.1, extra);
    }
    for (const y of [base + 0.08, base + height - 0.06]) {
      addOrientedBox(builder, [(e1 + e2) / 2, (n1 + n2) / 2], [de, dn], len / 2, 0.025, y, 0.05, extra);
    }
  }
}

/** Volume extrudé simple : murs + toit plat. */
export function addExtrudedPolygon(builder, polygon, height, extra) {
  for (const ring of polygon) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const [e1, n1] = ring[i];
      const [e2, n2] = ring[(i + 1) % n];
      // Normale extérieure (anneau extérieur en sens trigo, trous en sens horaire).
      let nx = n2 - n1, nz = e2 - e1;
      const len = Math.hypot(nx, nz);
      if (len < 1e-6) continue;
      nx /= len; nz /= len;
      const x1 = e1, z1 = -n1, x2 = e2, z2 = -n2;
      builder.vertex(x1, 0, z1, nx, 0, nz, extra);
      builder.vertex(x2, 0, z2, nx, 0, nz, extra);
      builder.vertex(x2, height, z2, nx, 0, nz, extra);
      builder.vertex(x1, 0, z1, nx, 0, nz, extra);
      builder.vertex(x2, height, z2, nx, 0, nz, extra);
      builder.vertex(x1, height, z1, nx, 0, nz, extra);
    }
  }
  addFlatPolygon(builder, polygon, height, extra);
}

// --- Lignes (rues, marquages) ----------------------------------------------------

function segmentNormal(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  return [-dz / len, dx / len];
}

/** Normales « en onglet » pour décaler une polyligne sans casser les angles. */
function miterNormals(pts) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const n0 = i > 0 ? segmentNormal(pts[i - 1], pts[i]) : null;
    const n1 = i < n - 1 ? segmentNormal(pts[i], pts[i + 1]) : null;
    if (!n0 || !n1) {
      const m = n0 || n1;
      out.push([m[0], m[1], 1]);
      continue;
    }
    let mx = n0[0] + n1[0], mz = n0[1] + n1[1];
    const len = Math.hypot(mx, mz);
    if (len < 1e-3) { out.push([n0[0], n0[1], 1]); continue; }
    mx /= len; mz /= len;
    const scale = 1 / Math.max(mx * n0[0] + mz * n0[1], 0.35);
    out.push([mx, mz, scale]);
  }
  return out;
}

/** Polyligne décalée latéralement (le signe du décalage choisit le côté). */
export function offsetPolyline(pts, offset) {
  if (!offset) return pts;
  const normals = miterNormals(pts);
  return pts.map((p, i) => [p[0] + normals[i][0] * offset * normals[i][2], p[1] + normals[i][1] * offset * normals[i][2]]);
}

/** Ruban plat de demi-largeur `half` le long d'une polyligne [x, z]. */
export function addRibbon(builder, pts, half, y, extra) {
  if (pts.length < 2) return;
  const normals = miterNormals(pts);
  const left = pts.map((p, i) => [p[0] + normals[i][0] * half * normals[i][2], p[1] + normals[i][1] * half * normals[i][2]]);
  const right = pts.map((p, i) => [p[0] - normals[i][0] * half * normals[i][2], p[1] - normals[i][1] * half * normals[i][2]]);
  for (let i = 0; i < pts.length - 1; i++) {
    builder.flatTriangle(left[i], right[i], right[i + 1], y, extra);
    builder.flatTriangle(left[i], right[i + 1], left[i + 1], y, extra);
  }
}

/** Disque plat (raccord aux extrémités des rues). */
export function addDisc(builder, center, radius, y, segments = 18, extra) {
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    builder.flatTriangle(
      center,
      [center[0] + Math.cos(a0) * radius, center[1] + Math.sin(a0) * radius],
      [center[0] + Math.cos(a1) * radius, center[1] + Math.sin(a1) * radius],
      y,
      extra,
    );
  }
}

/** Abscisses curvilignes cumulées d'une polyligne. */
export function cumulativeLengths(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return cum;
}

function pointAt(pts, cum, s) {
  if (s <= 0) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] >= s) {
      const t = (s - cum[i - 1]) / Math.max(cum[i] - cum[i - 1], 1e-9);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    }
  }
  return pts[pts.length - 1];
}

/** Portion de polyligne entre les abscisses s0 et s1. */
export function subPolyline(pts, cum, s0, s1) {
  const out = [pointAt(pts, cum, s0)];
  for (let i = 1; i < pts.length - 1; i++) if (cum[i] > s0 && cum[i] < s1) out.push(pts[i]);
  out.push(pointAt(pts, cum, s1));
  return out;
}

/** Ligne continue (marquage) entre deux abscisses. */
export function addSolidLine(builder, pts, half, y, s0 = 0, s1 = Infinity) {
  const cum = cumulativeLengths(pts);
  const end = Math.min(s1, cum[cum.length - 1]);
  if (end - s0 < 0.5) return;
  addRibbon(builder, subPolyline(pts, cum, s0, end), half, y);
}

/** Ligne pointillée (tirets de longueur `dash` séparés de `gap`). */
export function addDashedLine(builder, pts, half, y, dash, gap, s0 = 0, s1 = Infinity) {
  const cum = cumulativeLengths(pts);
  const end = Math.min(s1, cum[cum.length - 1]);
  for (let s = s0; s < end; s += dash + gap) {
    const e = Math.min(s + dash, end);
    if (e - s < dash * 0.4) break;
    addRibbon(builder, subPolyline(pts, cum, s, e), half, y);
  }
}
