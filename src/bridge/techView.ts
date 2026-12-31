/** The Technique cards that build something up, as the run screen shows them: how far along each is, and whether it is ready. */
import { TECH } from '../content/techniques';
import type { UpgradeId } from '../content/upgrades';
import type { GameState } from '../sim/GameState';
import { lastLight, untouched } from '../sim/techniques';

export interface TechChip {
  id: UpgradeId;
  /** short live value */ say: string;
  /** 0..1 */ fill: number;
  on: boolean;
}
const step = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 20) / 20;
export function techView(s: GameState): TechChip[] {
  const t = s.hx?.tc,
    m = s.mods,
    out: TechChip[] = [];
  if (m.cadence > 0) {
    const n = t && t.linksT > 0 ? t.links : 0;
    out.push({ id: 'cadence', say: `+${Math.round(m.cadence * n * 100)}%`, fill: step((t?.linksT ?? 0) / TECH.cadence.secs), on: n > 0 });
  }
  if (m.untouched > 0) {
    const n = untouched(s),
      into = ((t?.clean ?? 0) % TECH.clean.secs) / TECH.clean.secs;
    out.push({ id: 'untouched', say: `+${Math.round(m.untouched * n * 100)}%`, fill: step(n >= TECH.clean.max ? 1 : into), on: n > 0 });
  }
  if (m.heldBreath > 0) {
    const k = (t?.still ?? 0) / TECH.breath.secs;
    out.push({ id: 'heldbreath', say: k >= 1 ? 'Ready' : 'Hold', fill: step(k), on: k >= 1 });
  }
  if (m.followUp > 0) {
    const left = t && t.followHit < 0 ? t.follow - s.time : 0;
    out.push({ id: 'followup', say: left > 0 ? 'Strike' : 'Dash', fill: step(left / TECH.follow.secs), on: left > 0 });
  }
  if (m.harvest > 0) {
    const n = t?.shards ?? 0;
    out.push({ id: 'harvest', say: `${n}/${TECH.harvest.every}`, fill: step(n / TECH.harvest.every), on: n >= TECH.harvest.every - 2 });
  }
  if (m.lastLight > 0) {
    const on = lastLight(s);
    out.push({ id: 'lastlight', say: on ? `+${Math.round(m.lastLight * 100)}%` : 'Waiting', fill: on ? 1 : 0, on });
  }
  return out;
}
