/**
 * The arrow count shown beside the hotbar while a bow or a crossbow is in the main hand.
 * `count` is every arrow in the bags (the same total a shot spends). A creative shot, and a bow with
 * Bottomless Quiver, does not spend one. In survival a Bottomless Quiver still needs one arrow in the bags to draw.
 */
export interface ArrowReadout {
  count: number;
  /** The next shot will not spend an arrow. */
  free: boolean;
  /** Survival, and the bags are empty: the bow cannot be drawn. */
  empty: boolean;
  title: string;
}

export function arrowReadout(use: string | null | undefined, count: number, creative: boolean, bottomless: boolean): ArrowReadout | null {
  if (use !== 'bow' && use !== 'crossbow') return null;
  const free = creative || bottomless;
  const empty = count <= 0 && !creative;
  const title = creative
    ? 'A shot does not spend an arrow'
    : bottomless && count > 0
      ? 'Bottomless Quiver: a shot does not spend an arrow'
      : bottomless
        ? 'Bottomless Quiver needs one arrow in your bags. A shot will not spend it.'
        : count > 0
          ? 'Arrows in your bags'
          : 'No arrows';
  return { count, free, empty, title };
}
