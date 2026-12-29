import { FX_COLOR } from '../battleFx';
import { bindChance, fleeChance } from '../../core/battle';
import { AFF_NAME, ActBtn, AffIcon, Icon } from '../kit';
import type { Commands } from './useCommands';
import type { Playback } from './usePlayback';
import type { BattleStage } from './useBattleStage';
import type { Options } from '../../core/progress';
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
  const { moveCards, theirs, ready } = commands;
  const { commit } = playback;
  const { setAim, foeSp } = stage;
  return (
    <div className="bs-moves">
      {moveCards.map(({ slot, fc, use }) => {
        const m = fc.move,
          hit = m.cat !== 'status',
          tag = !options.battleHints
            ? ''
            : hit && fc.min >= theirs.hp && theirs.hp > 0
              ? 'ko'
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
            data-testid={`move-${slot}`}
            onClick={() => commit({ t: 'move', slot })}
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
                    <b>{fc.min === fc.max ? fc.min : `${fc.min}–${fc.max}`}</b> dmg
                  </span>
                ) : (
                  <span className="dmg">Support</span>
                )}
                <span className="cost">
                  <Icon n="bolt" size={12} />
                  {m.cost}
                </span>
              </span>
            </span>
            {tag && <span className="bs-move-tag">{tag === 'ko' ? 'Knocks out' : tag === 'up' ? 'Super effective' : 'Resisted'}</span>}
            {options.battleHints && hit && theirs.hp > 0 && (
              <span className="bs-move-bite" aria-hidden="true">
                <i style={{ width: `${Math.min(100, (fc.min / theirs.hp) * 100)}%` }} />
                <s style={{ width: `${Math.min(100, (fc.max / theirs.hp) * 100)}%` }} />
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
                {hit ? ` · ${m.acc}% to hit` : ''} · {m.cost} energy
              </span>
              {hit && fc.mul !== 'even' && (
                <span className={`bs-tip-m ${tag === 'down' ? 'down' : 'up'}`}>
                  {fc.mul === 'advantage'
                    ? `${AFF_NAME[m.aff as keyof typeof AFF_NAME]} beats ${AFF_NAME[foeSp.aff]}: half as much damage again.`
                    : `${AFF_NAME[foeSp.aff]} resists ${AFF_NAME[m.aff as keyof typeof AFF_NAME]}: a third less damage.`}
                </span>
              )}
              {!use.ok && <span className="bs-tip-m down">{use.why}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Everything that is not an attack: brace, bind, switch, bag and leave. */
export function Acts({ stage, playback, commands }: { stage: BattleStage; playback: Playback; commands: Commands }) {
  const { busy, st, setMenu } = stage;
  const { commit } = playback;
  const { canSwitch, bagItems, seals, canSeal, sealWhy, canFlee } = commands;
  const best = Math.max(
    0,
    ...seals.map(([k]) => bindChance(stage.foe, st.rules.rarity, k, k === 'seal_aff' ? stage.foeSp.aff : undefined)),
  );
  return (
    <div className="bs-acts" data-n={3 + Number(canSeal) + Number(canFlee)}>
      <ActBtn
        icon="shield"
        label="Brace"
        sub="+25"
        hot="B"
        disabled={busy || st.phase !== 'choose'}
        onClick={() => commit({ t: 'brace' })}
        data-testid="act-brace"
      />
      {canSeal && (
        <ActBtn
          tone={best >= 0.5 ? 'gold' : undefined}
          icon="seal"
          label="Bind"
          hot="R"
          sub={sealWhy ? `×${seals.reduce((n, [, c]) => n + c, 0)}` : `${Math.round(best * 100)}%`}
          disabled={busy || !!sealWhy}
          why={sealWhy}
          title={`Best chance with the ${seals.reduce((n, [, c]) => n + c, 0)} seals you carry. It grows as the creature weakens.`}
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
