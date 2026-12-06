import * as THREE from 'three';
import { CONFIG, FACADE_STYLES } from './config.js';
import { siteMaterial, siteDepthMaterial } from './shading.js';
import { isFootway } from './footways.js';
import {
  GeometryBuilder,
  toXZ,
  addFlatPolygon,
  addBuilding,
  addHull,
  addBox,
  addPrism,
  addOrientedBox,
  addRailing,
  addRibbon,
  addDisc,
  offsetPolyline,
  subPolyline,
  addSolidLine,
  addDashedLine,
  cumulativeLengths,
} from './geometry.js';

// Hauteurs des couches au sol (m), pour qu'elles se superposent proprement.
const Y = {
  water: 0.012,
  sidewalk: 0.02,
  path: 0.026,
  surface: 0.032,
  road: 0.04,
  stall: 0.05,
  marking: 0.056,
  crosswalk: 0.058,
  rail: 0.06,
};
const SIDEWALK = 1.8; // largeur des trottoirs (m)
const PATH_NATURES = new Set(['Sentier', 'Escalier']);
const BUILDING_ATTRIBUTES = ['aBid', 'aHeight', 'aU', 'aBay', 'aWall', 'aStyle'];

const styleIndex = (name) => Math.max(FACADE_STYLES.indexOf(name), 0);
const bayFor = (style) => CONFIG.facades[FACADE_STYLES[style]]?.bay ?? 3;

/**
 * Construit la scène statique du site à partir des données IGN (site.json)
 * et des éléments relevés à la main (extras.js).
 */
