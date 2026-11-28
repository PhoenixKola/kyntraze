/** The encounter plate shown when the party walks up to a fight: who stands there, what it asks for and what it pays. */
import { ENCOUNTERS, ENEMIES, HEROES } from '../content';
import { CONTRACT_BY_ID, DIFFICULTY, MILESTONES, REPEAT_SHARE } from '../content/contracts';
import { ITEMS, MATERIALS } from '../content/items';
import { levelOf, type Profile } from '../progression/profile';
import { art, icon } from './format';
import { ModalX } from '../../app/ui/Chrome';

const TIER = { normal: 'PATROL', elite: 'ELITE', mixed: 'WARBAND', boss: 'BOSS' } as const;
export function Plate({ encounter, title, needs, state, profile, joined, onFight, onClose }: { encounter: string; title?: string; needs?: string; state: 'story' | 'trial' | 'cleared'; profile: Profile; joined: string[]; onFight: () => void; onClose: () => void }) {
  const e = ENCOUNTERS[encounter], c = CONTRACT_BY_ID[encounter], again = state === 'cleared', share = (n: number) => (again ? Math.floor(n * REPEAT_SHARE) : n);
  const size = e.sizes[Math.min(3, joined.length) - 1], counts = [...new Set(size.enemies)].map(id => ({ id, n: size.enemies.filter(x => x === id).length }));
  const level = Math.round(joined.map(h => levelOf(profile, h)).sort((a, b) => b - a).slice(0, 3).reduce((t, n, _i, list) => t + n / list.length, 0));
  const grants = again ? [] : MILESTONES.filter(m => m.require.kind === 'clear' && m.require.contract === encounter && !profile.milestones.includes(m.id));
  return <div className="tx-overlay tx-dim"><section className={`tx-modal tx-plate ${e.tier}`} role="dialog" aria-label={title ?? e.name} data-testid="tx-plate">
    <ModalX onClose={onClose} testId="tx-plate-x"/>
    <span className="bg" aria-hidden="true" style={{ backgroundImage: `url(${art(`${e.arena}_bg.webp`)})` }}/>
    <small>{state === 'trial' ? 'OPTIONAL TRIAL' : again ? 'REMATCH' : TIER[e.tier]}</small><h2>{title ?? e.name}</h2><p className="text">{e.text}</p>
    <ul className="foes">{counts.map(f => <li key={f.id}><img src={art(`chip/${ENEMIES[f.id].art}.webp`)} alt=""/><span><b>{f.n > 1 ? `${f.n}× ` : ''}{ENEMIES[f.id].name}</b><small>{ENEMIES[f.id].weak.length ? `Weak: ${ENEMIES[f.id].weak.join(', ')}` : 'No weakness'}</small></span></li>)}</ul>
    <dl><div><dt>Recommended</dt><dd className={level + 1 < c.level ? 'low' : ''}>Lv {c.level} <small>(yours {level})</small></dd></div><div><dt>Difficulty</dt><dd>{DIFFICULTY[profile.difficulty].name}</dd></div>
      <div><dt>Reward</dt><dd className="pay"><span><img src={icon('cur_shard')} alt="Shards"/>{share(c.shards)}</span><span title={MATERIALS[c.material]}><img src={icon(`mat_${c.material}`)} alt={MATERIALS[c.material]}/>{again ? 1 : c.materials}</span><span>{share(c.xp)} XP</span>{!again && c.item && <span title={ITEMS[c.item].name}><img src={icon(ITEMS[c.item].icon)} alt={ITEMS[c.item].name}/>{ITEMS[c.item].name}</span>}</dd></div></dl>
    {needs && <p className="needs">{HEROES[needs].name} must take part.</p>}
    {grants.length > 0 && <p className="grant">Awakens: {grants.map(m => m.name).join(' · ')}</p>}
    <div className="tx-actions"><button type="button" className="tx-btn primary" onClick={onFight} autoFocus data-testid="tx-plate-fight">CHOOSE PARTY</button><button type="button" className="tx-btn" onClick={onClose} data-testid="tx-plate-close">NOT YET</button></div>
  </section></div>;
}
