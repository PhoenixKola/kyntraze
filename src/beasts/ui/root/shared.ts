import type { BattleState } from '../../core/battle';
import type { Journal } from '../../core/progress';
import type { Opponent } from '../../content/opponents';
import type { WildOpt, wildCreature } from '../../core/session';
import type { Creature } from '../../core/types';
import { SECRETS } from '../../content/quests';
import { STORY } from '../../content/campaign';

export type Screen = 'home' | 'new' | 'world' | 'battle' | 'party' | 'journal' | 'records' | 'credits' | 'duel' | 'tower';
export interface BattleCtx {
  state: BattleState;
  zone: Journal['zone'];
  opponent?: Opponent;
  wildFoe?: ReturnType<typeof wildCreature>;
  title: string;
  seed: number;
  /** everyone who stands there in a wild battle, and how it began */ pack?: Creature[];
  opt?: WildOpt;
  /** a floor of the Echo Tower: it never touches the journey */ tower?: boolean;
}
export const clone = <T>(x: T): T => structuredClone(x);
export const story_secret = (id: string) => SECRETS.find(s => s.id === id)!;
export const story_chapter = (n: number) => STORY.chapters.find(c => c.n === n)?.name ?? '';
