/** The encounter plate shown when the party walks up to a fight (or picks a rematch): who stands there, how the levels compare and what it pays. */
import type { CSSProperties } from 'react';
import { ENCOUNTERS, ENEMIES, HEROES } from '../content';
import { CONTRACT_BY_ID, DIFFICULTY, MILESTONES, REPEAT_SHARE } from '../content/contracts';
import { ITEMS, MATERIALS } from '../content/items';
import { levelOf, type Profile } from '../progression/profile';
import { icon } from './format';
import { CloseX } from '../../ui/Frame';
import { Face, TIER, bg, foeScene } from './Kit';

export function Plate({
  encounter,
  title,
  needs,
  state,
  profile,
  joined,
  onFight,
  onClose,
}: {
  encounter: string;
  title?: string;
  needs?: string;
  state: 'story' | 'trial' | 'cleared';
  profile: Profile;
  joined: string[];
  onFight: () => void;
  onClose: () => void;
}) {
  const e = ENCOUNTERS[encounter],
    c = CONTRACT_BY_ID[encounter],
    again = state === 'cleared',
    share = (n: number) => (again ? Math.floor(n * REPEAT_SHARE) : n);
  const size = e.sizes[Math.min(3, joined.length) - 1],
    counts = [...new Set(size.enemies)].map(id => ({ id, n: size.enemies.filter(x => x === id).length }));
  const level = Math.round(
    joined
      .map(h => levelOf(profile, h))
      .sort((a, b) => b - a)
      .slice(0, 3)
      .reduce((t, n, _i, list) => t + n / list.length, 0),
  );
  const grants = again
    ? []
    : MILESTONES.filter(m => m.require.kind === 'clear' && m.require.contract === encounter && !profile.milestones.includes(m.id));
  const gap = level - c.level,
    verdict = gap <= -2 ? ['low', 'Under-levelled'] : gap >= 2 ? ['high', 'Advantage'] : ['even', 'Even match'];
  const kick = state === 'trial' ? 'Optional trial' : again ? `Rematch · ${TIER[e.tier]}` : TIER[e.tier];
  return (
    <div className={`tx-overlay tm tm-plate ${e.tier}`} role="dialog" aria-label={title ?? e.name} data-testid="tx-plate">
      <div className="scene" style={bg(foeScene(ENEMIES[size.enemies[0]].art))} aria-hidden="true" />
      <section>
        <header>
          <small>{kick}</small>
          <h1>{title ?? e.name}</h1>
          <p>{e.text}</p>
        </header>
        <ul className="foes" aria-label="Who stands there">
          {counts.map((f, i) => {
            const d = ENEMIES[f.id];
            return (
              <li key={f.id} style={{ '--i': i } as CSSProperties}>
                <Face foe={d.art} />
                <span>
                  <b>
                    {d.name}
                    {f.n > 1 && ` ×${f.n}`}
                  </b>
                  <small>
                    {d.weak.length ? <span className="weak">Weak to {d.weak.join(', ')}</span> : 'No weakness'}
                    {d.resist.length > 0 && <span className="resist">Resists {d.resist.join(', ')}</span>}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
        <div className="odds">
          <span>
            <small>Your party</small>
            <b>Level {level}</b>
          </span>
          <em className={verdict[0]}>{verdict[1]}</em>
          <span>
            <small>Recommended</small>
            <b>Level {c.level}</b>
          </span>
          <p>{DIFFICULTY[profile.difficulty].name} difficulty</p>
        </div>
        <div className="pay">
          <h2>{again ? 'Rematch reward' : 'Reward'}</h2>
          <ul>
            <li>
              <img src={icon('cur_shard')} alt="" />
              <b>{share(c.shards)}</b>
              <small>Shards</small>
            </li>
            <li>
              <img src={icon(`mat_${c.material}`)} alt="" />
              <b>{again ? 1 : c.materials}</b>
              <small>{MATERIALS[c.material]}</small>
            </li>
            <li>
              <b>{share(c.xp)}</b>
              <small>Experience</small>
            </li>
            {!again && c.item && (
              <li className={`item ${ITEMS[c.item].rarity}`}>
                <img src={icon(ITEMS[c.item].icon)} alt="" />
                <b>{ITEMS[c.item].name}</b>
                <small>First victory</small>
              </li>
            )}
          </ul>
        </div>
        {(needs || grants.length > 0) && (
          <p className="more">
            {needs && `${HEROES[needs].name} must take part. `}
            {grants.length > 0 && `Winning awakens: ${grants.map(m => m.name).join(', ')}.`}
          </p>
        )}
        <div className="acts">
          <button type="button" className="kz-b primary" onClick={onFight} autoFocus data-testid="tx-plate-fight">
            Choose the party
          </button>
          <button type="button" className="kz-b" onClick={onClose} data-testid="tx-plate-close">
            Not yet
          </button>
        </div>
      </section>
      <CloseX onClick={onClose} testId="tx-plate-x" />
    </div>
  );
}
