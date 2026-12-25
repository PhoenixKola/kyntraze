/** Zone layout types and lookup. The geometry itself lives in areaData.ts (hand-traced over each zone illustration, verified with an overlay render). */
import type { Talent, ZoneId } from '../core/types';
import type { Pt } from './walk';
export type SpotKind =
  'trainer' | 'guardian' | 'rival' | 'trial' | 'rematch' | 'talk' | 'sanctuary' | 'shop' | 'academy' | 'sign' | 'quest' | 'secret' | 'seal';
export interface Spot {
  id: string;
  at: Pt;
  kind: SpotKind;
  label: string;
  opponent?: string;
  portrait?: string;
  quest?: string;
  secret?: string;
  text?: string[];
  /** a secret route object: only usable with this field talent, the Keeper's Charm, or the Field Lens */
  needs?: Talent | 'lens' /** flag that hides the spot once set */;
  hideWhen?: string /** flag that must be set for the spot to appear */;
  showWhen?: string;
  icon?: string;
}
export interface Exit {
  id: string;
  at: Pt;
  to: ZoneId;
  arrive: Pt;
  label: string;
}
export interface Area {
  zone: ZoneId;
  walk: Pt[][];
  grass: Pt[][];
  spawn: Pt;
  exits: Exit[];
  spots: Spot[];
}
