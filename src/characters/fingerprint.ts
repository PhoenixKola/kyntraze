/** Deterministic identity fingerprint for online content negotiation: canonical JSON of the roster identity (ids, order, form stages and tiers, companion
 * and fusion ids, mode roles) plus one explicit semantic version per mode for the local rules. It never hashes function source, file paths or art bytes.
 * A mode bumps its handler version when its own hero mechanics change, so presentation-only edits never reject a compatible client. */

import { fnvHex } from '../core/random';
import { activeRegistry } from './resolve';
import type { Registry } from './registry';
import type { CharacterDef, ModeId } from './model';

/** bump when a mode's hero-specific rules, tuning or handlers change in a way both ends must agree on */
export const HANDLER_VERSION: Readonly<Record<ModeId, number>> = {
  rush: 1,
  tactics: 2,
  legends: 2,
  convergence: 2,
  beasts: 2,
  arena: 2,
  nexus: 1,
};
export function canonicalIdentity(reg: Registry<CharacterDef>, mode: ModeId): string {
  return JSON.stringify(
    reg
      .forMode(mode)
      .map(c => [
        c.id,
        c.order,
        c.forms.map(f => [f.id, f.stage, f.tier]),
        c.companion.id,
        c.fusion.id,
        c.fusion.forms,
        c.abilities,
        c.modes[mode]?.role,
      ]),
  );
}
export const characterFingerprint = (mode: ModeId, reg: Registry<CharacterDef> = activeRegistry()): string =>
  fnvHex(`${HANDLER_VERSION[mode]}|${canonicalIdentity(reg, mode)}`);
