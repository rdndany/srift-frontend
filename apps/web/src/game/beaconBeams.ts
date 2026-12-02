import * as THREE from 'three';
import { beaconColor, type BeaconView } from '@solrift/shared';

/** How far up a beam reaches from the beacon (blocks): out of sight, over the clouds. */
const BEAM_HEIGHT = 320;

interface Beam {
  key: string;
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  mats: THREE.MeshBasicMaterial[];
}

/**
 * The beams of the beacons: a bright thin core and a wider, fainter halo of the colour of the beacon's first power, turning slowly, going up out
 * of sight from the top of the beacon. Only a beacon with a clear sky and at least one layer under it has one (its `level` is then above 0).
 */
export class BeaconBeams {
  readonly group = new THREE.Group();
  private readonly beams = new Map<string, Beam>();
  private readonly coreGeo = new THREE.BoxGeometry(0.26, BEAM_HEIGHT, 0.26);
  private readonly haloGeo = new THREE.BoxGeometry(0.62, BEAM_HEIGHT, 0.62);

  /** Make the beams match these beacons; `time` is in seconds. */
  sync(beacons: readonly BeaconView[], time: number): void {
    const live = new Set<string>();
    for (const b of beacons) {
      if (b.level <= 0) continue;
      const key = `${b.x},${b.y},${b.z}`;
      live.add(key);
      let beam = this.beams.get(key);
      const tint = beaconColor(b.fx);
      if (beam && beam.key !== `${key}|${tint}`) {
        this.remove(key, beam);
        beam = undefined;
      }
      if (!beam) {
        beam = this.make(`${key}|${tint}`, tint);
        this.beams.set(key, beam);
        this.group.add(beam.group);
      }
      beam.group.position.set(b.x + 0.5, b.y + 1 + BEAM_HEIGHT / 2, b.z + 0.5);
      beam.core.rotation.y = time * 0.9;
      beam.halo.rotation.y = -time * 0.35;
      // (A beam breathes a little, and is stronger over a beacon with more layers.)
      const k = 0.85 + 0.15 * Math.sin(time * 2.1 + b.x * 0.7);
      beam.mats[0].opacity = Math.min(0.95, (0.5 + b.level * 0.1) * k);
      beam.mats[1].opacity = 0.2 * k;
    }
    for (const [key, beam] of this.beams) if (!live.has(key)) this.remove(key, beam);
  }

  /** How many beams are drawn (for tests and the debug hook). */
  get count(): number {
    return this.beams.size;
  }

  private make(key: string, tint: string): Beam {
    const color = new THREE.Color(tint);
    const mats = [
      new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(1, 1, 1), 0.45), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }),
    ];
    const core = new THREE.Mesh(this.coreGeo, mats[0]);
    const halo = new THREE.Mesh(this.haloGeo, mats[1]);
    for (const m of [core, halo]) {
      m.renderOrder = 6;
      m.frustumCulled = false;
    }
    const group = new THREE.Group();
    group.add(core, halo);
    return { key, group, core, halo, mats };
  }

  private remove(key: string, beam: Beam): void {
    this.group.remove(beam.group);
    for (const m of beam.mats) m.dispose();
    this.beams.delete(key);
  }

  dispose(): void {
    for (const [key, beam] of this.beams) this.remove(key, beam);
    this.coreGeo.dispose();
    this.haloGeo.dispose();
  }
}