export function buildWorld(site, extras) {
  const C = CONFIG.colors;
  const group = new THREE.Group();
  group.name = 'site';

  const addMesh = (builder, material, { castShadow = false, receiveShadow = true, name = '' } = {}) => {
    if (builder.isEmpty) return null;
    const mesh = new THREE.Mesh(builder.toGeometry(), material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    if (castShadow) mesh.customDepthMaterial = siteDepthMaterial();
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  };

  // --- Sol -------------------------------------------------------------------------
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(CONFIG.fade.end + 40, 128).rotateX(-Math.PI / 2),
    siteMaterial(C.ground, { roughness: 1 }),
  );
  ground.name = 'sol';
  ground.receiveShadow = true;
  group.add(ground);

  // --- Eau -------------------------------------------------------------------------
  const water = new GeometryBuilder();
  for (const w of site.water) for (const poly of w.polys) addFlatPolygon(water, poly, Y.water);
  addMesh(water, siteMaterial(C.water, { roughness: 0.35 }), { name: 'eau' });

  // --- Rues ------------------------------------------------------------------------
  // Les passages piétons déclarés dans extras.footways sont dessinés comme des allées dallées.
  const roads = site.roads.filter((r) => !isFootway(r, extras));
  const footways = site.roads.filter((r) => isFootway(r, extras) && !PATH_NATURES.has(r.nature));
  const paths = site.roads.filter((r) => PATH_NATURES.has(r.nature));

  // Carrefours = extrémités partagées par au moins 3 tronçons : on y interrompt les marquages.
  const nodeKey = ([e, n]) => `${Math.round(e * 2)}:${Math.round(n * 2)}`;
  const degree = new Map();
  for (const r of roads) {
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) degree.set(nodeKey(p), (degree.get(nodeKey(p)) || 0) + 1);
  }
  const isJunction = (p) => (degree.get(nodeKey(p)) || 0) >= 3;

  const sidewalks = new GeometryBuilder();
  const asphalt = new GeometryBuilder();
  const laneLines = new GeometryBuilder();
  const edgeLines = new GeometryBuilder();
  const footpaths = new GeometryBuilder();

  for (const r of roads) {
    const pts = r.pts.map(toXZ);
    const half = r.w / 2;
    addRibbon(sidewalks, pts, half + SIDEWALK, Y.sidewalk);
    addRibbon(asphalt, pts, half, Y.road);
    for (const end of [pts[0], pts[pts.length - 1]]) {
      addDisc(sidewalks, end, half + SIDEWALK, Y.sidewalk);
      addDisc(asphalt, end, half, Y.road);
    }

    const cum = cumulativeLengths(pts);
    const length = cum[cum.length - 1];
    const s0 = isJunction(r.pts[0]) ? half + 6 : 0;
    const s1 = length - (isJunction(r.pts[r.pts.length - 1]) ? half + 6 : 0);
    if (s1 - s0 < 4) continue;

    const lanes = r.lanes || (r.w >= 6 ? 2 : 1);
    if (r.w >= 5.5 && lanes >= 2) {
      for (let k = 1; k < lanes; k++) {
        const offset = -half + (k * r.w) / lanes;
        addDashedLine(laneLines, offsetPolyline(pts, offset), 0.1, Y.marking, 3, 5, s0, s1);
      }
    }
    if (r.w >= 5) {
      for (const side of [-1, 1]) addSolidLine(edgeLines, offsetPolyline(pts, side * (half - 0.3)), 0.06, Y.marking, s0, s1);
    }
  }

  for (const r of paths) {
    const pts = r.pts.map(toXZ);
    addRibbon(footpaths, pts, r.w / 2, Y.path);
    for (const end of [pts[0], pts[pts.length - 1]]) addDisc(footpaths, end, r.w / 2, Y.path, 10);
  }

  // Allées piétonnes : dallage clair, un peu plus large que la chaussée IGN, sans marquage.
  const walkways = new GeometryBuilder();
  for (const r of footways) {
    const pts = r.pts.map(toXZ);
    const half = r.w / 2 + 1.2;
    addRibbon(walkways, pts, half, Y.path + 0.002);
    for (const end of [pts[0], pts[pts.length - 1]]) addDisc(walkways, end, half, Y.path + 0.002, 14);
  }
  addMesh(walkways, siteMaterial(C.plaza), { name: 'allées piétonnes' });

  // Passages piétons : bandes parallèles à la rue la plus proche, sur toute sa largeur.
  for (const cw of extras.crosswalks ?? []) {
    const candidates = cw.street ? roads.filter((r) => (r.name || '').toUpperCase().includes(cw.street)) : roads;
    const road = nearestRoad(candidates.length ? candidates : roads, cw.at);
    if (!road) continue;
    const [ue, un] = road.dir;
    const ve = -un, vn = ue;
    const center = cw.span ? cw.at : road.point;
    const half = (cw.span ?? road.w) / 2 - 0.3;
    for (let s = -half + 0.25; s <= half - 0.25; s += 1.0) {
      const c = [center[0] + ve * s, center[1] + vn * s];
      const a = [c[0] - (ue * cw.length) / 2, c[1] - (un * cw.length) / 2];
      const b = [c[0] + (ue * cw.length) / 2, c[1] + (un * cw.length) / 2];
      addRibbon(laneLines, [toXZ(a), toXZ(b)], 0.25, Y.crosswalk);
    }
  }

  addMesh(sidewalks, siteMaterial(C.sidewalk), { name: 'trottoirs' });
  addMesh(asphalt, siteMaterial(C.road), { name: 'chaussées' });
  addMesh(footpaths, siteMaterial(C.path), { name: 'chemins' });
  addMesh(laneLines, siteMaterial(C.marking, { roughness: 0.6, emissive: C.marking, emissiveIntensity: 0.22 }), { name: 'marquages' });
  addMesh(edgeLines, siteMaterial(C.markingDim, { roughness: 0.7, emissive: C.markingDim, emissiveIntensity: 0.12 }), { name: 'bordures' });

  // --- Voie ferrée -----------------------------------------------------------------
  const ballast = new GeometryBuilder();
  const rails = new GeometryBuilder();
  for (const rw of site.railways) {
    const pts = rw.pts.map(toXZ);
    const tracks = Math.max(rw.tracks || 1, 1);
    addRibbon(ballast, pts, (tracks * 4.4) / 2, Y.path);
    for (let k = 0; k < tracks; k++) {
      const center = (k - (tracks - 1) / 2) * 4.4;
      for (const gauge of [-0.72, 0.72]) addRibbon(rails, offsetPolyline(pts, center + gauge), 0.05, Y.rail);
    }
  }
  addMesh(ballast, siteMaterial(C.ballast), { name: 'ballast' });
  addMesh(rails, siteMaterial(C.rail, { roughness: 0.5, metalness: 0.3 }), { name: 'rails' });

  // --- Parking, parvis, pelouses (relevés sur la photo aérienne) -------------------
  const parkingSurfaces = new GeometryBuilder();
  const stalls = new GeometryBuilder();
  const plazas = new GeometryBuilder();
  const lawns = new GeometryBuilder();
  for (const p of extras.parkings ?? []) {
    addFlatPolygon(parkingSurfaces, [p.polygon], Y.surface);
    for (const row of p.rows) addParkingRow(stalls, row);
  }
  for (const p of extras.plazas ?? []) addFlatPolygon(plazas, [p.polygon], Y.surface);
  for (const p of extras.lawns ?? []) addFlatPolygon(lawns, [p.polygon], Y.surface + 0.004);
  addMesh(parkingSurfaces, siteMaterial(C.parking), { name: 'parking' });
  addMesh(plazas, siteMaterial(C.plaza), { name: 'parvis' });
  addMesh(lawns, siteMaterial(C.lawn, { roughness: 1 }), { name: 'pelouses' });
  addMesh(stalls, siteMaterial(C.marking, { roughness: 0.6, emissive: C.marking, emissiveIntensity: 0.15 }), { name: 'places' });

  // --- Cours, bordures et mobilier (relevés sur photo à 360°) -------------------------
  const courts = new GeometryBuilder();
  for (const p of extras.courts ?? []) addFlatPolygon(courts, [p.polygon], Y.surface);
  addMesh(courts, siteMaterial(C.court, { roughness: 1 }), { name: 'cours' });
  const curbs = new GeometryBuilder();
  for (const { line, width = 0.15, height = 0.12 } of extras.curbs ?? []) {
    for (let i = 0; i < line.length - 1; i++) {
      const [e1, n1] = line[i], [e2, n2] = line[i + 1];
      const len = Math.hypot(e2 - e1, n2 - n1);
      if (len < 0.05) continue;
      // Segments prolongés d'une demi-largeur : les angles restent fermés.
      addOrientedBox(curbs, [(e1 + e2) / 2, (n1 + n2) / 2], [(e2 - e1) / len, (n2 - n1) / len], len / 2 + width / 2, width / 2, 0, height);
    }
  }
  addMesh(curbs, siteMaterial(C.concrete, { roughness: 0.9 }), { castShadow: true, name: 'bordures de pelouse' });
  addStreetFurniture(addMesh, extras);

  // --- Bâtiments -------------------------------------------------------------------
  const iutConfig = CONFIG.iutBuildings;
  const infos = site.buildings.map((b, index) => {
    let se = 0, sn = 0, k = 0;
    for (const [outer] of b.polys) for (const [e, n] of outer) { se += e; sn += n; k++; }
    const cx = se / k, cy = sn / k;
    return { index, id: b.id, h: b.h, usage: b.usage, iut: Boolean(iutConfig[b.id]), cx, cy, dist: Math.hypot(cx, cy), num: 0 };
  });
  // Numéros affichés : du plus proche au plus éloigné du centre du site.
  [...infos].sort((a, b) => a.dist - b.dist).forEach((info, i) => (info.num = i + 1));

  // Un groupe de géométrie par teinte : blanc (IUT), béton (IUT), gris (voisins).
  const builders = new Map();
  const builderFor = (tone) => {
    if (!builders.has(tone)) builders.set(tone, new GeometryBuilder(BUILDING_ATTRIBUTES));
    return builders.get(tone);
  };
  const neighborStyle = styleIndex('voisin');
  const hull = CONFIG.hull;
  const hullHeight = (n) => {
    const t = THREE.MathUtils.clamp((n - hull.southY) / (hull.northY - hull.southY), 0, 1);
    return THREE.MathUtils.lerp(hull.southHeight, hull.northHeight, t);
  };

  site.buildings.forEach((b, index) => {
    const cfg = iutConfig[b.id];
    const builder = builderFor(cfg ? cfg.tone || 'iut' : 'neighbor');
    const mainStyle = cfg ? styleIndex(cfg.facade) : neighborStyle;
    const ruleFor = (mid, normal) => (cfg?.rules ?? []).find((rule) => ruleMatches(rule, mid, normal));
    const styleFor = (mid, normal) => {
      const rule = ruleFor(mid, normal);
      return rule ? styleIndex(rule.facade) : mainStyle;
    };
    const extra = { aBid: index, aHeight: b.h, aU: 0, aBay: 1, aWall: 0, aStyle: 0 };
    // Murs voisins à rejoindre (passerelle) : contours extérieurs des bâtiments listés dans joinTo.
    const joinRings = (cfg?.joinTo ?? []).flatMap(
      (id) => site.buildings.find((other) => other.id === id)?.polys.map((poly) => poly[0]) ?? [],
    );
    // Pointe creuse : ses sommets sont retirés du contour, le volume plein s'arrête à sa base.
    const tip = (extras.hollowTips ?? []).find((t) => t.building === b.id);
    const tipInside = tip ? tip.outline.slice(1, -1) : [];
    for (const source of b.polys) {
      let outer = source[0];
      if (tipInside.length) outer = outer.filter(([e, n]) => !tipInside.some(([te, tn]) => Math.hypot(te - e, tn - n) < 0.05));
      if (joinRings.length) outer = joinOutline(outer, joinRings);
      const poly = [outer, ...source.slice(1)];
      addBuilding(builder, poly, b.h, {
        bid: index,
        styleFor,
        bayFor,
        parapet: cfg?.parapet ?? 0,
        clearance: cfg?.clearance ?? 0,
      });
      // Coque de béton au pied des murs concernés (anneau extérieur seulement).
      if (cfg?.rules?.some((r) => r.hull)) {
        const ring = poly[0];
        const selected = ring.map((p, i) => {
          const q = ring[(i + 1) % ring.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const normal = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
          return Boolean(ruleFor([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], normal)?.hull);
        });
        addHull(builder, ring, selected, hullHeight, hull.overhang, extra);
      }
    }
  });

  // Fenêtres relevées sur photo : panneaux vitrés posés devant le mur, rattachés au bâtiment
  // (ils passent en bleu avec lui quand on le touche).
  const glassStyle = styleIndex('vitre');
  for (const fw of extras.facadeWindows ?? []) {
    const index = site.buildings.findIndex((b) => b.id === fw.building);
    if (index < 0) continue;
    const b = site.buildings[index];
    const cfg = iutConfig[b.id];
    const builder = builderFor(cfg ? cfg.tone || 'iut' : 'neighbor');
    const [[e1, n1], [e2, n2]] = fw.wall;
    const len = Math.hypot(e2 - e1, n2 - n1);
    const de = (e2 - e1) / len, dn = (n2 - n1) / len;
    const oe = dn, on = -de; // normale extérieure (contour en sens trigo)
    const at = (u) => [e1 + de * u + oe * 0.05, n1 + dn * u + on * 0.05];
    for (const [u0, u1, y0, y1, paneCount] of fw.windows) {
      const width = u1 - u0;
      // Nombre de vitres : 5e valeur facultative (1 = une seule grande vitre), sinon selon la largeur.
      const panes = paneCount ?? Math.max(1, Math.round(width / bayFor(glassStyle)));
      const start = { aBid: index, aHeight: b.h, aU: 0, aBay: width / panes, aWall: 1, aStyle: glassStyle };
      const end = { ...start, aU: width };
      const [ax, an] = at(u0), [bx, bn] = at(u1);
      builder.vertex(ax, y0, -an, oe, 0, -on, start);
      builder.vertex(bx, y0, -bn, oe, 0, -on, end);
      builder.vertex(bx, y1, -bn, oe, 0, -on, end);
      builder.vertex(ax, y0, -an, oe, 0, -on, start);
      builder.vertex(bx, y1, -bn, oe, 0, -on, end);
      builder.vertex(ax, y1, -an, oe, 0, -on, start);
    }
  }

  // Dalles en débord avec garde-corps, et toit en auvent (arrière du bâtiment en béton, d'après photo).
  for (const bal of extras.balconies ?? []) {
    const index = site.buildings.findIndex((b) => b.id === bal.building);
    if (index < 0) continue;
    const b = site.buildings[index];
    const cfg = iutConfig[b.id];
    const builder = builderFor(cfg ? cfg.tone || 'iut' : 'neighbor');
    const extra = { aBid: index, aHeight: b.h, aU: 0, aBay: 1, aWall: 0, aStyle: 0 };
    const [[e1, n1], [e2, n2]] = bal.wall;
    const len = Math.hypot(e2 - e1, n2 - n1);
    const de = (e2 - e1) / len, dn = (n2 - n1) / len;
    const oe = dn, on = -de; // normale extérieure (contour en sens trigo)
    const mid = [(e1 + e2) / 2, (n1 + n2) / 2];
    const out = (d) => [mid[0] + oe * d, mid[1] + on * d];
    for (const level of bal.levels) {
      addOrientedBox(builder, out(bal.depth / 2), [de, dn], len / 2, bal.depth / 2, level - 0.3, 0.35, extra);
      const edge = bal.depth - 0.06;
      const line = [[e1 + oe * edge, n1 + on * edge], [e2 + oe * edge, n2 + on * edge]];
      addRailing(builder, line, bal.railing, level + 0.05, extra, 0); // poteaux et lisses, sans barreaux
    }
    if (bal.roof) {
      const r = bal.roof;
      addOrientedBox(builder, out(r.depth / 2), [de, dn], len / 2, r.depth / 2, b.h - r.thickness, r.thickness, extra);
    }
  }

  for (const tip of extras.hollowTips ?? []) {
    const index = site.buildings.findIndex((b) => b.id === tip.building);
    if (index < 0) continue;
    const b = site.buildings[index];
    const cfg = iutConfig[b.id];
    const builder = builderFor(cfg ? cfg.tone || 'iut' : 'neighbor');
    // Murs jusqu'en haut de l'acrotère, toit à la hauteur de celui du bâtiment.
    addHollowTip(builder, tip, b.h, b.h - (cfg?.parapet ?? 0), { aBid: index, aHeight: b.h, aU: 0, aBay: 1, aWall: 0, aStyle: 0 });
  }

  const tones = { iut: C.iut, concrete: C.concrete, neighbor: C.neighbor };
  const buildingMeshes = [];
  for (const [tone, builder] of builders) {
    const mesh = addMesh(builder, siteMaterial(tones[tone] ?? C.iut, { building: true, roughness: 0.88 }), {
      castShadow: true,
      name: tone === 'neighbor' ? 'voisins' : `iut-${tone}`,
    });
    if (mesh) buildingMeshes.push(mesh);
  }

  // --- Équipements de toit et auvent d'entrée ---------------------------------------
  const equipment = new GeometryBuilder();
  for (const box of extras.roofBoxes ?? []) addBox(equipment, box.rect, box.base, box.height);
  for (const c of extras.canopies ?? []) {
    addBox(equipment, c.rect, c.height, c.thickness);
    for (const [e, n] of c.columns ?? []) addBox(equipment, [e - 0.15, n - 0.15, e + 0.15, n + 0.15], 0, c.height);
  }
  addMesh(equipment, siteMaterial(C.equipment, { roughness: 0.8 }), { castShadow: true, name: 'équipements' });

  // --- Entrées : portes vitrées, encadrement blanc, dallage devant ------------------
  const iutRings = site.buildings.filter((b) => iutConfig[b.id]).flatMap((b) => b.polys.map((p) => p[0]));
  const doorGlass = new GeometryBuilder();
  const doorFrames = new GeometryBuilder();
  const doorMats = new GeometryBuilder();
  const entrances = [];
  for (const entry of extras.entrances ?? []) {
    const wall = nearestWall(iutRings, entry.at);
    if (!wall) continue;
    const { point: [pe, pn], dir: [de, dn] } = wall;
    const oe = dn, on = -de; // normale extérieure (anneaux en sens trigo)
    const w = entry.width ?? 4, h = entry.height ?? 3;
    const at = (along, out) => [pe + de * along + oe * out, pn + dn * along + on * out];
    addOrientedBox(doorGlass, at(0, 0.05), [de, dn], w / 2, 0.04, 0, h);
    addOrientedBox(doorFrames, at(0, 0.14), [de, dn], w / 2 + 0.22, 0.14, h, 0.35); // linteau
    for (const side of [-1, 1]) addOrientedBox(doorFrames, at(side * (w / 2 + 0.11), 0.14), [de, dn], 0.11, 0.14, 0, h);
    addOrientedBox(doorFrames, at(0, 0.1), [de, dn], 0.05, 0.08, 0, h); // montant central
    const mat = [at(-w / 2 - 0.6, 0), at(w / 2 + 0.6, 0), at(w / 2 + 0.6, 3.2), at(-w / 2 - 0.6, 3.2)];
    addFlatPolygon(doorMats, [mat], Y.surface + 0.006);
    entrances.push({ name: entry.name, point: [pe, pn], normal: [oe, on] });
  }
  addMesh(doorMats, siteMaterial(C.entranceMat), { name: 'dallage entrée' });
  addMesh(doorGlass, siteMaterial(C.glass, { roughness: 0.2 }), { name: 'portes' });
  addMesh(doorFrames, siteMaterial(C.iut, { roughness: 0.7 }), { castShadow: true, name: 'encadrements' });

  // --- Clôtures --------------------------------------------------------------------
  // wall : muret de béton (hauteur) sous la grille ; bars: false : poteaux et lisses seulement (portail).
  const fences = new GeometryBuilder();
  const fenceWalls = new GeometryBuilder();
  for (const f of extras.fences ?? []) {
    const wall = f.wall ?? 0;
    addRailing(fences, f.line, f.height ?? 1.2, wall, undefined, f.bars === false ? 0 : 0.25);
    for (let i = 0; wall > 0 && i < f.line.length - 1; i++) {
      const [e1, n1] = f.line[i], [e2, n2] = f.line[i + 1];
      const len = Math.hypot(e2 - e1, n2 - n1);
      addOrientedBox(fenceWalls, [(e1 + e2) / 2, (n1 + n2) / 2], [(e2 - e1) / len, (n2 - n1) / len], len / 2, 0.14, 0, wall);
    }
  }
  addMesh(fences, siteMaterial(C.fence, { roughness: 0.6 }), { castShadow: true, name: 'clôtures' });
  addMesh(fenceWalls, siteMaterial(C.concrete, { roughness: 0.9 }), { castShadow: true, name: 'murets' });

  // --- Enseignes ----------------------------------------------------------------------
  for (const s of extras.signs ?? []) group.add(s.text ? createRaisedLetters(s) : createSign(s));

  // --- Arbres et lampadaires ---------------------------------------------------------
  addTrees(group, extras.trees ?? []);
  addLamps(group, extras.lamps ?? []);

  return { group, buildingMeshes, infos, entrances };
}

