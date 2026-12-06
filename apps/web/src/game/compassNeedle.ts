import { COMPASS_FRAMES, HOTBAR_SLOTS, I, ISLE_FAR, ISLE_FAR_HINT_DAY, compass, recoveryNeedle, type WorldKind } from '@solrift/shared';
import { useUi } from '../ui/store';
import type { ClientSession } from './clientSession';
import type { HeldItem } from './heldItem';
import type { Input } from './input';

const HEADINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/**
 * The compass shows north (-z, as on the F3 screen). Its needle is part of the item's own picture (in the hand, on the bar,
 * in the bags). Carried in the hotbar or the off hand it also gives a readout: where you stand, in blocks, and the way you
 * face (see CompassReadout). It swings like a real needle, with a little give, so turning on the spot shows it
 * moving. The Adventure minimap needs the map item, so it follows what is carried.
 */
export class CompassNeedle {
  private needle = 0;
  private speed = 0;
  private recovery = 0;
  private recoverySpeed = 0;

  constructor(
    private readonly session: ClientSession,
    private readonly input: Input,
    private readonly hand: HeldItem,
    private readonly kind: WorldKind,
  ) {}

  sync(dt: number): void {
    const ui = useUi.getState();
    const hasMap = this.kind !== 'adventure' || this.session.inventory.countOf(I.MAP) > 0;
    if (hasMap !== ui.hasMap) useUi.setState({ hasMap });
    const hasCompass = this.session.ready && this.session.inventory.countOf(I.COMPASS) > 0;
    const hasRecovery = this.session.ready && this.session.inventory.countOf(I.RECOVERY_COMPASS) > 0;
    if (!hasCompass && !hasRecovery) {
      if (ui.compassReading) useUi.setState({ compassReading: null });
      return;
    }
    const step = Math.min(dt, 0.05);
    const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    const swing = (angle: number, speed: number, target: number): [number, number] => {
      let v = speed + wrap(target - angle) * 110 * step;
      v *= Math.exp(-9 * step);
      return [wrap(angle + v * step), v];
    };
    const frameOf = (angle: number): number => (((Math.round((angle / (Math.PI * 2)) * COMPASS_FRAMES) % COMPASS_FRAMES) + COMPASS_FRAMES) % COMPASS_FRAMES);
    const patch: { compassFrame?: number; recoveryFrame?: number } = {};
    if (hasCompass) {
      // Yaw 0 looks toward -z (north) and grows to the left; on the picture the needle turns clockwise, so facing north it
      // points straight up and turning left (west) swings it to the right.
      [this.needle, this.speed] = swing(this.needle, this.speed, wrap(this.input.yaw));
      const frame = frameOf(this.needle);
      if (frame !== ui.compassFrame) patch.compassFrame = frame;
    }
    let recoveryFrame = ui.recoveryFrame;
    if (hasRecovery) {
      const death = this.session.lastDeath;
      let target: number;
      if (!death) {
        // No death remembered: the needle spins, the way it does when it has nowhere to point.
        this.recovery = wrap(this.recovery + step * 2.4);
        this.recoverySpeed = 0;
        target = this.recovery;
      } else {
        const b = this.session.body;
        const dx = death.x + 0.5 - b.x;
        const dz = death.z + 0.5 - b.z;
        // Standing on the place, the needle rests pointing ahead instead of twitching.
        target = dx * dx + dz * dz < 9 ? 0 : wrap(recoveryNeedle(this.input.yaw, dx, dz) * Math.PI * 2);
        [this.recovery, this.recoverySpeed] = swing(this.recovery, this.recoverySpeed, target);
        target = this.recovery;
      }
      recoveryFrame = frameOf(target);
      if (recoveryFrame !== ui.recoveryFrame) patch.recoveryFrame = recoveryFrame;
    }
    const held = this.session.inventory.get(this.session.selected)?.id;
    if (held === I.COMPASS) this.hand.setCompass(patch.compassFrame ?? ui.compassFrame);
    else if (held === I.RECOVERY_COMPASS) this.hand.setCompass(recoveryFrame);
    if (patch.compassFrame !== undefined || patch.recoveryFrame !== undefined) useUi.setState(patch);
    this.readout(ui);
  }

  /** The coordinates, shown while a compass is in the hotbar or the off hand (a compass at the bottom of a bag only points). */
  private readout(ui: ReturnType<typeof useUi.getState>): void {
    const carries = (id: number): boolean => {
      if (this.session.offhand.get(0)?.id === id) return true;
      for (let i = 0; i < HOTBAR_SLOTS; i++) if (this.session.inventory.get(i)?.id === id) return true;
      return false;
    };
    const handy = carries(I.COMPASS);
    const recovery = carries(I.RECOVERY_COMPASS);
    if (!handy && !recovery) {
      if (ui.compassReading) useUi.setState({ compassReading: null });
      return;
    }
    const b = this.session.body;
    const x = Math.floor(b.x);
    const y = Math.floor(b.y);
    const z = Math.floor(b.z);
    // Yaw grows to the left, so the heading clockwise from north is its negative.
    const face = HEADINGS[((Math.round(-this.input.yaw / (Math.PI / 4)) % 8) + 8) % 8]!;
    // On the island the compass also points home, and to the far shore once the sea has shown it.
    const marks: { name: string; dist: number; dir: string }[] = [];
    if (handy && this.kind === 'isle') {
      const to = (name: string, tx: number, tz: number): void => {
        marks.push({ name, dist: Math.round(Math.hypot(tx - b.x, tz - b.z)), dir: compass(tx - b.x, tz - b.z) });
      };
      to('Home', 0.5, 0.5);
      if (ui.isleDay >= ISLE_FAR_HINT_DAY) to('Far island', ISLE_FAR.x + 0.5, ISLE_FAR.z + 0.5);
    }
    if (recovery) {
      const death = this.session.lastDeath;
      if (!death) marks.push({ name: 'Death', dist: -1, dir: '' });
      else marks.push({ name: 'Death', dist: Math.round(Math.hypot(death.x + 0.5 - b.x, death.z + 0.5 - b.z)), dir: compass(death.x + 0.5 - b.x, death.z + 0.5 - b.z) });
    }
    const was = ui.compassReading;
    const same = was && was.x === x && was.y === y && was.z === z && was.face === face && was.marks.length === marks.length && was.marks.every((m, i) => m.dist === marks[i]!.dist && m.dir === marks[i]!.dir);
    if (!same) useUi.setState({ compassReading: { x, y, z, face, marks } });
  }
}
