import * as THREE from 'three';
import { CAR_TYPES, createCarGeometry, createCarMaterial, createBlobMesh, pickCarType } from './models.js';
import { polyline, pointAt, direction, signedAngle, smoothstep, lerp } from './paths.js';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v3 = new THREE.Vector3();
const scale = new THREE.Vector3();
const color = new THREE.Color();

/** Toutes les voitures de la scène, réparties par modèle dans des maillages instanciés. */
export class Fleet {
  constructor(group, capacity = 32) {
    this.capacity = capacity;
    const material = createCarMaterial();
    this.types = CAR_TYPES.map((type) => {
      const geometry = createCarGeometry(type);
      const lights = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      lights.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aLights', lights);
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.name = `voitures-${type.name}`;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < capacity; i++) {
        mesh.setMatrixAt(i, HIDDEN);
        mesh.setColorAt(i, color.setScalar(1));
      }
      group.add(mesh);
      return { type, mesh, lights, free: Array.from({ length: capacity }, (_, i) => capacity - 1 - i) };
    });
    this.blobs = createBlobMesh(capacity * CAR_TYPES.length);
    for (let i = 0; i < this.blobs.count; i++) this.blobs.setMatrixAt(i, HIDDEN);
    group.add(this.blobs);
    this.poses = new Map(); // dernière position connue de chaque voiture (pour éviter les collisions)
  }

  key(handle) {
    return handle.typeIndex * this.capacity + handle.slot;
  }

  poseOf(handle) {
    return this.poses.get(this.key(handle));
  }

  /**
   * Distance libre devant une voiture qui avance dans la direction (de, dn) :
   * on regarde les autres voitures en mouvement qui se trouvent dans son couloir.
   */
  obstacleAhead(handle, e, n, de, dn, range = 28) {
    const L = handle.type.length, W = handle.type.width;
    let gap = Infinity;
    for (const o of this.poses.values()) {
      if (o.handle === handle || !o.moving) continue;
      const dx = o.e - e, dy = o.n - n;
      const fwd = dx * de + dy * dn;
      if (fwd <= 0 || fwd > range) continue;
      const ce = Math.cos(o.heading), cn = Math.sin(o.heading); // avant de l'autre voiture
      const lat = Math.abs(-dx * dn + dy * de);
      const extLat = Math.abs(-ce * dn + cn * de) * (o.L / 2) + Math.abs(cn * dn + ce * de) * (o.W / 2);
      if (lat > W / 2 + extLat + 0.35) continue;
      const extFwd = Math.abs(ce * de + cn * dn) * (o.L / 2) + Math.abs(-cn * de + ce * dn) * (o.W / 2);
      gap = Math.min(gap, fwd - L / 2 - extFwd);
    }
    return gap;
  }

  acquire(typeIndex = pickCarType()) {
    const t = this.types[typeIndex];
    const slot = t.free.pop();
    if (slot === undefined) return null;
    t.mesh.setColorAt(slot, color.setScalar(0.84 + Math.random() * 0.18));
    t.mesh.instanceColor.needsUpdate = true;
    return { typeIndex, slot, type: t.type };
  }

  release(handle) {
    const t = this.types[handle.typeIndex];
    t.mesh.setMatrixAt(handle.slot, HIDDEN);
    t.lights.setXYZ(handle.slot, 0, 0, 0);
    this.blobs.setMatrixAt(handle.typeIndex * this.capacity + handle.slot, HIDDEN);
    this.poses.delete(this.key(handle));
    t.free.push(handle.slot);
  }

  /**
   * Place une voiture : position (est, nord), cap (radians, 0 = vers l'est), feux [stop, gauche, droite].
   * `moving` = voiture qui roule (les voitures garées ne bloquent pas les manœuvres).
   */
  place(handle, e, n, heading, brake = 0, left = 0, right = 0, moving = false) {
    const t = this.types[handle.typeIndex];
    this.poses.set(this.key(handle), { handle, e, n, heading, moving, L: t.type.length, W: t.type.width });
    q.setFromAxisAngle(UP, heading);
    t.mesh.setMatrixAt(handle.slot, m4.compose(v3.set(e, 0, -n), q, scale.set(1, 1, 1)));
    t.lights.setXYZ(handle.slot, brake, left, right);
    m4.compose(v3.set(e, 0.07, -n), q, scale.set(t.type.length + 0.9, 1, t.type.width + 0.7));
    this.blobs.setMatrixAt(handle.typeIndex * this.capacity + handle.slot, m4);
  }

  commit() {
    for (const t of this.types) {
      t.mesh.instanceMatrix.needsUpdate = true;
      t.lights.needsUpdate = true;
    }
    this.blobs.instanceMatrix.needsUpdate = true;
  }
}

