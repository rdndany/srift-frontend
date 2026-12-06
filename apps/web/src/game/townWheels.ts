import * as THREE from 'three';
import { WHEEL_SLICES, type WheelView } from '@solrift/shared';
import type { EntityLight } from './entityLight';

const DIGIT_CELL = 18;
const DIGIT_PAD = 8;
/** Label height on the wheel. Width follows the glyph, so a 1 and a digit inside 10 are the same size. */
const NUMBER_H = 0.16;
const SINGLE_ASPECT = (3 * DIGIT_CELL + DIGIT_PAD) / (5 * DIGIT_CELL + DIGIT_PAD);
const WIDE_ASPECT = (7 * DIGIT_CELL + DIGIT_PAD) / (5 * DIGIT_CELL + DIGIT_PAD);

const SLICE = (Math.PI * 2) / WHEEL_SLICES.length;
/** Outer edge of the paint. The single rim row starts here, with no gap. */
const WEDGE_R = 1.16;
/** Centre of the one border row. Its inner face sits on `WEDGE_R`. */
const RIM_R = 1.215;
/** Hub radius. Kept small so the slices stay the main thing. */
const HUB_R = 0.26;

/**
 * Paint of each multiplier, taken from the reference wheel. The 2 shares the blue of a 5.
 * Kept a little dull so the paint reads as old, not new.
 */
const PAINT: Record<number, number> = {
  1: 0xe5b83e,
  2: 0x286ba4,
  3: 0x36934d,
  5: 0x286ba4,
  10: 0xa83f9b,
  20: 0xb83e32,
};

/** A 3 by 5 voxel digit. One string is a row, top first. */
const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '5': ['111', '100', '111', '001', '111'],
};

/** The red marker, point down. The last row is the tip. Wider than one slice where it meets the rim. */
const POINTER_ROWS = ['1111111', '1111111', '0111110', '0011100', '0011100', '0001000', '0001000'];

/**
 * Where slice `index` rests under the pointer. Slice 0 is built across the top. `seat` is how far
 * across that slice the tip sits, 0 at one edge and 1 at the other.
 */
const restAngle = (index: number, seat: number): number => (index + seat) * SLICE;

/** Centre angle of a slice, 0 at +X and increasing counter-clockwise. Clockwise from the top. */
const sliceAngle = (index: number, across: number): number => Math.PI / 2 - (index + across) * SLICE;

interface Drawn {
  group: THREE.Group;
  /** The part that turns. The stand and the pointer stay put. */
  disc: THREE.Object3D;
  from: number;
  to: number;
  toward: number;
}

/**
 * The town wheel. Twenty-five wedges, a block rim, a worn hub and a red pointer, built to the
 * reference. The wedges, the rim and the hub turn together. The pointer and the stand do not.
 */
export class TownWheelMeshes {
  readonly group = new THREE.Group();
  private readonly drawn = new Map<string, Drawn>();
  private readonly wear = wearTexture();
  private readonly hubTex = hubTexture();
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly wedgeGeos = WHEEL_SLICES.map((_, i) => wedgeGeometry(i));
  private readonly numberTex = new Map<number, THREE.CanvasTexture>();
  private readonly numberMats = new Map<number, THREE.MeshBasicMaterial>();
  /** Same digit size for 1 and for 10. The two-digit plane is only wider, not shorter. */
  private readonly digitGeo = new THREE.PlaneGeometry(NUMBER_H * SINGLE_ASPECT, NUMBER_H);
  private readonly digitWideGeo = new THREE.PlaneGeometry(NUMBER_H * WIDE_ASPECT, NUMBER_H);
  private readonly backGeo = new THREE.CircleGeometry(WEDGE_R, 48);
  private readonly paintMats = new Map<number, THREE.MeshBasicMaterial>();
  private readonly hubMat = new THREE.MeshBasicMaterial({ map: this.hubTex });
  private readonly backMat = new THREE.MeshBasicMaterial({ color: 0x1c1612 });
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
  private readonly paintBase = new Map<number, THREE.Color>();
  private readonly rimBase = this.rimMats.map((m) => m.color.clone());
  private readonly solidBase = new Map<THREE.MeshBasicMaterial, THREE.Color>();
  private readonly tint = new THREE.Color();
  private env: EntityLight | null = null;

