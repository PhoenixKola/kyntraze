/** The encounter plate shown when the party walks up to a fight (or picks a rematch): who stands there, how the levels compare and what it pays. */
import type { CSSProperties } from 'react';
import { ENCOUNTERS, ENEMIES, HEROES } from '../content';
import { CONTRACT_BY_ID, DIFFICULTY, MILESTONES, REPEAT_SHARE } from '../content/contracts';
import { ITEMS, MATERIALS } from '../content/items';
import { levelOf, type Profile } from '../progression/profile';
import { art, icon } from './format';
import { ModalX } from '../../app/ui/Chrome';

const TIER = { normal: 'Patrol', elite: 'Elite', mixed: 'Warband', boss: 'Boss' } as const;
export function Plate({ encounter, title, needs, state, profile, joined, onFight, onClose }: { encounter: string; title?: string; needs?: string; state: 'story' | 'trial' | 'cleared'; profile: Profile; joined: string[]; onFight: () => void; onClose: () => void }) {
  const e = ENCOUNTERS[encounter], c = CONTRACT_BY_ID[encounter], again = state === 'cleared', share = (n: number) => (again ? Math.floor(n * REPEAT_SHARE) : n);
  const size = e.sizes[Math.min(3, joined.length) - 1], counts = [...new Set(size.enemies)].map(id => ({ id, n: size.enemies.filter(x => x === id).length }));
  const level = Math.round(joined.map(h => levelOf(profile, h)).sort((a, b) => b - a).slice(0, 3).reduce((t, n, _i, list) => t + n / list.length, 0));
  const grants = again ? [] : MILESTONES.filter(m => m.require.kind === 'clear' && m.require.contract === encounter && !profile.milestones.includes(m.id));
  const gap = level - c.level, verdict = gap <= -2 ? ['low', 'Under-levelled'] : gap >= 2 ? ['high', 'Advantage'] : ['even', 'Even match'];
  const kick = state === 'trial' ? 'Optional trial' : again ? `Rematch · ${TIER[e.tier]}` : TIER[e.tier];
  return <div className="tx-overlay tx-dim"><section className={`tx-modal tx-plate ${e.tier} ${again ? 'again' : ''}`} role="dialog" aria-label={title ?? e.name} data-testid="tx-plate">
    <ModalX onClose={onClose} testId="tx-plate-x"/>
    <span className="bg" aria-hidden="true" style={{ backgroundImage: `url(${art(`${e.arena}_bg.webp`)})` }}/>
    <header className="pl-head"><small className="pl-kick">{kick}</small><h2>{title ?? e.name}</h2><p className="text">{e.text}</p></header>
    <ul className="foes">{counts.map((f, i) => { const d = ENEMIES[f.id]; return <li key={f.id} style={{ '--i': i } as CSSProperties}><span className="art"><img src={art(`chip/${d.art}.webp`)} alt=""/>{f.n > 1 && <em className="n">×{f.n}</em>}</span>
      <b>{d.name}</b><span className="chips">{d.weak.length ? d.weak.map(w => <i key={w} className="weak">Weak · {w}</i>) : <i className="none">No weakness</i>}{d.resist.map(r => <i key={r} className="resist">Resists · {r}</i>)}</span></li>; })}</ul>
    <div className="pl-compare">
      <div className="pl-lv"><span>Your party</span><b>Lv {level}</b></div>
      <div className={`pl-verdict ${verdict[0]}`}><i aria-hidden="true">⚔</i><span>{verdict[1]}</span></div>
      <div className="pl-lv foe"><span>Recommended</span><b className={level + 1 < c.level ? 'low' : ''}>Lv {c.level}</b></div>
      <small className="pl-diff">Difficulty · {DIFFICULTY[profile.difficulty].name}</small>
    </div>
    <div className="pl-rewards"><h3>{again ? 'Rematch reward' : 'Reward'}</h3><ul>
      <li><img src={icon('cur_shard')} alt=""/><b>{share(c.shards)}</b><small>Shards</small></li>
      <li title={MATERIALS[c.material]}><img src={icon(`mat_${c.material}`)} alt=""/><b>{again ? 1 : c.materials}</b><small>{MATERIALS[c.material]}</small></li>
      <li><span className="xp" aria-hidden="true">XP</span><b>{share(c.xp)}</b><small>Experience</small></li>
      {!again && c.item && <li className="item" title={ITEMS[c.item].name}><img src={icon(ITEMS[c.item].icon)} alt=""/><b>{ITEMS[c.item].name}</b><small>First clear</small></li>}
    </ul>{again && <p className="small">Rematches pay a share of the first reward and never move the story.</p>}</div>
    {needs && <p className="needs">{HEROES[needs].name} must take part.</p>}
    {grants.length > 0 && <p className="grant">Awakens: {grants.map(m => m.name).join(' · ')}</p>}
    <div className="tx-actions"><button type="button" className="tx-btn primary pl-go" onClick={onFight} autoFocus data-testid="tx-plate-fight"><i aria-hidden="true">⚔</i>CHOOSE PARTY</button><button type="button" className="tx-btn" onClick={onClose} data-testid="tx-plate-close">NOT YET</button></div>
  </section></div>;
}
