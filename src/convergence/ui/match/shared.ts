/** What the parts of the match screen share. */
import type { Tournament } from '../../core/tournament';
import type { Match } from '../../core/match';
import type { ConvergenceNet } from '../../net/client';
import type { Replica } from '../../net/replica';
import type { OnlineNote, Settings } from '../../save/save';
import { RELIC } from '../../content/relics';
import type { ArtTables } from '../../presentation/art';
import type { MatchRecord } from '../../core/progress';
import type { EndData, After } from '../EndScreen';
import type { Snap } from '../../core/lessons';
import type { ReactNode } from 'react';

export type Session = { kind: 'tournament'; t: Tournament } | { kind: 'lesson'; m: Match; title: string; foe: string };
export type OnlineSession = { kind: 'online'; net: ConvergenceNet };
/** what the match screen needs to run an online table: the live link, a read-only copy of the last server frame, and the hooks back to the lobby */
export interface OnlineCtl {
  net: ConvergenceNet;
  rep: Replica;
  setFlip: (f: boolean) => void;
  onNote?: (n: OnlineNote) => boolean;
}
export const RELIC_NAME = (m: Match, inst: number) => RELIC[m.relics[inst]].name;
export interface Acc {
  damage: number;
  byDef: Record<string, number>;
  forms: number;
  fusions: number;
  rank3: number;
  hist: { round: number; kind: 'neutral' | 'pvp'; foe: string; res: 'win' | 'loss' | 'draw'; lost: number; secs: number }[];
}
export type Props = {
  art: ArtTables;
  settings: Settings;
  onSettings: (s: Settings) => void;
  session: Session;
  onExit: () => void;
  onEnd?: (rec: MatchRecord, data: EndData) => void;
  onAgain?: () => void;
  onLessonRound?: (won: boolean) => void;
  coach?: (s: Snap) => ReactNode;
  onSnap?: (s: Snap) => void;
  banner?: string;
  after?: After | null;
  onSetup?: () => void;
  focus?: (s: Snap) => string;
};
/** an online table brings its live link along */
export type BodyProps = Props & { online?: OnlineCtl };
