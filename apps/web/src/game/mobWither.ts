import { hash, jit, mix, mul, plain, rect, type Painter, type Part, type RGB } from './mobPaint';

/**
 * The Wither and the crypt wight, the monsters of the deep caves: a gaunt grey ghoul with eyes the colour of a soul, and the three-headed
 * skeleton of black bone that its skulls call up (a spine, a fan of ribs, a tail, and three skulls that look about by themselves).
 */

const lit = (x: number, y: number, k = 0.18): number => 1.05 - ((x + y) / 30) * k;

const BONE: RGB = [34, 36, 44];
const BONE_LIGHT: RGB = [86, 90, 104];
const SOUL: RGB = [150, 235, 255];

const boneSkin: Painter = (x, y) => {
  const n = hash(x >> 1, y >> 1, 211);
  let c = BONE;
  if (n > 0.8) c = mix(c, BONE_LIGHT, 0.6);
  else if (n < 0.14) c = mul(c, 0.62);
  if (hash(x, y >> 2, 212) > 0.94) c = mix(c, BONE_LIGHT, 0.4); // a crack
  return jit(mul(c, lit(x, y)), 5, x, y, 213);
};

/** A skull: the eye sockets glow pale, the nose is a slit, the jaw a row of teeth. */
const witherFace: Painter = (x, y) => {
  if (rect(x, y, 2, 5, 5, 8) || rect(x, y, 10, 5, 13, 8)) return (x === 3 || x === 4 || x === 11 || x === 12) && (y === 6 || y === 7) ? [236, 244, 255] : [12, 14, 20];
  if (rect(x, y, 7, 9, 8, 10)) return [10, 10, 14];
  if (rect(x, y, 3, 12, 12, 13)) return x % 2 === 0 ? [188, 190, 196] : [14, 14, 18];
  if (y <= 1) return mul(BONE, 0.7);
  return boneSkin(x, y);
};

/** Ribs and spine: pale bars of the same black bone, a little lighter along the edges. */
const witherRib: Painter = (x, y) => (y <= 1 || y >= 14 ? jit(mul(BONE_LIGHT, 0.7), 5, x, y, 215) : boneSkin(x, y));

export const WITHER_SKINS: Record<string, Painter> = {
  wither_bone: boneSkin,
  wither_skull: boneSkin,
  wither_face: witherFace,
  wither_rib: witherRib,
  wither_eye: plain([240, 248, 255], 6, 216),
  wither_wisp: (x, y) => jit(mix([60, 80, 110], SOUL, hash(x >> 1, y >> 1, 217)), 10, x, y, 218),
  glow_soul: plain(SOUL, 8, 219),
};

/** The three-headed one. It is about 3.4 blocks from its tail to the crown of its middle skull. */
export function witherRig(): Part[] {
  const rig: Part[] = [];
  const add = (part: Part): number => rig.push(part) - 1;
  // The middle skull is the biggest and looks at what it hunts; the two beside it a little lower and smaller.
  const mid = add({ size: [0.62, 0.62, 0.62], at: [0, 2.95, 0], skin: 'wither_skull', front: 'wither_face', isHead: true });
  for (const s of [-1, 1]) {
    add({ size: [0.46, 0.46, 0.46], at: [s * 0.82, 2.72, 0.06], skin: 'wither_skull', front: 'wither_face', isHead: true });
    add({ size: [0.18, 0.02, 0.18], at: [s * 0.82, 2.46, 0.06], skin: 'wither_rib', flat: true });
  }
  // A wisp of soul over the middle skull.
  add({ size: [0.12, 0.2, 0.12], at: [0, 0.4, 0], skin: 'wither_wisp', of: mid, flat: true, glow: true, pulse: 0.5 });
  // The spine, a collar bone, and three ribs, each shorter than the one above it.
  add({ size: [0.14, 1.5, 0.14], at: [0, 1.85, 0.12], skin: 'wither_rib', flat: true });
  add({ size: [1.9, 0.12, 0.14], at: [0, 2.5, 0.1], skin: 'wither_rib', flat: true });
  [1.45, 1.2, 0.95].forEach((w, i) => add({ size: [w, 0.1, 0.3], at: [0, 2.22 - i * 0.22, 0.04], skin: 'wither_rib', flat: true }));
  // The breastbone, and the tail that trails below it, thinning.
  add({ size: [0.1, 0.62, 0.08], at: [0, 1.95, -0.1], skin: 'wither_rib', flat: true });
  [[0.18, 0.4, 0.3], [0.14, 0.4, 0.55], [0.1, 0.36, 0.75], [0.07, 0.3, 0.9]].forEach(([w, h, z], i) => add({ size: [w!, h!, w!], at: [0, 1.1 - i * 0.33, 0.12 + (z! - 0.3) * 0.1], skin: 'wither_bone', flat: true }));
  return rig;
}
