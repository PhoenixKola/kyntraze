/** How long each running cooldown was when it started, per fighter: the full circle of a tile's sweep. Watching the value is the only answer that stays right when a form ends, a kit changes mid-cooldown, a cast is cancelled early or a card shortens it. */
const FIELDS = {
  sig: 'sigCd',
  q: 'qCooldown',
  dash: 'dashCooldown',
  beam: 'beamCooldown',
  sphere: 'sphereCooldown',
  form: 'formCooldown',
  dragon: 'dragonCooldown',
  comet: 'cometCooldown',
  rift: 'riftCooldown',
  reversal: 'reversalCooldown',
  evade: 'evadeCooldown',
} as const;
type Key = keyof typeof FIELDS;
export type CdMax = Record<Key, number>;
export type Cooldowns = Record<(typeof FIELDS)[Key], number>;
const KEYS = Object.keys(FIELDS) as Key[];
export const blankPeaks = (): CdMax => Object.fromEntries(KEYS.map(k => [k, 0])) as CdMax;
export class CooldownPeaks {
  private readonly last = blankPeaks();
  private readonly peak = blankPeaks();
  read(p: Cooldowns): CdMax {
    for (const k of KEYS) {
      const v = p[FIELDS[k]];
      if (v > this.last[k] + 1e-6 || v <= 0) this.peak[k] = Math.max(0, v);
      this.last[k] = v;
    }
    return { ...this.peak };
  }
}
