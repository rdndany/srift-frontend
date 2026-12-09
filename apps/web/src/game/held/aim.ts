import * as THREE from 'three';
import { HK, I, TILE_PX, tileIndex, type ItemDef } from '@solrift/shared';
import { makeFlightArrow } from '../flightArrow';
import { SLAB } from './models';
import { AXIS_X, AXIS_Y, AXIS_Z, DEG, type HandFrame, type HeldBuilder, type HeldKit, type HeldView } from './view';

/**
 * The bow and the crossbow. Each is drawn without its string: the hand adds one that moves (two thin segments meeting at the nock)
 * and an arrow (a bolt), so they can be drawn back, shot and settle.
 */

/** Tile pixel (continuous, y down) to the sprite's local space (tile = 1 unit, y up). */
const tl = (x: number, y: number): [number, number] => [x / TILE_PX - 0.5, 0.5 - y / TILE_PX];

/**
 * What moves on a bow or a crossbow: the string runs from tip `a` to tip `b` and is drawn back along `dir` (up to `max`).
 * The arrow on the string is the same one that flies.
 */
interface AimDef {
  a: [number, number];
  b: [number, number];
  /** Unit vector the string is pulled along (local space). */
  dir: [number, number];
  max: number;
  crossbow: boolean;
  /** The picture the prod and stock are drawn from (the crossbow of the Hollow King has one of its own with the same shape). */
  frame?: string;
  /** It shoots bolts of fire. */
  fire?: boolean;
}
// Tips on the string line, pull straight away from the belly (to the right of the picture).
const BOW: AimDef = { a: tl(11.5, 1.5), b: tl(11.5, 14.5), dir: [1, 0], max: 0.36, crossbow: false };
const CROSSBOW: AimDef = { a: tl(6.5, 3.5), b: tl(14.5, 11.5), dir: [-0.707, -0.707], max: 0.22, crossbow: true };
const EMBER_CROSSBOW: AimDef = { ...CROSSBOW, frame: 'cinderbolt_crossbow_frame', fire: true };

const S2 = Math.SQRT1_2;
const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

/**
 * How a figure holds them, in the space of its hand with the arm out in front (the arm's own hanging direction, -y, points ahead; -z is up):
 * the bow upright with its belly forward and the string toward the archer, the crossbow flat with its muzzle ahead. Each also gives the point
 * of its picture (a tile pixel) that sits in the hand. The bow's picture is already upright, so it is not rolled first.
 */
export const FIGURE_AIM = {
  bow: { q: basis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)), roll: 0, grip: tl(5, 7.5), scale: 0.95 },
  // (the block crossbow's own axes: its muzzle is -z and its top +y, its grip at the origin)
  crossbow: { q: basis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)), roll: 0, grip: [0, 0] as [number, number], scale: 2.0 },
};

/** The shot just let go, which the bow and the crossbow of one hand share: seconds into the follow-through as 0..1 (1 = none), how far it was drawn, and a crossbow just wound all the way (0..1, 1 = long ago). */
interface Shot {
  t: number;
  pull: number;
  ready: number;
}

const Q = new THREE.Quaternion();
const V_A = new THREE.Vector3();
const V_B = new THREE.Vector3();
const V_C = new THREE.Vector3();
const DIR = new THREE.Vector3();
const V_FWD = new THREE.Vector3(0, 0, -1);
/** A crossbow bolt is shorter than an arrow: its size next to the arrow of the world. */
const BOLT = 0.72;
/** The size of the block crossbow (its own units are about a block per hundred). */
const XS = 1.1;

/** One limb of the first-person bow: a chain of blocks, bent a little more as the string comes back. */
interface Limb {
  joints: THREE.Group[];
  /** The rest lean of each joint (around z), before the draw bends it. */
  rest: number[];
  tip: THREE.Object3D;
  /** +1 upper limb, -1 lower. */
  sign: number;
}

/**
 * How far the string sits back at each stage of a draw. The hand moves smoothly; the string and the limbs
 * park at these three depths (a light draw, a half draw, a full draw) so each one reads on its own.
 */
function bowStage(draw: number): number {
  if (draw < 0.02) return 0;
  if (draw < 0.65) return 0.32;
  if (draw < 0.9) return 0.66;
  return 1;
}

