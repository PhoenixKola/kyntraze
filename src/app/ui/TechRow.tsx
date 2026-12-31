import type { CSSProperties } from 'react';
import type { TechChip } from '../../bridge/techView';
import { CATEGORIES, UPGRADE_BY_ID } from '../../content/upgrades';
import { ASSET_BASE } from '../assetBase';

/** The Technique cards that charge or stack during the run, each with its state. The frame carries the progress; the picture stays still. */
export function TechRow({ chips }: { chips: TechChip[] }) {
  if (!chips.length) return null;
  return (
    <ul className="hud-tech" data-testid="hud-tech" aria-label="Technique cards">
      {chips.map(c => {
        const u = UPGRADE_BY_ID[c.id];
        return (
          <li
            key={c.id}
            className={c.on ? 'on' : ''}
            data-testid={`tech-${c.id}`}
            style={{ '--c': CATEGORIES[u.category].color, '--p': c.fill } as CSSProperties}
            aria-label={`${u.name}: ${c.say}`}
          >
            <img src={`${ASSET_BASE}ui/upgrades/${c.id}.png`} alt="" draggable={false} />
            <b>{c.say}</b>
            <i aria-hidden="true" />
          </li>
        );
      })}
    </ul>
  );
}
