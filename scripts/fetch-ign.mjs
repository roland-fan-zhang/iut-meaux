// Télécharge les données BD TOPO de l'IGN (Licence Ouverte 2.0) autour de l'IUT de Meaux
// et les enregistre en coordonnées locales dans src/data/site.json.
//
// Repère local : mètres, x vers l'est, y vers le nord, origine = ORIGIN (Lambert-93).
// Lancer avec : npm run data

import { mkdir, writeFile } from 'node:fs/promises';

const ORIGIN = [691058.46, 6872762.34]; // centre du site, entre le parking et le grand bâtiment blanc
const RADIUS = 340; // rayon conservé autour de l'origine (m)
const WFS = 'https://data.geopf.fr/wfs/ows';
const PAGE = 1000;
const OUT = new URL('../src/data/site.json', import.meta.url);

const r2 = (v) => Math.round(v * 100) / 100;
const toLocal = ([x, y]) => [r2(x - ORIGIN[0]), r2(y - ORIGIN[1])];

async function fetchLayer(layer) {
  const [x0, y0] = ORIGIN;
  const bbox = [x0 - RADIUS, y0 - RADIUS, x0 + RADIUS, y0 + RADIUS].map((v) => v.toFixed(2)).join(',');
  const features = [];
  for (let start = 0; ; start += PAGE) {
    const url =
      `${WFS}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:${layer}` +
      `&OUTPUTFORMAT=application/json&SRSNAME=EPSG:2154` +
      `&BBOX=${bbox},urn:ogc:def:crs:EPSG::2154&COUNT=${PAGE}&STARTINDEX=${start}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${layer} : HTTP ${res.status}`);
    const page = (await res.json()).features ?? [];
    features.push(...page);
    if (page.length < PAGE) break;
  }
  console.log(`${layer.padEnd(26)} ${features.length} objets`);
  return features;
}

// --- Géométrie -----------------------------------------------------------------

function signedArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

// Anneau local propre : sans doublons consécutifs ni point de fermeture.
function cleanRing(coords) {
  const out = [];
  for (const c of coords) {
    const p = toLocal(c);
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.05) out.push(p);
  }
  if (out.length > 1) {
    const [a, b] = [out[0], out[out.length - 1]];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 0.05) out.pop();
  }
  return out;
}

// Polygone = [extérieur (sens trigo), ...trous (sens horaire)]
function polygonsOf(geom) {
  const raw = geom.type === 'MultiPolygon' ? geom.coordinates : geom.type === 'Polygon' ? [geom.coordinates] : [];
  const polys = [];
  for (const rings of raw) {
    const cleaned = rings.map(cleanRing).filter((r) => r.length >= 3);
    if (!cleaned.length) continue;
    const [outer, ...holes] = cleaned;
    if (signedArea(outer) < 0) outer.reverse();
    for (const h of holes) if (signedArea(h) > 0) h.reverse();
    polys.push([outer, ...holes]);
  }
  return polys;
}

function centroid(polys) {
  let sx = 0, sy = 0, n = 0;
  for (const [outer] of polys) for (const [x, y] of outer) { sx += x; sy += y; n++; }
  return n ? [sx / n, sy / n] : [0, 0];
}

