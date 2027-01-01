import { box } from './shared';
import { CARD } from '../../content/cards';
import { YOU } from '../../presentation/controller';
import { CARD_H, CARD_W, cardAt } from '../../presentation/layout';
import { CardArt } from '../Card';
import { Ic } from '../Kit';
import { tableArt } from '../TablePieces';
import type { Duel } from './useDuel';
import type { Reading } from './useReading';
import type { Choices } from './useChoices';
import type { Dragging } from './useDragging';
/** A button, bars and marks over every figure on the table. */
export function UnitPlates({ duel, reading, choice, dragging }: { duel: Duel; reading: Reading; choice: Choices; dragging: Dragging }) {
  const { units, sel, view, setInspect, setLook } = duel;
  const { forecastNow, lanes, title, marksOf, aimedAt } = reading;
  const { targetChoices, ready, pickUnit } = choice;
  const { take } = dragging;
  return units.map(x => {
    const at = cardAt(x.owner, x.slot),
      s = at.scale,
      ref = `u:${x.iid}`,
      tag = forecastNow?.tags.get(x.iid);
    const cls = [
      x.owner === YOU ? 'you' : 'them',
      targetChoices.includes(ref) ? 'targetable' : '',
      sel?.kind === 'card' && sel.targets.includes(ref) ? 'targeted' : '',
      sel?.kind === 'attack' && ready.includes(x.iid) && x.owner === YOU ? (sel.ids.includes(x.iid) ? 'attacker' : 'targetable') : '',
      lanes.some(l => l.attacker === x.iid) ? 'attacker' : '',
      lanes.some(l => l.blocker === x.iid) ? 'blocker' : '',
      sel?.kind === 'block' && sel.pick === x.iid ? 'targeted' : '',
      sel?.kind === 'block' && ((x.owner === YOU && !x.exhausted) || view.attack?.lanes.some(l => l.attacker === x.iid))
        ? 'targetable'
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <div key={x.iid} className="lg-u away" data-iid={x.iid}>
        <button
          type="button"
          className={`lg-unit ${cls}`}
          style={box(at.x, at.y, (CARD_W + 4) * s, (CARD_H + 4) * s)}
          onPointerDown={x.owner === YOU ? take('unit', x.iid) : undefined}
          data-drop={ref}
          data-hold
          onClick={() => pickUnit(x)}
          onContextMenu={e => {
            e.preventDefault();
            setLook({ id: x.def, unit: x });
          }}
          onMouseEnter={() => setInspect({ card: x.def, unit: x })}
          onMouseLeave={() => setInspect(null)}
          onFocus={() => setInspect({ card: x.def, unit: x })}
          aria-label={title(x)}
          data-testid={`lg-unit-${x.owner}-${x.slot}`}
          data-card={x.card}
          data-form={x.def}
        />
        <span className={`lg-badge ${x.owner === YOU ? 'you' : 'them'}`} style={box(at.x, at.y + 57 * s, 116 * s, 34)} aria-hidden="true">
          <b className="lg-atk" data-testid={`lg-atk-${x.owner}-${x.slot}`}>
            {x.attack}
          </b>
          <span
            className={`lg-marks ${Object.keys(x.keywords).length + marksOf(x).length + (x.guard ? 1 : 0) + (x.overdrive ? 1 : 0) + (x.exhausted ? 1 : 0) + (x.relic ? 1 : 0) > 2 ? 'many' : ''}`}
          >
            {x.keywords.barrier && (
              <i className="barrier" title="Barrier">
                <Ic n="st_barrier" />
              </i>
            )}
            {x.keywords.ward && (
              <i className="ward" title="Ward">
                <Ic n="st_ward" />
              </i>
            )}
            {x.keywords.breach && (
              <i className="breach" title="Breach">
                <Ic n="st_breach" />
              </i>
            )}
            {x.guard > 0 && (
              <i className="guard" title={`Guard ${x.guard}`}>
                <Ic n="st_guard" />
                <b>{x.guard}</b>
              </i>
            )}
            {x.marks.brand && (
              <i className="brand" title={`Ash Brand ${x.marks.brand}`}>
                <Ic n="st_ash" />
                <b>{x.marks.brand}</b>
              </i>
            )}
            {x.marks.trace && (
              <i className="trace" title={`Star Trace ${x.marks.trace}`}>
                <Ic n="st_trace" />
                <b>{x.marks.trace}</b>
              </i>
            )}
            {x.marks.oath && (
              <i className="oath" title={`Oath Mark ${x.marks.oath}`}>
                <Ic n="st_oath" />
                <b>{x.marks.oath}</b>
              </i>
            )}
            {x.marks.weight && (
              <i className="weight" title={`Gravity Weight ${x.marks.weight}`}>
                <Ic n="st_weight" />
                <b>{x.marks.weight}</b>
              </i>
            )}
            {x.overdrive && (
              <i className="od" title="Overdrive">
                <Ic n="st_overdrive" />
              </i>
            )}
            {x.exhausted && (
              <i className="tired" title="Exhausted">
                <Ic n="st_tired" />
              </i>
            )}
            {x.relic && (
              <i className="relic" title={CARD[x.relic.card].name}>
                <Ic n="st_relic" />
              </i>
            )}
          </span>
          <b
            className={`lg-hp ${x.health < x.maxHealth ? 'hurt' : ''} ${tag?.hurt ? 'will' : ''}`}
            data-testid={`lg-hp-${x.owner}-${x.slot}`}
            data-after={tag?.hurt ? Math.max(0, tag.after ?? x.health - tag.hurt) : undefined}
          >
            <span key={x.health}>{Math.max(0, x.health)}</span>
          </b>
        </span>
        {tag && (
          <span
            className={`lg-tag ${tag.falls ? 'falls' : tag.hurt > 0 ? '' : tag.hurt < 0 ? 'gain' : 'safe'}`}
            style={box(at.x, at.y, CARD_W * s, CARD_H * s)}
            title={
              tag.falls
                ? 'Will be destroyed'
                : tag.leaves
                  ? 'Will leave the table'
                  : tag.hurt > 0
                    ? `Will lose ${tag.hurt} health`
                    : tag.hurt < 0
                      ? `Will gain ${-tag.hurt} health`
                      : 'Takes no damage'
            }
          >
            {tag.falls && <img src={tableArt('tb_skull')} alt="" draggable={false} />}
            <em>{tag.leaves ? '↩' : tag.hurt > 0 ? `−${tag.hurt}` : tag.hurt < 0 ? `+${-tag.hurt}` : '0'}</em>
          </span>
        )}
        {aimedAt(x).length > 0 && (
          <span
            className="lg-aimed"
            style={box(at.x, at.y, CARD_W * s, CARD_H * s)}
            aria-hidden="true"
            data-testid={`lg-aimed-${x.owner}-${x.slot}`}
          >
            {aimedAt(x).map(i => (
              <i key={i.id} className={i.side === YOU ? 'you' : 'them'}>
                <CardArt card={i.inst.card} />
              </i>
            ))}
          </span>
        )}
      </div>
    );
  });
}
