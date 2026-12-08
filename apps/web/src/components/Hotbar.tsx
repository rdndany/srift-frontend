'use client';

import { ENCH, HOTBAR_SLOTS, I, getItem, levelOf } from '@solrift/shared';
import { useUi } from '../ui/store';
import { AbilityBar } from './ClassUI';
import { MountBar } from './MountUI';
import { ItemView } from './ItemView';
import { arrowReadout } from './quiver';

export function Hotbar() {
  const api = useUi((s) => s.api);
  const selected = useUi((s) => s.selected);
  const gearGlow = useUi((s) => s.gearGlow);
  const mode = useUi((s) => s.mode);
  useUi((s) => s.version);
  if (!api) return null;
  const off = api.offhand.get(0);
  const held = api.inventory.get(selected);
  const readout = arrowReadout(held ? getItem(held.id).use : null, api.inventory.countOf(I.ARROW), mode === 'creative', levelOf(held, ENCH.INFINITY) > 0);
  return (
    <div id="hotbar">
      {readout && (
        <div className={`quiver${readout.empty ? ' empty' : ''}`} title={readout.title}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={api.icons.url(I.ARROW)} alt="" draggable={false} />
          <span>{readout.count}</span>
          {readout.free && <i aria-hidden="true">∞</i>}
        </div>
      )}
      {off && (
        <div className="slot off-hotbar" title="Off hand (F swaps)">
          <ItemView stack={off} />
        </div>
      )}
      {Array.from({ length: HOTBAR_SLOTS }, (_, i) => (
        <div key={i} className={`slot${i === selected ? ' selected' : ''}`}>
          <ItemView stack={api.inventory.get(i)} />
          {gearGlow?.slot === i && <span key={`g${gearGlow.n}`} className="codex-glow" />}
          <em>{i + 1}</em>
        </div>
      ))}
      <AbilityBar />
      <MountBar />
    </div>
  );
}