  constructor() {
    for (const mult of [1, 2, 3, 5, 10, 20]) {
      const color = PAINT[mult] ?? 0xe5b83e;
      this.paintBase.set(mult, new THREE.Color(color));
      this.paintMats.set(mult, new THREE.MeshBasicMaterial({ color, map: this.wear }));
    }
    for (const mat of [this.hubMat, this.backMat, this.boltMat, this.boltDark, this.spokeMat, this.nutMat, this.nutLite, this.redMat, this.redDark, this.mountMat, this.mountDark]) {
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
      if (v.spin <= 0) {
        d.disc.rotation.z = rest;
        d.from = rest;
        d.toward = -1;
      } else {
        if (d.toward !== v.index) {
          d.from = d.disc.rotation.z;
          d.toward = v.index;
          d.to = rest;
          while (d.from - d.to < Math.PI * 8) d.to -= Math.PI * 2;
        }
        const k = 1 - (1 - Math.min(1, v.spin)) ** 3;
        d.disc.rotation.z = d.from + (d.to - d.from) * k;
      }
    }
    for (const [key, d] of this.drawn) if (!live.has(key)) this.remove(key, d);
    this.applyLight(views);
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
    for (const [mult, mat] of this.paintMats) {
      const base = this.paintBase.get(mult);
      if (base) mat.color.copy(base).multiply(L);
    }
    this.rimMats.forEach((mat, i) => mat.color.copy(this.rimBase[i]).multiply(L));
    for (const [mat, base] of this.solidBase) mat.color.copy(base).multiply(L);
    for (const mat of this.numberMats.values()) mat.color.copy(L);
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
    const back = new THREE.Mesh(this.backGeo, this.backMat);
    back.position.z = -0.01;
    rotor.add(back);
    WHEEL_SLICES.forEach((mult, i) => {
      rotor.add(new THREE.Mesh(this.wedgeGeos[i], this.paintMats.get(mult)));
      const wide = String(mult).length > 1;
      const plane = new THREE.Mesh(wide ? this.digitWideGeo : this.digitGeo, this.numberMaterial(mult));
      const a = sliceAngle(i, 0.5);
      // Out near the rim, where the slice is wide enough for a two-digit label at full size.
      const dist = 1.02;
      plane.position.set(Math.cos(a) * dist, Math.sin(a) * dist, 0.15);
      plane.rotation.z = a - Math.PI / 2;
      rotor.add(plane);
    });
    this.hub(rotor);
    this.rim(rotor);

    const group = new THREE.Group();
    group.add(rotor);
    this.stand(group);
    this.pointer(group);
    return { group, disc: rotor, from: restAngle(0, 0.18), to: restAngle(0, 0.18), toward: -1 };
  }

