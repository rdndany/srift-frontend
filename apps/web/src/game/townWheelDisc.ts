import * as THREE from 'three';
import { WHEEL_SLICES } from '@solrift/shared';

/** Width of one slice, in radians. */
export const SLICE = (Math.PI * 2) / WHEEL_SLICES.length;
/** Outer edge of the paint, and where the rim and the hub begin and end. */
export const WEDGE_R = 1.2;
const RIM_OUT = 1.34;
const HUB_R = 0.56;
/** Where the face, the rim and the hub stand out from the back of the disc (+z is the face). */
const FACE_Z = 0.1;
const RIM_Z = 0.17;
const HUB_Z = 0.16;
/** The picture of the face: this many pixels across the whole disc, so one is about a hundredth of a block. */
const TEX = 256;

/** Paint of each multiplier: bright and flat, like old paint on boards. */
const PAINT: Record<number, number> = {
  1: 0xf0c224,
  3: 0x3a9f34,
  5: 0x2d62b4,
  10: 0xb040b8,
  20: 0xd63c26,
};

/** A 3 by 5 pixel digit. One string is a row, top first. */
const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '5': ['111', '100', '111', '001', '111'],
};

/** How far out a label sits. */
const LABEL_DIST = 0.98;
const PX = (2 * RIM_OUT) / TEX;