/**
 * Raccorde un contour aux murs voisins : les sommets restés à moins de maxGap d'un mur (écart entre
 * deux relevés IGN) sont posés dessus et enfoncés de overlap, pour ne laisser aucun jour.
 */
function joinOutline(ring, wallRings, maxGap = 1.5, overlap = 0.15) {
  return ring.map((p) => {
    const wall = nearestWall(wallRings, p);
    if (!wall || wall.d < 0.01 || wall.d > maxGap) return p;
    const k = (wall.d + overlap) / wall.d;
    return [p[0] + (wall.point[0] - p[0]) * k, p[1] + (wall.point[1] - p[1]) * k];
  });
}

/**
 * Pointe creuse (proue du navire), de bas en haut : socle plein dont le dessus est une terrasse
 * (garde-corps au bord), niveau ouvert sur poteaux, puis un étage couvert : plancher, murs minces le long
 * du contour (raccordés en onglet pour une pointe nette, ouvertures découpées), toit à la hauteur
 * `roof` des autres toits, murs prolongés en acrotère jusqu'à `top`.
 * Une ouverture sans y0 / y1 va du plancher au toit : l'étage y devient un balcon couvert
 * (garde-corps si `railing`). Sur les tronçons `skirts`, le mur descend sous le plancher jusqu'à `bottom`.
 * Le contour va de la base est à la base ouest en passant par la proue (sens trigo : intérieur à gauche) ;
 * sa base est le mur du bâtiment, contre lequel s'appuient les dalles et les murs.
 */
