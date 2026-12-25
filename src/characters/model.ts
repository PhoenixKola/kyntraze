/** Canonical character model: pure, immutable data. No engine, DOM, Phaser, React, save or server imports may enter src/characters. */
export type CharacterStatus = 'draft' | 'test-only' | 'published';
export type ModeId = 'rush' | 'tactics' | 'legends' | 'convergence' | 'beasts' | 'arena' | 'nexus';
export const MODE_IDS: readonly ModeId[] = ['rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena', 'nexus'];
/** What a character is in each mode. A published character must have an entry (and a local adapter) for every mode it declares. */
export type ModeRole = 'action-hero' | 'party-recruit' | 'champion' | 'recruit-unit' | 'echo-link' | 'athlete' | 'avatar';
export const ROLE_OF: Readonly<Record<ModeId, ModeRole>> = {
  rush: 'action-hero',
  tactics: 'party-recruit',
  legends: 'champion',
  convergence: 'recruit-unit',
  beasts: 'echo-link',
  arena: 'athlete',
  nexus: 'avatar',
};
/** base: the unmodified hero. normal / epic: the default authoring template (first ascension, final ascension). special: an authored exception. */
export type FormTier = 'base' | 'normal' | 'epic' | 'special';

export interface FormDef {
  /** namespaced and durable: `hero.form`, never an index or a label */ readonly id: string;
  readonly name: string;
  readonly tier: FormTier;
  /** the historical numeric stage (0 = base) used by saves, wire formats and card ids; frozen once shipped */ readonly stage: number;
  /** public art folder of the animation set (relative to /art/), e.g. `kai-f1` */ readonly animFolder: string;
  readonly portrait: string;
  readonly accent: string;
}
export interface CompanionAppearance {
  readonly form: string;
  readonly sheet: string /** palette as 0xRRGGBB */;
  readonly accent: number;
  readonly edge: number;
}
export interface CompanionDef {
  readonly id: string;
  readonly name: string;
  readonly title: string /** one entry per hero form, in form order */;
  readonly appearances: readonly CompanionAppearance[];
}
export interface FusionDef {
  readonly id: string;
  readonly name: string /** forms the fusion may start from; empty = every form */;
  readonly forms: readonly string[];
  readonly art: string;
}
export interface ModeBinding {
  readonly role: ModeRole;
}
/** a presentation beat every mode can stage an accent on */
export type AccentBeat = 'contact' | 'heavy' | 'finish' | 'cast' | 'gather' | 'ground';
export const ACCENT_BEATS: readonly AccentBeat[] = ['contact', 'heavy', 'finish', 'cast', 'gather', 'ground'];
/** Optional authored accent identity: the hero's core-element sets (public/art/fx/p03/<folder>/<name>.png, drawn additively) and which element
 *  each beat uses. Folders may be shared by several forms (byForm maps a form's position to a folder). A hero without it gets no accent, never another hero's. */
export interface AccentDef {
  readonly folders: readonly string[] /** folder index per form, in form order */;
  readonly byForm: readonly number[];
  readonly names: readonly string[];
  readonly beats: Readonly<Record<AccentBeat, string>>;
  /** elements drawn flat on the floor */ readonly flat?: readonly string[] /** elements that rise from the floor (bottom pivot) */;
  readonly rise?: readonly string[];
}
export interface PresentationDef {
  readonly accents?: AccentDef;
}

export interface CharacterDef {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly role: string;
  readonly weapon: string;
  readonly quote: string;
  readonly accent: string;
  readonly crest: string;
  readonly portrait: string;
  readonly status: CharacterStatus;
  /** release order: ascending, explicit, never object-enumeration order */ readonly order: number;
  /** base form first, then the ordered transformations (any count) */ readonly forms: readonly FormDef[];
  readonly companion: CompanionDef;
  readonly fusion: FusionDef;
  /** semantic ability identities (a fantasy shared across games; the rules live in each mode) */ readonly abilities: readonly string[];
  readonly modes: Partial<Record<ModeId, ModeBinding>>;
  /** optional, presentation only: never read by rules */ readonly presentation?: PresentationDef;
  /** staged release: a published character may omit a mode only by naming it here with a reason (e.g. `arrives in the next batch`); a staged mode is not playable, not in its roster and not in its content hash */ readonly staged?: Partial<
    Record<ModeId, string>
  >;
}
export const defineCharacter = <const T extends CharacterDef>(c: T): T => c;
export const ID_RE = /^[a-z][a-z0-9-]{1,23}$/,
  FORM_RE = /^[a-z][a-z0-9-]{1,23}\.[a-z][a-z0-9-]{1,23}$/;
export const RESERVED = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', 'default', 'none', 'random']);
