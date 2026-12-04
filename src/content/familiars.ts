/** Celestial Familiars: one small beast companion per hero. Behaviour tuning only (identity and palettes come from src/characters); the behaviour lives in sim/Familiar.ts and the drawing in game/render/familiarFx.ts. */
import type { HeroId } from './heroes';
import { characters } from '../characters/catalog';
/** an id registered in sim/Familiar.ts (registerFamStyle); the four shipped ones are the built-in styles */
export type FamStyle = string;
export interface FamiliarDef {
  id: string; name: string; title: string; style: FamStyle;
  /** distance (px) it keeps beside the hero, how fast it closes on that spot (1/s) and its top speed (px/s) */
  dist: number; follow: number; speed: number;
  /** seconds between assists, how far from the hero it will pick a foe, damage per hit as a fraction of the hero's auto-attack damage */
  cd: number; range: number; mul: number;
  /** attack timeline (s): windup, then (style specific) beats, then recover */
  windup: number; recover: number;
  /** drawn height above the ground point (px): flyers hover, the fox runs */
  hover: number; accent: number; edge: number;
}
/** Rush-local behaviour tuning per hero (movement, assist cadence, style). Identity, names and palettes come from the canonical catalog. */
const BEHAVIOUR: Record<HeroId, Omit<FamiliarDef, 'id' | 'name' | 'title'>> = {
  kai: { style: 'bite', dist: 66, follow: 7, speed: 520, cd: 3.4, range: 330, mul: 0.85, windup: 0.3, recover: 0.32, hover: 34, accent: 0xff9a2e, edge: 0xffe3a0 },
  ren: { style: 'darts', dist: 58, follow: 8.5, speed: 640, cd: 3.0, range: 310, mul: 0.34, windup: 0.18, recover: 0.26, hover: 0, accent: 0xff7a2a, edge: 0xf2e6d2 },
  sora: { style: 'flares', dist: 72, follow: 6, speed: 480, cd: 3.1, range: 440, mul: 0.5, windup: 0.26, recover: 0.3, hover: 46, accent: 0xf6c8e2, edge: 0xfff4d8 },
  vex: { style: 'pulse', dist: 54, follow: 5, speed: 430, cd: 4.2, range: 230, mul: 0.55, windup: 0.42, recover: 0.4, hover: 30, accent: 0x8a5cff, edge: 0xd9c8ff },
};
export const FAMILIARS = Object.fromEntries(characters.forMode('rush').map(c => [c.id, { ...BEHAVIOUR[c.id], id: c.companion.id, name: c.companion.name, title: c.companion.title }])) as Record<HeroId, FamiliarDef>;
/** Overdrive fusion and the return after it (s). */
export const FAM_MERGE = 0.7, FAM_REFORM = 0.9, FAM_SPAWN = 1.1;
/** A cast by the hero hurries the next assist (never below this cooldown, at most once per FAM_ASSIST_GAP seconds) so the beast joins offensive windows without spamming. */
export const FAM_ASSIST_CD = 0.45, FAM_ASSIST_GAP = 1.8;
/** Transformations per hero (form ids 0..n-1) and the colour of the beast and its effects in each: it always matches its hero's current form. */
export const FAM_FORMS = Object.fromEntries(characters.published.map(c => [c.id, c.forms.length])) as Record<HeroId, number>;
const PAL = Object.fromEntries(characters.published.map(c => [c.id, c.companion.appearances.map(x => ({ accent: x.accent, edge: x.edge }))])) as Record<HeroId, { accent: number; edge: number }[]>;
export const famForm = (hero: HeroId, form: number) => Math.max(0, Math.min(FAM_FORMS[hero] - 1, Math.floor(form) || 0));
export const famPalette = (hero: HeroId, form: number) => PAL[hero][famForm(hero, form)];
