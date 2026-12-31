import { FX_COLOR } from '../battleFx';
import { SPECIES_BY_ID } from '../../content/species';
import { affOf, at, bindChance, fleeChance } from '../../core/battle';
import { Meter } from '../../../ui/Meter';
import { AFF_NAME, ActBtn, AffIcon, Icon } from '../kit';
import type { Commands } from './useCommands';
import type { Playback } from './usePlayback';
import type { BattleStage } from './useBattleStage';
import type { Options } from '../../core/progress';
const TAG: Record<string, string> = { ko: 'Knocks out', up: 'Super effective', down: 'Resisted', crack: 'Breaks stance' };
/** The four moves with what they would do to this opponent. */
export function MoveCards({
  commands,
  playback,
  stage,
  options,
}: {
  commands: Commands;
  playback: Playback;
  stage: BattleStage;
  options: Options;
}) {
  const { moveCards, ready, aimSlot, foes, me, forPartner, partner } = commands;
  const { commit } = playback;
  const { setAim, st } = stage;
  const foe = at(st, 1, aimSlot),
    foeAff = affOf(foe),
    mate = partner >= 0 ? st.sides[0].fighters[partner] : null;
  return (
    <div className="bs-moves" key={me.uid}>
      {moveCards.map(({ slot, fc, use, care, order }, n) => {
        const m = fc.move,
          hit = m.cat !== 'status',
          both = !!m.spread && foes.length > 1,
          tag = !options.battleHints
            ? ''
            : hit && !both && fc.min >= foe.hp && foe.hp > 0
              ? 'ko'
              : hit && fc.breaks
                ? 'crack'
                : hit && fc.combo && fc.combo.id !== 'follow'
                  ? 'meet'
                  : hit && fc.mul === 'advantage'
                    ? 'up'
                    : hit && fc.mul === 'resisted'
                      ? 'down'
                      : '';
        return (
          <button
            key={slot}
            type="button"
            className={`bs-move ${tag} ${m.signature ? 'sig' : ''} ${use.ok ? '' : 'no'}`}
            data-aff={m.aff}
            style={{ ['--aff' as string]: FX_COLOR(m.aff) }}
            disabled={!ready || !use.ok}
            data-pad-default={n === 0 ? true : undefined}
            data-testid={`move-${slot}`}
            onClick={() => commit(order)}
            onPointerEnter={() => setAim(slot)}
            onPointerLeave={() => setAim(null)}
            onFocus={() => setAim(slot)}
            onBlur={() => setAim(null)}
          >
            <kbd className="bs-key">{slot + 1}</kbd>
            <span className="bs-move-gem">
              <AffIcon a={m.aff} size={26} />
            </span>
            <span className="bs-move-b">
              <b>{m.name}</b>
              <span className="bs-move-s">
                {hit ? (
                  <span className="dmg">
                    <b>{fc.min === fc.max ? fc.min : `${fc.min}–${fc.max}`}</b>
                    {both && <small> ×2</small>}
                  </span>
                ) : (
                  <span className="dmg">{care && mate ? `For ${forPartner ? mate.nick : 'itself'}` : 'Support'}</span>
                )}
                <span className="cost">
                  <Icon n="bolt" size={12} />
                  {fc.cost}
                </span>
              </span>
            </span>
            {tag && <span className="bs-move-tag">{tag === 'meet' ? fc.combo!.name : TAG[tag]}</span>}
            {options.battleHints && hit && !both && foe.hp > 0 && (
              <span className="bs-move-bite" aria-hidden="true">
                <i style={{ width: `${Math.min(100, (fc.min / foe.hp) * 100)}%` }} />
                <s style={{ width: `${Math.min(100, (fc.max / foe.hp) * 100)}%` }} />
              </span>
            )}
            <span className="bs-tip" role="tooltip">
              <b>
                {m.name}
                {m.signature && <em>SIGNATURE</em>}
              </b>
              <span>{m.text}</span>
              <span className="bs-tip-k">
                {hit ? (m.cat === 'phys' ? 'Strike' : 'Spirit') : 'Support'}
                {hit && fc.hits > 1 ? ` · ${fc.hits} hits` : ''}
                {hit ? ` · ${m.acc}% to hit` : ''} · {fc.cost} energy
                {hit && fc.poise > 0 ? ` · ${fc.poise} stance` : ''}
              </span>
              {both && <span className="bs-tip-m">Strikes both opponents, each for a little less.</span>}
              {hit && fc.mul !== 'even' && (
                <span className={`bs-tip-m ${tag === 'down' ? 'down' : 'up'}`}>
                  {fc.mul === 'advantage'
                    ? `${AFF_NAME[m.aff as keyof typeof AFF_NAME]} beats ${AFF_NAME[foeAff]}: half as much damage again.`
                    : `${AFF_NAME[foeAff]} resists ${AFF_NAME[m.aff as keyof typeof AFF_NAME]}: a third less damage.`}
                </span>
              )}
              {fc.combo && (
                <span className="bs-tip-m up">
                  {fc.combo.name}: {fc.combo.text}
                </span>
              )}
              {care && mate && <span className="bs-tip-m">Press C or choose one of your creatures to say who receives it.</span>}
              {!use.ok && <span className="bs-tip-m down">{use.why}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Everything that is not an attack: brace, protect, bind, switch, bag and leave. */
export function Acts({ stage, playback, commands }: { stage: BattleStage; playback: Playback; commands: Commands }) {
  const { busy, st, setMenu } = stage;
  const { commit } = playback;
  const { canSwitch, canCover, bagItems, seals, canSeal, sealWhy, canFlee, aimSlot, partner } = commands;
  const pair = st.sides[0].active.length > 1,
    foe = at(st, 1, aimSlot),
    carried = seals.reduce((n, [, c]) => n + c, 0);
  const best = Math.max(
    0,
    ...seals.map(([k]) => bindChance(foe, SPECIES_BY_ID[foe.species].rarity, k, k === 'seal_aff' ? affOf(foe) : undefined)),
  );
  return (
    <div className="bs-acts" data-n={3 + Number(pair) + Number(canSeal) + Number(canFlee)}>
      <ActBtn
        icon="shield"
        label="Brace"
        sub="+25"
        hot="B"
        disabled={busy || st.phase !== 'choose'}
        onClick={() => commit({ t: 'brace' })}
        data-testid="act-brace"
      />
      {pair && (
        <ActBtn
          icon="party"
          label="Protect"
          hot="V"
          disabled={busy || !canCover}
          title={partner < 0 ? 'Nobody stands beside it.' : undefined}
          onClick={() => commit({ t: 'cover' })}
          data-testid="act-cover"
        />
      )}
      {canSeal && (
        <ActBtn
          tone={best >= 0.5 ? 'gold' : undefined}
          icon="seal"
          label="Bind"
          hot="R"
          sub={sealWhy ? `×${carried}` : `${Math.round(best * 100)}%`}
          disabled={busy || !!sealWhy}
          why={sealWhy}
          title={`Best chance with the ${carried} seals you carry. It grows as the creature weakens.`}
          onClick={() => setMenu('bind')}
          data-testid="act-bind"
        />
      )}
      <ActBtn icon="swap" label="Switch" hot="Q" disabled={busy || !canSwitch} onClick={() => setMenu('switch')} data-testid="act-switch" />
      <ActBtn icon="bag" label="Bag" hot="E" disabled={busy || !bagItems.length} onClick={() => setMenu('bag')} data-testid="act-bag" />
      {canFlee && (
        <ActBtn
          icon="run"
          label="Flee"
          hot="F"
          sub={`${Math.round(fleeChance(st) * 100)}%`}
          disabled={busy}
          onClick={() => commit({ t: 'flee' })}
          data-testid="act-flee"
        />
      )}
    </div>
  );
}
/** The shared resonance of your side, and the joint attack once it is full. */
export function Resonance({ stage, commands }: { stage: BattleStage; commands: Commands }) {
  const { disp } = stage,
    { joint, canJoint, ready, strikeAsOne } = commands,
    v = disp.res[0],
    full = v >= 100;
  return (
    <div className={`bs-res ${full ? 'full' : ''}`} data-testid="bs-res">
      <span className="bs-res-n" title="Fills when you strike a weakness, press in time, combine elements and break stances.">
        Resonance
      </span>
      <Meter className="bs-res-bar" value={v} max={100} label="Resonance" />
      {full && joint ? (
        <button
          type="button"
          onClick={strikeAsOne}
          disabled={!ready || !canJoint}
          title={canJoint ? joint.combo.text : 'Both partners have to be free to act, and the first of them chooses.'}
          data-testid="act-joint"
        >
          <kbd className="bs-key">J</kbd>
          <b>{joint.combo.name}</b>
          <small>
            {joint.min}–{joint.max}
          </small>
        </button>
      ) : (
        <b className="bs-res-v">{v}</b>
      )}
    </div>
  );
}
