import * as THREE from 'three';
import { WHEEL_TURN_SEC, type WheelView } from '@solrift/shared';
import type { EntityLight } from './entityLight';
import { LABEL_Z, SLICE, buildWheelDisc, labelTexture, wheelLabels } from './townWheelDisc';

/** The red marker, point down. The last row is the tip. Wider than one slice where it meets the rim. */
const POINTER_ROWS = ['1111111', '1111111', '0111110', '0011100', '0011100', '0001000', '0001000'];

/**
 * Where slice `index` rests under the pointer. Slice 0 is built across the top. `seat` is how far
 * across that slice the tip sits, 0 at one edge and 1 at the other.
 */
const restAngle = (index: number, seat: number): number => (index + seat) * SLICE;

/**
 * How far through its turn the disc is (0..1) after 	 of the way through the time. It is pushed hard,
 * so it gets going within a blink, then it only loses speed: a long run and a slow crawl over the
 * last slices, the way a heavy wheel does. Built once from its speed, so it has no jolt anywhere.
 */
const CURVE_N = 512;
const SPIN_CURVE: Float32Array = (() => {
  const out = new Float32Array(CURVE_N + 1);
  let sum = 0;
  let last = 0;
  for (let i = 1; i <= CURVE_N; i++) {
    const t = i / CURVE_N;
    const rise = Math.min(1, t / 0.05);
    const speed = rise * rise * (3 - 2 * rise) * (1 - t) ** 2.8;
    sum += (last + speed) / 2;
    last = speed;
    out[i] = sum;
  }
  for (let i = 1; i <= CURVE_N; i++) out[i] /= sum;
  return out;
})();
const spinEase = (t: number): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const f = t * CURVE_N;
  const i = Math.floor(f);
  return SPIN_CURVE[i] + (SPIN_CURVE[i + 1] - SPIN_CURVE[i]) * (f - i);
};

interface Drawn {
  group: THREE.Group;
  /** The part that turns. The stand and the pointer stay put. */
  disc: THREE.Object3D;
  /** The red marker, which is flicked by each peg as it goes by and swings back. */
  flap: THREE.Object3D;
  from: number;
  to: number;
  toward: number;
  /** When this spin began on our clock (ms), held steady between the server's coarse updates. */
  t0: number;
  lastSpin: number;
  /** The marker's swing (rad), its speed, the slice the disc was on last frame and when that was. */
  swing: number;
  swingV: number;
  cell: number;
  at: number;
}

/**
 * The town wheel. Twenty-five slices, a rim with a peg between each two, a worn hub and a red pointer, all built of voxels the size
 * of a pixel of the game's own pictures (see `townWheelDisc.ts`). The disc turns; the pointer and the stand do not.
 */
export class TownWheelMeshes {
  readonly group = new THREE.Group();
  private readonly drawn = new Map<string, Drawn>();
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  /** The turning part: its shapes and its one picture, shared by every wheel. The light on it is the colour of its material. */
  private readonly disc = buildWheelDisc();
  private readonly discMat = new THREE.MeshBasicMaterial({ map: this.disc.texture });
  /** The numbers: a plaque for each multiplier, shared by every wheel, and where each slice's goes. */
  private readonly labels = wheelLabels();
  private readonly plaques = new Map<number, { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial }>();
  private readonly nutRust = new THREE.MeshBasicMaterial({ color: 0x8c4a28 });
  private readonly rimMats = [0x3a2c24, 0x5c4032, 0x6e4e38, 0x4a3428, 0x7a5340, 0x2e2420].map((color) => new THREE.MeshBasicMaterial({ color }));
  private readonly boltMat = new THREE.MeshBasicMaterial({ color: 0xd2cbc0 });
  private readonly boltDark = new THREE.MeshBasicMaterial({ color: 0xaea49a });
  private readonly spokeMat = new THREE.MeshBasicMaterial({ color: 0x4e3428 });
  private readonly nutMat = new THREE.MeshBasicMaterial({ color: 0x6a4c38 });
  private readonly nutLite = new THREE.MeshBasicMaterial({ color: 0x3a3028 });
  private readonly redMat = new THREE.MeshBasicMaterial({ color: 0xd24a34 });
  private readonly redDark = new THREE.MeshBasicMaterial({ color: 0x7a2818 });
  private readonly mountMat = new THREE.MeshBasicMaterial({ color: 0x6e6a64 });
  private readonly mountDark = new THREE.MeshBasicMaterial({ color: 0x3e3a36 });
  /** Base colours before the sun, moon or a torch is applied. */
  private readonly rimBase = this.rimMats.map((m) => m.color.clone());
  private readonly solidBase = new Map<THREE.MeshBasicMaterial, THREE.Color>();
  private readonly tint = new THREE.Color();
  private env: EntityLight | null = null;