const hash = (i: number, j: number, seed: number): number => {
  const v = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Smooth noise, 0..1: blotches as big as one unit of x and y. */
const blotch = (x: number, y: number, seed: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
};

type RGB = [number, number, number];
const rgb = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

const RUST = rgb(0x8c4a28);
const RUST_DARK = rgb(0x5a3220);
const BONE = rgb(0xdccdb2);

/** One slice's number: a small plaque with the digits on it, laid on the face. `rot` stands it upright toward the rim. */
export interface WheelLabel {
  mult: number;
  x: number;
  y: number;
  rot: number;
}

/** The number as raised pale digits with a dark edge, no plaque. Every number is built of the same 3-pixel cells, so a 1 and a 10 are one size, and a 10 is just as wide as its slice at the distance it sits. Its size in blocks goes with it. */
export function labelTexture(mult: number): { texture: THREE.CanvasTexture; width: number; height: number } {
  const text = String(mult);
  const cols = text.length * 3 + (text.length - 1);
  const cell = 3;
  const w = cols * cell + 2;
  const h = 5 * cell + 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  const cells: [number, number][] = [];
  for (let gx = 0; gx < cols; gx++) {
    const glyph = DIGITS[text[Math.floor(gx / 4)]];
    if (!glyph || gx % 4 > 2) continue;
    for (let gy = 0; gy < 5; gy++) if (glyph[gy][gx % 4] === '1') cells.push([gx, gy]);
  }
  ctx.fillStyle = '#1e130c';
  for (const [gx, gy] of cells) ctx.fillRect(gx * cell, gy * cell, cell + 2, cell + 2);
  ctx.fillStyle = '#fff4d6';
  for (const [gx, gy] of cells) ctx.fillRect(1 + gx * cell, 1 + gy * cell, cell, cell);
  // a thin shade along the foot of each cell gives the digit some body
  ctx.fillStyle = '#d9c28a';
  for (const [gx, gy] of cells) ctx.fillRect(1 + gx * cell, gy * cell + cell, cell, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return { texture, width: w * PX, height: h * PX };
}
/** Where the numbers sit: one to a slice, out toward the rim. */
export function wheelLabels(): WheelLabel[] {
  return WHEEL_SLICES.map((mult, k) => {
    const a = Math.PI / 2 - (k + 0.5) * SLICE;
    return { mult, x: Math.cos(a) * LABEL_DIST, y: Math.sin(a) * LABEL_DIST, rot: a - Math.PI / 2 };
  });
}

/** Where the face is, so the labels can lie just over it. */
export const LABEL_Z = FACE_Z + 0.004;
/** The colour of the face of the wheel at one point (x and y in blocks from the middle). */
function shade(x: number, y: number): RGB | null {
  const r = Math.hypot(x, y);
  if (r > RIM_OUT) return null;
  const rustAt = blotch(x * 5, y * 5, 1) * 0.65 + blotch(x * 17, y * 17, 2) * 0.35;
  const fleck = hash(Math.floor(x * 96), Math.floor(y * 96), 4);
  // The rim: a band of dark wood boards laid round the wheel, a line of brass on its inner edge and a brass stud between every two slices.
  if (r >= WEDGE_R) {
    let theta = Math.atan2(x, y);
    if (theta < 0) theta += Math.PI * 2;
    const f = theta / SLICE;
    const stud = Math.hypot(Math.sin(Math.round(f) * SLICE) * 1.27 - x, Math.cos(Math.round(f) * SLICE) * 1.27 - y);
    if (stud < 0.034) {
      if (stud > 0.026) return rgb(0x3a2410);
      return stud < 0.013 && x - y < 0 ? rgb(0xfff0a8) : mix(rgb(0xe8b83a), rgb(0xb88420), stud / 0.026);
    }
    if (r > RIM_OUT - 0.011) return rgb(0x1e130c);
    if (r < WEDGE_R + 0.011) return rgb(0x1e130c);
    if (r < WEDGE_R + 0.03) return r < WEDGE_R + 0.02 ? rgb(0xe8b83a) : rgb(0xb88420);
    const board = Math.floor(theta / (Math.PI / 25));
    const seam = (theta / (Math.PI / 25) - board) * (Math.PI / 25) * r;
    if (seam < 0.006) return rgb(0x2e1c10);
    const tone = board % 2 === 0 ? rgb(0x6b4528) : rgb(0x5a3a22);
    return mul(tone, 0.94 + hash(board, 3, 11) * 0.1 + (hash(Math.floor(x * 96), Math.floor(y * 96), 12) - 0.5) * 0.07 + (r > RIM_OUT - 0.03 ? -0.1 : 0));
  }  // The hub: a big round of old pale wood, with rust on it, three iron straps across it and a nut in the middle.
  if (r < HUB_R) {
    if (r > HUB_R - 0.016) return RUST_DARK;
    for (const ang of [0.35, 1.4, 2.45]) {
      const along = x * Math.cos(ang) + y * Math.sin(ang);
      const across = Math.abs(-x * Math.sin(ang) + y * Math.cos(ang));
      if (across < 0.012 && Math.abs(along) < HUB_R - 0.02) return rgb(0x4a3426);
    }
    if (r < 0.075) return r < 0.06 ? mul(RUST, 0.85 + hash(Math.floor(x * 96), Math.floor(y * 96), 8) * 0.3) : RUST_DARK;
    let c = mix(BONE, rgb(0xcbb594), blotch(x * 9, y * 9, 5));
    if (rustAt > 0.66) c = mix(c, RUST, Math.min(1, (rustAt - 0.66) * 4));
    if (fleck > 0.965) c = mix(c, RUST_DARK, 0.7);
    return c;
  }
  // The paint, from the hub to the rim, and the numbers on it.
  let theta = Math.atan2(x, y);
  if (theta < 0) theta += Math.PI * 2;
  const f = theta / SLICE;
  const slice = Math.min(WHEEL_SLICES.length - 1, Math.floor(f));
  const paint = rgb(PAINT[WHEEL_SLICES[slice]] ?? 0xf0c224);
  const frac = Math.min(f - Math.floor(f), Math.ceil(f) - f);
  if (r * frac * SLICE < 0.0065) return mul(paint, 0.62);
  let c = mul(paint, 0.94 + blotch(x * 24, y * 24, 7) * 0.12);
  // Paint that has worn and flaked: rust showing through in blotches and a few small flecks.
  if (rustAt > 0.7 && fleck > 0.45) c = mix(c, RUST, 0.85);
  else if (fleck > 0.985) c = mix(c, RUST, 0.8);
  // The paint is in shadow where the rim stands over it and where the hub does.
  if (r > WEDGE_R - 0.02) c = mul(c, 0.72);
  if (r < HUB_R + 0.02) c = mul(c, 0.8);
  return c;
}

/** The face of the wheel as one picture of TEX pixels: slices, numbers, hub, rim and all the wear, with nothing outside the rim. */
function faceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEX;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  const img = ctx.createImageData(TEX, TEX);
  for (let py = 0; py < TEX; py++) {
    for (let px = 0; px < TEX; px++) {
      const x = ((px + 0.5) / TEX - 0.5) * 2 * RIM_OUT;
      const y = (0.5 - (py + 0.5) / TEX) * 2 * RIM_OUT;
      const c = shade(x, y) ?? RUST_DARK;
      const o = (py * TEX + px) * 4;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Crisp pixels up close, smooth at a distance.
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  return tex;
}

/** Points the picture at a shape: every vertex looks up the pixel at its own x and y, so the sides take the colour of the edge. */
function lookUp(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / (2 * RIM_OUT) + 0.5;
    uv[i * 2 + 1] = pos.getY(i) / (2 * RIM_OUT) + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

export interface WheelDisc {
  /** The board, the standing rim and the raised hub: all of them use the one picture. */
  geos: THREE.BufferGeometry[];
  texture: THREE.CanvasTexture;
}

/** The shapes of the turning part of the wheel and the picture drawn on them. The face is toward +z and the back at z 0. */
export function buildWheelDisc(): WheelDisc {
  const board = new THREE.Shape();
  board.absarc(0, 0, RIM_OUT, 0, Math.PI * 2, false);
  const ring = new THREE.Shape();
  ring.absarc(0, 0, RIM_OUT, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, WEDGE_R, 0, Math.PI * 2, true);
  ring.holes.push(hole);
  const opts = { bevelEnabled: false, curveSegments: 72 };
  const boardGeo = lookUp(new THREE.ExtrudeGeometry(board, { ...opts, depth: FACE_Z }));
  const ringGeo = lookUp(new THREE.ExtrudeGeometry(ring, { ...opts, depth: RIM_Z }));
  const hubGeo = new THREE.CylinderGeometry(HUB_R, HUB_R, HUB_Z - FACE_Z, 64);
  hubGeo.rotateX(Math.PI / 2);
  hubGeo.translate(0, 0, (HUB_Z + FACE_Z) / 2);
  lookUp(hubGeo);
  return { geos: [boardGeo, ringGeo, hubGeo], texture: faceTexture() };
}
