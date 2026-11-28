/** The encounter archive: every fight already won, open for a rematch with any party. Rematches pay the smaller repeat reward and never move the story. */
import { ENCOUNTERS, ENEMIES } from '../content';
import { CONTRACTS, MILESTONES, REPEAT_SHARE } from '../content/contracts';
import { MATERIALS } from '../content/items';
import { battleTitle } from '../campaign/state';
import type { Profile } from '../progression/profile';
import { art, icon } from './format';

const TIER = { normal: 'PATROL', elite: 'ELITE', mixed: 'WARBAND', boss: 'BOSS' } as const;
export function Archive({ profile, onPick }: { profile: Profile; onPick: (id: string) => void }) {
  const won = CONTRACTS.filter(c => profile.cleared[c.id]);
  if (!won.length) return <section className="tx-archive" data-testid="tx-archive"><p className="empty">Nothing here yet. Every fight you win in the story can be fought again from this book.</p></section>;
  return <section className="tx-archive tx-contracts" aria-label="Encounter archive" data-testid="tx-archive">{won.map(c => {
    const e = ENCOUNTERS[c.id], times = profile.cleared[c.id], faces = [...new Set(e.sizes[2].enemies)].slice(0, 4);
    const grants = MILESTONES.filter(m => m.require.kind === 'clear' && m.require.contract === c.id && !profile.milestones.includes(m.id));
    return <button key={c.id} type="button" className={`tx-contract ${e.tier} done`} onClick={() => onPick(c.id)} data-testid={`tx-contract-${c.id}`}>
      <span className="bg" aria-hidden="true" style={{ backgroundImage: `url(${art(`${e.arena}_bg.webp`)})` }}/>
      <header><u>{TIER[e.tier]}</u><em>Lv {c.level}</em></header>
      <b>{battleTitle(c.id) ?? e.name}</b>
      <span className="tx-enc-faces" aria-hidden="true">{faces.map(f => <i key={f} style={{ backgroundImage: `url(${art(`chip/${ENEMIES[f].art}.webp`)})` }}/>)}</span>
      <span className="pay"><span title="Shards"><img src={icon('cur_shard')} alt="Shards"/>{Math.floor(c.shards * REPEAT_SHARE)}</span><span title={MATERIALS[c.material]}><img src={icon(`mat_${c.material}`)} alt={MATERIALS[c.material]}/>1</span><span>{Math.floor(c.xp * REPEAT_SHARE)} XP</span></span>
      {grants.length > 0 && <small className="grant">{grants.map(m => (m.require.kind === 'clear' && m.require.hero ? `${m.name} (bring ${m.require.hero[0].toUpperCase()}${m.require.hero.slice(1)})` : m.name)).join(' · ')}</small>}
      <strong>Won ×{times} · rematch</strong>
    </button>;
  })}</section>;
}
