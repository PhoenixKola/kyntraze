import type { TableInput } from './useTableInput';
import type { Actions } from './useActions';
import { openPlaces } from '../../core/fill';
import { supplyOf } from '../../core/supply';
import { canEquip, cap, fielded, sellValueFor, xpToNext, RULES } from '../../core/match';
import { UNIT } from '../../content/units';
import { RELIC } from '../../content/relics';
import { Btn, Ico, Portrait, Stars, Tip } from '../kit';
import { ShopGallery } from '../Shop';
import { RelicIcon } from '../Items';
import { TIER } from '../data';
import { togglePlan } from '../../save/save';
import type { TableState } from './useTableState';
import type { Fight } from './useFight';
import type { Board } from './useBoard';
import type { OnlineTable } from './useOnlineTable';
import type { TableView } from './useTableView';
/** Aether, level, training, reroll and shop lock. */
export function Economy({ state, shown, actions }: { state: TableState; shown: TableView; actions: Actions }) {
  const { me, aether } = state;
  const { incomeTip, inc, why, xc, rc } = shown;
  const { doXp, doReroll, doLock } = actions;
  return (
    <div role="group" className="cv-econ" aria-label="Economy">
      <div className="cv-aether" data-testid="cv-aether" data-value={me.aether}>
        <Ico n="aether" />
        <b>{aether}</b>
        <Tip text={incomeTip}>
          <button
            type="button"
            className="cv-incbtn"
            data-testid="cv-income-btn"
            aria-label={`Next income: ${inc.sure} guaranteed, ${inc.winBonus} more on a win.`}
          >
            +{inc.sure}
            <small>NEXT</small>
          </button>
        </Tip>
      </div>
      <div className="cv-lvl">
        <b role="img" className="lv" aria-label={`Level ${me.level}`}>
          {me.level}
        </b>
        <div role="group" className="cv-xp" aria-label={`Experience ${me.xp}`} data-testid="cv-xpbar">
          <i style={{ width: me.level >= RULES.maxLevel ? '100%' : `${(me.xp / (me.xp + xpToNext(me))) * 100}%` }} />
          <small>{me.level >= RULES.maxLevel ? 'MAX LEVEL' : `${me.xp} / ${me.xp + xpToNext(me)} XP`}</small>
        </div>
        <span className="units" data-full={fielded(me) >= cap(me) ? '1' : '0'} title="Units on the board">
          <Ico n="combat" />
          <span data-testid="cv-field">
            {fielded(me)}/{cap(me)}
          </span>
        </span>
      </div>
      <div className="cv-acts">
        <Btn
          onClick={doXp}
          why={why(me.level >= RULES.maxLevel ? 'Top level.' : me.aether < xc ? `Need ${xc - me.aether} more Aether` : undefined)}
          data-testid="cv-xp"
          title={`Buy ${RULES.xpBuy} XP for ${xc} Aether (E)`}
        >
          <kbd>E</kbd>TRAIN
          <em>
            <Ico n="aether" />
            {xc}
          </em>
        </Btn>
        <Btn
          onClick={doReroll}
          why={why(me.aether < rc ? `Need ${rc - me.aether} more Aether` : undefined)}
          data-testid="cv-reroll"
          title="Reroll the shop (R)"
        >
          <kbd>R</kbd>REROLL
          <em>
            {rc === 0 ? (
              'FREE'
            ) : (
              <>
                <Ico n="aether" />
                {rc}
              </>
            )}
          </em>
        </Btn>
        <Btn
          className="cv-lockbtn"
          v={me.locked ? 'primary' : 'secondary'}
          onClick={doLock}
          why={why()}
          data-testid="cv-lock"
          aria-pressed={me.locked}
          title="Keep these offers next round (L)"
          aria-label={me.locked ? 'Shop locked' : 'Lock the shop'}
          icon={<Ico n="lock" />}
        />
      </div>
    </div>
  );
}

