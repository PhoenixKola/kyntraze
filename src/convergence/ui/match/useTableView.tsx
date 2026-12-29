import { useEffect, useRef } from 'react';
import {
  costOf,
  fieldedDefs,
  incomeBreakdown,
  isNeutralRound,
  rerollCost,
  traitStates,
  xpCostOf,
  RULES,
  pairingsFor,
} from '../../core/match';
import { standings } from '../../core/tournament';
import { neutralFor } from '../../content/neutrals';
import { DOCTRINE } from '../../content/doctrines';
import { Stat, Tip } from '../kit';
import { Meter } from '../Meter';
import { TraitPanel } from '../Traits';
import { ItemsPanel } from '../Items';
import { Inspector } from '../Inspector';
import { cvSfx } from '../../presentation/audio';
import { TRAIT } from '../../content/synergy';
import { defOf } from '../../content/units';
import { doctrineIcon, metalOf, neutralIcon } from '../data';
import { prepSeconds } from '../Trial';
import { ScoutCard, Standings } from '../Standings';
import type { Snap } from '../../core/lessons';
import type { TableState } from './useTableState';
import type { Actions } from './useActions';
import type { Board } from './useBoard';
import type { OnlineTable } from './useOnlineTable';
import type { TableInput } from './useTableInput';
import type { BodyProps } from './shared';
import type { StageApi } from '../Stage';
/** the light of a trait step: bronze, silver, gold, prism */
const METAL_LIGHT = [0xffffff, 0xe2a06c, 0xcfdcf0, 0xffd06a, 0xd5b8ff];
/** Everything the screen derives from the match before it is drawn. */
export function useTableView({
  state,
  actions,
  board,
  online,
  input,
  p,
  api,
}: {
  state: TableState;
  actions: Actions;
  board: Board;
  online: OnlineTable;
  input: TableInput;
  p: BodyProps;
  api: StageApi;
}) {
  const {
    hover,
    me,
    sel,
    phase,
    peek,
    setPeek,
    benchRefs,
    proj,
    stageEl,
    scene,
    m,
    did,
    scouting,
    on,
    settings,
    time,
    paused,
    speed,
    t,
    view,
    session,
    setVersus,
    confirmSell,
    setConfirmSell,
    tape,
    clock,
    versus,
    layout,
    relicSel,
    setRelicSel,
  } = state;
  const { locOfPiece, doSell, doUnequip, scout, doEquip } = actions;
  const { encounter, scoutSeat, live } = board;
  const { loc, marks } = online;
  const { startRelicDrag } = input;
  /* ------------------------------------------------------------------ derived view */
  const hoverUid = hover >= 0 && me.board[hover] !== undefined ? me.board[hover] : null,
    inspUid = sel !== null ? sel : phase === 'prep' ? peek : null;
  // a hovered unit opens its sheet after a short rest, so that crossing the board does not flicker the column
  useEffect(() => {
    const x = setTimeout(() => setPeek(hoverUid), hoverUid === null ? 120 : 380);
    return () => clearTimeout(x);
  }, [hoverUid, setPeek]);
  const spotOf = (uid: number) => {
    const l = locOfPiece(uid);
    if (!l) return null;
    if ('bench' in l) {
      const b = benchRefs.current[l.bench]?.getBoundingClientRect();
      return b ? { x: b.left + b.width / 2, y: b.top } : null;
    }
    const q = proj.cell(l.cell),
      h = stageEl?.getBoundingClientRect();
    return h ? { x: h.left + q.x, y: h.top + q.y - q.s * 0.9 } : null;
  };
  useEffect(() => {
    scene?.setHover(hoverUid);
  }, [scene, hoverUid]);
  const snap: Snap = { m, phase, sel, did: did.current, scouting, won: m.last ? m.last.winner === 0 : null, round: m.round };
  useEffect(() => {
    p.onSnap?.(snap);
  });
  const phaseLabel =
    phase === 'prep'
      ? encounter
        ? 'ENCOUNTER'
        : 'PLANNING'
      : phase === 'locked'
        ? 'LOCKED'
        : phase === 'combat'
          ? 'COMBAT'
          : phase === 'result'
            ? 'RESULT'
            : phase === 'out'
              ? 'ELIMINATED'
              : phase === 'watch'
                ? 'WATCHING'
                : phase === 'replay'
                  ? 'REPLAY'
                  : 'FINISHED';
  const clockOn = on ? true : !!prepSeconds(settings),
    fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
  const timeText = on
    ? phase === 'prep'
      ? fmt(time)
      : phase === 'result'
        ? `NEXT ${time}s`
        : phase === 'combat' || phase === 'locked'
          ? 'LIVE'
          : ''
    : phase === 'prep' && prepSeconds(settings)
      ? `${Math.floor(Math.max(0, time) / 60)}:${String(Math.max(0, time) % 60).padStart(2, '0')}`
      : phase === 'prep'
        ? 'NO LIMIT'
        : phase === 'combat' || phase === 'replay'
          ? paused
            ? 'PAUSED'
            : `${speed}×`
          : '';
  const costFail = (def: string | null) => (def && me.aether < costOf(def) ? `Need ${costOf(def) - me.aether} more Aether` : null);
  const inc = incomeBreakdown(me),
    pend = phase === 'prep' && !scoutSeat ? me.pending[0] : undefined,
    rc = rerollCost(me),
    xc = xpCostOf(me),
    blocked = phase !== 'prep' || !!pend || !!scoutSeat;
  const why = (x?: string) =>
    blocked ? (scoutSeat ? 'Return to your board first.' : pend ? 'Make your choice first.' : 'Combat has started.') : x;
  const pr = !on && t && phase === 'prep' && !isNeutralRound(m.round) ? pairingsFor(m).find(x => x.a === 0 || x.b === 0) : null,
    nextSeat = on
      ? phase === 'prep' && view && view.foe !== null && !view.neutral
        ? loc(view.foe)
        : null
      : pr
        ? pr.a === 0
          ? pr.b
          : pr.a
        : null;
  const rows = t ? standings(t) : [];
  const incomeTip = (
    <ul className="cv-income tip">
      <li>
        <span>Base</span>
        <b>+{inc.base}</b>
      </li>
      <li>
        <span>Interest ({me.aether} Aether)</span>
        <b>+{inc.interest}</b>
      </li>
      {inc.doctrine > 0 && (
        <li>
          <span>Doctrines</span>
          <b>+{inc.doctrine}</b>
        </li>
      )}
      <li>
        <span>Win bonus</span>
        <b>+{inc.winBonus} if you win</b>
      </li>
      <li>
        <span>{inc.streakKind ? `${inc.streakLen} ${inc.streakKind} streak` : 'Streak'}</span>
        <b>{inc.streakIfContinued ? `+${inc.streakIfContinued} if it continues` : 'none yet'}</b>
      </li>
      <li className="sum">
        <span>Guaranteed</span>
        <b>+{inc.sure}</b>
      </li>
    </ul>
  );
  const foeSeat = session.kind === 'lesson' ? m.seats[1] : null;
  useEffect(() => {
    if (phase === 'prep')
      setVersus(
        encounter
          ? { seat: null, name: encounter.name, neutral: encounter.id }
          : nextSeat !== null && t
            ? { seat: nextSeat, name: t.ids[nextSeat].name }
            : null,
      );
  }, [phase, encounter, nextSeat, t, setVersus]);
  const sheet =
    inspUid !== null && !scoutSeat ? (
      <Inspector
        m={m}
        s={me}
        uid={inspUid}
        canAct={live && sel !== null}
        confirm={confirmSell}
        onSell={() => (confirmSell ? doSell(sel!) : setConfirmSell(true))}
        onCancel={() => setConfirmSell(false)}
        onUnequip={doUnequip}
      />
    ) : null;
  const meter =
    tape && (phase === 'combat' || phase === 'replay') ? (
      <Meter
        key={tape.key}
        r={tape.r}
        units={tape.seats}
        clock={clock}
        names={tape.names ?? ['YOU', versus ? versus.name.split(' ')[0].toUpperCase() : 'RIVAL']}
      />
    ) : null;
  const scoutInfo =
    scoutSeat && t ? (
      <ScoutCard
        id={t.ids[scoutSeat.id]}
        level={scoutSeat.level}
        units={Object.keys(scoutSeat.board).length}
        doctrines={scoutSeat.doctrines}
      />
    ) : null;
  const table = (rail: boolean) =>
    t && (
      <Standings
        rows={rows}
        scouting={scouting}
        onScout={scout}
        next={nextSeat}
        canScout={phase === 'prep'}
        compact={layout.tiny || api.size.h < 800}
        rail={rail}
        marks={marks}
      />
    );
  const holdings = (
    <>
      {me.doctrines.length > 0 && (
        <section className="cv-docs" data-testid="cv-doctrines">
          <ul>
            {me.doctrines.map(id => (
              <li key={id}>
                <Tip
                  text={
                    <div className="cv-brief">
                      <strong>{DOCTRINE[id].name}</strong>
                      <p className="cv-note">{DOCTRINE[id].text}</p>
                    </div>
                  }
                >
                  <button type="button" className="cv-doc" aria-label={`${DOCTRINE[id].name}: ${DOCTRINE[id].text}`}>
                    <img src={doctrineIcon(id)} alt="" />
                  </button>
                </Tip>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ItemsPanel m={m} s={me} sel={relicSel} unit={sel ?? hoverUid} onSel={setRelicSel} onEquip={doEquip} drag={startRelicDrag} />
    </>
  );
  const mine = traitStates(me),
    shownTraits = scoutSeat ? traitStates(scoutSeat) : mine,
    nextTraits = phase === 'prep' && !scoutSeat && state.look ? traitStates(me, [...fieldedDefs(me), state.look]) : null,
    traits = <TraitPanel states={shownTraits} next={nextTraits} />,
    traitRail = <TraitPanel states={shownTraits} next={nextTraits} rail />;
  // a trait that has just gained a step lights up everyone who carries it
  const tiers = mine.map(x => `${x.id}:${x.tier}`).join(),
    before = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    const all = traitStates(me),
      now = Object.fromEntries(all.map(x => [x.id, x.tier])),
      was = before.current;
    before.current = now;
    if (!was || phase !== 'prep') return;
    const up = all.filter(x => x.tier >= 0 && x.tier > (was[x.id] ?? -1));
    if (!up.length) return;
    const carriers = Object.values(me.board).filter(uid => {
      const d = defOf(me.pieces[uid].def);
      return up.some(x => x.id === d.origin || x.id === d.role);
    });
    scene?.kindle(carriers, METAL_LIGHT[metalOf(up[0].tier, TRAIT[up[0].id as keyof typeof TRAIT].tiers.length)]);
    cvSfx('trait');
  }, [tiers, phase, scene, me]);
  const rival = (
    <>
      {t
        ? table(false)
        : encounter || (phase !== 'prep' && m.last?.kind === 'neutral' && phase !== 'locked')
          ? (() => {
              const n = encounter ?? neutralFor(m.last!.round)!;
              return (
                <section className="cv-card rival neutral" data-testid="cv-neutral">
                  <h3>NEUTRAL ENCOUNTER</h3>
                  <div className="cv-nrow">
                    <img src={neutralIcon(n.id)} alt="" />
                    <div>
                      <strong>{n.name}</strong>
                      <p className="cv-sub">{n.lesson}</p>
                    </div>
                  </div>
                  <p className="cv-sub">Win for a reward. Lose and you pay {RULES.neutralFail} Integrity.</p>
                </section>
              );
            })()
          : foeSeat && (
              <section className="cv-card rival">
                <h3>{session.kind === 'lesson' ? session.foe.toUpperCase() : 'RIVAL'}</h3>
                <div className="cv-strip">
                  <Stat k="LEVEL" v={foeSeat.level} />
                  <Stat k="WINS" v={foeSeat.wins} />
                </div>
                <p className="cv-sub" data-testid="cv-rival-state">
                  {phase === 'prep'
                    ? 'Preparing a formation…'
                    : `Formation locked · ${Object.keys(foeSeat.board).length}/${foeSeat.level} fielded`}
                </p>
              </section>
            )}
    </>
  );
  const readyN = t ? t.match.seats.filter(s => !s.eliminated && s.id !== 0).length : 0;
  const humansLive = marks ? Object.entries(marks).filter(([i, x]) => x.human && !x.away && !x.off && !m.seats[Number(i)].eliminated) : [],
    humanCount = humansLive.length,
    readyCount = humansLive.filter(([, x]) => x.ready).length;
  const nextName = nextSeat !== null && t ? t.ids[nextSeat].name : null,
    foeSeatNo = versus?.seat ?? null;
  return {
    snap,
    phaseLabel,
    clockOn,
    timeText,
    nextName,
    foeSeatNo,
    readyN,
    foeSeat,
    scoutInfo,
    traits,
    traitRail,
    holdings,
    meter,
    sheet,
    rival,
    table,
    pend,
    incomeTip,
    inc,
    why,
    xc,
    rc,
    costFail,
    readyCount,
    humanCount,
    spotOf,
  };
}
export type TableView = ReturnType<typeof useTableView>;
