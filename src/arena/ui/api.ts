/** Contract between the Arena root (owns match, end screen, saves) and the mode screens (Cup, Training, Online). */
import type { ReactNode } from 'react';
import type { MatchCfg } from '../core/types';
import type { MatchResult } from '../core/results';
import type { ArenaAudio } from '../presentation/audio';
import type { Session } from '../presentation/controller';
import type { Profile, RecordRow, Settings } from '../save/save';
import type { TeamInfo } from './MatchScreen';

export type Screen = 'home' | 'setup' | 'match' | 'end' | 'heroes' | 'records' | 'cosmetics' | 'cup' | 'train' | 'online';
export interface Applied {
  profile: Profile;
  earned?: string[];
}
export interface MatchCtx {
  id: string;
  teams: [TeamInfo, TeamInfo];
  kind: RecordRow['kind'];
  back: Screen;
  /** Real matches are recorded by the root unless this is false (practice, drills). */
  record?: boolean;
  /** Mode hook run once when the match finishes; may return an updated profile. */
  onDone?: (r: MatchResult, p: Profile) => Applied | void;
  /** Runs once after the session exists (practice drills attach their observer here). */
  init?: (s: Session) => void;
  again?: () => void;
  rematchLabel?: string;
  extra?: ReactNode;
  setup?: boolean;
  practice?: ReactNode;
  subtitle?: string;
}
export interface ModeApi {
  profile: Profile;
  getProfile: () => Profile;
  audio: ArenaAudio | null;
  onBack: () => void;
  settings: (p: Partial<Settings>) => void;
  openOptions: () => void;
  commit: (next: Profile, earned?: string[]) => void;
  /** Starts an offline match through the shared match and end screens. */
  launch: (cfg: MatchCfg, ctx: MatchCtx, p2Pad?: number | null) => void;
  /** Online matches arrive pre-built as a Session. */
  attach: (session: Session, ctx: MatchCtx) => void;
  closeSession: () => void;
  session: Session | null;
  leave: (to: Screen) => void;
}
