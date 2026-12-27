/** Battle screen. The engine resolves a whole turn at once; this component replays its typed events one by one so health, energy and statuses move the way the player sees them. */
import type { BattleNet } from './battle/shared';
import { Acts, MoveCards } from './battle/BattleDock';
import { useCommands } from './battle/useCommands';
import { BindSheet, SwitchSheet, BagSheet } from './battle/BattleSheets';
import { useBattleStage } from './battle/useBattleStage';
import { usePlayback } from './battle/usePlayback';
import { type Mood, Countdown, Plate } from './battleDisplay';
import { FxView, FX_COLOR } from './battleFx';
import type { BattleState } from '../core/battle';
import { firstToAct, threats } from '../core/read';
import { SPECIES_BY_ID } from '../content/species';
import { OPPONENTS } from '../content/opponents';
import { motionOf } from '../content/motion';
import { stageAction } from './stageAction';
import type { Options } from '../core/progress';
import { bArt, creatureUrl, paintingUrl } from './kit';
import { RigCreature } from '../rig/RigCreature';
export function Battle({
  start,
  mood,
  options,
  title,
  seed,
  canBind,
  onDone,
  onItemsChange,
  net,
  portrait,
  owned = false,
}: {
  /** wild: one of this kind already walks with the player */ owned?: boolean;
  portrait?: string;
  start: BattleState;
  mood: Mood;
  options: Options;
  title: string;
  seed: number;
  canBind: boolean;
  onDone: (final: BattleState) => void;
  onItemsChange?: (items: Record<string, number>) => void;
  net?: BattleNet;
}) {
  const stage = useBattleStage({ start, options, title });
  const {
    rootRef,
    shake,
    disp,
    st,
    ace,
    setShown,
    shown,
    setSpeed,
    speed,
    fx,
    foeSp,
    bound,
    foe,
    anim,
    stageRef,
    lastBeat,
    stillMotion,
    pops,
    me,
    mySp,
    reveal,
    star,
    endReveal,
    cut,
    unit,
    line,
    logRef,
    log,
    aim,
    seen,
  } = stage;

  const playback = usePlayback({ stage, options, onDone, net, seed, onItemsChange });

  const commands = useCommands({ stage, playback });
  const { cam, theirs, reserve, ready, hint, mine } = commands;
  const order = ready && options.battleHints ? firstToAct(st, aim) : null;

  return (
    <main
      ref={rootRef}
      className={`bs-battle mood-${mood} ${shake.n ? `shake-${shake.n}-${shake.k % 2}` : ''}`}
      data-testid="bs-battle"
      data-pad-self
      data-turn={disp.turn}
      data-phase={st.phase}
    >
      <div className="bs-scene" data-cam={cam} aria-hidden>
        <img className="bs-bg" src={bArt(`bg/${mood}.webp`)} alt="" draggable={false} />
      </div>
      <div className="bs-vig" />
      <header className="bs-btop">
        <div className="bs-bplate">
          {portrait && <img src={portrait} alt="" draggable={false} />}
          <span className="bs-bkind">
            {net
              ? 'Friend duel'
              : canBind
                ? `Wild · ${owned ? 'already bound' : 'not bound yet'}`
                : ace
                  ? 'Guardian battle'
                  : 'Keeper battle'}
          </span>
          <b>{canBind ? title.replace(/^an? wild /i, '') : title}</b>
        </div>
        <span className="bs-turn">
          <small>Turn</small>
          <b>{disp.turn}</b>
        </span>
        {net && <Countdown deadline={net.deadline} />}
        {net?.link && net.link !== 'open' && (
          <span className="bs-relink" role="status" data-testid="bs-relink">
            Reconnecting…
          </span>
        )}
        <span className="bs-spacer" />
        <button type="button" className="bs-mini" onClick={() => setShown(s => !s)} aria-pressed={shown}>
          Log
        </button>
        <button type="button" className="bs-mini" onClick={() => setSpeed(s => (s === 1 ? 2 : 1))} aria-label={`Battle speed ${speed}x`}>
          {speed}×
        </button>
      </header>
      <div className="bs-fx ground" aria-hidden>
        {fx
          .filter(f => f.ground)
          .map(f => (
            <FxView key={f.id} f={f} />
          ))}
      </div>
      <section className="bs-field foe" aria-label="Opponent">
        <Plate
          side={1}
          name={theirs.f.nick}
          level={theirs.f.level}
          aff={foeSp.aff}
          hp={theirs.hp}
          max={theirs.f.max.hp}
          sts={disp.st[1]}
          ward={disp.ward[1]}
          team={reserve(1)}
          first={order === 'them' ? 'Acts first' : undefined}
          shown={ready && options.battleHints ? threats(st, seen) : undefined}
          hit={ready && hint?.use.ok && hint.fc.max > 0 ? [hint.fc.min, hint.fc.max] : undefined}
        />
        <div
          className="bs-stage"
          style={{ ['--bind' as string]: FX_COLOR(foeSp.aff) }}
          data-bind={bound ?? undefined}
          data-motion={motionOf(foe.species, foeSp.family)}
          data-action={stageAction(anim, 1, !!disp.fainted[1][disp.active[1]])}
          data-testid="stage-foe"
          ref={e => {
            stageRef.current[1] = e;
          }}
        >
          <div className="bs-shadow" />
          <RigCreature
            key={`${foe.species}:${lastBeat.current[1]}`}
            id={foe.species}
            url={creatureUrl(foe.species)}
            alt={foeSp.name}
            facing="left"
            className="bs-creature bs-fighter foe"
            style={{ ['--sc' as string]: foeSp.scale }}
            action={stageAction(anim, 1, !!disp.fainted[1][disp.active[1]])}
            motion={motionOf(foe.species, foeSp.family)}
            still={stillMotion}
          />
          {pops
            .filter(p => p.side === 1)
            .map(p => (
              <span key={p.id} className={`bs-pop ${p.kind}`}>
                {p.text}
              </span>
            ))}
        </div>
      </section>
      <section className="bs-field me" aria-label="Your creature">
        <div
          className="bs-stage"
          data-motion={motionOf(me.species, mySp.family)}
          data-action={stageAction(anim, 0, !!disp.fainted[0][disp.active[0]])}
          data-testid="stage-me"
          ref={e => {
            stageRef.current[0] = e;
          }}
        >
          <div className="bs-shadow" />
          <RigCreature
            key={`${me.species}:${lastBeat.current[0]}`}
            id={me.species}
            url={creatureUrl(me.species)}
            alt={mySp.name}
            facing="right"
            className="bs-creature bs-fighter me"
            style={{ ['--sc' as string]: mySp.scale }}
            action={stageAction(anim, 0, !!disp.fainted[0][disp.active[0]])}
            motion={motionOf(me.species, mySp.family)}
            still={stillMotion}
          />
          {pops
            .filter(p => p.side === 0)
            .map(p => (
              <span key={p.id} className={`bs-pop ${p.kind}`}>
                {p.text}
              </span>
            ))}
        </div>
        <Plate
          side={0}
          name={mine.f.nick}
          level={mine.f.level}
          aff={mySp.aff}
          hp={mine.hp}
          max={mine.f.max.hp}
          sts={disp.st[0]}
          ward={disp.ward[0]}
          team={reserve(0)}
          first={order === 'you' ? 'Acts first' : order === 'even' ? 'Same speed, either may act first' : undefined}
          energy={disp.energy[0]}
          cost={ready && hint?.use.ok ? hint.fc.cost : 0}
        />
      </section>
      {reveal && (
        <div className="bs-entry" style={{ ['--aff' as string]: FX_COLOR(SPECIES_BY_ID[star].aff) }} onClick={endReveal}>
          <img src={paintingUrl(star) ?? ''} alt="" draggable={false} />
          <div className="bs-entry-t" data-testid="bs-echo-reveal">
            <small>{ace ? 'Guardian' : 'Legendary Echo'}</small>
            <b>{SPECIES_BY_ID[star].name}</b>
            {!st.rules.wild && <span>{ace ? OPPONENTS.find(o => o.name === title)?.title : title}</span>}
          </div>
        </div>
      )}
      {cut && (
        <div
          key={cut.id}
          className={`bs-cut ${cut.side ? 'foe' : 'me'}`}
          style={{ ['--aff' as string]: FX_COLOR(SPECIES_BY_ID[cut.species].aff), ['--t' as string]: `${(1250 * unit) / 780}ms` }}
          aria-hidden
        >
          <span className="bs-cut-band">
            <img src={paintingUrl(cut.species) ?? ''} alt="" draggable={false} />
          </span>
          <span className="bs-cut-t">
            <small>{cut.sub}</small>
            <b>{cut.title}</b>
          </span>
        </div>
      )}
      <div className="bs-fx" aria-hidden>
        {fx
          .filter(f => !f.ground)
          .map(f => (
            <FxView key={f.id} f={f} />
          ))}
      </div>
      <div className="bs-narr" role="status" aria-live="polite" data-testid="bs-line">
        {line}
      </div>
      {shown && (
        <aside className="bs-log" aria-label="Battle log">
          <header>
            <b>Battle log</b>
            <button type="button" onClick={() => setShown(false)} aria-label="Close log">
              ✕
            </button>
          </header>
          <div className="bs-log-body" ref={logRef}>
            {log.length === 0 && <p className="empty">Nothing has happened yet.</p>}
            {log.slice(-30).map((l, i, a) => (
              <p key={i} className={i === a.length - 1 ? 'new' : ''}>
                {l}
              </p>
            ))}
          </div>
        </aside>
      )}
      <footer role="group" className="bs-dock" aria-label="Commands" data-ready={ready || undefined}>
        <MoveCards commands={commands} playback={playback} stage={stage} options={options} />
        <Acts stage={stage} playback={playback} commands={commands} canBind={canBind} />
      </footer>
      <SwitchSheet stage={stage} playback={playback} options={options} />
      <BagSheet stage={stage} commands={commands} playback={playback} />
      <BindSheet stage={stage} commands={commands} playback={playback} />
    </main>
  );
}