class AimView implements HeldView {
  readonly object = new THREE.Group();
  readonly rest: THREE.Vector3;
  /** The string (two bars that `seg` stretches between two points) and the arrow. */
  private readonly root = new THREE.Group();
  private readonly s1: THREE.Mesh;
  private readonly s2: THREE.Mesh;
  private readonly arrow = new THREE.Group();
  /** The picture. A figure carries this. The first-person hand hides it and shows `bow3d` instead. */
  private readonly frameMesh: THREE.Object3D;
  /** The first-person bow: real limbs, a grip and its own string. Null on a crossbow. */
  private bow3d: THREE.Group | null = null;
  private upper: Limb | null = null;
  private lower: Limb | null = null;
  /** The first-person string, in `bow3d`. */
  private b1: THREE.Mesh | null = null;
  private b2: THREE.Mesh | null = null;
  /** The first-person crossbow: a stock, a prod and its own string. Null on a bow. */
  private xbow: THREE.Group | null = null;
  private tipL: THREE.Object3D | null = null;
  private tipR: THREE.Object3D | null = null;
  private c1: THREE.Mesh | null = null;
  private c2: THREE.Mesh | null = null;
  /** The limbs of the first-person prod, which bend forward as it is wound. */
  private flex: { joint: THREE.Group; sign: number; lean: number }[] = [];
  /** A figure's copy was just made from this model: the next pose puts the string back where the hand has it. */
  private snap = false;
  /** The arrow this frame: shown, how far back it is nocked (0..1), seconds in flight (-1 = nocked). */
  private arrowOn = false;
  private nock = 0;
  private flyT = -1;
  /** The string depth actually shown (0..1, and a little past on the snap), and how far the hand has moved into the aim. */
  private vis = 0;
  private carry = 0;
  /** Where the nock sits in `bow3d`, filled in while the string is posed. */
  private readonly nockL = new THREE.Vector3();

  constructor(
    private readonly def: AimDef,
    private readonly kit: HeldKit,
    private readonly shot: Shot,
  ) {
    const group = this.object;
    const sprite = kit.models.sprite(tileIndex(def.frame ?? (def.crossbow ? 'crossbow_frame' : 'bow_frame')));
    this.frameMesh = sprite;
    group.add(sprite);
    if (def.crossbow) {
      // Lower right, out in front of the camera. The butt slips off the bottom; the prod stays in view.
      this.rest = new THREE.Vector3(0.31, -0.36, -0.76);
      this.buildCrossbow();
    } else {
      // Lower right, tilted in toward the middle. The picture stays for figures; the hand draws the bow below.
      this.rest = new THREE.Vector3(0.42, -0.26, -0.58);
      this.buildBow();
    }
    // The string and the arrow sit on the sprite's origin, so tile pixels map straight onto them.
    // A hair in front of the wood, so the string is not buried in the pixels it meets at the tips.
    this.root.position.copy(sprite.position);
    this.root.position.z += 0.02;
    this.s1 = this.bar();
    this.s2 = this.bar();
    this.fillArrow(this.arrow);
    this.arrow.name = 'nocked';
    this.arrow.visible = false;
    this.root.add(this.s1, this.s2);
    // The arrow lives in the scene, not on the bow, so it can leave along the line of sight (see `late`).
    kit.scene.add(this.arrow);
    this.string(0);
    group.add(this.root);
  }