function addHollowTip(builder, { outline, podium, railing, floor, thickness, openings = [], skirts = [], columns = [] }, top, roof, extra) {
  const t = thickness;
  const cum = cumulativeLengths(outline);
  const wallBottom = (s) => skirts.find((k) => s > k.s0 && s < k.s1)?.bottom ?? floor;
  const inner = insetTip(outline, t);
  openings = openings.map((o) => ({ ...o, y0: o.y0 ?? floor + t, y1: o.y1 ?? roof - t }));
  for (const o of openings) {
    if (o.railing) addRailing(builder, offsetPolyline(subPolyline(outline, cum, o.s0, o.s1), t / 2), railing, o.y0, extra, 0.25);
  }

  addPrism(builder, outline, 0, podium, extra); // socle
  addRailing(builder, insetTip(outline, t / 2), railing, podium, extra, 0.25); // garde-corps de la terrasse
  addPrism(builder, inner, floor, t, extra); // plancher de l'étage
  addPrism(builder, inner, roof - t, t, extra); // toit

  // Murs : un morceau par tronçon du contour, coupé aux bords des ouvertures. Chaque morceau va du bord
  // du contour à sa parallèle intérieure ; aux angles, les morceaux voisins se rejoignent en onglet.
  for (let i = 0; i < outline.length - 1; i++) {
    const A = outline[i], B = outline[i + 1];
    const len = cum[i + 1] - cum[i];
    const dir = [(B[0] - A[0]) / len, (B[1] - A[1]) / len];
    const QA = inner[i], QB = inner[i + 1];
    const innerLen = Math.hypot(QB[0] - QA[0], QB[1] - QA[1]);
    const shift = (A[0] - QA[0]) * dir[0] + (A[1] - QA[1]) * dir[1]; // recul de l'onglet en A
    const outerAt = (s) => [A[0] + dir[0] * (s - cum[i]), A[1] + dir[1] * (s - cum[i])];
    const innerAt = (s) => {
      const l = Math.min(Math.max(s - cum[i] + shift, 0), innerLen);
      return [QA[0] + dir[0] * l, QA[1] + dir[1] * l];
    };
    const cuts = [cum[i], cum[i + 1]];
    for (const o of openings) for (const s of [o.s0, o.s1]) if (s > cum[i] && s < cum[i + 1]) cuts.push(s);
    cuts.sort((a, b) => a - b);
    for (let k = 0; k < cuts.length - 1; k++) {
      const s0 = cuts[k], s1 = cuts[k + 1];
      if (s1 - s0 < 0.01) continue;
      const mid = (s0 + s1) / 2;
      const hole = openings.find((o) => mid > o.s0 && mid < o.s1);
      const bottom = wallBottom(mid);
      const bands = hole ? [[bottom, hole.y0], [hole.y1, top]] : [[bottom, top]];
      const piece = [outerAt(s0), outerAt(s1), k === cuts.length - 2 ? QB : innerAt(s1), k === 0 ? QA : innerAt(s0)];
      for (const [y0, y1] of bands) addPrism(builder, piece, y0, y1 - y0, extra);
    }
  }

  // Poteaux sous les murs, entre la terrasse et le plancher de l'étage.
  for (const s of columns) {
    const i = Math.max(0, Math.min(outline.length - 2, cum.findIndex((c) => c >= s) - 1));
    const [ae, an] = outline[i], [be, bn] = outline[i + 1];
    const k = (s - cum[i]) / (cum[i + 1] - cum[i]);
    const len = cum[i + 1] - cum[i];
    const ce = ae + (be - ae) * k - ((bn - an) / len) * (t / 2), cn = an + (bn - an) * k + ((be - ae) / len) * (t / 2);
    addBox(builder, [ce - 0.17, cn - 0.17, ce + 0.17, cn + 0.17], podium, wallBottom(s) - podium, extra);
  }
}