const blinking = (time) => (Math.floor(time * 3) % 2 === 0 ? 1 : 0);

/**
 * Circulation sur le réseau de rues IGN : sens de circulation respectés, conduite à droite,
 * ralentissement avant les virages, distance de sécurité, priorité au premier arrivé aux carrefours.
 */
export class Traffic {
  constructor(roads, fleet, { count, radius }) {
    this.fleet = fleet;
    this.count = count;
    this.cars = [];
    this.time = 0;
    this.spawnMin = radius - 6;
    this.despawn = radius + 55;
    this.cooldown = 0;
    this.buildGraph(roads);
    this.populate();
  }

  buildGraph(roads) {
    const nodes = new Map();
    const key = ([e, n]) => `${Math.round(e * 2)}:${Math.round(n * 2)}`;
    const node = (p) => {
      const k = key(p);
      if (!nodes.has(k)) nodes.set(k, { p, d: Math.hypot(p[0], p[1]), out: [], holder: null, heldAt: 0 });
      return nodes.get(k);
    };
    this.edges = [];
    for (const r of roads) {
      if (r.w < 3 || !r.pts.some((p) => Math.hypot(p[0], p[1]) < this.despawn)) continue;
      const a = node(r.pts[0]);
      const b = node(r.pts[r.pts.length - 1]);
      if (a === b) continue;
      const twoWay = r.dir !== 'Sens direct' && r.dir !== 'Sens inverse';
      const road = { w: r.w, twoWay, name: r.name };
      const add = (from, to, pts) => {
        const pl = polyline(pts);
        if (pl.length < 2) return;
        const edge = {
          from, to, pl, road,
          offset: twoWay ? Math.min(r.w / 4, 2.4) : 0,
          startDir: direction(pts[0], pts[1]),
          endDir: direction(pts[pts.length - 2], pts[pts.length - 1]),
        };
        from.out.push(edge);
        this.edges.push(edge);
      };
      if (r.dir !== 'Sens inverse') add(a, b, r.pts);
      if (r.dir !== 'Sens direct') add(b, a, [...r.pts].reverse());
    }
    for (const e of this.edges) {
      e.reverse = this.edges.find((o) => o.road === e.road && o.from === e.to && o.to === e.from) || null;
    }
    // Impasses dans la zone visible (souvent créées par les allées piétonnes) : une voiture y
    // disparaîtrait sous les yeux du public, on retire donc les tronçons qui y mènent.
    for (let changed = true; changed; ) {
      changed = false;
      for (const e of [...this.edges]) {
        if (e.to.d > this.despawn - 5) continue;
        if (e.to.out.some((o) => o !== e.reverse)) continue;
        this.edges.splice(this.edges.indexOf(e), 1);
        e.from.out.splice(e.from.out.indexOf(e), 1);
        changed = true;
      }
    }
    this.spawnEdges = this.edges.filter((e) => e.from.d >= this.spawnMin && e.from.d <= this.despawn && e.to.d < e.from.d);
    this.innerEdges = this.edges.filter((e) => {
      const mid = pointAt(e.pl, e.pl.length / 2);
      return Math.hypot(mid[0], mid[1]) < this.spawnMin;
    });
  }

  populate() {
    for (let tries = 0; this.cars.length < this.count && tries < 200; tries++) {
      const edge = this.innerEdges[Math.floor(Math.random() * this.innerEdges.length)];
      if (!edge) break;
      const s = Math.random() * edge.pl.length;
      if (this.cars.some((c) => c.edge === edge && Math.abs(c.s - s) < 12)) continue;
      this.spawn(edge, s, 5);
    }
  }

