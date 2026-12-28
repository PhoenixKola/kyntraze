import { useCallback, useEffect, useMemo } from 'react';
import { canEquip, canPlace, isNeutralRound, neutralSpecs } from '../../core/match';
import { mirror, NEAR_CELLS } from '../../core/hex';
import { defOf } from '../../content/units';
import { neutralFor } from '../../content/neutrals';
import type { ViewUnit } from '../../presentation/Actor';
import type { TableState } from './useTableState';
import type { StageApi } from '../Stage';
/** Keeps the painted board in step with the match. */
export function useBoard({ state, api }: { state: TableState; api: StageApi }) {
  const { phase, me, m, scouting, gearOf, scene, sel, hover, cursor, drag, relicSel } = state;
  /* ------------------------------------------------------------------ the board mirrors the match */
  const { setFight } = api;
  useEffect(() => {
    setFight(phase !== 'prep');
  }, [setFight, phase]);
  const pieceView = useCallback(
    (uid: number): ViewUnit => {
      const pc = me.pieces[uid];
      const cell = Number(Object.keys(me.board).find(c => me.board[Number(c)] === uid));
      return { uid, def: pc.def, rank: pc.rank, side: 0, cell, gear: pc.gear.map(i => m.relics[i]) };
    },
    [me, m],
  );
  const onBoard = Object.values(me.board).map(pieceView),
    boardKey = onBoard.map(u => `${u.uid}:${u.cell}:${u.rank}:${u.gear}`).join('|');
  const lead = [...onBoard, ...me.bench.filter(b => b !== null).map(pieceView)].sort(
    (a, b) => b.rank * 10 + defOf(b.def).tier - a.rank * 10 - defOf(a.def).tier,
  )[0];
  const encounter = phase === 'prep' && isNeutralRound(m.round) ? neutralFor(m.round) : null;
  const scoutSeat = scouting !== null && phase === 'prep' ? m.seats[scouting] : null;
  const foeView: ViewUnit[] = scoutSeat
    ? Object.entries(scoutSeat.board).map(([c, u]) => ({
        uid: 100000 + u,
        def: scoutSeat.pieces[u].def,
        rank: scoutSeat.pieces[u].rank,
        side: 1 as const,
        cell: mirror(Number(c)),
        gear: gearOf(u),
      }))
    : encounter
      ? neutralSpecs(encounter).map(x => ({ uid: x.uid, def: x.def, rank: x.rank, side: 1 as const, cell: x.cell }))
      : [];
  const foeKey = foeView.map(u => `${u.uid}:${u.cell}:${u.rank}`).join('|');
  // biome-ignore lint/correctness/useExhaustiveDependencies: the keys stand for the two boards, which are rebuilt every render
  useEffect(() => {
    if (scene && phase === 'prep')
      scene.setUnits([...onBoard, ...foeView], {
        selected: scoutSeat ? null : sel,
      });
  }, [scene, boardKey, sel, phase, foeKey]);
  const benchKey = me.bench.join();
  const live = phase === 'prep' && !scoutSeat;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the match is changed in place; the keys stand for what it reads
  const legal = useMemo(
    () =>
      !live
        ? []
        : relicSel !== null
          ? NEAR_CELLS.filter(c => me.board[c] !== undefined && canEquip(m, 0, relicSel, me.board[c]).ok)
          : sel !== null
            ? NEAR_CELLS.filter(c => canPlace(m, 0, sel, { cell: c }).ok && me.board[c] !== sel)
            : [],
    [sel, relicSel, live, boardKey, me.level, benchKey],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: the match is changed in place; the keys stand for what it reads
  const illegal = useMemo(
    () =>
      sel !== null && relicSel === null && live
        ? NEAR_CELLS.filter(
            c =>
              me.board[c] !== sel &&
              !canPlace(m, 0, sel, { cell: c }).ok &&
              (c === hover || (c === cursor && document.activeElement?.matches('.cv-cellbtn:focus-visible'))),
          )
        : [],
    [sel, relicSel, live, hover, cursor, boardKey, me.level],
  );
  const selCell = sel !== null ? Number(Object.keys(me.board).find(c => me.board[Number(c)] === sel) ?? -1) : -1;
  const reachCell = sel !== null && live ? (drag && legal.includes(hover) ? hover : selCell) : -1,
    reach = reachCell >= 0 && sel !== null && me.pieces[sel] ? { cell: reachCell, r: defOf(me.pieces[sel].def).range } : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: cell and range are the whole of reach
  useEffect(() => {
    scene?.setMarks({
      selected: selCell,
      legal,
      illegal,
      equip: relicSel !== null,
      hover: live ? hover : -1,
      cursor: live && document.activeElement?.matches('.cv-cellbtn:focus-visible') ? cursor : -1,
      range: reach,
    });
  }, [scene, selCell, legal, illegal, relicSel, hover, cursor, live, reach?.cell, reach?.r]);
  return { scoutSeat, live, encounter, lead, onBoard };
}
export type Board = ReturnType<typeof useBoard>;