/**
 * Contour ouvert (sens trigo, refermé par sa base) décalé de `d` vers l'intérieur, en onglet aux angles.
 * La base n'est pas décalée : les deux bouts glissent le long d'elle.
 */
function insetTip(outline, d) {
  const n = outline.length;
  const normal = (a, b) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  };
  const base = normal(outline[n - 1], outline[0]);
  return outline.map((p, i) => {
    // Point à la distance da du côté a (côté précédent) et db du côté b (côté suivant).
    const a = i === 0 ? base : normal(outline[i - 1], p), da = i === 0 ? 0 : d;
    const b = i === n - 1 ? base : normal(p, outline[i + 1]), db = i === n - 1 ? 0 : d;
    const det = a[0] * b[1] - a[1] * b[0];
    if (Math.abs(det) < 1e-6) return [p[0] + a[0] * d, p[1] + a[1] * d];
    return [p[0] + (da * b[1] - a[1] * db) / det, p[1] + (a[0] * db - da * b[0]) / det];
  });
}

/** Point le plus proche sur les murs (anneaux en sens trigo), avec la direction du mur. */
function nearestWall(rings, [pe, pn]) {
  let best = null;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((pe - a[0]) * dx + (pn - a[1]) * dy) / len2));
      const q = [a[0] + dx * t, a[1] + dy * t];
      const d = Math.hypot(pe - q[0], pn - q[1]);
      if (!best || d < best.d) {
        const len = Math.sqrt(len2);
        best = { d, point: q, dir: [dx / len, dy / len] };
      }
    }
  }
  return best;
}

