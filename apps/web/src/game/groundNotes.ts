import * as THREE from 'three';
import { formatNote, type GroundNoteView, type SatchelView } from '@solrift/shared';

/** The world size of a note's tag, and how high it hovers. */
const TAG_W = 1.7;
const HOVER = 1.1;
/** A tag fades and blinks over its last seconds, then is gone. */
const BLINK_SECONDS = 6;
const BEAM_HEIGHT = 7;

interface Entry {
  sprite: THREE.Sprite;
  beam: THREE.Mesh;
  tex: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  /** What is drawn on the tag now. */
  shown: string;
  /** Where on the ground it lies (the tag floats above). */
  x: number;
  y: number;
  z: number;
}

type Mood = 'yours' | 'wait' | 'free';

const COLOR: Record<Mood, { text: string; edge: string; beam: number }> = {
  yours: { text: '#ffd24a', edge: '#e6a21c', beam: 0xffc840 },
  wait: { text: '#b8b8b8', edge: '#6a6a6a', beam: 0x8a8a8a },
  free: { text: '#7dff8a', edge: '#35b84a', beam: 0x55ff77 },
};

/**
 * Token Notes lying where a hero was killed: a gold scroll tag with the amount and the seconds it has left, and a thin beam so it can be found from afar.
 * Yellow is yours (only you can take it at first), grey is somebody else's while the owner's window lasts, green is free to take. The server decides
 * who may take it (walking onto it picks it up); this only shows what the server last said, the seconds counted down locally.
 */
export class GroundNotes {
  readonly group = new THREE.Group();
  private readonly entries = new Map<string, Entry>();
  private readonly beamGeo = new THREE.BoxGeometry(0.08, BEAM_HEIGHT, 0.08);

  /** Show `view.ground` as it is `now` (performance.now) given it was sent at `sentAt`; `t` is the clock in seconds for the bobbing. */
  sync(view: SatchelView | null, sentAt: number, now: number, t: number): void {
    const ground = view?.ground ?? [];
    const gone = Math.max(0, (now - sentAt) / 1000);
    const live = new Set<string>();
    for (const n of ground) {
      const left = n.left - gone;
      if (left <= 0) continue;
      live.add(n.id);
      this.show(n, left, Math.max(0, n.ownerLeft - gone), t);
    }
    for (const [id, e] of this.entries) {
      if (live.has(id)) continue;
      this.remove(e);
      this.entries.delete(id);
    }
  }

  private show(n: GroundNoteView, left: number, ownerLeft: number, t: number): void {
    let e = this.entries.get(n.id);
    if (!e) {
      e = this.make(n);
      this.entries.set(n.id, e);
    }
    const mood: Mood = ownerLeft <= 0 ? 'free' : n.mine ? 'yours' : 'wait';
    const second = Math.ceil(left);
    const key = `${formatNote(n.amount)}|${mood}|${second}`;
    if (key !== e.shown) {
      e.shown = key;
      this.draw(e, formatNote(n.amount), mood, second);
      (e.beam.material as THREE.MeshBasicMaterial).color.setHex(COLOR[mood].beam);
    }
    const bob = Math.sin(t * 2.2 + n.x * 0.7 + n.z * 0.4) * 0.12;
    e.sprite.position.set(e.x, e.y + HOVER + bob, e.z);
    e.beam.position.set(e.x, e.y + BEAM_HEIGHT / 2, e.z);
    // The last seconds blink; the beam dims with the time left.
    const dying = left < BLINK_SECONDS;
    const pulse = dying ? 0.45 + 0.55 * Math.abs(Math.sin(t * 6)) : 1;
    (e.sprite.material as THREE.SpriteMaterial).opacity = pulse;
    (e.beam.material as THREE.MeshBasicMaterial).opacity = 0.35 * pulse;
  }

  private make(n: GroundNoteView): Entry {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(TAG_W, TAG_W * (96 / 256), 1);
    sprite.renderOrder = 20;
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: 0xffc840, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.renderOrder = 19;
    this.group.add(sprite, beam);
    return { sprite, beam, tex, canvas, shown: '', x: n.x, y: n.y, z: n.z };
  }

  private draw(e: Entry, amount: string, mood: Mood, seconds: number): void {
    const c = e.canvas.getContext('2d');
    if (!c) return;
    const col = COLOR[mood];
    c.clearRect(0, 0, 256, 96);
    c.fillStyle = 'rgba(18, 14, 10, 0.88)';
    c.fillRect(4, 8, 248, 80);
    c.strokeStyle = col.edge;
    c.lineWidth = 4;
    c.strokeRect(4, 8, 248, 80);
    // the scroll
    c.fillStyle = '#f0c458';
    c.fillRect(16, 24, 30, 48);
    c.fillStyle = '#b9812a';
    c.fillRect(12, 20, 38, 8);
    c.fillRect(12, 68, 38, 8);
    c.fillStyle = '#6a4a14';
    for (let y = 34; y < 64; y += 8) c.fillRect(22, y, 18, 3);
    c.textBaseline = 'middle';
    c.fillStyle = col.text;
    c.font = 'bold 30px "Courier New", monospace';
    c.fillText(amount, 62, 38, 184);
    c.fillStyle = '#e8e8e8';
    c.font = '18px "Courier New", monospace';
    c.fillText(mood === 'wait' ? `locked - ${seconds}s` : mood === 'yours' ? `yours - ${seconds}s` : `take it - ${seconds}s`, 62, 68, 184);
    e.tex.needsUpdate = true;
  }

  private remove(e: Entry): void {
    this.group.remove(e.sprite, e.beam);
    e.tex.dispose();
    (e.sprite.material as THREE.Material).dispose();
    (e.beam.material as THREE.Material).dispose();
  }

  dispose(): void {
    for (const e of this.entries.values()) this.remove(e);
    this.entries.clear();
    this.beamGeo.dispose();
  }
}
