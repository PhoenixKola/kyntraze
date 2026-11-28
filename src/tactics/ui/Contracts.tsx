/** The contract route: the encounters in order, what each pays, and what is still locked. Only these battles change the profile. */
import { ENCOUNTERS, ENEMIES } from '../content';
import { CONTRACTS, MILESTONES } from '../content/contracts';
import { ITEMS, MATERIALS } from '../content/items';
import { available, type Profile } from '../progression/profile';
import { art, icon } from './format';

const TIER = { normal: 'PATROL', elite: 'ELITE', mixed: 'WARBAND', boss: 'BOSS' } as const;
export function Contracts({ profile, onPick }: { profile: Profile; onPick: (id: string) => void }) {
  const next = CONTRACTS.find(c => available(profile, c) && !profile.cleared[c.id])?.id;
  return <section className="tx-contracts" aria-label="Contracts">{CONTRACTS.map((c, i) => {
    const e = ENCOUNTERS[c.id], open = available(profile, c), done = profile.cleared[c.id] ?? 0, faces = [...new Set(e.sizes[2].enemies)].slice(0, 4);
    const grants = MILESTONES.filter(m => m.require.kind === 'clear' && m.require.contract === c.id && !profile.milestones.includes(m.id));
    return <button key={c.id} type="button" disabled={!open} className={`tx-contract ${e.tier} ${done ? 'done' : ''} ${next === c.id ? 'next' : ''}`} onClick={() => onPick(c.id)} data-testid={`tx-contract-${c.id}`} {...(next === c.id ? { 'data-pad-default': true } : {})}>
      <span className="bg" aria-hidden="true" style={{ backgroundImage: `url(${art(`${e.arena}_bg.webp`)})` }}/>
      <header><i>{i + 1}</i><u>{TIER[e.tier]}</u><em>Lv {c.level}</em></header>
      <b>{e.name}</b>
      <span className="tx-enc-faces" aria-hidden="true">{faces.map(f => <i key={f} style={{ backgroundImage: `url(${art(`chip/${ENEMIES[f].art}.webp`)})` }}/>)}</span>
      {open ? <span className="pay">
        <span title="Shards"><img src={icon('cur_shard')} alt="Shards"/>{done ? Math.floor(c.shards * 0.35) : c.shards}</span>
        <span title={MATERIALS[c.material]}><img src={icon(`mat_${c.material}`)} alt={MATERIALS[c.material]}/>{done ? 1 : c.materials}</span>
        <span>{done ? Math.floor(c.xp * 0.35) : c.xp} XP</span>
        {!done && c.item && <span className="gift" title={`First clear: ${ITEMS[c.item].name}`}><img src={icon(ITEMS[c.item].icon)} alt={ITEMS[c.item].name}/></span>}
      </span> : <span className="lock">Clear {ENCOUNTERS[c.after!].name} first</span>}
      {open && grants.length > 0 && <small className="grant">{grants.map(m => m.require.kind === 'clear' && m.require.hero ? `${m.name} (bring ${m.require.hero[0].toUpperCase()}${m.require.hero.slice(1)})` : m.name).join(' · ')}</small>}
      <strong>{done ? `✓ Cleared ×${done} · repeat pays less` : open ? 'First clear' : 'Locked'}</strong>
    </button>;
  })}</section>;
}