const DIRECTIONS = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };

/** Un mur (milieu, normale extérieure en est/nord) correspond-il à une règle de façade ? */
function ruleMatches(rule, [e, n], [ne, nn]) {
  if (rule.northOf !== undefined && !(n > rule.northOf)) return false;
  if (rule.southOf !== undefined && !(n < rule.southOf)) return false;
  if (rule.eastOf !== undefined && !(e > rule.eastOf)) return false;
  if (rule.westOf !== undefined && !(e < rule.westOf)) return false;
  if (rule.facing) {
    const [de, dn] = DIRECTIONS[rule.facing];
    if (ne * de + nn * dn < 0.5) return false;
  }
  if (rule.near) {
    const [x, y, r] = rule.near;
    if (Math.hypot(e - x, n - y) > r) return false;
  }
  return true;
}

/** Enseigne en lettres claires sur une façade (texture dessinée à la volée, sans fichier). */
function createSign({ lines, wall, from, width, bottom, height }) {
  const [[e1, n1], [e2, n2]] = wall;
  const len = Math.hypot(e2 - e1, n2 - n1);
  const de = (e2 - e1) / len, dn = (n2 - n1) / len;
  const ne = dn, nn = -de; // normale extérieure (anneau en sens trigo)
  const s = from + width / 2;
  const ce = e1 + de * s + ne * 0.06;
  const cn = n1 + dn * s + nn * 0.06;

  const canvas = document.createElement('canvas');
  const scale = 140; // pixels par mètre
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = CONFIG.colors.sign;
  drawSignLines(ctx, canvas, lines, scale);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const material = siteMaterial('#ffffff', {
    map: texture,
    alphaTest: 0.35,
    roughness: 0.5,
    emissive: '#ffffff',
    emissiveMap: texture,
    emissiveIntensity: CONFIG.colors.signGlow ?? 0,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(ce, bottom + height / 2, -cn);
  mesh.rotation.y = Math.atan2(ne, -nn);
  mesh.name = 'enseigne';
  return mesh;
}

const polygonShape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));

// Lettres bâton des mots en relief (seulement les capitales utilisées sur le site), en mètres :
// posées sur la ligne de base à partir de x0 ; h = hauteur des lettres, t = épaisseur du trait.
const RAISED_GLYPHS = {
  I: (x0, h, t) => ({ width: t, shapes: [polygonShape([[x0, 0], [x0 + t, 0], [x0 + t, h], [x0, h]])] }),
  T: (x0, h, t) => {
    const w = 0.8 * h, a = x0 + (w - t) / 2, b = a + t;
    const outline = [[a, 0], [b, 0], [b, h - t], [x0 + w, h - t], [x0 + w, h], [x0, h], [x0, h - t], [a, h - t]];
    return { width: w, shapes: [polygonShape(outline)] };
  },
  U: (x0, h, t) => {
    const w = 0.76 * h, r = w / 2;
    const s = new THREE.Shape();
    s.moveTo(x0, h);
    s.lineTo(x0, r);
    s.absarc(x0 + r, r, r, Math.PI, 2 * Math.PI, false); // fond arrondi, bord extérieur
    s.lineTo(x0 + w, h);
    s.lineTo(x0 + w - t, h);
    s.lineTo(x0 + w - t, r);
    s.absarc(x0 + r, r, r - t, 2 * Math.PI, Math.PI, true); // bord intérieur
    s.lineTo(x0 + t, h);
    s.closePath();
    return { width: w, shapes: [s] };
  },
  ' ': (x0, h) => ({ width: 0.4 * h, shapes: [] }),
};

/**
 * Mot en lettres en relief sur une façade (« IUT » en haut de la proue) : lettres bâton extrudées de
 * `relief` m, centrées dans la zone [from, from + width] du mur, de `bottom` à `bottom + height`.
 */
