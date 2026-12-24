/** What a won contract paid: each hero's experience filling (with level ups), the loot, and anything newly awakened. */
import { useEffect, useState } from 'react';
import { ABILITIES, HEROES, ULTIMATES } from '../content';
import { MILESTONES } from '../content/contracts';
import { ITEMS, MATERIALS, SUPPLIES, type SupplyId } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { LEVEL_CAP, XP_SHARE, levelFor, xpFor } from '../progression/levels';
import type { HeroGain, Reward } from '../progression/profile';
import { icon } from './format';
import { Num } from '../../ui/Num';

const part = (xp: number) => { const l = levelFor(xp); return l >= LEVEL_CAP ? 100 : Math.round(((xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l))) * 100); };
function Gain({ g, calm }: { g: HeroGain; calm: boolean }) {
  const [shown, setShown] = useState(calm ? g.after : g.before);
  useEffect(() => { if (calm) return; const t0 = performance.now(); let raf = 0; const run = (t: number) => { const k = Math.min(1, (t - t0 - 250) / 1100); if (k > 0) setShown(Math.round(g.before + (g.after - g.before) * k)); if (k < 1) raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); return () => cancelAnimationFrame(raf); }, [g, calm]);
  const role = g.role === 'active' ? 'fought' : g.role === 'down' ? `fell · ${XP_SHARE.down * 100}%` : `reserve · ${XP_SHARE.reserve * 100}%`;
  return <li className={`${g.role} ${levelFor(shown) > g.from ? 'up' : ''}`}><img src={portraitUrl(g.hero, 0)} alt=""/><div><b>{HEROES[g.hero].name} <em>Lv {levelFor(shown)}</em>{levelFor(shown) > g.from && <strong>LEVEL UP</strong>}</b><div className="tx-xp"><i style={{ width: `${part(shown)}%` }}/></div><small>+{g.xp} XP · {role}</small></div></li>;
}
export function Rewards({ reward, calm, joined }: { reward: Reward; calm: boolean; /** only the heroes who have joined are shown */ joined?: string[] }) {
  if (reward.already) return <p className="tx-claimed">This victory has already been claimed.</p>;
  const grants = MILESTONES.filter(m => reward.milestones.includes(m.id));
  return (
    <div className="tx-rewards" data-testid="tx-rewards">
      <ul className="gains">
        {reward.heroes
          .filter(g => !joined || joined.includes(g.hero))
          .map(g => (
            <Gain key={g.hero} g={g} calm={calm} />
          ))}
      </ul>
      <ul className="loot" aria-label="Rewards">
        <li>
          <img src={icon('cur_shard')} alt="" />
          <span><Num value={reward.shards} from={calm ? reward.shards : 0} /> Shards</span>
        </li>
        {Object.entries(reward.materials)
          .filter(([, n]) => n)
          .map(([m, n]) => (
            <li key={m}>
              <img src={icon(`mat_${m}`)} alt="" />
              <span>
                {n} × {MATERIALS[m]}
              </span>
            </li>
          ))}
        {reward.items.map(id => (
          <li key={id} className={`gift ${ITEMS[id].rarity}`} data-testid={`tx-loot-${id}`}>
            <img src={icon(ITEMS[id].icon)} alt="" />
            <span>{ITEMS[id].name}</span>
          </li>
        ))}
        {Object.entries(reward.supplies).map(([id, n]) => (
          <li key={id}>
            <img src={icon(SUPPLIES[id as SupplyId].icon)} alt="" />
            <span>
              {n} × {SUPPLIES[id as SupplyId].name}
            </span>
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
                {m.ultimate && <img src={icon(ULTIMATES[m.ultimate])} alt="" />}
              </span>
              <div>
                <b>{m.name}</b>
                <small>
                  {[
                    ...(m.forms ?? []).map(([h, f]) => `${HEROES[h].name} awakens ${HEROES[h].forms[f].name}`),
                    ...(m.ultimate ? [`${HEROES[m.ultimate].name} learns ${ABILITIES[ULTIMATES[m.ultimate]].name}`] : []),
                    ...(m.stock ? [`The camp shop now stocks ${m.stock} equipment`] : []),
                  ].join(' · ')}
                </small>
              </div>
            </li>
          ))}
        </ul>
      )}
      <small className="note">{reward.first ? 'First clear.' : 'Repeat clear: reduced pay, no item.'} The party keeps its wounds until it rests at camp.</small>
    </div>
  );
}
