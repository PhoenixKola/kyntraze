import { affOf, at, bindChance, standing, type Command, type Slot } from '../../core/battle';
import { ITEM } from '../../content/items';
import { SPECIES_BY_ID } from '../../content/species';
import { BEATS } from '../../core/stats';
import { threats } from '../../core/read';
import type { Options } from '../../core/progress';
import { AFF_NAME, AffChip, Bar, Btn, CreatureImg, Modal, bArt } from '../kit';
import type { BattleStage } from './useBattleStage';
import type { Commands } from './useCommands';
import type { Playback } from './usePlayback';
/** Choose who fights next. */
export function SwitchSheet({
  stage,
  playback,
  options,
  commands,
}: {
  stage: BattleStage;
  playback: Playback;
  options: Options;
  commands: Commands;
}) {
  const { menu, st, setMenu, disp, seen, picked } = stage,
    foes = standing(st, 1).map(n => ({ n, f: at(st, 1, n), aff: affOf(at(st, 1, n)) })),
    aimed = commands.plans.filter(p => p.to.includes(commands.slot as Slot) && !p.next && p.aff && p.aff !== 'neutral');
  const { replace, commit } = playback;
  return (
    menu === 'switch' && (
      <Modal
        title={st.phase === 'replace' ? 'Choose your next creature' : 'Switch creature'}
        onClose={st.phase === 'replace' ? undefined : () => setMenu(null)}
        actions={st.phase === 'replace' ? undefined : <Btn onClick={() => setMenu(null)}>Cancel</Btn>}
      >
        <ul className="bs-pick">
          {st.sides[0].fighters.map((f, i) => {
            const down = f.fainted || disp.u[0][i].fainted,
              cur = st.sides[0].active.includes(i) || picked === i,
              mate = commands.given[0],
              taken = !!commands.slot && mate?.t === 'switch' && mate.to === i,
              mine = affOf(f),
              worst =
                options.battleHints && !down
                  ? foes.flatMap(x => threats(st, seen[x.f.uid] ?? [], i, x.n)).sort((a, b) => b.max - a.max)[0]
                  : undefined,
              counter = st.phase !== 'replace' && !cur && !down && aimed.some(p => BEATS[mine] === p.aff);
            return (
              <li key={f.uid}>
                <button
                  type="button"
                  disabled={down || cur || taken}
                  data-pad-default={!down && !cur && !taken ? true : undefined}
                  onClick={() => (st.phase === 'replace' ? replace(i) : commit({ t: 'switch', to: i }))}
                  data-testid={`pick-${i}`}
                >
                  <CreatureImg id={f.species} rare={f.rare} className="mini" />
                  <span>
                    <b>{f.nick}</b>
                    <small>
                      Lv {f.level} · <AffChip a={SPECIES_BY_ID[f.species].aff} />
                      {options.battleHints && foes.some(x => BEATS[mine] === x.aff) && <em className="bs-mt up">▲ Strong here</em>}
                      {options.battleHints && foes.some(x => BEATS[x.aff] === mine) && <em className="bs-mt down">▼ Weak here</em>}
                      {counter && <em className="bs-mt up">Resists what is coming</em>}
                    </small>
                    <Bar value={disp.u[0][i].hp} max={f.max.hp} kind="hp" />
                    {worst && (
                      <small className={`bs-worst ${worst.ko ? 'ko' : ''}`} data-testid={`worst-${i}`}>
                        {worst.name} would do {worst.min === worst.max ? worst.min : `${worst.min}–${worst.max}`}
                        {worst.ko && ' and end it'}
                      </small>
                    )}
                  </span>
                  <em>{down ? 'Fainted' : cur || taken ? 'In battle' : `${disp.u[0][i].hp}/${f.max.hp}`}</em>
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    )
  );
}

/** Use an item. */
export function BagSheet({ stage, commands, playback }: { stage: BattleStage; commands: Commands; playback: Playback }) {
  const { menu, bagItem, setMenu, setBagItem, st, disp } = stage;
  const { bagItems, legal } = commands;
  const { commit } = playback;
  return (
    menu === 'bag' && (
      <Modal
        title={bagItem ? `Use ${ITEM[bagItem].name} on…` : 'Bag'}
        onClose={() => {
          setMenu(null);
          setBagItem(null);
        }}
        actions={
          <Btn
            onClick={() => {
              if (bagItem) setBagItem(null);
              else setMenu(null);
            }}
          >
            {bagItem ? 'Back' : 'Close'}
          </Btn>
        }
      >
        {!bagItem ? (
          <ul className="bs-pick">
            {bagItems.map(([k, n]) => (
              <li key={k}>
                <button type="button" onClick={() => setBagItem(k)} data-pad-default={true} data-testid={`bag-${k}`}>
                  <img className="bs-pick-ico" src={bArt(`ui/item_${k}.webp`)} alt="" draggable={false} />
                  <span>
                    <b>{ITEM[k].name}</b>
                    <small>{ITEM[k].text}</small>
                  </span>
                  <em>×{n}</em>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="bs-pick">
            {legal
              .filter(c => c.t === 'item' && c.item === bagItem)
              .map(c => {
                const i = (c as Extract<Command, { t: 'item' }>).target,
                  f = st.sides[0].fighters[i];
                return (
                  <li key={i}>
                    <button type="button" onClick={() => commit({ t: 'item', item: bagItem, target: i })} data-testid={`bag-target-${i}`}>
                      <CreatureImg id={f.species} rare={f.rare} className="mini" />
                      <span>
                        <b>{f.nick}</b>
                        <Bar value={disp.u[0][i].hp} max={f.max.hp} kind="hp" />
                      </span>
                      <em>{f.fainted ? 'Fainted' : `${f.hp}/${f.max.hp}`}</em>
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
      </Modal>
    )
  );
}

/** Offer a bond to a wild creature. */
export function BindSheet({ stage, commands, playback }: { stage: BattleStage; commands: Commands; playback: Playback }) {
  const { menu, setMenu, st } = stage;
  const { seals, aimSlot, foes } = commands,
    foe = at(st, 1, aimSlot),
    foeSp = SPECIES_BY_ID[foe.species];
  const { commit } = playback;
  return (
    menu === 'bind' && (
      <Modal
        title={foes.length > 1 ? `Bind ${foe.nick}` : 'Resonance Binding'}
        variant="bind"
        onClose={() => setMenu(null)}
        actions={<Btn onClick={() => setMenu(null)}>Cancel</Btn>}
      >
        <p className="bs-note">
          {foes.length > 1 && 'The other one will run off. '}The lower its health and the weaker its state, the easier it resonates. Rare
          creatures resist.
        </p>
        <ul className="bs-pick">
          {seals
            .flatMap(([k, n]) => (k === 'seal_aff' ? [foeSp.aff] : [undefined]).map(a => ({ k, n, a })))
            .map(({ k, n, a }) => {
              const p = bindChance(foe, foeSp.rarity, k, a);
              return (
                <li key={`${k}${a ?? ''}`}>
                  <button
                    type="button"
                    onClick={() => commit({ t: 'bind', seal: k, aff: a, ...(foes.length > 1 ? { at: aimSlot } : {}) })}
                    data-pad-default={true}
                    data-testid={`seal-${k}${a ? `-${a}` : ''}`}
                  >
                    <img className="bs-pick-ico" src={bArt(`ui/item_${k}.webp`)} alt="" draggable={false} />
                    <span>
                      <b>
                        {ITEM[k].name}
                        {a ? ` · ${AFF_NAME[a]}` : ''}
                      </b>
                      <small>{a ? `Attuned to ${AFF_NAME[a]}: +15%.` : ITEM[k].text}</small>
                    </span>
                    <em className="chance" style={{ ['--p' as string]: Math.round(p * 100) }}>
                      {Math.round(p * 100)}%
                    </em>
                    <em>×{n}</em>
                  </button>
                </li>
              );
            })}
        </ul>
      </Modal>
    )
  );
}
