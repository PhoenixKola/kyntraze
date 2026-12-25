/** The declarative choreography timeline. Every hero command resolves to one Timeline: `prepare` steps (camera, announcement, pose, gathering energy), one `act` (travel and the hit markers that reveal the engine's results), then `settle`; the runner (stage.ts) always cleans up afterwards. Pure data: no Phaser, no rules. */
import type { AbilityDef } from '../core/types';
import { CHOREO } from './choreo';

export type Anchor = 'self' | 'lane' | 'target' | 'home';
export type Step =
  | { do: 'camera'; at: Anchor; zoom: number; ms: number; wait?: boolean }
  /** a short banner with the move's name */
  | { do: 'name' }
  /** portrait cut-in with the move's name */
  | { do: 'cutin'; ms: number }
  /** the stage darkens behind the actor until cleanup */
  | { do: 'dim'; alpha: number }
  /** energy converges on the actor */
  | { do: 'gather'; ms: number }
  | { do: 'sound'; layer: 'charge' | 'release' | 'tail' }
  /** lower the score until cleanup */
  | { do: 'duck'; level: number }
  | { do: 'wait'; ms: number };
export type Tier = 'basic' | 'technique' | 'finisher';
export interface Timeline {
  id: string;
  tier: Tier;
  prepare: Step[] /** a bespoke finisher id, or the shared act style */;
  act: string;
  settle: Step[];
}

/** signatures and great techniques staged in signatures.ts */
export const SIGNATURES = ['kai_v2', 'kai_r3', 'ren_r1', 'ren_v2', 'sora_r1', 'sora_v2', 'vex_r1', 'vex_r2'] as const;
export type SignatureId = (typeof SIGNATURES)[number];
/** the Ultimates and team techniques (allies.ts) */
export const ARTS = [
  'ult_kai',
  'ult_ren',
  'ult_sora',
  'ult_vex',
  'ult_astra',
  'link_kai_ren',
  'link_kai_sora',
  'link_ren_sora',
  'link_kai_vex',
  'link_ren_vex',
  'link_sora_vex',
  'link_kai_astra',
  'link_ren_astra',
  'link_sora_astra',
  'link_vex_astra',
  'trio_kai_ren_sora',
  'trio_ren_sora_vex',
] as const;
export type ArtId = (typeof ARTS)[number];
/** One bespoke finisher per kit at least (Cometheart has two: its beam and its dragon are the spectacle benchmark). */
export const FINISHERS = [
  'kai_r0',
  'kai_v1',
  'kai_r2',
  'kai_e2',
  'kai_v3',
  'ren_r0',
  'ren_v1',
  'ren_r2',
  'sora_r0',
  'sora_v1',
  'sora_r2',
  'vex_r0',
  'vex_v1',
  'vex_v2',
  'astra_r0',
  'astra_v1',
  'astra_v2',
  ...SIGNATURES,
  ...ARTS,
] as const;
export type FinisherId = (typeof FINISHERS)[number];
export const isFinisher = (id: string): id is FinisherId => (FINISHERS as readonly string[]).includes(id);

export function timelineFor(ab: AbilityDef): Timeline {
  const style = CHOREO[ab.id]?.style,
    onSelf = ab.target === 'self' || ab.target === 'ally' || style === 'self';
  const tier: Tier = isFinisher(ab.id) || ab.kind === 'signature' ? 'finisher' : ab.kind === 'attack' ? 'basic' : 'technique';
  const act = isFinisher(ab.id) ? ab.id : (style ?? 'none'),
    home: Step = { do: 'camera', at: 'home', zoom: 1, ms: 260 };
  if (tier === 'finisher')
    return {
      id: ab.id,
      tier,
      act,
      prepare: [
        { do: 'duck', level: 0.45 },
        { do: 'dim', alpha: 0.46 },
        { do: 'camera', at: 'self', zoom: 1.24, ms: 360 },
        { do: 'cutin', ms: 950 },
        { do: 'sound', layer: 'charge' },
        { do: 'gather', ms: 620 },
        { do: 'camera', at: 'lane', zoom: 1.05, ms: 280 },
      ],
      settle: [{ do: 'sound', layer: 'tail' }, home],
    };
  const prepare: Step[] = [];
  if (tier === 'technique') prepare.push({ do: 'name' });
  prepare.push(
    onSelf
      ? { do: 'camera', at: 'self', zoom: 1.12, ms: 260 }
      : { do: 'camera', at: 'lane', zoom: ab.target === 'all' ? 1.03 : 1.07, ms: 240 },
  );
  if (tier === 'technique') prepare.push({ do: 'sound', layer: 'charge' });
  return { id: ab.id, tier, act, prepare, settle: tier === 'technique' ? [{ do: 'sound', layer: 'tail' }, home] : [home] };
}
