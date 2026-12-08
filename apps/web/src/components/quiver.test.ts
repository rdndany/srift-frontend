import { describe, expect, it } from 'vitest';
import { arrowReadout } from './quiver';

describe('the arrow count beside the hotbar', () => {
  it('stays hidden unless a bow or a crossbow is in the main hand', () => {
    expect(arrowReadout(null, 12, false, false)).toBeNull();
    expect(arrowReadout('sword', 12, false, false)).toBeNull();
    expect(arrowReadout('bow', 12, false, false)?.count).toBe(12);
    expect(arrowReadout('crossbow', 3, false, false)?.count).toBe(3);
  });

  it('shows the bags empty when a shot would need an arrow and there is none', () => {
    const none = arrowReadout('bow', 0, false, false)!;
    expect(none.empty).toBe(true);
    expect(none.free).toBe(false);
    expect(none.title).toBe('No arrows');
    expect(arrowReadout('crossbow', 0, false, false)?.empty).toBe(true);
  });

  it('a creative shot does not spend an arrow, even when the bags are empty', () => {
    const none = arrowReadout('bow', 0, true, false)!;
    expect(none.empty).toBe(false);
    expect(none.free).toBe(true);
    expect(none.count).toBe(0);
    expect(arrowReadout('crossbow', 4, true, false)?.free).toBe(true);
  });

  it('Bottomless Quiver keeps the real count and does not spend a shot, and still needs one arrow to draw', () => {
    const full = arrowReadout('bow', 8, false, true)!;
    expect(full.count).toBe(8);
    expect(full.free).toBe(true);
    expect(full.empty).toBe(false);
    const none = arrowReadout('bow', 0, false, true)!;
    expect(none.free).toBe(true);
    expect(none.empty).toBe(true);
  });
});
