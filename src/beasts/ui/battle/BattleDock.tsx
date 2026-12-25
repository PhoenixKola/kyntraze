import { FX_COLOR } from '../battleFx';
import { fleeChance } from '../../core/battle';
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
            className={`bs-move ${tag} ${m.signature ? 'sig' : ''}`}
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
            <span className="bs-move-gem">
              <AffIcon a={m.aff} size={26} />
              <kbd>{slot + 1}</kbd>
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
            {tag && <span className="bs-move-tag">{tag === 'ko' ? 'KO' : tag === 'up' ? '▲ Super' : '▼ Weak'}</span>}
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

/** Switch, bag, bind and leave. */
export function Acts({
  stage,
  playback,
  commands,
  canBind,
}: {
  stage: BattleStage;
  playback: Playback;
  commands: Commands;
  canBind: boolean;
}) {
  const { busy, st, setMenu } = stage;
  const { commit } = playback;
  const { canSwitch, bagItems, seals } = commands;
  return (
    <div className="bs-acts">
      <ActBtn
        icon="shield"
        label="Brace"
        sub="+25"
        disabled={busy || st.phase !== 'choose'}
        onClick={() => commit({ t: 'brace' })}
        data-testid="act-brace"
      />
      <ActBtn icon="swap" label="Switch" disabled={busy || !canSwitch} onClick={() => setMenu('switch')} data-testid="act-switch" />
      <ActBtn icon="bag" label="Bag" disabled={busy || !bagItems.length} onClick={() => setMenu('bag')} data-testid="act-bag" />
      {st.rules.wild && canBind && (
        <ActBtn
          tone="gold"
          icon="seal"
          label="Bind"
          sub={`×${seals.reduce((n, [, c]) => n + c, 0)}`}
          disabled={busy || !seals.length || st.rules.storageFull}
          why={st.rules.storageFull ? 'Your team and storage are full.' : !seals.length ? 'No Bind Seals left.' : undefined}
          onClick={() => setMenu('bind')}
          data-testid="act-bind"
        />
      )}
      {st.rules.wild && st.rules.canFlee && (
        <ActBtn
          icon="run"
          label="Flee"
          sub={`${Math.round(fleeChance(st) * 100)}%`}
          disabled={busy}
          onClick={() => commit({ t: 'flee' })}
          data-testid="act-flee"
        />
      )}
    </div>
  );
}
