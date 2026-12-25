/** What a won contract paid: each hero's experience filling (with level ups), the loot, and anything newly awakened. */
import { useEffect, useState, type CSSProperties } from 'react';
import { ABILITIES, HEROES, ULTIMATES } from '../content';
import { MILESTONES } from '../content/contracts';
import { ITEMS, MATERIALS, SUPPLIES, type SupplyId } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { LEVEL_CAP, XP_SHARE, levelFor, xpFor } from '../progression/levels';
import type { HeroGain, Reward } from '../progression/profile';
import { icon } from './format';
import { Num } from '../../ui/Num';

const part = (xp: number) => {
  const l = levelFor(xp);
  return l >= LEVEL_CAP ? 1 : (xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l));
};
function Gain({ g, calm, at }: { g: HeroGain; calm: boolean; at: number }) {
  const [shown, setShown] = useState(calm ? g.after : g.before),
    level = levelFor(shown),
    up = level > g.from;
  useEffect(() => {
    if (calm) return;
    const t0 = performance.now();
    let raf = 0;
    const run = (t: number) => {
      const k = Math.min(1, (t - t0 - 900) / 1300);
      if (k > 0) setShown(Math.round(g.before + (g.after - g.before) * k));
      if (k < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [g, calm]);
  const role =
    g.role === 'active' ? 'fought' : g.role === 'down' ? `fell, ${XP_SHARE.down * 100}%` : `in reserve, ${XP_SHARE.reserve * 100}%`;
  return (
    <li className={`${g.hero} ${g.role} ${up ? 'up' : ''}`} style={{ '--i': at } as CSSProperties}>
      <img src={portraitUrl(g.hero, 0)} alt="" />
      <span>
        <b>{HEROES[g.hero].name}</b>
        <em key={level}>
          {up ? 'Level up! ' : 'Level '}
          {level}
        </em>
      </span>
      <i style={{ '--p': part(shown) } as CSSProperties} />
      <small>
        +{g.xp} XP, {role}
      </small>
    </li>
  );
}
export function Rewards({
  reward,
  calm,
  joined,
}: {
  reward: Reward;
  calm: boolean /** only the heroes who have joined are shown */;
  joined?: string[];
}) {
  if (reward.already) return <p className="claimed">This victory has already been claimed.</p>;
  const grants = MILESTONES.filter(m => reward.milestones.includes(m.id)),
    loot: { key: string; img: string; text: string; count?: number; rarity?: string }[] = [
      { key: 'shards', img: 'cur_shard', text: 'Shards', count: reward.shards },
      ...Object.entries(reward.materials)
        .filter(([, n]) => n)
        .map(([m, n]) => ({ key: m, img: `mat_${m}`, text: MATERIALS[m as keyof typeof MATERIALS], count: n })),
      ...reward.items.map(id => ({ key: id, img: ITEMS[id].icon, text: ITEMS[id].name, rarity: ITEMS[id].rarity })),
      ...Object.entries(reward.supplies).map(([id, n]) => ({
        key: id,
        img: SUPPLIES[id as SupplyId].icon,
        text: SUPPLIES[id as SupplyId].name,
        count: n,
      })),
    ];
  return (
    <div className="spoils" data-testid="tx-rewards">
      <ul className="gains">
        {reward.heroes
          .filter(g => !joined || joined.includes(g.hero))
          .map((g, i) => (
            <Gain key={g.hero} g={g} calm={calm} at={i} />
          ))}
      </ul>
      <ul className="loot" aria-label="Rewards">
        {loot.map((l, i) => (
          <li
            key={l.key}
            className={l.rarity ? `gift ${l.rarity}` : ''}
            style={{ '--i': i } as CSSProperties}
            data-testid={l.rarity ? `tx-loot-${l.key}` : undefined}
          >
            <img src={icon(l.img)} alt="" />
            {l.count !== undefined && (
              <b>
                <Num value={l.count} from={calm ? l.count : 0} />
              </b>
            )}
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
      {grants.length > 0 && (
        <ul className="grants" data-testid="tx-grants">
          {grants.map(m => (
            <li key={m.id}>
              <span className="faces">
                {(m.forms ?? []).map(([h, f]) => (
                  <img key={`${h}${f}`} src={portraitUrl(h, f)} alt="" />
                ))}
                {m.ultimate && <img src={icon(ABILITIES[ULTIMATES[m.ultimate]].icon)} alt="" />}
              </span>
              <span>
                <b>{m.name}</b>
                <small>
                  {[
                    ...(m.forms ?? []).map(([h, f]) => `${HEROES[h].name} awakens ${HEROES[h].forms[f].name}`),
                    ...(m.ultimate ? [`${HEROES[m.ultimate].name} learns ${ABILITIES[ULTIMATES[m.ultimate]].name}`] : []),
                    ...(m.stock ? [`The camp shop now stocks ${m.stock} equipment`] : []),
                  ].join('. ')}
                </small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="note">
        {reward.first ? 'First clear.' : 'Repeat clear: reduced pay, no item.'} The party keeps its wounds until it rests at camp.
      </p>
    </div>
  );
}