function createRaisedLetters({ text, wall, from, width, bottom, height, relief = 0.08 }) {
  const [[e1, n1], [e2, n2]] = wall;
  const len = Math.hypot(e2 - e1, n2 - n1);
  const de = (e2 - e1) / len, dn = (n2 - n1) / len;
  const ne = dn, nn = -de; // normale extérieure (anneau en sens trigo)
  const stroke = 0.17 * height;
  const gap = 0.45 * height; // espace entre deux lettres, large comme sur la façade
  const shapes = [];
  let x = 0;
  for (const ch of text.toUpperCase()) {
    const glyph = RAISED_GLYPHS[ch];
    if (!glyph) continue; // lettre non dessinée
    // La barre du T déborde de sa tige : on la rapproche de la lettre précédente pour un espacement régulier à l’œil.
    if (ch === 'T' && x > 0) x -= 0.2 * height;
    const g = glyph(x, height, stroke);
    shapes.push(...g.shapes);
    x += g.width + gap;
  }
  const wordWidth = Math.max(x - gap, 0.01);
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: relief, bevelEnabled: false, curveSegments: 16 });
  geometry.translate(-wordWidth / 2, 0, 0);
  const k = Math.min(1, width / wordWidth); // le mot doit tenir dans la largeur prévue
  geometry.scale(k, k, 1);

  const s = from + width / 2;
  const material = siteMaterial(CONFIG.colors.sign, {
    roughness: 0.5,
    emissive: CONFIG.colors.sign,
    emissiveIntensity: CONFIG.colors.signGlow ?? 0,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(e1 + de * s + ne * 0.01, bottom, -(n1 + dn * s + nn * 0.01));
  mesh.rotation.y = Math.atan2(ne, -nn);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = siteDepthMaterial();
  mesh.name = 'enseigne';
  return mesh;
}

/** Lignes à droite d'une barre verticale, initiales agrandies (enseigne « Institut universitaire de technologie »). */
function drawSignLines(ctx, canvas, lines, scale) {
  // Une ligne = texte à droite de la barre (initiale agrandie), avec un éventuel mot placé
  // à gauche de la barre : { before: 'DE', text: 'TECHNOLOGIE' }. Les initiales forment « IUT ».
  const rows = lines.map((l) => (typeof l === 'string' ? { before: '', text: l } : { before: l.before ?? '', text: l.text }));
  const barW = 0.16 * scale;
  const gap = 0.22 * scale;
  const lineH = canvas.height / rows.length;
  const fonts = (size) => [
    `700 ${Math.round(size * 1.3)}px "Segoe UI", Roboto, Arial, sans-serif`, // initiale agrandie
    `600 ${Math.round(size)}px "Segoe UI", Roboto, Arial, sans-serif`,
  ];
  const measure = (size) => {
    const [big, normal] = fonts(size);
    ctx.font = normal;
    const before = Math.max(0, ...rows.map((r) => (r.before ? ctx.measureText(r.before).width : 0)));
    const after = Math.max(
      ...rows.map((r) => {
        ctx.font = big;
        const w0 = ctx.measureText(r.text[0]).width + size * 0.08;
        ctx.font = normal;
        return w0 + ctx.measureText(r.text.slice(1)).width;
      }),
    );
    return { before, total: (before ? before + gap : 0) + barW + gap + after };
  };
  // Taille de lettre la plus grande qui fait tenir l'ensemble dans la largeur de l'enseigne.
  let size = lineH * 0.7;
  size *= Math.min(1, (canvas.width - 0.1 * scale) / measure(size).total);
  const { before } = measure(size);
  const barX = before ? before + gap : 0;
  ctx.fillRect(barX, 0, barW, canvas.height); // barre verticale
  const left = barX + barW + gap;
  rows.forEach((r, i) => {
    const baseline = lineH * (i + 0.78);
    const [big, normal] = fonts(size);
    if (r.before) {
      ctx.font = normal;
      ctx.textAlign = 'right';
      ctx.fillText(r.before, barX - gap, baseline);
      ctx.textAlign = 'left';
    }
    ctx.font = big;
    ctx.fillText(r.text[0], left, baseline);
    const x = left + ctx.measureText(r.text[0]).width + size * 0.08;
    ctx.font = normal;
    ctx.fillText(r.text.slice(1), x, baseline);
  });
}

/** Rangée de places : séparateurs perpendiculaires + ligne de fond. */
function addParkingRow(builder, { from, to, depth, count }) {
  const de = to[0] - from[0], dn = to[1] - from[1];
  const len = Math.hypot(de, dn);
  const ue = de / len, un = dn / len; // sens de la rangée
  const pe = -un, pn = ue; // perpendiculaire (vers le nord pour une rangée ouest → est)
  const width = len / count;
  for (let k = 0; k <= count; k++) {
    const a = [from[0] + ue * width * k, from[1] + un * width * k];
    const b = [a[0] + pe * depth, a[1] + pn * depth];
    addRibbon(builder, [toXZ(a), toXZ(b)], 0.08, Y.stall);
  }
  const back0 = [from[0] + pe * depth, from[1] + pn * depth];
  const back1 = [to[0] + pe * depth, to[1] + pn * depth];
  addRibbon(builder, [toXZ(back0), toXZ(back1)], 0.08, Y.stall);
}

/** Point le plus proche sur l'axe des rues, avec la direction et la largeur de la rue. */
function nearestRoad(roads, [pe, pn]) {
  let best = null;
  for (const r of roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((pe - a[0]) * dx + (pn - a[1]) * dy) / len2));
      const q = [a[0] + dx * t, a[1] + dy * t];
      const d = Math.hypot(pe - q[0], pn - q[1]);
      if (!best || d < best.d) {
        const len = Math.sqrt(len2);
        best = { d, point: q, dir: [dx / len, dy / len], w: r.w };
      }
    }
  }
  return best;
}