  /**
   * The bow the hand actually holds: a row of wood blocks along each limb, a leather grip, horn nocks.
   * The limbs bend away from the string, which faces the player (local +z) and sits toward the middle of the view (local -x).
   * Hidden until the bow is in the first-person hand, so a figure keeps the picture.
   */
  private buildBow(): void {
    const bow = new THREE.Group();
    bow.name = 'bow3d';
    bow.visible = false;
    const mat = this.kit.models.flat();
    const wood = (w: number, h: number, d: number, hex: number): THREE.Mesh => new THREE.Mesh(this.kit.models.colorBox(w, h, d, hex), mat);
    const grip = wood(0.078, 0.11, 0.07, 0x6a4630);
    bow.add(grip);
    const band = wood(0.09, 0.055, 0.082, 0x8a8e96);
    bow.add(band);
    const limb = (sign: number): Limb => {
      const joints: THREE.Group[] = [];
      const rest: number[] = [];
      let parent: THREE.Object3D = bow;
      // The upper limb hooks toward the string; the lower one stays nearer to straight, so at rest the bow reads as one curve.
      const angles = sign === 1 ? [0.12, 0.16, 0.22, 0.28, 0.34] : [0.06, 0.07, 0.08, 0.09, 0.1];
      const lens = [0.13, 0.12, 0.11, 0.1, 0.09];
      for (let i = 0; i < angles.length; i++) {
        const joint = new THREE.Group();
        // The upper limb hooks out to the right of the view; the lower one only a little, so the bow is one long curve.
        joint.rotation.z = sign === 1 ? -angles[i] : angles[i];
        parent.add(joint);
        const len = lens[i];
        const thick = 0.068 - i * 0.006;
        const broad = sign === 1 && i >= 3;
        const mesh = wood(broad ? 0.1 : thick, len + 0.01, broad ? 0.055 : thick * 0.9, i === 0 ? 0x7a522c : 0x9c6c34);
        mesh.position.y = sign * len * 0.5;
        joint.add(mesh);
        const end = new THREE.Group();
        end.position.y = sign * (len - 0.006);
        joint.add(end);
        joints.push(joint);
        rest.push(joint.rotation.z);
        parent = end;
      }
      const tip = new THREE.Object3D();
      parent.add(tip);
      const nock = wood(0.046, 0.04, 0.046, 0xe4d4ac);
      nock.position.y = sign * 0.02;
      tip.add(nock);
      return { joints, rest, tip, sign };
    };
    this.upper = limb(1);
    this.lower = limb(-1);
    this.b1 = this.bar();
    this.b2 = this.bar();
    bow.add(this.b1, this.b2);
    this.bow3d = bow;
    this.object.add(bow);
    this.bendLimbs(0);
    this.poseBowString();
  }

  /** Bend both limbs toward the player by `amount` (0 rest, 1 fully drawn, a little under 0 as the string snaps through). */
  private bendLimbs(amount: number): void {
    const flex = Math.max(-0.06, Math.min(1.05, amount));
    for (const limb of [this.upper, this.lower]) {
      if (!limb) continue;
      for (let i = 0; i < limb.joints.length; i++) {
        const joint = limb.joints[i];
        joint.rotation.z = limb.rest[i];
        // Upper tips come back toward the camera on a negative pitch, lower tips on a positive one.
        joint.rotation.x = -flex * 0.09 * limb.sign;
      }
    }
  }

  /** The first-person string, from tip to tip, its middle drawn back toward the player by `vis`. */
  private poseBowString(): void {
    const bow = this.bow3d;
    const up = this.upper;
    const lo = this.lower;
    if (!bow || !up || !lo || !this.b1 || !this.b2) return;
    bow.updateWorldMatrix(true, true);
    up.tip.getWorldPosition(V_A);
    lo.tip.getWorldPosition(V_B);
    bow.worldToLocal(V_A);
    bow.worldToLocal(V_B);
    V_C.copy(V_A).add(V_B).multiplyScalar(0.5);
    // A little off the wood at rest, then further back with the draw. A negative `vis` is the string snapping home.
    V_C.z += 0.035 + this.vis * 0.22;
    this.nockL.copy(V_C);
    this.seg3(this.b1, V_A, V_C);
    this.seg3(this.b2, V_C, V_B);
  }