  spawn(edge, s, speed) {
    const handle = this.fleet.acquire();
    if (!handle) return null;
    const car = { handle, edge, s, speed, next: undefined, prev: null, brake: 0, signal: 0, holds: null, dead: false };
    this.cars.push(car);
    return car;
  }

  chooseNext(edge) {
    const options = edge.to.out.filter((o) => o !== edge.reverse);
    if (!options.length) return null;
    const weights = options.map((o) => {
      const straight = edge.endDir[0] * o.startDir[0] + edge.endDir[1] * o.startDir[1];
      return (0.45 + 0.55 * Math.max(straight, -0.3)) * (o.to.d < this.despawn ? 1 : 0.2);
    });
    let r = Math.random() * weights.reduce((t, w) => t + w, 0);
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) return options[i];
    }
    return options[options.length - 1];
  }

  /** Distance libre devant la voiture (même tronçon ou tronçon suivant). */
  gapAhead(car) {
    let gap = Infinity;
    const myHalf = car.handle.type.length / 2;
    for (const o of this.cars) {
      if (o === car || o.dead) continue;
      const half = myHalf + o.handle.type.length / 2;
      if (o.edge === car.edge && o.s > car.s) gap = Math.min(gap, o.s - car.s - half);
      else if (car.next && o.edge === car.next) gap = Math.min(gap, car.edge.pl.length - car.s + o.s - half);
    }
    return gap;
  }

  step(car, dt) {
    if (car.next === undefined) {
      car.next = this.chooseNext(car.edge);
      car.turn = car.next ? signedAngle(car.edge.endDir, car.next.startDir) : 0;
    }
    const edge = car.edge;
    const base = edge.road.w >= 6 ? 8.5 : 6.5;
    const toNode = edge.pl.length - car.s;
    let target = base;

    if (car.next) {
      const vTurn = lerp(base, 2.6, Math.min(Math.abs(car.turn) / 1.4, 1));
      target = Math.min(target, Math.sqrt(vTurn * vTurn + 2 * 2.4 * Math.max(toNode - 1.5, 0)));
      // Carrefour : un seul véhicule à la fois, le premier arrivé passe.
      const node = edge.to;
      if (toNode < 12 && node.out.length >= 2) {
        const busy = node.holder && node.holder !== car && !node.holder.dead && this.time - node.heldAt < 6;
        if (busy) target = Math.min(target, Math.max(0, (toNode - 5) * 0.9));
        else {
          node.holder = car;
          node.heldAt = this.time;
          car.holds = node;
        }
      }
    }

    const gap = this.gapAhead(car);
    if (gap < 25) target = Math.min(target, Math.max(0, (gap - 2.5) * 0.85));

    // Toute autre voiture en mouvement dans le couloir (y compris celles qui manœuvrent au parking).
    const pose = this.fleet.poseOf(car.handle);
    if (pose && !(car.ignoreUntil > this.time)) {
      const obstacle = this.fleet.obstacleAhead(car.handle, pose.e, pose.n, Math.cos(pose.heading), Math.sin(pose.heading));
      if (obstacle < 20) target = Math.min(target, Math.max(0, (obstacle - 2.0) * 0.9));
    }
    // Anti-blocage : après 8 s à l'arrêt, on repart en ignorant brièvement les obstacles.
    if (car.speed < 0.1 && target < 0.1) {
      car.stuck = (car.stuck || 0) + dt;
      if (car.stuck > 8) {
        car.ignoreUntil = this.time + 3;
        car.stuck = 0;
      }
    } else car.stuck = 0;

    const accel = THREE.MathUtils.clamp((target - car.speed) * 1.6, -5.5, 2.2);
    car.speed = Math.max(0, car.speed + accel * dt);
    car.brake = accel < -0.8 || car.speed < 0.25 ? 1 : 0.18;
    car.signal = car.next && toNode < 32 && Math.abs(car.turn) > 0.45 ? Math.sign(car.turn) : 0;
    car.s += car.speed * dt;

    while (car.s >= car.edge.pl.length) {
      if (!car.next) {
        car.dead = true;
        return;
      }
      car.s -= car.edge.pl.length;
      car.prev = car.edge;
      car.edge = car.next;
      car.next = undefined;
      car.next = this.chooseNext(car.edge);
      car.turn = car.next ? signedAngle(car.edge.endDir, car.next.startDir) : 0;
    }
    if (car.holds && car.edge.from === car.holds && car.s > 7) {
      if (car.holds.holder === car) car.holds.holder = null;
      car.holds = null;
    }
    const p = pointAt(car.edge.pl, car.s);
    if (Math.hypot(p[0], p[1]) > this.despawn) car.dead = true;
  }

  pose(car) {
    const edge = car.edge;
    const L = edge.pl.length;
    const at = (s) => {
      if (s < 0 && car.prev) return pointAt(car.prev.pl, car.prev.pl.length + s);
      if (s > L && car.next) return pointAt(car.next.pl, s - L);
      return pointAt(edge.pl, s);
    };
    const behind = at(car.s - 2);
    const ahead = at(car.s + 2);
    const [de, dn] = direction(behind, ahead);
    const c = pointAt(edge.pl, car.s);
    // Décalage sur la voie de droite, lissé à l'entrée et à la sortie des carrefours.
    let offset = edge.offset;
    if (car.next) offset = lerp(offset, (offset + car.next.offset) / 2, smoothstep(L - 5, L, car.s));
    if (car.prev) offset = lerp((car.prev.offset + edge.offset) / 2, offset, smoothstep(0, 5, car.s));
    const blink = blinking(this.time);
    this.fleet.place(car.handle, c[0] + dn * offset, c[1] - de * offset, Math.atan2(dn, de), car.brake, car.signal > 0 ? blink : 0, car.signal < 0 ? blink : 0, true);
  }

  update(dt) {
    this.time += dt;
    this.cooldown -= dt;
    if (this.cars.length < this.count && this.cooldown <= 0 && this.spawnEdges.length) {
      const edge = this.spawnEdges[Math.floor(Math.random() * this.spawnEdges.length)];
      if (!this.cars.some((c) => c.edge === edge && c.s < 14)) this.spawn(edge, 0, 6);
      this.cooldown = 0.8 + Math.random() * 1.8;
    }
    for (const car of this.cars) if (!car.dead) this.step(car, dt);
    this.cars = this.cars.filter((car) => {
      if (!car.dead) return true;
      if (car.holds?.holder === car) car.holds.holder = null;
      this.fleet.release(car.handle);
      return false;
    });
    for (const car of this.cars) this.pose(car);
  }
}

