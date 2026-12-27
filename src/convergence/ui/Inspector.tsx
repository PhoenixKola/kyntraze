/** Unit inspector: three short tabs (stats with their real modifiers, ability, relics) so the card never needs an inner scroller. */
import { useState } from 'react';
import { defOf } from '../content/units';
import { abilityText, TARGET_TEXT } from '../content/describe';
import { RELIC, SLOTS_PER_UNIT } from '../content/relics';
import { sellValueFor, type Match, type SeatState } from '../core/match';
import { Btn, Ico, Portrait, Stars, Tabs } from './kit';
import { TierGem, TraitChip } from './Brief';
import { RelicIcon, previewStats } from './Items';
import { TIER, abilityIcon } from './data';
import { FormsPanel, hasFormsTab, heroOfFamiliar } from './Forms';
import { FAM_OF, FAM_UNIT } from '../content/forms';

const partnerOn = (s: SeatState, def: string) => {
  const d = defOf(def),
    want = d.hero ? FAM_UNIT[FAM_OF[d.hero as keyof typeof FAM_OF]] : (() => heroOfFamiliar(def))();
  return !!want && Object.values(s.board).some(uid => s.pieces[uid]?.def === want);
};
type Tab = 'stats' | 'ability' | 'gear' | 'forms';
export function Inspector({
  m,
  s,
  uid,
  canAct,
  confirm,
  onSell,
  onCancel,
  onUnequip,
}: {
  m: Match;
  s: SeatState;
  uid: number | null;
  canAct: boolean;
  confirm: boolean;
  onSell: () => void;
  onCancel: () => void;
  onUnequip: (uid: number, inst: number) => void;
}) {
  const [tab, setTab] = useState<Tab>('stats'),
    p = uid !== null ? s.pieces[uid] : null;
  if (!p) return null;
  const d = defOf(p.def),
    { now } = previewStats(m, s, p.uid, null),
    base = {
      hp: Math.floor(d.hp * [1, 1, 1.65, 2.5][p.rank]),
      atk: Math.floor(d.atk * [1, 1, 1.65, 2.5][p.rank]),
      armor: d.armor,
      resist: d.resist,
    },
    val = sellValueFor(s, p);
  const row = (k: 'hp' | 'atk' | 'armor' | 'resist', label: string) => (
    <div key={k}>
      <dt>{label}</dt>
      <dd>
        {now[k]}
        {now[k] !== base[k] && <small className="up"> +{now[k] - base[k]}</small>}
      </dd>
    </div>
  );
  return (
    <section
      className={`cv-sheet tier-${d.tier}`}
      style={{ ['--tier' as string]: TIER[d.tier].c }}
      data-testid="cv-inspector"
      aria-label={d.name}
    >
      <header>
        <Portrait def={p.def} wide />
        <Stars rank={p.rank} />
        <TierGem tier={d.tier} />
        <h3>{d.name}</h3>
      </header>
      <div className="cv-chips">
        <TraitChip id={d.origin} />
        <TraitChip id={d.role} />
      </div>
      <Tabs<Tab>
        label="Unit details"
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'stats', label: 'STATS' },
          { v: 'ability', label: 'ABILITY' },
          { v: 'gear', label: `RELICS ${p.gear.length}/${SLOTS_PER_UNIT}` },
          ...(hasFormsTab(p.def) ? [{ v: 'forms' as Tab, label: d.hero ? 'FORMS' : 'BOND' }] : []),
        ]}
      />
      <div className="page">
        {tab === 'stats' && (
          <dl className="cv-nums big">
            {row('hp', 'HP')}
            {row('atk', 'ATK')}
            {row('armor', 'ARMOR')}
            {row('resist', 'RESIST')}
            <div>
              <dt>RANGE</dt>
              <dd>{d.range}</dd>
            </div>
            <div>
              <dt>ENERGY</dt>
              <dd>{d.energy}</dd>
            </div>
          </dl>
        )}
        {tab === 'ability' && (
          <div className="cv-abil">
            <img src={abilityIcon(d)} alt="" draggable={false} />
            <p>
              <b>{d.ability.name}</b> {abilityText(d, p.rank)}
            </p>
            <p className="cv-note">{TARGET_TEXT[d.target]}</p>
            <p className="cv-note counter">
              <b>Counterplay</b> {d.counter}
            </p>
          </div>
        )}
        {tab === 'forms' && <FormsPanel def={p.def} partnerOnBoard={partnerOn(s, p.def)} />}
        {tab === 'gear' && (
          <ul className="cv-gear">
            {Array.from({ length: SLOTS_PER_UNIT }, (_, i) => {
              const g = p.gear[i],
                r = g !== undefined ? RELIC[m.relics[g]] : null;
              return (
                <li key={i}>
                  {r ? (
                    <>
                      <RelicIcon id={r.id} />
                      <span>
                        <b>{r.name}</b>
                        <small>{r.text}</small>
                      </span>
                      <button
                        type="button"
                        className="cv-link"
                        disabled={!canAct}
                        onClick={() => onUnequip(p.uid, g)}
                        data-testid={`cv-unequip-${i}`}
                      >
                        REMOVE
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="cv-isl" />
                      <span className="cv-sub">Empty slot</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {canAct && (
        <div className="cv-row">
          {confirm ? (
            <>
              <Btn v="danger" className="cv-sellbtn" onClick={onSell} data-testid="cv-sell-confirm">
                <span>CONFIRM SELL</span>
                <b>
                  <Ico n="aether" />+{val}
                </b>
              </Btn>
              <Btn v="quiet" onClick={onCancel}>
                CANCEL
              </Btn>
            </>
          ) : (
            <Btn v="quiet" className="cv-sellbtn" onClick={onSell} data-testid="cv-sell">
              <span>
                <kbd>S</kbd>SELL
              </span>
              <b>
                <Ico n="aether" />+{val}
              </b>
            </Btn>
          )}
        </div>
      )}
    </section>
  );
}