/** The bench and the shop. */
export function BenchAndShop({
  state,
  input,
  board,
  shown,
  actions,
  online,
}: {
  state: TableState;
  online: OnlineTable;
  input: TableInput;
  board: Board;
  shown: TableView;
  actions: Actions;
}) {
  const { me, benchRefs, sel, drag, rdrag, relicSel, m, phase, shopRefs, layout } = state;
  const { clickBench, startDrag } = input;
  const { scoutSeat } = board;
  const { pend, costFail } = shown;
  const { doBuy } = actions;
  const free = phase === 'prep' && !scoutSeat && !pend && !(state.on && online.readyOn) ? openPlaces(m, 0) : 0;
  return (
    <div className="cv-mid">
      <div className="cv-bench" role="group" aria-label="Bench">
        {me.bench.map((uid, i) => {
          const pc = uid !== null ? me.pieces[uid] : null;
          return (
            <div
              key={i}
              ref={el => {
                benchRefs.current[i] = el;
              }}
              className={`cv-slot ${pc ? 'has' : ''} ${pc && uid === sel ? 'sel' : ''} ${pc && uid === drag?.uid ? 'held' : ''} ${pc && relicSel !== null ? (canEquip(m, 0, relicSel, uid!).ok ? 'wears' : 'cannot') : ''} ${pc && uid === rdrag?.uid ? 'over' : ''} ${pc ? `tier-${UNIT[pc.def].tier}` : ''}`}
              style={pc ? { ['--tier' as string]: TIER[UNIT[pc.def].tier].c } : undefined}
              data-bench={i}
              data-testid={`cv-bench-${i}`}
            >
              <button
                type="button"
                aria-label={
                  pc
                    ? `Bench ${i + 1}: ${UNIT[pc.def].name}, rank ${pc.rank}${pc.gear.length ? `, ${pc.gear.length} relics` : ''}${uid === sel ? ', selected' : ''}`
                    : `Bench slot ${i + 1}, empty`
                }
                aria-pressed={pc ? uid === sel : undefined}
                onClick={() => clickBench(i)}
                onPointerDown={e => {
                  if (uid !== null) startDrag(e, uid);
                }}
              >
                {pc ? (
                  <>
                    <Portrait def={pc.def} wide />
                    <Stars rank={pc.rank} />
                    {pc.gear.length > 0 && (
                      <span className="gear" aria-hidden="true">
                        {pc.gear.map(g => (
                          <RelicIcon key={g} id={RELIC[m.relics[g]].id} />
                        ))}
                      </span>
                    )}
                  </>
                ) : null}
              </button>
            </div>
          );
        })}
      </div>
      {phase === 'prep' && !drag && !scoutSeat && (state.sale || free > 0) && (
        <div className="cv-quick">
          {state.sale && (
            <button type="button" className="cv-undo" onClick={actions.doUndo} data-testid="cv-undo-sale">
              <kbd>Z</kbd>
              Take back {state.sale.name}
            </button>
          )}
          {free > 0 && (
            <button type="button" className="cv-undo fill" onClick={actions.doFill} data-testid="cv-fill">
              <kbd>F</kbd>
              Field {free === 1 ? 'a unit' : `${free} units`}
            </button>
          )}
        </div>
      )}
      <div className="cv-shopwrap" data-sell="" data-sellable={drag ? '1' : '0'}>
        {drag && me.pieces[drag.uid] && (
          <div className="cv-selldrop" data-testid="cv-selldrop">
            DROP HERE TO SELL <b>+{sellValueFor(me, me.pieces[drag.uid])}</b>
          </div>
        )}
        <ShopGallery
          s={me}
          supply={def => supplyOf(m, 0, def)}
          phase={scoutSeat ? 'locked' : phase}
          pending={!!pend}
          onBuy={doBuy}
          refs={shopRefs}
          compact={layout.compact}
          afford={costFail}
          plan={state.settings.plan}
          onPlan={def => state.onSettings({ ...state.settings, plan: togglePlan(state.settings.plan, def) })}
        />
      </div>
    </div>
  );
}