/**
 * Parking de l'IUT : voitures garées, arrivées et départs scénarisés
 * (clignotant, entrée par la rue Jablinot, créneau dans l'allée, marche arrière pour repartir).
 */
export class Parking {
  constructor(extras, roads, fleet, { fill, interval }) {
    this.fleet = fleet;
    this.interval = interval;
    this.timer = 5 + Math.random() * 5;
    this.time = 0;
    this.moves = [];
    this.street = roads.filter((r) => /JABLINOT/.test(r.name || ''));
    this.stalls = [];
    this.access = extras.parkingAccess;

    for (const p of extras.parkings ?? []) {
      for (const row of p.rows) {
        const [fe, fn] = row.from, [te, tn] = row.to;
        const len = Math.hypot(te - fe, tn - fn);
        const ue = (te - fe) / len, un = (tn - fn) / len;
        const pe = -un, pn = ue;
        const sg = Math.sign(row.depth);
        const width = len / row.count;
        const rowStalls = [];
        for (let k = 0; k < row.count; k++) {
          const open = [fe + ue * width * (k + 0.5), fn + un * width * (k + 0.5)];
          const into = [pe * sg, pn * sg];
          const stall = {
            kind: 'lot',
            row: rowStalls, // places voisines : row[k - 1] et row[k + 1] (de l'ouest vers l'est)
            k,
            open,
            into,
            center: [open[0] + (pe * row.depth) / 2, open[1] + (pn * row.depth) / 2],
            aisle: [open[0] - into[0] * 2.25, open[1] - into[1] * 2.25],
            heading: Math.atan2(into[1], into[0]),
            car: null,
            reserved: false,
          };
          rowStalls.push(stall);
          this.stalls.push(stall);
        }
      }
    }
    for (const sp of extras.streetParking ?? []) {
      const [fe, fn] = sp.from, [te, tn] = sp.to;
      for (let k = 0; k < sp.count; k++) {
        const t = (k + 0.5) / sp.count;
        const heading = Math.atan2(tn - fn, te - fe) + (Math.random() < 0.5 ? Math.PI : 0);
        this.stalls.push({ kind: 'street', center: [fe + (te - fe) * t, fn + (tn - fn) * t], heading, car: null });
      }
    }
    for (const s of this.stalls) if (Math.random() < fill) this.park(s, this.fleet.acquire());
    for (const pc of extras.parkedCars ?? []) {
      const handle = this.fleet.acquire();
      if (handle) this.fleet.place(handle, pc.at[0], pc.at[1], (pc.heading * Math.PI) / 180);
    }
  }

