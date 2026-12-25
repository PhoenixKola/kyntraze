/** Unit information built from the same data the battle core runs: the tooltip, the shop hover card, the inspector and the compendium all read it here, so the text can never disagree with the numbers. */
import { defOf } from '../content/units';
import { abilityText, TARGET_TEXT } from '../content/describe';
import { TRAIT } from '../content/synergy';
import { Ico, Portrait } from './kit';
import { TIER, abilityIcon, traitIcon } from './data';

export function TraitChip({ id, count, tier }: { id: Parameters<typeof traitIcon>[0]; count?: number; tier?: number }) {
  const t = TRAIT[id];
  return (
    <span className={`cv-trait ${tier !== undefined && tier >= 0 ? 'on' : ''} ${t.kind}`} data-trait={id}>
      <img src={traitIcon(id)} alt="" draggable={false} />
      <span>{id}</span>
      {count !== undefined && <b>{count}</b>}
    </span>
  );
}
export function TierGem({ tier }: { tier: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <span role="img" className={`cv-gem tier-${tier}`} title={`${TIER[tier].name} · ${tier} Aether`} aria-label={`${tier} Aether`}>
      <Ico n="aether" />
      <b>{tier}</b>
    </span>
  );
}
/** the rich card: name, traits, stats, ability and counterplay */
export function UnitBrief({
  def,
  rank = 1,
  mods,
  compact = false,
}: {
  def: string;
  rank?: 1 | 2 | 3;
  mods?: { hp: number; atk: number; armor: number; resist: number };
  compact?: boolean;
}) {
  const d = defOf(def),
    k = [1, 1, 1.65, 2.5][rank],
    hp = mods?.hp ?? Math.floor(d.hp * k),
    atk = mods?.atk ?? Math.floor(d.atk * k),
    arm = mods?.armor ?? d.armor,
    res = mods?.resist ?? d.resist;
  return (
    <div className={`cv-brief tier-${d.tier}`}>
      <header>
        <Portrait def={def} />
        <div>
          <strong>
            {d.name}
            {rank > 1 && <em>{` ${'★'.repeat(rank - 1)}`}</em>}
          </strong>
          <div className="cv-chips">
            <TraitChip id={d.origin} />
            <TraitChip id={d.role} />
          </div>
          <small>
            {TIER[d.tier].name} tier · {d.tier} Aether
          </small>
        </div>
      </header>
      <dl className="cv-nums">
        <div>
          <dt>HP</dt>
          <dd>{hp}</dd>
        </div>
        <div>
          <dt>ATK</dt>
          <dd>{atk}</dd>
        </div>
        <div>
          <dt>ARMOR</dt>
          <dd>{arm}</dd>
        </div>
        <div>
          <dt>RESIST</dt>
          <dd>{res}</dd>
        </div>
        <div>
          <dt>RANGE</dt>
          <dd>{d.range}</dd>
        </div>
      </dl>
      <div className="cv-abil">
        <img src={abilityIcon(d)} alt="" draggable={false} />
        <p>
          <b>{d.ability.name}</b> {abilityText(d, rank)}
        </p>
      </div>
      {!compact && (
        <>
          <p className="cv-note">
            <b>Targets</b> {TARGET_TEXT[d.target]} {d.type === 'phys' ? 'Physical' : 'Arcane'} damage.
          </p>
          <p className="cv-note counter">
            <b>Counterplay</b> {d.counter}
          </p>
          <p className="cv-flavour">{d.blurb}</p>
        </>
      )}
    </div>
  );
}
