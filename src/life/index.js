import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Fleet, Traffic, Parking } from './vehicles.js';
import { Crowd } from './people.js';
import { isFootway } from '../footways.js';

function pointInPolygon([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Vie de la scène : circulation, parking de l'IUT, piétons. */
export function createLife(site, extras) {
  const group = new THREE.Group();
  group.name = 'vie';
  const uniforms = { uTime: { value: 0 } };
  // Pas de circulation dans les zones piétonnes (parvis) : on écarte les rues qui les traversent.
  const pedestrianZones = (extras.plazas ?? []).filter((p) => p.pedestrian).map((p) => p.polygon);
  const crossesZone = (r) => {
    const inside = r.pts.filter((pt) => pedestrianZones.some((poly) => pointInPolygon(pt, poly))).length;
    return inside >= Math.max(1, r.pts.length / 2);
  };
  const roads = site.roads.filter((r) => !isFootway(r, extras) && !crossesZone(r));
  const L = CONFIG.life;

  const fleet = new Fleet(group, 32);
  const traffic = new Traffic(roads, fleet, { count: L.movingCars, radius: CONFIG.fade.end });
  const parking = new Parking(extras, roads, fleet, { fill: L.parkingFill, interval: L.parkingInterval });
  const crowd = new Crowd(group, extras, uniforms, { count: L.pedestrians });
  fleet.commit();

  return {
    group,
    traffic,
    parking,
    crowd,
    update(dt, time) {
      uniforms.uTime.value = time % 3600; // reste précis sur une journée entière
      traffic.update(dt);
      parking.update(dt);
      crowd.update(dt);
      fleet.commit();
    },
    stats() {
      const parked = parking.stalls.filter((s) => s.car).length;
      return `${traffic.cars.length} voitures roulent, ${parked} garées, ${parking.moves.length} en manœuvre, ${crowd.people.length} piétons`;
    },
  };
}