  park(stall, handle) {
    if (!handle) return;
    stall.car = handle;
    const jitter = stall.kind === 'lot' ? (Math.random() - 0.5) * 0.08 : 0;
    this.fleet.place(handle, stall.center[0], stall.center[1], stall.heading + jitter);
  }

  /** Point de la voie de droite de la rue Jablinot à l'abscisse est donnée. */
  lane(e, eastbound) {
    let best = null;
    for (const r of this.street) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
        const dist = e < lo ? lo - e : e > hi ? e - hi : 0;
        if (!best || dist < best.dist) best = { dist, a, b, w: r.w };
      }
    }
    const { a, b, w } = best;
    const [ue, un] = direction(a[0] < b[0] ? a : b, a[0] < b[0] ? b : a); // vers l'est
    const t = (e - (a[0] < b[0] ? a : b)[0]) / (ue || 1e-6);
    const start = a[0] < b[0] ? a : b;
    const c = [start[0] + ue * t, start[1] + un * t];
    const dir = eastbound ? [ue, un] : [-ue, -un];
    const offset = Math.min(w / 4, 2.25);
    return [c[0] + dir[1] * offset, c[1] - dir[0] * offset];
  }

  makeMove(handle, points, { kind, reverse = false, final = false, speed = 0, signals = [], onDone }) {
    const curve = new THREE.CatmullRomCurve3(points.map(([e, n]) => new THREE.Vector3(e, 0, -n)), false, 'centripetal');
    curve.arcLengthDivisions = 600;
    const length = curve.getLength();
    // Abscisses approchées des points de passage (cordes cumulées), pour les clignotants.
    const marks = [0];
    for (let i = 1; i < points.length; i++) marks.push(marks[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const k = length / marks[marks.length - 1];
    return { kind, handle, curve, length, s: 0, speed, reverse, final, onDone, signals: signals.map((sg) => ({ ...sg, at: marks[sg.point] * k })) };
  }

  // Une place est desservie par l'allée du haut (accès direct depuis le portail) ou par celle du bas.
  isUpper(stall) {
    const [upper, lower] = this.access.aisles;
    return Math.abs(stall.aisle[1] - upper) < Math.abs(stall.aisle[1] - lower);
  }

  // La place voisine (d = −1 à l'ouest, +1 à l'est) est-elle libre ? Le braquage peut y empiéter.
  neighborFree(stall, d) {
    const nb = stall.row?.[stall.k + d];
    return !nb || (!nb.car && !nb.reserved);
  }

  // Une manœuvre occupe-t-elle le parking ? Une arrivée l'occupe dès qu'elle est lancée (jusqu'à
  // ce qu'elle soit garée), un départ tant qu'il n'a pas franchi le portail.
  lotBusy() {
    const [x0, y0, x1, y1] = this.access.lot;
    return this.moves.some((m) => {
      if (m.kind === 'arrival') return true;
      const p = this.fleet.poseOf(m.handle);
      return !p || (p.e > x0 - 3 && p.e < x1 + 3 && p.n > y0 - 3 && p.n < y1 + 5);
    });
  }

  arrival() {
    const A = this.access;
    // Places atteignables proprement : assez loin du couloir d'entrée (haut) ou de la liaison est (bas),
    // et dont les deux voisines sont libres (la voiture ne frôle personne en se garant).
    const free = this.stalls.filter(
      (s) =>
        s.kind === 'lot' &&
        !s.car &&
        !s.reserved &&
        this.neighborFree(s, -1) &&
        this.neighborFree(s, 1) &&
        (this.isUpper(s) ? s.open[0] > A.entryX + 9 : s.open[0] < A.linkX - 9),
    );
    if (!free.length) return;
    const stall = free[Math.floor(Math.random() * free.length)];
    const handle = this.fleet.acquire();
    if (!handle) return;
    stall.reserved = true;

    // Approche par la rue Jablinot, depuis l'ouest (virage à droite) ou depuis l'est (virage à gauche).
    const fromWest = Math.random() < 0.5;
    const pts = fromWest
      ? [-120, -96, -68].map((e) => this.lane(e, true))
      : [120, 82, 40, 8, -14, -27].map((e) => this.lane(e, false));
    const turnIndex = pts.length;
    pts.push(fromWest ? A.turnFromWest : A.turnFromEast, A.gate);
    const [upper, lower] = A.aisles;
    pts.push([A.entryX, upper + 3.0], [A.entryX + 2.5, upper]);
    // Entrée dans la place : on longe l'allée côté opposé, on braque, on s'aligne avant d'entrer.
    const turnIn = (dirE) => {
      const into = stall.into[1];
      const y = stall.aisle[1];
      pts.push(
        [stall.open[0] - dirE * 6.5, y - into * 0.7],
        [stall.open[0] - dirE * 2.4, y - into * 0.5],
        [stall.open[0] - dirE * 0.5, stall.open[1] - into * 0.3],
        [stall.open[0], stall.open[1] + into * 1.4],
      );
    };
    if (this.isUpper(stall)) turnIn(1);
    else {
      pts.push([A.linkX - 2.4, upper], [A.linkX, upper - 2.5], [A.linkX, lower + 2.5], [A.linkX - 2.4, lower]);
      turnIn(-1);
    }
    pts.push(stall.center);
    this.moves.push(
      this.makeMove(handle, pts, {
        kind: 'arrival',
        final: true,
        speed: 7,
        signals: [{ point: turnIndex, before: 28, after: 4, side: fromWest ? 1 : -1 }],
        onDone: () => {
          stall.reserved = false;
          this.park(stall, handle);
        },
      }),
    );
  }

  departure() {
    const A = this.access;
    // Marche arrière : le capot finit tourné vers la sortie (ouest en haut, est en bas vers la liaison).
    // La place voisine du côté où l'arrière pivote doit être libre.
    const sideOf = (s) => (this.isUpper(s) ? 1 : -1);
    const parked = this.stalls.filter(
      (s) =>
        s.kind === 'lot' &&
        s.car &&
        this.neighborFree(s, sideOf(s)) &&
        (this.isUpper(s) ? s.open[0] > A.entryX + 6 : s.open[0] < A.linkX - 6),
    );
    if (!parked.length) return;
    const stall = parked[Math.floor(Math.random() * parked.length)];
    const handle = stall.car;
    stall.car = null;
    stall.reserved = true;
    const [upper, lower] = A.aisles;
    const side = sideOf(stall);
    const into = stall.into[1];
    const y = stall.aisle[1];
    const back = [stall.open[0] + side * 4.5, y - into * 0.6];
    const reversePts = [
      stall.center,
      [stall.open[0], stall.open[1] - into * 0.8],
      [stall.open[0] + side * 1.6, y - into * 0.2],
      back,
    ];
    const forwardPts = [back, [stall.open[0], y - into * 0.4]];
    if (!this.isUpper(stall)) {
      forwardPts.push([A.linkX - 2.4, lower], [A.linkX, lower + 2.5], [A.linkX, upper - 2.5], [A.linkX - 2.4, upper]);
    }
    forwardPts.push([A.entryX + 2.5, upper], [A.entryX, upper + 3.0]);
    const exitIndex = forwardPts.length + 1;
    forwardPts.push(A.gate, A.exit);
    for (const e of [-26, -8, 12, 42, 80, 122]) forwardPts.push(this.lane(e, true));
    this.moves.push(
      this.makeMove(handle, reversePts, {
        kind: 'departure',
        reverse: true,
        onDone: () => {
          stall.reserved = false;
          this.moves.push(
            this.makeMove(handle, forwardPts, {
              kind: 'departure',
              signals: [{ point: exitIndex, before: 12, after: 6, side: 1 }],
              onDone: () => this.fleet.release(handle),
            }),
          );
        },
      }),
    );
  }

  stepMove(move, dt) {
    const remaining = move.length - move.s;
    const u = Math.min(move.s / move.length, 1);
    const p = move.curve.getPointAt(u);
    const e = p.x, n = -p.z;
    let target = 8;
    const A = this.access;
    const inLot = e > A.lot[0] && e < A.lot[2] && n > A.lot[1] && n < A.lot[3];
    if (inLot || Math.hypot(e - A.gate[0], n - A.gate[1]) < 12) target = 2.8;
    if (move.reverse) target = 1.3;
    if (move.final || move.reverse) target = Math.min(target, 0.35 + Math.sqrt(2 * 1.2 * Math.max(remaining - 0.05, 0)));
    // On s'arrête derrière toute voiture en mouvement placée dans le couloir (marche arrière comprise).
    const pose = this.fleet.poseOf(move.handle);
    if (pose && !(move.ignoreUntil > this.time)) {
      const dir = move.reverse ? -1 : 1;
      const obstacle = this.fleet.obstacleAhead(move.handle, pose.e, pose.n, Math.cos(pose.heading) * dir, Math.sin(pose.heading) * dir, 20);
      if (obstacle < 15) target = Math.min(target, Math.max(0, (obstacle - 1.5) * 0.8));
    }
    const accel = THREE.MathUtils.clamp((target - move.speed) * 1.8, -4, 2);
    move.speed = Math.max(0, move.speed + accel * dt);
    move.s = Math.min(move.length, move.s + move.speed * dt);

    const t = move.curve.getTangentAt(Math.min(move.s / move.length, 1));
    let heading = Math.atan2(-t.z, t.x);
    if (move.reverse) heading += Math.PI;
    const brake = accel < -0.6 || move.speed < 0.2 || move.reverse ? 1 : 0.18;
    let left = 0, right = 0;
    for (const sg of move.signals) {
      if (move.s > sg.at - sg.before && move.s < sg.at + sg.after) {
        if (sg.side > 0) right = blinking(this.time);
        else left = blinking(this.time);
      }
    }
    const q2 = move.curve.getPointAt(Math.min(move.s / move.length, 1));
    this.fleet.place(move.handle, q2.x, -q2.z, heading, brake, left, right, true);
    return move.s >= move.length - 0.02;
  }

  update(dt) {
    this.time += dt;
    this.timer -= dt;
    if (this.timer <= 0) {
      const lot = this.stalls.filter((s) => s.kind === 'lot');
      const occupancy = lot.filter((s) => s.car).length / Math.max(lot.length, 1);
      if (this.lotBusy() || this.moves.length >= 3) {
        this.timer = 3; // une seule manœuvre à la fois dans le parking : on réessaie bientôt
      } else {
        if (occupancy < 0.8 && Math.random() < 0.55) this.arrival();
        else this.departure();
        const [a, b] = this.interval;
        this.timer = a + Math.random() * (b - a);
      }
    }
    const done = [];
    for (const move of this.moves) if (this.stepMove(move, dt)) done.push(move);
    for (const move of done) {
      this.moves.splice(this.moves.indexOf(move), 1);
      move.onDone?.();
    }
  }
}
