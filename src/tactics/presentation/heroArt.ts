import { activeRegistry } from '../../characters/resolve';
/** Art folders per hero, indexed by form, read from the canonical descriptors of the active registry. All of them use the real east-facing Rush sheets at native scale. */
export const HERO_ART = new Proxy({} as Record<string, readonly string[]>, {
  get: (_t, k) =>
    typeof k === 'string'
      ? activeRegistry()
          .get(k)
          ?.forms.map(f => f.animFolder)
      : undefined,
});
/** The clips Tactics loads; the Tx ones are built for this mode (art/tactics/build_hero_clips.py). */
export const CLIPS_USED = [
  'Idle',
  'Run',
  'BasicPunch',
  'Hurt',
  'Death',
  'Dash',
  'Beam',
  'Sphere',
  'Lunge',
  'Uppercut',
  'Slam',
  'Kick',
  'Transform',
  'Victory',
  'Jab',
  'Hook',
  'Cyclone',
  'Rampage',
  'Pound',
  'NovaCharge',
  'Dive',
  'Guard',
  'Riposte',
  'Strike1',
  'Strike2',
  'Strike3',
  'Strike4',
  'CastQ',
  'CastE',
  'CastR',
  'VCharge',
  'VRelease',
  'Blink',
  'Strike',
  'Ult',
  'RunStrike',
  'TxIdle',
  'TxGuard',
  'TxWindup',
  'TxRecover',
] as const;
