import { NEAR_CELLS, colOf, rowOf } from '../../core/hex';
import { UNIT } from '../../content/units';
import type { Board } from './useBoard';
import type { TableState } from './useTableState';
import type { TableInput } from './useTableInput';
/** Your half of the board as buttons over the painted cells. */
export function Cells({ board, state, input }: { board: Board; state: TableState; input: TableInput }) {
  const { live } = board;
  const { proj, me, sel, cursor, relicSel, setHover, setCursor } = state;
  const { clickCell, moveCursor, startDrag } = input;
  return (
    <div className="cv-cells" role="group" aria-label="Your half of the board" data-testid="cv-cells">
      {live &&
        NEAR_CELLS.map(id => {
          const rc2 = proj.rect(id),
            uid = me.board[id],
            pc = uid !== undefined ? me.pieces[uid] : null,
            isSel = uid !== undefined && uid === sel;
          return (
            <button
              key={id}
              type="button"
              data-cell={id}
              data-testid={`cv-cell-${id}`}
              className={`cv-cellbtn ${isSel ? 'sel' : ''} ${pc ? 'has' : ''}`}
              style={{ left: rc2.left, top: rc2.top, width: rc2.width, height: rc2.height, clipPath: rc2.clip }}
              tabIndex={id === cursor ? 0 : -1}
              aria-label={`Row ${rowOf(id) - 3}, column ${colOf(id) + 1}: ${pc ? `${UNIT[pc.def].name}, rank ${pc.rank}${isSel ? ', selected' : ''}${relicSel !== null ? ', press to equip the selected relic' : ''}` : 'empty'}`}
              aria-pressed={pc ? isSel : undefined}
              onClick={() => clickCell(id)}
              onPointerEnter={() => setHover(id)}
              onPointerLeave={() => setHover(h0 => (h0 === id ? -1 : h0))}
              onFocus={() => setCursor(id)}
              onKeyDown={e => moveCursor(e, id)}
              onPointerDown={e => {
                if (uid !== undefined) startDrag(e, uid);
              }}
            />
          );
        })}
    </div>
  );
}
