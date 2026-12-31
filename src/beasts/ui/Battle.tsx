/** Battle screen. The engine resolves a whole turn at once; this component replays its typed events one by one so health, energy and statuses move the way the player sees them. */
import type { BattleNet } from './battle/shared';
import { Acts, MoveCards, Resonance } from './battle/BattleDock';
import { BattleLog } from './battle/BattleLog';
import { BattleUnit } from './battle/BattleUnit';
import { BeatPrompt } from './battle/BeatRing';
import { useCommands } from './battle/useCommands';
import { BindSheet, SwitchSheet, BagSheet } from './battle/BattleSheets';
import { openingOf, useBattleStage } from './battle/useBattleStage';
import { useBeat } from './battle/useBeat';
import { usePlayback } from './battle/usePlayback';
import { type Mood, Countdown } from './battleDisplay';
import { FxView, FX_COLOR } from './battleFx';
import type { BattleState, Slot } from '../core/battle';
import { BOSS } from '../content/bosses';
import { SPECIES_BY_ID } from '../content/species';
import { OPPONENTS } from '../content/opponents';
import type { Options } from '../core/progress';
import { CreatureImg, bArt, paintingUrl } from './kit';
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
    reveal,
    star,
    endReveal,
    cut,
    unit,
    line,
    log,
    combo,
    orders,
  } = stage;
  const beats = useBeat(),
    playback = usePlayback({ stage, beats, options, onDone, net, seed, onItemsChange });
  const commands = useCommands({ stage, playback, canBind, seed, online: !!net });
  const { cam, reserve, ready } = commands,
    pairs = disp.active[0].length > 1 || disp.active[1].length > 1,
    lead = st.sides[1].fighters[disp.active[1][0]],
    boss = lead.boss && BOSS[lead.boss.id];
  return (
    <main
      ref={rootRef}
      className={`bs-battle mood-${mood} ${shake.n ? `shake-${shake.n}-${shake.k % 2}` : ''}`}
      data-testid="bs-battle"
      data-turn={disp.turn}
      data-phase={st.phase}
      data-pairs={pairs || undefined}
      data-beat={beats.beat ? '' : undefined}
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
                ? `Wild · ${lead.rare ? 'rare colour' : owned ? 'already bound' : 'not bound yet'}`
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
        <button
          type="button"
          className="bs-mini"
          onClick={() => setShown(!shown)}
          aria-pressed={shown}
          aria-keyshortcuts="L"
          data-testid="bs-log-btn"
        >
          Log <kbd>L</kbd>
        </button>
        {([0, 1] as const).map(
          side =>
            disp.u[side].length > 1 && (
              <span key={side} role="img" className={`bs-pips ${side ? 'foe' : 'me'}`} aria-label={side ? 'Opponent team' : 'Your team'}>
                {reserve(side).map(r => (
                  <i key={r.i} className={r.down ? 'down' : r.active ? 'on' : ''} />
                ))}
              </span>
            ),
        )}
        {st.sides[1].skill >= 2 && !net && disp.res[1] > 0 && (
          <span
            className={`bs-foeres ${disp.res[1] >= 100 ? 'full' : ''}`}
            title="The opponent’s resonance. When it is full they can strike as one."
          >
            <small>Their resonance</small>
            <b>{disp.res[1]}</b>
          </span>
        )}
        <span className="bs-spacer" />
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
      {([1, 0] as const).map(side => (
        <section
          key={side}
          className={`bs-field ${side ? 'foe' : 'me'}`}
          data-n={disp.active[side].length}
          aria-label={side ? 'Opponent' : 'Your creatures'}
        >
          {disp.active[side].map((_, place) => (
            <BattleUnit
              key={place}
              side={side}
              place={place as Slot}
              stage={stage}
              commands={commands}
              options={options}
              beat={beats.beat}
              lead={beats.lead}
              pairs={pairs}
            />
          ))}
        </section>
      ))}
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
      {combo && (
        <div key={combo.id} className={`bs-combo ${combo.joint ? 'joint' : ''}`} role="status" data-testid="bs-combo">
          <b>{combo.name}</b>
          <small>{combo.text}</small>
        </div>
      )}
      {boss && !reveal && ready && st.turn === 1 && (
        <p className="bs-rule" data-testid="bs-rule">
          {boss.rule}
        </p>
      )}
      <BeatPrompt api={beats} />
      <div className="bs-narr" role="status" aria-live="polite" data-testid="bs-line">
        {line}
      </div>
      {shown && <BattleLog rows={log} opening={openingOf(start, true)} onClose={() => setShown(false)} />}
      <footer role="group" className="bs-dock" aria-label="Commands" data-ready={ready || undefined}>
        <Resonance stage={stage} commands={commands} />
        {pairs && ready && (
          <div className="bs-turnof" data-testid="bs-turnof">
            <CreatureImg id={commands.me.species} rare={commands.me.rare} />
            <b>{commands.me.nick}</b>
            {orders.length > 0 && (
              <button type="button" onClick={playback.undo} data-testid="act-undo">
                <kbd>Z</kbd> Back
              </button>
            )}
          </div>
        )}
        <MoveCards commands={commands} playback={playback} stage={stage} options={options} />
        <Acts stage={stage} playback={playback} commands={commands} />
      </footer>
      <SwitchSheet stage={stage} playback={playback} options={options} commands={commands} />
      <BagSheet stage={stage} commands={commands} playback={playback} />
      <BindSheet stage={stage} commands={commands} playback={playback} />
    </main>
  );
}
