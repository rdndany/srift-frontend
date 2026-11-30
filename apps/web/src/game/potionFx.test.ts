import { describe, expect, it } from 'vitest';
import { PotionFx } from './potionFx';

const run = (fx: PotionFx, seconds: number, at: (t: number) => { x: number; z: number } | null, effects: Parameters<PotionFx['update']>[1][number]['effects'] = ['speed']) => {
  let t = 0;
  for (; t < seconds; t += 1 / 60) {
    const p = at(t);
    fx.update(1 / 60, p ? [{ id: 0, x: p.x, y: 64, z: p.z, effects }] : [], t);
  }
};

describe('potion orbs', () => {
  it('shows two orbs for a potion, and none without', () => {
    const fx = new PotionFx();
    run(fx, 1, () => null);
    expect(fx.orbCount).toBe(0);
    run(fx, 1, () => ({ x: 0, z: 0 }));
    expect(fx.orbCount).toBe(2);
    run(fx, 1, () => ({ x: 0, z: 0 }), ['speed', 'night']);
    expect(fx.orbCount).toBe(4);
  });

  it('fades the orbs out and drops them when the potion is gone', () => {
    const fx = new PotionFx();
    run(fx, 1, () => ({ x: 0, z: 0 }));
    run(fx, 4, () => null);
    expect(fx.orbCount).toBe(0);
    expect(fx.group.children[0].visible).toBe(false);
  });

  it('keeps the orbs to a fixed number of points however many figures there are', () => {
    const fx = new PotionFx();
    const all = ['speed', 'night', 'regen', 'mining'] as const;
    for (let t = 0; t < 2; t += 1 / 60) {
      const subjects = Array.from({ length: 30 }, (_, i) => ({ id: i, x: i * 2, y: 64, z: 0, effects: all }));
      fx.update(1 / 60, subjects, t);
    }
    expect(fx.orbCount).toBeLessThanOrEqual(40);
  });

  it('leaves the orbs two to three blocks behind a runner, and brings them home when it stops', () => {
    const fx = new PotionFx();
    const speed = 5.6;
    run(fx, 3, (t) => ({ x: t * speed, z: 0 }));
    const pos = fx.group.children[0] as unknown as { geometry: { getAttribute(n: string): { array: Float32Array } } };
    const arr = pos.geometry.getAttribute('position').array;
    const headX = 3 * speed;
    // The core of the first orb is the second point of its run.
    const behind = headX - arr[3];
    expect(behind).toBeGreaterThan(1.2);
    expect(behind).toBeLessThan(4.2);
    // Standing still: they close up round the figure.
    let t = 3;
    for (; t < 7; t += 1 / 60) fx.update(1 / 60, [{ id: 0, x: headX, y: 64, z: 0, effects: ['speed'] }], t);
    const dist = Math.hypot(arr[3] - headX, arr[5]);
    expect(dist).toBeLessThan(1.3);
  });
});
