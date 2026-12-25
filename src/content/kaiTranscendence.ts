/** Pass D3: Stillfire Transcendence, Kai's hidden once-per-run technique. A variant of his earned ultimate (Celestial Dragonbreaker): it spends the
 *  ordinary ultimate charge and cooldown, and only exists while Form III, a fused Primal Overdrive and two feats of this Apex session line up.
 *  Every number the sim, HUD and renderer read lives here. */
export const TRANSCEND = {
  name: 'Stillfire Transcendence',
  /** the whole timeline (s); nothing is added for presentation */
  dur: 2.35,
  /** Overdrive seconds that must remain at acceptance (timeline + 0.15 s margin) and the Drive floor for staying in Apex through it (2.4/s drain) */
  minOd: 2.5,
  minDrive: 12,
  /** the ordinary ultimate's start protection, nothing longer */
  protect: 0.3,
  /** the first two releases land on one locked point at most this far from Kai (wall-clipped) */
  aimRange: 220,
  strikes: [
    { at: 0.58, r: 100, mul: 1.8, cap: 12 },
    { at: 1.12, r: 145, mul: 2.4, cap: 14 },
  ] as readonly { at: number; r: number; mul: number; cap: number }[],
  /** the final incision: a straight stream from the locked origin, wall-limited */
  incision: { at: 1.72, len: 680, hw: 65, mul: 6.5, cap: 16 },
  /** boss limits: per pulse (the ultimate rule) and for the whole technique, per boss (parts count toward the boss they belong to) */
  bossHitFrac: 0.08,
  bossTotalFrac: 0.24,
  /** feats: a charged Silver Rift (tier >= 1) or a Singularity Palm of tier >= 2 must damage something in the same Apex session */
  riftTier: 1,
  palmTier: 2,
} as const;
export const TRANSCEND_HINT = 'Stillfire can transcend when its perfect defence and precision align.';
/** Why a G press during a fused Overdrive did not transcend (shown in the G tooltip; never a modal). */
export type TranscendDeny = 'spent' | 'form' | 'ult' | 'evade' | 'contact' | 'fusing' | 'time' | 'drive' | 'busy' | 'ground';
export const DENY_TEXT: Record<TranscendDeny, string> = {
  spent: 'Transcendence is spent for this run',
  form: 'Only Stillfire Apex can transcend',
  ult: 'The Dragonbreaker gauge must be full and ready',
  evade: 'Needs a Perfect Evasion this Apex session',
  contact: 'Needs a charged Silver Rift or Singularity Palm hit this Apex session',
  fusing: 'The dragon is still fusing',
  time: 'Too little Overdrive left',
  drive: 'Too little Drive left',
  busy: 'Hands are busy',
  ground: 'Land on open ground first',
};