  /** A small worn disc with one large iron centre. No spokes. */
  private hub(rotor: THREE.Group): void {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(HUB_R, HUB_R, 0.08, 28), this.hubMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.z = 0.07;
    rotor.add(disc);
    const iron = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.045, 24), this.boltDark);
    iron.rotation.x = Math.PI / 2;
    iron.position.z = 0.12;
    rotor.add(iron);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 20), this.boltMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.15;
    rotor.add(cap);
  }

  /** One ring of rusty blocks. The paint runs up to its inner face. */
  private rim(rotor: THREE.Group): void {
    const count = 48;
    const radial = (RIM_R - WEDGE_R) * 2;
    const tang = ((Math.PI * 2 * RIM_R) / count) * 0.98;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      this.block(rotor, c * RIM_R, s * RIM_R, 0.06, radial, tang, 0.16, this.rimMats[i % this.rimMats.length], a);
      if (i % 4 === 0) {
        const br = RIM_R + radial * 0.45;
        this.block(rotor, c * br, s * br, 0.13, 0.05, 0.05, 0.04, i % 8 === 0 ? this.boltMat : this.boltDark);
      }
    }
  }

  /**
   * A trestle behind the disc. Two skids, a post braced to them, and an iron fork on the axle.
   * The disc occupies about z -0.02 to 0.16, so every piece of the stand stays behind z -0.02.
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

  /** A red block triangle on a grey mount. It does not turn with the wheel. */
  private pointer(group: THREE.Group): void {
    const cell = 0.04;
    // The tip sits a little way onto the paint, past the rim.
    const tip = 0.98;
    const cols = POINTER_ROWS[0].length;
    POINTER_ROWS.forEach((row, j) => {
      const y = tip + (POINTER_ROWS.length - 1 - j) * cell;
      [...row].forEach((on, i) => {
        if (on !== '1') return;
        const edge = row[i - 1] !== '1' || row[i + 1] !== '1' || j === 0 || j === POINTER_ROWS.length - 1;
        this.block(group, (i - (cols - 1) / 2) * cell, y, 0.2, cell * 0.94, cell * 0.94, 0.07, edge ? this.redDark : this.redMat);
      });
    });
    const top = tip + POINTER_ROWS.length * cell;
    this.block(group, 0, top + 0.01, 0.12, 0.34, 0.1, 0.16, this.mountDark);
    this.block(group, 0, top + 0.1, 0.1, 0.22, 0.1, 0.14, this.mountMat);
    this.block(group, 0, top + 0.18, 0.08, 0.12, 0.08, 0.1, this.boltDark);
  }

  private numberMaterial(mult: number): THREE.MeshBasicMaterial {
    const have = this.numberMats.get(mult);
    if (have) return have;
    const tex = digitTexture(mult);
    this.numberTex.set(mult, tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    this.numberMats.set(mult, mat);
    return mat;
  }

  private remove(key: string, d: Drawn): void {
    this.group.remove(d.group);
    this.drawn.delete(key);
  }

  dispose(): void {
    this.box.dispose();
    this.digitGeo.dispose();
    this.digitWideGeo.dispose();
    this.backGeo.dispose();
    for (const geo of this.wedgeGeos) geo.dispose();
    this.wear.dispose();
    this.hubTex.dispose();
    this.hubMat.dispose();
    this.backMat.dispose();
    for (const mat of this.paintMats.values()) mat.dispose();
    for (const mat of this.rimMats) mat.dispose();
    for (const tex of this.numberTex.values()) tex.dispose();
    for (const mat of this.numberMats.values()) mat.dispose();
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

/** One slice: a wedge from just off the axle out to the inner rim. Index 0 sits across the top. */
function wedgeGeometry(index: number): THREE.ExtrudeGeometry {
  const gap = 0.006;
  const a0 = Math.PI / 2 - (index + 1) * SLICE + gap;
  const a1 = Math.PI / 2 - index * SLICE - gap;
  const shape = new THREE.Shape();
  shape.moveTo(Math.cos(a0) * 0.02, Math.sin(a0) * 0.02);
  shape.absarc(0, 0, WEDGE_R, a0, a1, false);
  shape.absarc(0, 0, 0.02, a1, a0, true);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false, curveSegments: 3 });
}

/** A few light specks. The map is multiplied by the paint, so dark pixels turn into black dots. */
function wearTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no canvas');
  c.fillStyle = '#f3f0e8';
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 14; i++) {
    const x = (i * 19) % size;
    const y = (i * 29) % size;
    const shade = 196 + ((i * 17) % 36);
    c.fillStyle = `rgb(${shade},${shade - 6},${shade - 14})`;
    c.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = false;
  return tex;
}

/** Dirty cream wood with rust stains and a dark rim, for the hub cap. */
function hubTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no canvas');
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#e2d0b4';
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 === 0 ? '#b88958' : '#c9a67a';
    c.fillRect(30 + (i * 53) % 160, 40 + (i * 37) % 140, 28, 18);
  }
  c.strokeStyle = '#8a6244';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(70, 90);
  c.lineTo(150, 120);
  c.moveTo(180, 70);
  c.lineTo(120, 160);
  c.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Voxel digits at one cell size. A second digit makes the canvas wider, not the glyphs smaller. */
function digitTexture(mult: number): THREE.CanvasTexture {
  const text = String(mult);
  const cell = DIGIT_CELL;
  const cols = text.length * 3 + Math.max(0, text.length - 1);
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell + DIGIT_PAD;
  canvas.height = 5 * cell + DIGIT_PAD;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no canvas');
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, canvas.width, canvas.height);
  const originX = Math.floor((canvas.width - cols * cell) / 2);
  const originY = Math.floor((canvas.height - 5 * cell) / 2);
  const draw = (ox: number, oy: number, color: string, bleed: number): void => {
    c.fillStyle = color;
    let x = originX;
    for (const ch of text) {
      const rows = DIGITS[ch];
      if (!rows) continue;
      rows.forEach((row, j) => {
        [...row].forEach((on, i) => {
          if (on === '1') c.fillRect(x + i * cell + ox - bleed, originY + j * cell + oy - bleed, Math.max(1, cell - 1 + bleed * 2), Math.max(1, cell - 1 + bleed * 2));
        });
      });
      x += 4 * cell;
    }
  };
  draw(0, 0, '#1a120c', 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
