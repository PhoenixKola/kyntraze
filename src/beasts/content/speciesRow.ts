/** The short form the species catalogue is written in. */
import type { Affinity, Rarity, Role, SpeciesDef, Stats, Talent, ZoneId } from '../core/types';
export const S = (hp: number, pow: number, grd: number, spi: number, spd: number): Stats => ({ hp, pow, grd, spi, spd });
type L = [number, string];
interface Row {
  id: string;
  name: string;
  fam: string;
  stage: 1 | 2 | 3;
  aff: Affinity;
  role: Role;
  rar: Rarity;
  base: Stats;
  to?: string;
  from?: string;
  evo?: SpeciesDef['evo'];
  learn: L[];
  sig?: string;
  talent?: Talent;
  hab: ZoneId[];
  temp: string;
  blurb: string;
  hint: string;
  scale: number;
}
export const R = (r: Row): SpeciesDef => ({
  id: r.id,
  name: r.name,
  family: r.fam,
  stage: r.stage,
  aff: r.aff,
  role: r.role,
  rarity: r.rar,
  base: r.base,
  to: r.to,
  from: r.from,
  evo: r.evo,
  learn: r.learn.map(([level, move]) => ({ level, move })),
  signature: r.sig,
  talent: r.talent,
  habitat: r.hab,
  temperament: r.temp,
  blurb: r.blurb,
  hint: r.hint,
  art: r.id,
  scale: r.scale,
});
