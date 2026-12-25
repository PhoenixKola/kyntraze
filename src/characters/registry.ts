/** Pure registry construction and queries. `createRegistry` builds an isolated, frozen registry (tests and fixtures use their own); production code uses `characters` from catalog.ts. */
import { ID_RE, type CharacterDef, type CompanionDef, type FormDef, type FusionDef, type ModeId } from './model';

export interface Registry<T extends CharacterDef = CharacterDef> {
  /** every registered definition in release order, whatever its status */ readonly all: readonly T[];
  /** published only, in release order: the only list a player-facing surface may use */ readonly published: readonly T[];
  readonly ids: readonly T['id'][];
  has(id: unknown): id is T['id'];
  get(id: string): T | undefined;
  require(id: string): T;
  forms(id: string): readonly FormDef[];
  form(id: string, formId: string): FormDef | undefined;
  /** by historical stage number: undefined when this hero has no such stage (never clamped into another form) */
  formAtStage(id: string, stage: number): FormDef | undefined;
  stageOf(formId: string): number | undefined;
  companion(id: string): CompanionDef;
  fusion(id: string): FusionDef;
  heroOfCompanion(companionId: string): T | undefined;
  /** published heroes that take part in a mode, in release order */
  forMode(mode: ModeId): readonly T[];
  roleIn(id: string, mode: ModeId): string | undefined;
}
const frozen = <A>(a: A): A => Object.freeze(a);
export function createRegistry<const T extends CharacterDef>(defs: readonly T[]): Registry<T> {
  const sorted = frozen([...defs].sort((a, b) => a.order - b.order));
  const byId = new Map<string, T>();
  for (const d of sorted) {
    if (!ID_RE.test(d.id) || byId.has(d.id)) throw new Error(`character registry: bad or duplicate id "${d.id}"`);
    byId.set(d.id, d);
  }
  const published = frozen(sorted.filter(d => d.status === 'published')),
    byComp = new Map(sorted.map(d => [d.companion.id, d]));
  const need = (id: string) => {
    const d = byId.get(id);
    if (!d) throw new Error(`unknown character "${id}"`);
    return d;
  };
  return {
    all: sorted,
    published,
    ids: frozen(published.map(d => d.id)),
    has: (id): id is T['id'] => typeof id === 'string' && byId.get(id)?.status === 'published',
    get: id => byId.get(id),
    require: need,
    forms: id => need(id).forms,
    form: (id, f) => byId.get(id)?.forms.find(x => x.id === f),
    formAtStage: (id, s) => byId.get(id)?.forms.find(x => x.stage === s),
    stageOf: f => {
      const h = f.split('.')[0],
        d = byId.get(h);
      return d?.forms.find(x => x.id === f)?.stage;
    },
    companion: id => need(id).companion,
    fusion: id => need(id).fusion,
    heroOfCompanion: c => byComp.get(c),
    forMode: mode => frozen(published.filter(d => d.modes[mode])),
    roleIn: (id, mode) => byId.get(id)?.modes[mode]?.role,
  };
}