  constructor() {
    for (const mat of [this.nutRust, this.boltMat, this.boltDark, this.spokeMat, this.nutMat, this.nutLite, this.redMat, this.redDark, this.mountMat, this.mountDark]) {
      this.solidBase.set(mat, mat.color.clone());
    }
  }
  /** Lit by the same sun, moon, torches and lanterns as the figures and the signs. */
  setEnvironment(env: EntityLight): void {
    this.env = env;
  }

  sync(views: readonly WheelView[]): void {
    const live = new Set<string>();
    for (const v of views) {
      const key = `${v.x},${v.y},${v.z}`;
      live.add(key);
      let d = this.drawn.get(key);
      if (!d) {
        d = this.make();
        this.drawn.set(key, d);
        this.group.add(d.group);
      }
      // The terminals are to the north of the wheel, so the face points that way.
      d.group.position.set(v.x + 0.5, v.y + 2.55, v.z + 0.5);
      d.group.rotation.y = Math.PI;
      const rest = restAngle(v.index, v.seat);
      const now = performance.now();
      const turnMs = WHEEL_TURN_SEC * 1000;
      if (v.spin <= 0) {
        d.disc.rotation.z = rest;
        d.from = rest;
        d.toward = -1;
      } else {
        // The server only says how far along it is every so often, in whole percents. Run our own clock
        // off that and nudge it, so the disc moves a little every frame instead of in steps.
        const told = now - v.spin * turnMs;
        if (d.toward !== v.index) {
          d.from = d.disc.rotation.z;
          d.toward = v.index;
          d.to = rest;
          while (d.from - d.to < Math.PI * 8) d.to -= Math.PI * 2;
          d.t0 = told;
          d.lastSpin = v.spin;
        } else if (v.spin !== d.lastSpin) {
          d.t0 += (told - d.t0) * 0.15;
          d.lastSpin = v.spin;
        }
        const k = spinEase((now - d.t0) / turnMs);
        d.disc.rotation.z = d.from + (d.to - d.from) * k;
      }
      this.flick(d, now);
    }
    for (const [key, d] of this.drawn) if (!live.has(key)) this.remove(key, d);
    this.applyLight(views);
  }

