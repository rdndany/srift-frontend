import * as THREE from 'three';
import { POTIONS, type PotionEffect } from '@solrift/shared';

/**
 * What a potion at work looks like: a few small orbs of light, in the colour of the potion, that float round the figure, bob up and down, and
 * stream out behind it as it runs (two or three blocks at a sprint) before drifting back round it when it stops. Quiet on purpose: small cores,
 * a faint halo and a short tail, so it is seen without being in the way. Every orb of every figure is drawn from one pool of points in a single
 * draw call, and nothing here makes an object while it runs: it costs a few hundred multiplications a frame.
 * The client draws it from what the server already tells it (the potions of the player, and of the others in view); it affects nothing in the game.
 */

/** Orbs of one potion, orbs of one figure at most, and orbs drawn in all (the nearest figures first). */
const PER_EFFECT = 2;
const PER_FIGURE = 8;
const MAX_ORBS = 40;
/** Afterimages behind an orb, and how often one is left (seconds). */
const TRAIL = 5;
const TRAIL_EVERY = 0.05;
/** Points per orb: the halo, the core and the tail. */
const PER_ORB = 2 + TRAIL;
/** The furthest back an orb is left (blocks), and how far from the figure a new one starts to show. */
const MAX_BEHIND = 1.8;
/** A figure further than this from the camera has no orbs. */
const REACH = 48;

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
uniform float uScale;
varying vec4 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(aSize * uScale / max(0.15, -mv.z), 160.0);
}
`;

const FRAG = /* glsl */ `
varying vec4 vColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 1.9);
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}
`;

/** One figure that has potions at work, at its feet, with the potions it has. */
export interface AuraSubject {
  /** Who: 0 for the player, else the id of the other player. */
  id: number;
  x: number;
  y: number;
  z: number;
  effects: readonly PotionEffect[];
}

interface Orb {
  effect: PotionEffect;
  /** Which of the figure's orbs it is (they share the circle out evenly), and the little ways each differs from the others. */
  slot: number;
  seed: number;
  x: number;
  y: number;
  z: number;
  /** How fast it is moving (blocks a second, smoothed): the tail shows only while it does. */
  speed: number;
  /** Fades in when its potion is drunk, out when it wears off. */
  a: number;
  want: boolean;
  trail: Float32Array;
  trailT: number;
}

interface Aura {
  orbs: Orb[];
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fresh: boolean;
  seen: boolean;
}

const hash = (n: number): number => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The colours of the potions, as the effects of `POTIONS` are coloured: red, green, orange and the rest (r, g, b in 0..1). */
const COLOR: Record<string, [number, number, number]> = (() => {
  const out: Record<string, [number, number, number]> = {};
  for (const p of POTIONS) out[p.effect] = [parseInt(p.color.slice(1, 3), 16) / 255, parseInt(p.color.slice(3, 5), 16) / 255, parseInt(p.color.slice(5, 7), 16) / 255];
  return out;
})();

export class PotionFx {
  readonly group = new THREE.Group();
  /** The camera: an orb that comes between it and the figure (first person) fades away rather than fill the screen. */
  viewer: THREE.Vector3 | null = null;
  private readonly auras = new Map<number, Aura>();
  private readonly pos = new Float32Array(MAX_ORBS * PER_ORB * 3);
  private readonly col = new Float32Array(MAX_ORBS * PER_ORB * 4);
  private readonly siz = new Float32Array(MAX_ORBS * PER_ORB);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly points: THREE.Points;
  private readonly uniforms = { uScale: { value: 600 } };
  private readonly size = new THREE.Vector2();
  private time = 0;

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
    // Points are sized in pixels: the scale that makes a size a size in blocks comes from the camera that draws them.
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      const h = renderer.getDrawingBufferSize(this.size).y;
      this.uniforms.uScale.value = h * 0.5 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5];
    };
    this.group.add(this.points);
  }

  /** How many orbs there are now (for the tests). */
  get orbCount(): number {
    let n = 0;
    for (const a of this.auras.values()) n += a.orbs.length;
    return n;
  }

  /** Move everything on by `dt`: `subjects` are the figures that have potions at work now, the nearest first. */
  update(dt: number, subjects: readonly AuraSubject[], time: number): void {
    if (subjects.length === 0 && this.auras.size === 0) {
      this.points.visible = false;
      return;
    }
    const step = Math.min(dt, 0.05);
    this.time = time;
    for (const a of this.auras.values()) a.seen = false;
    let budget = MAX_ORBS;
    for (const s of subjects) {
      if (budget <= 0) break;
      const v = this.viewer;
      if (v && Math.hypot(v.x - s.x, v.z - s.z) > REACH) continue;
      let aura = this.auras.get(s.id);
      if (!aura) {
        aura = { orbs: [], x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, fresh: true, seen: true };
        this.auras.set(s.id, aura);
      }
      aura.seen = true;
      this.follow(aura, s, step);
      this.sync(aura, s.effects, budget);
      budget -= aura.orbs.length;
    }
    // Figures that are gone (or have nothing at work any more): their orbs fade out where they are.
    for (const [id, a] of this.auras) {
      if (a.seen) continue;
      for (const o of a.orbs) o.want = false;
      this.sync(a, [], 0);
      if (a.orbs.length === 0) this.auras.delete(id);
    }
    let n = 0;
    for (const a of this.auras.values()) {
      this.moveOrbs(a, step, time);
      n = this.draw(a, n);
    }
    this.geometry.setDrawRange(0, n);
    this.points.visible = n > 0;
    for (const k of ['position', 'aColor', 'aSize'] as const) this.geometry.getAttribute(k).needsUpdate = true;
  }

  /** Where the figure is now and how fast it is going (a jump of many blocks is a teleport: the orbs go with it, they are not left behind). */
  private follow(a: Aura, s: AuraSubject, step: number): void {
    const dx = s.x - a.x;
    const dy = s.y - a.y;
    const dz = s.z - a.z;
    const moved = Math.hypot(dx, dy, dz);
    if (a.fresh || moved > 8) {
      for (const o of a.orbs) {
        o.x += dx;
        o.y += dy;
        o.z += dz;
        for (let i = 0; i < TRAIL; i++) {
          o.trail[i * 3] += dx;
          o.trail[i * 3 + 1] += dy;
          o.trail[i * 3 + 2] += dz;
        }
      }
      a.vx = a.vy = a.vz = 0;
    } else if (step > 0) {
      const k = 1 - Math.exp(-8 * step);
      a.vx += (dx / step - a.vx) * k;
      a.vy += (dy / step - a.vy) * k;
      a.vz += (dz / step - a.vz) * k;
    }
    a.x = s.x;
    a.y = s.y;
    a.z = s.z;
    a.fresh = false;
  }

  /** The figure's orbs are two for each potion it has at work (a few at most): new ones appear at the figure, old ones fade out. */
  private sync(a: Aura, effects: readonly PotionEffect[], budget: number): void {
    const unique = [...new Set(effects)].slice(0, PER_FIGURE / PER_EFFECT);
    for (const o of a.orbs) o.want = unique.includes(o.effect);
    if (budget > 0) {
      for (const effect of unique) {
        let have = a.orbs.filter((o) => o.effect === effect && o.want).length;
        while (have < PER_EFFECT && a.orbs.length < PER_FIGURE) {
          a.orbs.push(this.spawn(a, effect));
          have++;
        }
      }
    }
    let slot = 0;
    for (const o of a.orbs) if (o.want) o.slot = slot++;
  }

  private spawn(a: Aura, effect: PotionEffect): Orb {
    const seed = hash(a.orbs.length + a.x * 0.37 + a.z * 0.71 + this.auras.size);
    const o: Orb = { effect, slot: 0, seed, x: a.x, y: a.y + 0.9, z: a.z, speed: 0, a: 0, want: true, trail: new Float32Array(TRAIL * 3), trailT: 0 };
    for (let i = 0; i < TRAIL; i++) {
      o.trail[i * 3] = o.x;
      o.trail[i * 3 + 1] = o.y;
      o.trail[i * 3 + 2] = o.z;
    }
    return o;
  }

  private moveOrbs(a: Aura, step: number, time: number): void {
    const wanted = a.orbs.filter((o) => o.want).length || 1;
    const speed = Math.hypot(a.vx, a.vz);
    const ux = speed > 0.2 ? a.vx / speed : 0;
    const uz = speed > 0.2 ? a.vz / speed : 0;
    for (let i = a.orbs.length - 1; i >= 0; i--) {
      const o = a.orbs[i];
      o.a += ((o.want ? 1 : 0) - o.a) * Math.min(1, step * 2.2);
      if (!o.want && o.a < 0.02) {
        a.orbs.splice(i, 1);
        continue;
      }
      // Round the figure: the orbs share the circle, each a little apart in radius and bobbing on its own beat.
      const ang = (o.slot / wanted) * Math.PI * 2 + time * (0.95 + o.seed * 0.25);
      const r = 0.75 + o.seed * 0.3;
      const bob = 0.5 + 0.5 * Math.sin(time * (0.7 + o.seed * 0.5) + o.seed * 9);
      // And left behind when it runs: the faster, the further back (the farther orbs of the circle trail the more), never past MAX_BEHIND.
      const behind = Math.min(MAX_BEHIND, speed * (0.2 + 0.05 * (o.slot % 4) + 0.05 * o.seed));
      const tx = a.x + Math.cos(ang) * r - ux * behind;
      const ty = a.y + 0.3 + bob * 1.35 - Math.min(0.5, Math.max(-0.5, a.vy * 0.12));
      const tz = a.z + Math.sin(ang) * r - uz * behind;
      const px = o.x;
      const py = o.y;
      const pz = o.z;
      // It follows with a lag of its own, which is what stretches the tail out behind a runner and brings the orbs home when it stops.
      const k = 1 - Math.exp(-(5 + o.seed * 2.5) * step);
      o.x += (tx - o.x) * k;
      o.y += (ty - o.y) * k;
      o.z += (tz - o.z) * k;
      if (step > 0) o.speed += (Math.hypot(o.x - px, o.y - py, o.z - pz) / step - o.speed) * Math.min(1, step * 6);
      o.trailT += step;
      if (o.trailT >= TRAIL_EVERY) {
        o.trailT = 0;
        o.trail.copyWithin(3, 0, (TRAIL - 1) * 3);
        o.trail[0] = o.x;
        o.trail[1] = o.y;
        o.trail[2] = o.z;
      }
    }
  }

  /** Write the points of every orb of the figure; returns the next free point. */
  private draw(a: Aura, from: number): number {
    const v = this.viewer;
    let n = from;
    for (const o of a.orbs) {
      if (n + PER_ORB > MAX_ORBS * PER_ORB) break;
      const c = COLOR[o.effect] ?? [1, 1, 1];
      // An orb right at the camera would fill the screen: it thins out inside a block and a half.
      const near = v ? smooth(0.45, 1.5, Math.hypot(v.x - o.x, v.y - o.y, v.z - o.z)) : 1;
      const live = o.a * near;
      // A slow swell, each orb on its own beat.
      const pulse = 1 + 0.12 * Math.sin(o.seed * 40 + this.time * 4);
      // The halo.
      this.put(n++, o.x, o.y, o.z, 0.5 * pulse, c[0], c[1], c[2], 0.13 * live);
      // The core, paler than the colour.
      this.put(n++, o.x, o.y, o.z, 0.15 * pulse, c[0] + (1 - c[0]) * 0.55, c[1] + (1 - c[1]) * 0.55, c[2] + (1 - c[2]) * 0.55, 0.9 * live);
      // The tail: the places it has just been, smaller and fainter the older they are; shown only while it moves.
      const moving = smooth(0.4, 2.2, o.speed);
      for (let i = 0; i < TRAIL; i++) {
        const f = 1 - (i + 1) / (TRAIL + 1);
        this.put(n++, o.trail[i * 3], o.trail[i * 3 + 1], o.trail[i * 3 + 2], 0.13 * f, c[0], c[1], c[2], 0.5 * f * f * live * moving);
      }
    }
    return n;
  }

  private put(i: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number, alpha: number): void {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.siz[i] = size;
    this.col[i * 4] = r;
    this.col[i * 4 + 1] = g;
    this.col[i * 4 + 2] = b;
    this.col[i * 4 + 3] = alpha;
  }

  destroy(): void {
    this.group.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.auras.clear();
  }
}
