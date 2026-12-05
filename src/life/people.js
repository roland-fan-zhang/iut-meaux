import * as THREE from 'three';
import { createPersonGeometry, createPersonMaterial, createBlobMesh } from './models.js';
import { polyline, pointAt, direction } from './paths.js';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v3 = new THREE.Vector3();
const scale = new THREE.Vector3();
const color = new THREE.Color();

/**
 * Piétons : ils suivent des parcours (rue, parking, place de Valmy → entrée, passants…),
 * seuls ou en petits groupes, à des vitesses un peu différentes. Quelques groupes discutent sur place.
 */
export class Crowd {
  constructor(group, extras, uniforms, { count, capacity = 72 }) {
    this.count = count;
    this.capacity = capacity;
    this.people = [];
    this.cooldown = 0;

    const geometry = createPersonGeometry();
    this.gait = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.gait.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aGait', this.gait);
    // 1 = sac à dos (beaucoup d'étudiants en portent).
    this.variant = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    geometry.setAttribute('aVariant', this.variant);
    this.mesh = new THREE.InstancedMesh(geometry, createPersonMaterial(uniforms), capacity);
    this.mesh.name = 'piétons';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, HIDDEN);
      this.mesh.setColorAt(i, color.setScalar(0.8 + Math.random() * 0.2));
    }
    this.blobs = createBlobMesh(capacity);
    for (let i = 0; i < capacity; i++) this.blobs.setMatrixAt(i, HIDDEN);
    group.add(this.mesh, this.blobs);
    this.free = Array.from({ length: capacity }, (_, i) => capacity - 1 - i);

    this.routes = (extras.pedestrianRoutes ?? []).map((r) => ({
      ...r,
      forward: polyline(r.points),
      backward: polyline([...r.points].reverse()),
    }));
    this.totalWeight = this.routes.reduce((t, r) => t + (r.weight ?? 1), 0);

    for (const g of extras.standingGroups ?? []) this.addGroup(g);
    for (let tries = 0; this.walkers() < this.count && tries < 100; tries++) this.spawnWalkers(true);
  }

  walkers() {
    return this.people.filter((p) => p.route).length;
  }

  pickRoute() {
    let r = Math.random() * this.totalWeight;
    for (const route of this.routes) {
      r -= route.weight ?? 1;
      if (r <= 0) return route;
    }
    return this.routes[0];
  }

  /** Un piéton seul ou un petit groupe (même vitesse), au début du parcours ou n'importe où dessus. */
  spawnWalkers(anywhere = false) {
    const route = this.pickRoute();
    if (!route) return;
    const reversed = Math.random() < (route.reverseChance ?? 0.35);
    const pl = reversed ? route.backward : route.forward;
    const size = Math.random() < 0.7 ? 1 : Math.random() < 0.75 ? 2 : 3;
    const speed = 1.15 + Math.random() * 0.4;
    const s0 = anywhere ? Math.random() * pl.length * 0.9 : 0;
    const lateral = (Math.random() - 0.5) * 1.4;
    for (let i = 0; i < size; i++) {
      const slot = this.free.pop();
      if (slot === undefined) return;
      const person = {
        slot,
        route: pl,
        s: s0 - i * 0.5,
        speed,
        lateral: lateral + (i - (size - 1) / 2) * 0.6,
        scale: 0.92 + Math.random() * 0.14,
      };
      this.gait.setXYZ(slot, speed / 1.4, Math.random() * Math.PI * 2, 1);
      this.variant.setX(slot, Math.random() < 0.45 ? 1 : 0);
      this.variant.needsUpdate = true;
      this.people.push(person);
    }
  }

  /** Groupe immobile qui discute, tourné vers son centre. */
  addGroup({ at, count, radius }) {
    for (let i = 0; i < count; i++) {
      const slot = this.free.pop();
      if (slot === undefined) return;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const e = at[0] + Math.cos(a) * radius, n = at[1] + Math.sin(a) * radius;
      const heading = Math.atan2(at[1] - n, at[0] - e);
      this.gait.setXYZ(slot, 0, 0, 0);
      this.variant.setX(slot, Math.random() < 0.35 ? 1 : 0);
      this.variant.needsUpdate = true;
      this.setPose(slot, e, n, heading, 0.92 + Math.random() * 0.14);
      this.people.push({ slot, route: null });
    }
  }

  setPose(slot, e, n, heading, s) {
    q.setFromAxisAngle(UP, heading);
    this.mesh.setMatrixAt(slot, m4.compose(v3.set(e, 0, -n), q, scale.set(s, s, s)));
    this.blobs.setMatrixAt(slot, m4.compose(v3.set(e, 0.07, -n), q, scale.set(0.75, 1, 0.75)));
  }

  update(dt) {
    this.cooldown -= dt;
    if (this.walkers() < this.count && this.cooldown <= 0) {
      this.spawnWalkers();
      this.cooldown = 0.5 + Math.random() * 1.5;
    }
    for (const p of this.people) {
      if (!p.route) continue;
      p.s += p.speed * dt;
      if (p.s >= p.route.length) {
        p.done = true;
        continue;
      }
      if (p.s < 0) {
        this.mesh.setMatrixAt(p.slot, HIDDEN); // pas encore parti (fin de groupe)
        this.blobs.setMatrixAt(p.slot, HIDDEN);
        continue;
      }
      const [de, dn] = direction(pointAt(p.route, p.s - 0.8), pointAt(p.route, p.s + 0.8));
      const c = pointAt(p.route, p.s);
      this.setPose(p.slot, c[0] + dn * p.lateral, c[1] - de * p.lateral, Math.atan2(dn, de), p.scale);
    }
    this.people = this.people.filter((p) => {
      if (!p.done) return true;
      this.mesh.setMatrixAt(p.slot, HIDDEN);
      this.blobs.setMatrixAt(p.slot, HIDDEN);
      this.free.push(p.slot);
      return false;
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.blobs.instanceMatrix.needsUpdate = true;
    this.gait.needsUpdate = true;
  }
}