  /**
   * The crossbow the hand holds: a chunky stock with a pistol grip, a lock and a trigger, a wide prod set across the front in a mount with
   * iron collars, a stirrup in front, and a string from tip to tip that is wound back along the rail to the lock. The bolt lies on the rail.
   * Hidden until it is in the first-person hand (a figure shows it too: see `forFigure`).
   */
  private buildCrossbow(): void {
    const fire = !!this.def.fire;
    const xbow = new THREE.Group();
    xbow.name = 'xbow3d';
    xbow.visible = false;
    xbow.scale.setScalar(XS);
    const mat = this.kit.models.flat();
    const wood = (w: number, h: number, d: number, hex: number, x: number, y: number, z: number, tilt = 0): void => {
      const mesh = new THREE.Mesh(this.kit.models.colorBox(w, h, d, hex), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.x = tilt;
      xbow.add(mesh);
    };
    const stock = fire ? 0x4a3428 : 0x845c32;
    const dark = fire ? 0x2a1c16 : 0x5c3c22;
    const limbWood = fire ? 0x38241a : 0x6e4a28;
    const metal = fire ? 0xc45a28 : 0xb4b8c2;
    const bright = fire ? 0xffc46a : 0xe4e8f0;
    const brass = fire ? 0xffe27a : 0xc8a24a;
    // The tiller, the lock at the origin: butt toward the player (+z), muzzle into the view (-z).
    wood(0.068, 0.058, 0.3, stock, 0, 0, 0); // the body
    wood(0.08, 0.086, 0.14, stock, 0, -0.014, 0.21); // the butt
    wood(0.086, 0.094, 0.02, dark, 0, -0.014, 0.288); // its plate
    wood(0.06, 0.052, 0.15, stock, 0, 0.002, -0.225); // the fore-end
    wood(0.034, 0.02, 0.5, dark, 0, 0.035, -0.07); // the rail the bolt lies on
    wood(0.046, 0.1, 0.05, dark, 0, -0.075, 0.07, -0.3); // the grip, leaning back
    wood(0.014, 0.04, 0.014, metal, 0, -0.04, 0.0); // the trigger
    wood(0.062, 0.03, 0.065, metal, 0, 0.033, 0.02); // the lock
    wood(0.02, 0.012, 0.02, brass, 0, 0.054, 0.02); // the nut the string catches on
    wood(0.09, 0.056, 0.07, dark, 0, 0.01, -0.2); // the mount the prod sits in
    wood(0.1, 0.06, 0.012, metal, 0, 0.012, -0.165); // the iron collar behind it
    wood(0.056, 0.026, 0.02, metal, 0, 0.0, -0.31); // the stirrup: its bridge
    wood(0.012, 0.012, 0.075, metal, -0.036, 0.0, -0.345);
    wood(0.012, 0.012, 0.075, metal, 0.036, 0.0, -0.345);
    wood(0.084, 0.012, 0.012, bright, 0, 0.0, -0.382);
    const mark = (name: string, x: number, y: number, z: number): void => {
      const point = new THREE.Object3D();
      point.name = name;
      point.position.set(x, y, z);
      xbow.add(point);
    };
    mark('muzzle', 0, 0.03, -0.3);
    mark('butt', 0, 0, 0.22);
    mark('prod', 0, 0.046, -0.2);
    const prod = new THREE.Group();
    prod.position.set(0, 0.022, -0.2);
    xbow.add(prod);
    this.flex = [];
    const limb = (sign: number): THREE.Object3D => {
      let parent: THREE.Object3D = prod;
      const leans = [0.12, 0.22, 0.34];
      const lens = [0.1, 0.09, 0.08];
      for (let i = 0; i < leans.length; i++) {
        const joint = new THREE.Group();
        // Mostly across the stock; wound, the limbs bend forward so the prod reads as a bow.
        joint.rotation.y = sign * leans[i] * 0.4;
        joint.name = 'xj';
        joint.userData.lean = sign * leans[i];
        this.flex.push({ joint, sign, lean: leans[i] });
        parent.add(joint);
        const len = lens[i];
        const thick = 0.044 - i * 0.006;
        const mesh = new THREE.Mesh(this.kit.models.colorBox(len, thick, thick * 1.5, i === leans.length - 1 ? bright : limbWood), mat);
        mesh.position.x = sign * len * 0.5;
        joint.add(mesh);
        const end = new THREE.Group();
        end.position.x = sign * (len - 0.004);
        joint.add(end);
        parent = end;
      }
      const tip = new THREE.Object3D();
      tip.name = sign > 0 ? 'tipR' : 'tipL';
      parent.add(tip);
      return tip;
    };
    this.tipR = limb(1);
    this.tipL = limb(-1);
    const stringBar = (name: string): THREE.Mesh => {
      const m = new THREE.Mesh(this.kit.models.colorBox(1, 0.01, 0.01, 0xd8d4c8, 0.5), mat);
      m.name = name;
      return m;
    };
    this.c1 = stringBar('xs1');
    this.c2 = stringBar('xs2');
    xbow.add(this.c1, this.c2);
    this.xbow = xbow;
    this.object.add(xbow);
    this.poseXbowString();
  }

  /** The crossbow's string, from tip to tip, its middle drawn back along the rail by `vis`; the limbs bend forward as it comes. */
  private poseXbowString(): void {
    if (!this.xbow || !this.tipL || !this.tipR || !this.c1 || !this.c2) return;
    for (const f of this.flex) f.joint.rotation.y = f.sign * f.lean * (0.4 + 0.6 * Math.max(0, this.vis));
    this.stringXbow(this.xbow, this.tipL, this.tipR, this.c1, this.c2, this.vis, this.nockL);
  }

  /** Lays the two bars of a crossbow's string from tip to tip through the nock, `vis` of the way back (0 slack, 1 wound), and gives the nock. */
  private stringXbow(root: THREE.Object3D, tipL: THREE.Object3D, tipR: THREE.Object3D, s1: THREE.Mesh, s2: THREE.Mesh, vis: number, nock: THREE.Vector3): void {
    root.updateWorldMatrix(true, true);
    tipL.getWorldPosition(V_A);
    tipR.getWorldPosition(V_B);
    root.worldToLocal(V_A);
    root.worldToLocal(V_B);
    // On the rail, in the middle of the stock. Winding pulls it back to the lock, so the bolt rides the rail instead of the limbs.
    nock.set(0, 0.06, -0.2 + vis * 0.22);
    this.seg3(s1, V_A, nock);
    this.seg3(s2, nock, V_B);
  }

  /** The string is a unit-long bar along x that `seg` stretches between two points. */
  private bar(): THREE.Mesh {
    return new THREE.Mesh(this.kit.models.colorBox(1, SLAB * 0.55 * 0.5, SLAB * 0.55, 0xe6e6e6, 0.5), this.kit.models.flat());
  }

  /** The arrow on the string: the same one that flies, turned so its head points along +x and its tail sits on the origin. */
  private fillArrow(into: THREE.Object3D): void {
    const flight = makeFlightArrow(false);
    flight.rotation.y = Math.PI / 2;
    flight.position.x = 0.4 * 0.8;
    into.add(flight);
  }

  /**
   * The string and the arrow of a figure's copy of the model (`inner`, a clone of `object`: the picture, then the group of the two bars of the string):
   * returns what draws the string back by `pull` (0..1, may overshoot) and shows or hides the arrow nocked in it.
   */
  rigFigure(inner: THREE.Object3D): (pull: number, arrow: boolean) => void {
    if (this.def.crossbow) return this.rigCrossbowFigure(inner);
    // (the group of the two bars is the last thing the model was given: the block bow comes before it)
    const root = inner.children[inner.children.length - 1];
    const bars = root ? (root.children as THREE.Mesh[]) : [];
    const arrow = new THREE.Group();
    this.fillArrow(arrow);
    arrow.visible = false;
    root?.add(arrow);
    const { a, b, dir, max } = this.def;
    return (pull, on) => {
      const n: [number, number] = [(a[0] + b[0]) / 2 + dir[0] * max * pull, (a[1] + b[1]) / 2 + dir[1] * max * pull];
      if (bars.length >= 2) {
        this.seg(bars[0], a, n);
        this.seg(bars[1], n, b);
      }
      arrow.visible = on;
      if (on) {
        arrow.position.set(n[0], n[1], 0);
        arrow.rotation.z = Math.atan2(-dir[1], -dir[0]);
      }
    };
  }

  /**
   * A figure's crossbow is the block one (`inner` holds a copy of it): the string winds back along the rail and bends the limbs as it is drawn,
   * and a bolt lies on the rail while it is wound.
   */
  private rigCrossbowFigure(inner: THREE.Object3D): (pull: number, arrow: boolean) => void {
    const xbow = inner.getObjectByName('xbow3d');
    const tipL = xbow?.getObjectByName('tipL');
    const tipR = xbow?.getObjectByName('tipR');
    const s1 = xbow?.getObjectByName('xs1') as THREE.Mesh | undefined;
    const s2 = xbow?.getObjectByName('xs2') as THREE.Mesh | undefined;
    if (!xbow || !tipL || !tipR || !s1 || !s2) return () => {};
    const joints: THREE.Object3D[] = [];
    xbow.traverse((o) => {
      if (o.name === 'xj') joints.push(o);
    });
    const bolt = new THREE.Group();
    bolt.name = 'bolt';
    this.fillArrow(bolt);
    bolt.scale.setScalar(BOLT / XS);
    bolt.visible = false;
    xbow.add(bolt);
    const nock = new THREE.Vector3();
    return (pull, on) => {
      const v = Math.max(0, pull);
      for (const j of joints) j.rotation.y = (j.userData.lean as number) * (0.4 + 0.6 * v);
      this.stringXbow(xbow, tipL, tipR, s1, s2, pull, nock);
      bolt.visible = on;
      if (on) {
        bolt.position.copy(nock);
        bolt.quaternion.setFromUnitVectors(AXIS_X, V_FWD);
      }
    };
  }

  private seg(m: THREE.Mesh, p: [number, number], q: [number, number]): void {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    m.position.set(p[0], p[1], 0);
    m.rotation.z = Math.atan2(dy, dx);
    m.scale.x = Math.hypot(dx, dy);
  }

  /** Same bar, laid along any direction. `p` and `q` are in the bar's parent's space. */
  private seg3(m: THREE.Mesh, p: THREE.Vector3, q: THREE.Vector3): void {
    DIR.subVectors(q, p);
    const len = DIR.length();
    m.position.copy(p);
    if (len < 1e-4) {
      m.scale.x = 0.0001;
      return;
    }
    DIR.multiplyScalar(1 / len);
    m.quaternion.setFromUnitVectors(AXIS_X, DIR);
    m.scale.set(len, 1, 1);
  }

  /** The string drawn back by `pull` (0..1, may overshoot). */
  private string(pull: number): void {
    const { a, b, dir, max } = this.def;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const n: [number, number] = [mx + dir[0] * max * pull, my + dir[1] * max * pull];
    this.seg(this.s1, a, n);
    this.seg(this.s2, n, b);
  }

  /** A figure's bow hangs relaxed and its crossbow is cocked, whatever the first-person one is doing just now. */
  forFigure(): void {
    this.string(this.def.crossbow ? 1 : 0);
    if (this.xbow) {
      // A crossbow in a figure's hands is the block one too, cocked (see `rigFigure`), not the flat picture.
      this.xbow.visible = true;
      this.xbow.rotation.set(0, 0, 0);
      this.vis = 1;
      this.snap = true;
      this.poseXbowString();
      this.frameMesh.visible = false;
      this.s1.visible = false;
      this.s2.visible = false;
      return;
    }
    const block = this.bow3d;
    if (!block) return;
    // The clone is taken after this. The figure keeps the picture and the flat string; the block weapon is the hand's.
    block.visible = false;
    this.frameMesh.visible = true;
    this.s1.visible = true;
    this.s2.visible = true;
    if (this.bow3d) this.bendLimbs(0);
  }

  /** Letting go of a draw that would shoot snaps the string, kicks the weapon and sends the arrow off (a crossbow is wound to 1 and then waits). */
  drawn(prev: number, now: number, switching: boolean): void {
    const crossbow = this.def.crossbow;
    if (!switching && now <= 0.001 && prev >= (crossbow ? 0.999 : 0.15)) {
      this.shot.t = 0;
      this.shot.pull = prev;
    }
    if (crossbow && prev < 0.999 && now >= 0.999) this.shot.ready = 0;
  }

  /**
   * The string comes back as the draw grows, the arrow follows it, the weapon trembles at full draw; letting go snaps the string
   * (it rings out), sends the arrow off and kicks the weapon back.
   */
  pose(f: HandFrame): void {
    this.arrowOn = false;
    const bow = this.bow3d;
    const xbow = this.xbow;
    const viewmodel = bow ?? xbow;
    if (viewmodel) {
      // The picture is for figures. In the hand the block weapon stays up, even while the item is being put away.
      viewmodel.visible = true;
      this.frameMesh.visible = false;
      this.s1.visible = false;
      this.s2.visible = false;
    }
    if (f.switching) return;
    const shot = this.shot;
    const crossbow = this.def.crossbow;
    shot.t = Math.min(1, shot.t + f.dt / 0.55);
    shot.ready = Math.min(1, shot.ready + f.dt / 0.3);
    const t = shot.t * 0.55; // seconds since the shot
    const firing = shot.t < 1;
    const d = f.draw;
    const e = d * d * (3 - 2 * d);
    const kick = firing ? shot.pull * Math.exp(-t * 9) : 0;
    const ready = crossbow && shot.ready < 1 ? Math.sin(shot.ready * Math.PI) : 0;

    // String and arrow. A bow's string parks at three depths; letting go snaps it through and the arrow is already gone.
    let pull = d;
    let arrowOn = crossbow ? d >= 0.35 : d > 0.03;
    if (firing) {
      pull = shot.pull * Math.exp(-t * 14) * Math.cos(t * 48);
      arrowOn = false; // it has left the string: from here on it is the arrow of the world (see MobRenderer), flying the real arc
    }
    if (bow) {
      const target = firing ? pull : bowStage(d);
      this.vis += (target - this.vis) * Math.min(1, f.dt * (Math.abs(target - this.vis) > 0.25 ? 22 : 14));
      if (Math.abs(this.vis - target) < 0.004) this.vis = target;
      this.bendLimbs(this.vis);
      this.poseBowString();
      const aim = firing ? 0 : e;
      this.carry += (aim - this.carry) * (1 - Math.exp(-Math.min(f.dt, 0.05) * (aim > this.carry ? 14 : 7)));
      arrowOn = !firing && d > 0.02 && this.vis > 0.08;
    } else if (xbow) {
      const target = firing ? pull : d;
      if (this.snap) {
        this.snap = false;
        this.vis = target;
      }
      this.vis += (target - this.vis) * Math.min(1, f.dt * 16);
      if (Math.abs(this.vis - target) < 0.004) this.vis = target;
      this.poseXbowString();
      const aim = firing ? 0 : e;
      this.carry += (aim - this.carry) * (1 - Math.exp(-Math.min(f.dt, 0.05) * (aim > this.carry ? 12 : 7)));
    } else {
      this.string(pull);
    }
    this.arrowOn = arrowOn;
    this.nock = firing ? shot.pull : d;
    this.flyT = firing ? t : -1;

    // The weapon itself. Each eases from the lower right a little toward the middle, then back after the shot,
    // and the walk settles while it is drawn. A crossbow is seen from above, stock into the view.
    const shake = d > 0.9 && viewmodel ? Math.sin(f.shakeT) * (bow ? 0.003 : 0.002) + Math.sin(f.shakeT * 0.37) * 0.002 : 0;
    const c = viewmodel ? this.carry : e;
    const calm = viewmodel ? 1 - c * (bow ? 0.82 : 0.6) : 1;
    const edge = viewmodel ? (f.aspect - 16 / 9) * 0.16 : 0;
    if (bow) bow.rotation.set(0.34 - 0.16 * c, -0.22 + 0.1 * c, -0.3 + 0.12 * c);
    if (xbow) xbow.rotation.set(0.06 - 0.03 * c, 0.07 - 0.04 * c, -0.03);
    const pose = bow
      ? { x: -0.12 * c, y: 0.2 * c, z: 0.05 * c, yaw: 0.04 * c, roll: 0, zk: 0.16, yk: -0.03, pk: 0.26 }
      : { x: -0.1 * c, y: 0.1 * c + ready * 0.02, z: 0.04 * c, yaw: 0.02 * c, roll: -0.04 * (1 - c), zk: 0.14, yk: 0.03, pk: 0.22 };
    // A left click still swings it. A bow takes the plain arc. A crossbow only shoves forward: the full arc stands the stock up and runs it through the view.
    const sweep = xbow ? 0.18 : 1;
    f.pivot.position.set(
      f.rest.x + edge + f.bx * calm + pose.x + shake - kick * 0.02 - f.root * 0.4 * sweep,
      f.rest.y - f.by * calm - f.down + pose.y + kick * pose.yk + f.lift * 0.2 * (xbow ? 0.35 : 1),
      f.rest.z + pose.z + kick * pose.zk - f.lin * (xbow ? 0.1 : 0.2),
    );
    f.pivot.quaternion
      .setFromAxisAngle(AXIS_Y, pose.yaw - kick * 0.1 - f.sq * 20 * DEG * sweep)
      .multiply(Q.setFromAxisAngle(AXIS_Z, pose.roll - f.root * 20 * DEG * sweep))
      .multiply(Q.setFromAxisAngle(AXIS_X, kick * pose.pk + (bow ? Math.sin(f.shakeT * 0.5) * 0.003 * c : 0) - f.root * (xbow ? 16 : 80) * DEG));
    f.scale = 1 + ready * 0.06;
  }

  /**
   * The arrow, in scene (view) space. Nocked, it lies in the string and points at where the shot will land (the middle of the view).
   * Shot, it leaves for that point along the real flight path (the line of sight, which the game's arrow follows from just in front
   * of the eye), so it flies off into the distance toward the crosshair.
   */
  late(f: HandFrame): void {
    if (!this.arrowOn || f.switching) {
      this.arrow.visible = false;
      return;
    }
    const model = this.bow3d ?? this.xbow;
    if (model) {
      model.updateWorldMatrix(true, false);
      model.localToWorld(V_A.copy(this.nockL));
      if (this.xbow) {
        // Along the stock, in the groove. Aimed at the crosshair it would leave the tiller and pass through the prod.
        V_C.set(this.nockL.x, this.nockL.y, this.nockL.z - 1);
        model.localToWorld(V_C);
        V_B.copy(V_C).sub(V_A).normalize();
      } else {
        // The nock is on the string. The arrow leaves it aimed at the crosshair, the same line the shot flies.
        V_B.set(0, -0.04, -6).sub(V_A).normalize();
      }
      this.arrow.position.copy(V_A);
      this.arrow.quaternion.setFromUnitVectors(AXIS_X, V_B);
      this.arrow.scale.setScalar(this.xbow ? BOLT : 1);
      this.arrow.visible = true;
      return;
    }
    const { a, b, dir, max } = this.def;
    f.pivot.updateMatrixWorld(true);
    this.root.getWorldScale(V_A);
    const size = V_A.x;
    const p = this.nock;
    V_A.set((a[0] + b[0]) / 2 + dir[0] * max * p, (a[1] + b[1]) / 2 + dir[1] * max * p, 0);
    this.root.localToWorld(V_A); // where the string holds the arrow's tail
    const at = (tau: number, out: THREE.Vector3): THREE.Vector3 => {
      const k = 1 - Math.exp(-tau * 9);
      return out.set(V_A.x * (1 - k), V_A.y + (-0.04 - V_A.y) * k, V_A.z - 22 * tau);
    };
    const fly = this.flyT;
    if (fly < 0) {
      V_B.set(0, -0.04, -6).sub(V_A).normalize();
      this.arrow.position.copy(V_A);
    } else {
      at(fly, this.arrow.position);
      V_B.copy(at(fly + 0.01, V_C)).sub(this.arrow.position).normalize();
    }
    this.arrow.quaternion.setFromUnitVectors(AXIS_X, V_B);
    this.arrow.scale.setScalar(size);
    this.arrow.visible = true;
  }

  leave(): void {
    this.arrow.visible = false;
  }

  dispose(): void {
    this.arrow.traverse((o) => {
      // The nocked arrow shares its shape with the one in flight.
      if (o instanceof THREE.Mesh && !o.userData.shared) o.geometry.dispose();
    });
  }
}

/** The builders of the bow and the crossbow of one hand, by item id. */
export function aimBuilders(): Record<number, HeldBuilder> {
  const shot: Shot = { t: 1, pull: 0, ready: 1 };
  return {
    [I.BOW]: (_item: ItemDef, kit: HeldKit) => new AimView(BOW, kit, shot),
    [I.CROSSBOW]: (_item: ItemDef, kit: HeldKit) => new AimView(CROSSBOW, kit, shot),
    [HK.CROSSBOW]: (_item: ItemDef, kit: HeldKit) => new AimView(EMBER_CROSSBOW, kit, shot),
  };
}