/** Arbres stylisés (couronne facettée + tronc), en instances pour rester léger. */
function addTrees(group, trees) {
  if (!trees.length) return;
  const C = CONFIG.colors;
  const crowns = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    siteMaterial(C.tree, { flatShading: true, roughness: 0.95 }),
    trees.length,
  );
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.2, 1, 6).translate(0, 0.5, 0),
    siteMaterial(C.trunk),
    trees.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  trees.forEach(([e, n, r, trunk], i) => {
    const trunkH = trunk ?? 1.8 + r * 0.5; // hauteur du tronc donnée pour les arbres taillés (têtards)
    q.setFromAxisAngle(up, i * 1.7);
    crowns.setMatrixAt(i, m.compose(p.set(e, trunkH + r * 0.7, -n), q, s.set(r, r * 0.9, r)));
    trunks.setMatrixAt(i, m.compose(p.set(e, 0, -n), q.identity(), s.set(1, trunkH + r * 0.3, 1)));
  });
  for (const mesh of [crowns, trunks]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = siteDepthMaterial();
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  crowns.name = 'arbres';
}

/**
 * Mobilier des cours : bancs (pieds de béton, assise et dossier en lattes), tables de pique-nique
 * en béton, lampadaires de jardin (mât et chapeau plat), corbeilles sur poteau.
 * Angles en degrés, 0 = est, 90 = nord.
 */
function addStreetFurniture(addMesh, extras) {
  const C = CONFIG.colors;
  const concrete = new GeometryBuilder();
  const wood = new GeometryBuilder();
  const metal = new GeometryBuilder();
  const dark = new GeometryBuilder();
  const dir = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  // Point à `a` m le long de `along` et `c` m sur sa droite.
  const at = ([e, n], [de, dn], a, c) => [e + de * a + dn * c, n + dn * a - de * c];
  const ring = ([e, n], r, k) => Array.from({ length: k }, (_, i) => [e + r * Math.cos((2 * Math.PI * i) / k), n + r * Math.sin((2 * Math.PI * i) / k)]);

  for (const { at: p, face } of extras.benches ?? []) {
    const along = dir(face - 90); // la longueur du banc, assis face à `face` : le dossier est derrière (à droite)
    for (const a of [-0.72, 0.72]) {
      addOrientedBox(concrete, at(p, along, a, 0), along, 0.07, 0.27, 0, 0.42); // pied
      addOrientedBox(concrete, at(p, along, a, 0.22), along, 0.07, 0.06, 0.42, 0.46); // montant du dossier
    }
    addOrientedBox(wood, at(p, along, 0, -0.02), along, 0.95, 0.22, 0.42, 0.05); // assise
    addOrientedBox(wood, at(p, along, 0, 0.25), along, 0.95, 0.025, 0.52, 0.34); // dossier
  }
  for (const { at: p, cap } of extras.picnicTables ?? []) {
    const along = dir(cap);
    addOrientedBox(concrete, p, along, 0.95, 0.4, 0.68, 0.08); // plateau
    for (const a of [-0.55, 0.55]) addOrientedBox(concrete, at(p, along, a, 0), along, 0.12, 0.2, 0, 0.68);
    for (const c of [-0.75, 0.75]) {
      addOrientedBox(concrete, at(p, along, 0, c), along, 0.95, 0.15, 0.4, 0.06); // bancs
      for (const a of [-0.55, 0.55]) addOrientedBox(concrete, at(p, along, a, c), along, 0.1, 0.1, 0, 0.4);
    }
  }
  for (const p of extras.gardenLamps ?? []) {
    addPrism(metal, ring(p, 0.05, 8), 0, 4.3); // mât
    addPrism(metal, ring(p, 0.09, 8), 4.2, 0.14); // collerette
    addPrism(metal, ring(p, 0.42, 16), 4.34, 0.06); // chapeau
  }
  for (const p of extras.bins ?? []) {
    addPrism(metal, ring(p, 0.035, 6), 0, 0.95);
    addPrism(dark, ring([p[0] + 0.2, p[1]], 0.18, 10), 0.4, 0.55);
  }
  addMesh(concrete, siteMaterial(C.concrete, { roughness: 0.9 }), { castShadow: true, name: 'bancs et tables' });
  addMesh(wood, siteMaterial(C.trunk, { roughness: 0.8 }), { castShadow: true, name: 'lattes des bancs' });
  addMesh(metal, siteMaterial(C.lamp, { roughness: 0.6 }), { castShadow: true, name: 'lampadaires de jardin' });
  addMesh(dark, siteMaterial(C.wheel, { roughness: 0.7 }), { castShadow: true, name: 'corbeilles' });
}

/** Lampadaires : mât fin + tête. */
function addLamps(group, lamps) {
  if (!lamps.length) return;
  const material = siteMaterial(CONFIG.colors.lamp, { roughness: 0.6 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 1, 6).translate(0, 0.5, 0), material, lamps.length);
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.16, 0.7), material, lamps.length);
  const m = new THREE.Matrix4();
  lamps.forEach(([e, n], i) => {
    poles.setMatrixAt(i, m.makeScale(1, 6.5, 1).setPosition(e, 0, -n));
    heads.setMatrixAt(i, m.makeTranslation(e, 6.55, -n));
  });
  for (const mesh of [poles, heads]) {
    mesh.castShadow = true;
    mesh.customDepthMaterial = siteDepthMaterial();
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  poles.name = 'lampadaires';
}