// Découpe d'un anneau par le carré [-L, L]² (Sutherland–Hodgman), pour les grandes surfaces.
function clipRingToSquare(ring, L) {
  const edges = [
    (p) => p[0] >= -L, (p) => p[0] <= L, (p) => p[1] >= -L, (p) => p[1] <= L,
  ];
  const inter = [
    (a, b) => lerpAt(a, b, 0, -L), (a, b) => lerpAt(a, b, 0, L),
    (a, b) => lerpAt(a, b, 1, -L), (a, b) => lerpAt(a, b, 1, L),
  ];
  let out = ring;
  for (let e = 0; e < 4 && out.length; e++) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      const inCur = edges[e](cur), inPrev = edges[e](prev);
      if (inCur) {
        if (!inPrev) out.push(inter[e](prev, cur));
        out.push(cur);
      } else if (inPrev) {
        out.push(inter[e](prev, cur));
      }
    }
  }
  return out.map(([x, y]) => [r2(x), r2(y)]);
}
function lerpAt(a, b, axis, v) {
  const t = (v - a[axis]) / (b[axis] - a[axis]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
function clipPolygons(polys, L) {
  return polys
    .map((rings) => rings.map((r) => clipRingToSquare(r, L)).filter((r) => r.length >= 3))
    .filter((rings) => rings.length && Math.abs(signedArea(rings[0])) > 1);
}

// Lignes : on ne garde que les portions situées dans le rayon (avec une marge).
function linesOf(geom, maxDist) {
  const raw = geom.type === 'MultiLineString' ? geom.coordinates : geom.type === 'LineString' ? [geom.coordinates] : [];
  const out = [];
  for (const line of raw) {
    let run = [];
    for (const c of line) {
      const p = toLocal(c);
      if (Math.hypot(p[0], p[1]) <= maxDist) {
        const last = run[run.length - 1];
        if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.05) run.push(p);
      } else {
        if (run.length >= 2) out.push(run);
        run = [];
      }
    }
    if (run.length >= 2) out.push(run);
  }
  return out;
}

// --- Couches -------------------------------------------------------------------

function defaultRoadWidth(p) {
  const lanes = p.nombre_de_voies || 0;
  switch (p.nature) {
    case 'Sentier': case 'Escalier': return 2;
    case 'Chemin': case 'Route empierrée': return 3;
    case 'Route à 2 chaussées': return Math.max(lanes, 1) * 3.2;
    default: return Math.max(lanes, 2) * 2.8;
  }
}

async function main() {
  const [bat, routes, rails, eaux, veg] = await Promise.all([
    fetchLayer('batiment'),
    fetchLayer('troncon_de_route'),
    fetchLayer('troncon_de_voie_ferree'),
    fetchLayer('surface_hydrographique'),
    fetchLayer('zone_de_vegetation'),
  ]);

  const buildings = [];
  for (const f of bat) {
    const p = f.properties;
    const polys = polygonsOf(f.geometry);
    if (!polys.length) continue;
    const [cx, cy] = centroid(polys);
    if (Math.hypot(cx, cy) > RADIUS) continue;
    const area = polys.reduce((t, [outer]) => t + Math.abs(signedArea(outer)), 0);
    if (area < 6) continue;
    let h = p.hauteur;
    if (!(h > 0)) h = p.nombre_d_etages > 0 ? p.nombre_d_etages * 3 + 1 : p.usage_1 === 'Annexe' ? 3 : 7;
    buildings.push({ id: p.cleabs, h: r2(h), usage: p.usage_1 ?? null, polys });
  }

  const roads = [];
  for (const f of routes) {
    const p = f.properties;
    if (p.fictif || p.position_par_rapport_au_sol < 0) continue;
    const w = p.largeur_de_chaussee > 0 ? p.largeur_de_chaussee : defaultRoadWidth(p);
    for (const pts of linesOf(f.geometry, RADIUS + 30)) {
      roads.push({
        nature: p.nature,
        name: p.nom_collaboratif_gauche || p.nom_collaboratif_droite || null,
        w: r2(w),
        lanes: p.nombre_de_voies ?? null,
        dir: p.sens_de_circulation ?? null,
        pts,
      });
    }
  }

  const railways = [];
  for (const f of rails) {
    if (f.properties.position_par_rapport_au_sol < 0) continue;
    for (const pts of linesOf(f.geometry, RADIUS + 30)) {
      railways.push({ tracks: f.properties.nombre_de_voies ?? 1, pts });
    }
  }

  const water = eaux
    .map((f) => ({ nature: f.properties.nature, polys: clipPolygons(polygonsOf(f.geometry), RADIUS) }))
    .filter((w) => w.polys.length);
  const vegetation = veg
    .map((f) => ({ nature: f.properties.nature, polys: clipPolygons(polygonsOf(f.geometry), RADIUS) }))
    .filter((v) => v.polys.length);

  const site = {
    meta: {
      source: 'IGN — BD TOPO®, Licence Ouverte Etalab 2.0',
      generated: new Date().toISOString().slice(0, 10),
      originLambert93: ORIGIN,
      radius: RADIUS,
      axes: 'x = est, y = nord (mètres)',
    },
    buildings,
    roads,
    railways,
    water,
    vegetation,
  };

  await mkdir(new URL('.', OUT), { recursive: true });
  const json = JSON.stringify(site);
  await writeFile(OUT, json);
  console.log(
    `\n=> ${buildings.length} bâtiments, ${roads.length} tronçons de route, ${railways.length} voies ferrées, ` +
      `${water.length} surfaces d'eau, ${vegetation.length} zones de végétation (${(json.length / 1024).toFixed(0)} Ko)`,
  );
}

main().catch((err) => {
  console.error('Échec :', err.message);
  process.exit(1);
});