  /** Each peg that passes under the marker knocks it aside; it springs back, so it ticks over the pegs and settles. */
  private flick(d: Drawn, now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - d.at) / 1000));
    d.at = now;
    const cell = Math.floor(d.disc.rotation.z / SLICE);
    if (d.cell !== cell) {
      if (Number.isFinite(d.cell) && Math.abs(cell - d.cell) < 40) d.swingV += 9;
      d.cell = cell;
    }
    // A spring with a little friction: about three swings a second.
    d.swingV += (-420 * d.swing - 15 * d.swingV) * dt;
    d.swing = Math.min(0.38, Math.max(-0.1, d.swing + d.swingV * dt));
    d.flap.rotation.z = d.swing;
  }

  /**
   * The wheel has no light of its own. Its colour is the light that reaches it: daylight from the
   * sun or the moon, and the orange of a torch or a lantern beside it.
   */
  private applyLight(views: readonly WheelView[]): void {
    const env = this.env;
    if (!env || views.length === 0) {
      this.tint.setScalar(1);
    } else {
      // Take the brightest spot any of the wheels stands in (daylight, or a torch beside one).
      let best = -1;
      let pick = views[0];
      for (const v of views) {
        env.at(v.x + 0.5, v.y + 1, v.z + 0.5, this.tint);
        const b = this.tint.r + this.tint.g + this.tint.b;
        if (b > best) {
          best = b;
          pick = v;
        }
      }
      env.at(pick.x + 0.5, pick.y + 1, pick.z + 0.5, this.tint);
    }
    const L = this.tint;
    this.discMat.color.copy(L);
    for (const p of this.plaques.values()) p.mat.color.copy(L);

    this.rimMats.forEach((mat, i) => mat.color.copy(this.rimBase[i]).multiply(L));
    for (const [mat, base] of this.solidBase) mat.color.copy(base).multiply(L);
  }

  private block(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    rotZ = 0,
    rotX = 0,
  ): void {
    const mesh = new THREE.Mesh(this.box, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.set(rotX, 0, rotZ);
    parent.add(mesh);
  }

  private make(): Drawn {
    const rotor = new THREE.Group();
    for (const geo of this.disc.geos) rotor.add(new THREE.Mesh(geo, this.discMat));
    for (const l of this.labels) {
      const p = this.plaque(l.mult);
      const m = new THREE.Mesh(p.geo, p.mat);
      m.position.set(l.x, l.y, LABEL_Z);
      m.rotation.z = l.rot;
      rotor.add(m);
    }
    // the nut on the axle, standing out of the hub
    this.block(rotor, 0, 0, 0.19, 0.13, 0.13, 0.06, this.nutRust);

    const group = new THREE.Group();
    group.add(rotor);
    this.stand(group);
    const flap = this.pointer(group);
    const start = restAngle(0, 0.18);
    return { group, disc: rotor, flap, from: start, to: start, toward: -1, t0: 0, lastSpin: 0, swing: 0, swingV: 0, cell: Number.NaN, at: performance.now() };
  }

  /**
   * A trestle behind the disc. Two skids, a post braced to them, and an iron fork on the axle.
   * The disc occupies z 0 to 0.24, so every piece of the stand stays behind z -0.02.
   */
  private stand(group: THREE.Group): void {
    const wood = (i: number) => this.rimMats[i % this.rimMats.length];
    // Skids, sunk a little so they meet the ground. Toes stop under the rim.
    const skidY = -2.5;
    for (const side of [-1, 1]) {
      this.block(group, side * 0.4, skidY, -0.5, 0.16, 0.14, 1.0, wood(side < 0 ? 2 : 4));
      this.block(group, side * 0.4, skidY + 0.01, -0.04, 0.1, 0.05, 0.08, this.boltDark);
      this.block(group, side * 0.4, skidY + 0.01, -0.94, 0.1, 0.05, 0.08, this.boltDark);
    }
    // Cross sills tying the skids, the front one under the post.
    const sillY = -2.39;
    this.block(group, 0, sillY, -0.22, 0.96, 0.1, 0.18, wood(1));
    this.block(group, 0, sillY, -0.78, 0.96, 0.1, 0.18, wood(5));

    // Post planted in the front sill. Its top is socketed into the head.
    this.block(group, 0, -1.2, -0.24, 0.18, 2.4, 0.16, wood(1));
    this.block(group, -0.12, -1.36, -0.24, 0.055, 2.08, 0.13, wood(4));
    this.block(group, 0.12, -1.36, -0.24, 0.055, 2.08, 0.13, wood(2));
    for (const y of [-2.02, -1.2, -0.42]) this.block(group, 0, y, -0.24, 0.3, 0.04, 0.2, this.nutMat);

    // Braces from the skids up to the post, under the rim so they clear the disc.
    const lean = (side: number): void => {
      const x0 = side * 0.4;
      const y0 = -2.32;
      const x1 = side * 0.14;
      const y1 = -1.38;
      const dx = x1 - x0;
      const dy = y1 - y0;
      this.block(group, (x0 + x1) / 2, (y0 + y1) / 2, -0.24, 0.07, Math.hypot(dx, dy), 0.09, wood(side < 0 ? 0 : 3), Math.atan2(-dx, dy));
    };
    lean(-1);
    lean(1);

    // Rear strut, from the back sill up to the post, so the wheel cannot tip it forward.
    const z0 = -0.78;
    const y0 = -2.3;
    const z1 = -0.32;
    const y1 = -0.48;
    const dz = z1 - z0;
    const dy = y1 - y0;
    this.block(group, 0, (y0 + y1) / 2, (z0 + z1) / 2, 0.09, Math.hypot(dz, dy), 0.08, wood(0), 0, Math.atan2(dz, dy));

    // Head beam and the fork that holds the axle. The fork stops short of the disc.
    this.block(group, 0, 0.02, -0.24, 0.58, 0.16, 0.18, wood(0));
    this.block(group, -0.18, -0.1, -0.24, 0.1, 0.12, 0.14, wood(3));
    this.block(group, 0.18, -0.1, -0.24, 0.1, 0.12, 0.14, wood(5));
    this.block(group, -0.12, 0, -0.11, 0.05, 0.2, 0.14, this.nutMat);
    this.block(group, 0.12, 0, -0.11, 0.05, 0.2, 0.14, this.nutMat);
    this.block(group, 0, 0, -0.05, 0.2, 0.16, 0.036, this.nutLite);
    this.block(group, 0, 0.045, -0.038, 0.028, 0.028, 0.014, this.boltMat);
    this.block(group, 0, -0.045, -0.038, 0.028, 0.028, 0.014, this.boltMat);
  }

  /** A red block triangle on a grey mount. It does not turn with the wheel, but it swings on its mount. */
  private pointer(group: THREE.Group): THREE.Object3D {
    const cell = 0.05;
    // The tip sits a little way onto the paint, past the rim.
    const tip = 1.0;
    const cols = POINTER_ROWS[0].length;
    const top = tip + POINTER_ROWS.length * cell + 0.05;
    const flap = new THREE.Group();
    flap.position.set(0, top, 0);
    group.add(flap);
    POINTER_ROWS.forEach((row, j) => {
      const y = tip + (POINTER_ROWS.length - 1 - j) * cell;
      [...row].forEach((on, i) => {
        if (on !== '1') return;
        const edge = row[i - 1] !== '1' || row[i + 1] !== '1' || j === 0 || j === POINTER_ROWS.length - 1;
        this.block(flap, (i - (cols - 1) / 2) * cell, y - top, 0.2, cell * 0.94, cell * 0.94, 0.07, edge ? this.redDark : this.redMat);
      });
    });
    this.block(group, 0, top + 0.01, 0.12, 0.34, 0.1, 0.16, this.mountDark);
    this.block(group, 0, top + 0.1, 0.1, 0.22, 0.1, 0.14, this.mountMat);
    this.block(group, 0, top + 0.18, 0.08, 0.12, 0.08, 0.1, this.boltDark);
    return flap;
  }

  private plaque(mult: number): { geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial } {
    let p = this.plaques.get(mult);
    if (!p) {
      const tex = labelTexture(mult);
      p = { geo: new THREE.PlaneGeometry(tex.width, tex.height), mat: new THREE.MeshBasicMaterial({ map: tex.texture, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
      this.plaques.set(mult, p);
    }
    return p;
  }

  private remove(key: string, d: Drawn): void {
    this.group.remove(d.group);
    this.drawn.delete(key);
  }

  dispose(): void {
    this.box.dispose();
    for (const geo of this.disc.geos) geo.dispose();
    this.disc.texture.dispose();
    this.nutRust.dispose();
    for (const p of this.plaques.values()) {
      p.geo.dispose();
      p.mat.map?.dispose();
      p.mat.dispose();
    }
    this.discMat.dispose();
    for (const mat of this.rimMats) mat.dispose();
    this.boltMat.dispose();
    this.boltDark.dispose();
    this.spokeMat.dispose();
    this.nutMat.dispose();
    this.nutLite.dispose();
    this.redMat.dispose();
    this.redDark.dispose();
    this.mountMat.dispose();
    this.mountDark.dispose();
  }
}

