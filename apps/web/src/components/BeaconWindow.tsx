'use client';

import { useState } from 'react';
import { BEACON_EFFECTS, BEACON_MAX_LEVEL, POTION_LABEL, beaconColor, primaryOptions, secondaryOptions, type BeaconEffect, type BeaconWindowView } from '@solrift/shared';
import { useUi } from '../ui/store';
import './beaconWindow.css';

/** The first powers, in the order of the layers that open them. */
const FIRST: readonly BeaconEffect[] = BEACON_EFFECTS.filter((e) => e !== 'regen');

/** The layer of the pyramid that opens a first power. */
const layerOf = (fx: BeaconEffect): number => (primaryOptions(1).includes(fx) ? 1 : primaryOptions(2).includes(fx) ? 2 : 3);

function Pick({ fx, label, on, off, onClick }: { fx: BeaconEffect; label: string; on: boolean; off?: string; onClick: () => void }) {
  return (
    <button className={`bw-pick${on ? ' on' : ''}${off ? ' locked' : ''}`} style={{ '--fx': beaconColor(fx) } as React.CSSProperties} disabled={!!off} title={off ?? label} onClick={onClick}>
      <i />
      <span>{label}</span>
      {off && <small>{off}</small>}
    </button>
  );
}

function Window({ view }: { view: BeaconWindowView }) {
  const api = useUi((s) => s.api);
  const [primary, setPrimary] = useState<BeaconEffect | ''>(view.primary);
  const [secondary, setSecondary] = useState<BeaconEffect | ''>(view.secondary);
  if (!api) return null;
  const open = primaryOptions(view.level);
  const second = secondaryOptions(view.level, primary);
  const changed = primary !== view.primary || secondary !== view.secondary;
  const choose = (fx: BeaconEffect) => {
    setPrimary(fx);
    // A second power belongs to the first it was chosen with: choosing another first power clears it.
    if (secondary && !secondaryOptions(view.level, fx).includes(secondary)) setSecondary('');
  };
  return (
    <div id="beacon-layer" onMouseDown={(e) => e.target === e.currentTarget && api.beaconDone(null)} onContextMenu={(e) => e.preventDefault()}>
      <div id="beacon-window" role="dialog" aria-label="Beacon">
        <h3>Beacon</h3>
        <div className="bw-layers" title="Layers of the pyramid under the beacon">
          {Array.from({ length: BEACON_MAX_LEVEL }, (_, i) => (
            <b key={i} className={i < view.level ? 'on' : ''} />
          ))}
        </div>
        {view.level === 0 ? (
          <p className="bw-note">The beacon needs a pyramid of blocks of iron, gold, diamond or emerald under it (3 x 3 for the first layer, 5 x 5 for the second, and so on), and a clear sky above it.</p>
        ) : (
          <>
            <h4>Primary power</h4>
            <div className="bw-row">
              {FIRST.map((fx) => (
                <Pick key={fx} fx={fx} label={POTION_LABEL[fx]} on={primary === fx} off={open.includes(fx) ? undefined : `${layerOf(fx)} layers`} onClick={() => choose(fx)} />
              ))}
            </div>
            <h4>Secondary power</h4>
            {view.level < BEACON_MAX_LEVEL ? (
              <p className="bw-note">Four layers give a second power: regeneration, or the first one again, stronger.</p>
            ) : (
              <div className="bw-row">
                <Pick fx="regen" label={POTION_LABEL.regen} on={secondary === 'regen'} off={second.includes('regen') ? undefined : 'choose a first power'} onClick={() => setSecondary(secondary === 'regen' ? '' : 'regen')} />
                {primary && primary !== 'regen' && <Pick fx={primary} label={`${POTION_LABEL[primary]} II`} on={secondary === primary} onClick={() => setSecondary(secondary === primary ? '' : primary)} />}
              </div>
            )}
            <p className="bw-note">It gives its powers to every player near it, as long as it stands. Switching it on, or changing its powers, costs an iron ingot, a gold ingot, a diamond or an emerald.</p>
          </>
        )}
        <div className="bw-buttons">
          {view.level > 0 && (
            <button id="beacon-confirm" disabled={!primary || !changed} onClick={() => api.beaconDone({ primary, secondary })}>
              Confirm
            </button>
          )}
          <button id="beacon-close" onClick={() => api.beaconDone(null)}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function BeaconWindow() {
  const view = useUi((s) => s.beacon);
  if (!view) return null;
  return <Window key={`${view.x},${view.y},${view.z}`} view={view} />;
}