/** Ready, fight controls and watching on. */
export function GoButtons({
  state,
  bout,
  board,
  online,
  shown,
}: {
  state: TableState;
  bout: Fight;
  board: Board;
  online: OnlineTable;
  shown: TableView;
}) {
  const { phase, on, me, paused, scene, setPaused, speed, setSpeed, onSettings, settings, setMenu, m, onExit } = state;
  const { ready, stepWatch, skipToEnd } = bout;
  const { scoutSeat } = board;
  const { away, readyOn, played, H } = online;
  const { readyCount, humanCount } = shown;
  return (
    <div className="cv-go">
      {phase === 'prep' && (
        <Btn
          v="primary"
          className="cv-ready"
          onClick={ready}
          data-testid="cv-ready"
          data-pad-default
          title="Lock your formation and fight (G)"
          why={scoutSeat ? 'Return to your board first.' : away ? 'A bot is playing your seat.' : undefined}
          aria-pressed={on ? readyOn : undefined}
        >
          {on && readyOn ? 'READY ✓' : 'READY'}
          <small>
            {on ? (
              <>
                <span className="fl">{readyOn ? 'TAP TO CANCEL' : `${fielded(me)}/${cap(me)} FIELDED`} · </span>
                {readyCount}/{humanCount} READY
              </>
            ) : Object.keys(me.board).length === 0 ? (
              'NO UNITS FIELDED'
            ) : (
              `${fielded(me)}/${cap(me)} FIELDED`
            )}
          </small>
        </Btn>
      )}
      {phase === 'locked' && (
        <div className="cv-wait" data-testid="cv-locked">
          FORMATIONS LOCKED
        </div>
      )}
      {on && phase === 'combat' && (
        <div className="cv-wait" data-testid="cv-live">
          {played > 0 && played === H.current.fightRound ? 'WAITING FOR THE OTHER FIGHTS' : 'LIVE · 1×'}
        </div>
      )}
      {(phase === 'replay' || (phase === 'combat' && !on)) && (
        <div className="cv-ctl">
          <Btn
            onClick={() => {
              const pp = !paused;
              scene?.pause(pp);
              setPaused(pp);
            }}
            data-testid="cv-ctl-pause"
          >
            {paused ? 'RESUME' : 'PAUSE'}
          </Btn>
          <Btn
            onClick={() => {
              const n = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
              setSpeed(n);
              scene?.setSpeed(n);
              onSettings({ ...settings, speed: n });
            }}
            data-testid="cv-ctl-speed"
          >
            SPEED {speed}×
          </Btn>
          <Btn v="quiet" onClick={() => scene?.skip()} data-testid="cv-ctl-skip">
            SKIP
          </Btn>
        </div>
      )}
      {phase === 'result' && <div className="cv-wait">ROUND OVER</div>}
      {phase === 'watch' && (
        <div className="cv-ctl">
          {on ? (
            <>
              <Btn
                v="primary"
                onClick={() => setMenu('board')}
                why={m.history.length === 0 ? 'No round has finished yet.' : undefined}
                data-testid="cv-watch-board"
              >
                LAST ROUND'S FIGHTS
              </Btn>
              <Btn v="quiet" onClick={onExit} data-testid="cv-watch-leave">
                LEAVE TABLE
              </Btn>
            </>
          ) : (
            <>
              <Btn v="primary" onClick={stepWatch} data-testid="cv-watch-next">
                PLAY NEXT ROUND
              </Btn>
              <Btn v="quiet" onClick={skipToEnd} data-testid="cv-watch-skip">
                SKIP TO RESULT
              </Btn>
            </>
          )}
        </div>
      )}
    </div>
  );
}
