/** Two questions the party page asks when there is no room left: who makes way in the team, and which technique is forgotten for now. */
import type { Creature } from '../core/types';
import { SPECIES_BY_ID } from '../content/species';
import { MOVE } from '../content/moves';
import { maxHp, statsFor } from '../core/stats';
import { AffIcon, Btn, CreatureImg, Modal, nameOf } from './kit';
import { affVar, walk } from './Page';
import { STAT_NAMES } from './words';

const stats = (c: Creature) => statsFor(SPECIES_BY_ID[c.species], c.level);
export function SwapChoice({
  c,
  team,
  onPick,
  onClose,
}: {
  c: Creature;
  team: Creature[];
  onPick: (uid: string) => void;
  onClose: () => void;
}) {
  const mine = stats(c);
  return (
    <Modal title={`Who makes way for ${nameOf(c)}?`} wide onClose={onClose} actions={<Btn onClick={onClose}>Cancel</Btn>}>
      <p className="bm-ask-note">
        The numbers show what your team gains or loses. The other one waits in storage with everything it has learned.
      </p>
      <div className="bm-makeway" onKeyDown={walk}>
        {team.map((x, i) => {
          const now = stats(x),
            alone = c.hp <= 0 && !team.some(y => y.uid !== x.uid && y.hp > 0);
          return (
            <button
              key={x.uid}
              type="button"
              style={affVar(x.species)}
              disabled={alone}
              title={alone ? 'Someone in the team has to stand.' : undefined}
              onClick={() => onPick(x.uid)}
              data-testid={`swap-${i}`}
              data-pad-default={i === 0 ? '' : undefined}
            >
              <CreatureImg id={x.species} rare={x.rare} />
              <span>
                <b>{nameOf(x)}</b>
                <small>
                  Level {x.level}, {x.hp <= 0 ? 'fallen' : `${x.hp} of ${maxHp(x)} health`}
                </small>
              </span>
              <dl>
                {STAT_NAMES.map(([k, n]) => {
                  const d = mine[k] - now[k];
                  return (
                    <div key={k} className={d > 0 ? 'up' : d < 0 ? 'less' : ''}>
                      <dt>{n}</dt>
                      <dd>{d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '='}</dd>
                    </div>
                  );
                })}
              </dl>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
export function TeachChoice({
  c,
  move,
  onPick,
  onClose,
}: {
  c: Creature;
  move: string;
  onPick: (slot: number) => void;
  onClose: () => void;
}) {
  const line = (id: string) => (
    <>
      <AffIcon a={MOVE[id].aff} size={24} />
      <span>
        <b>{MOVE[id].name}</b>
        <small>{MOVE[id].text}</small>
      </span>
      <em>
        {MOVE[id].cat === 'status' ? 'Support' : MOVE[id].power}
        <small>{MOVE[id].cost} energy</small>
      </em>
    </>
  );
  return (
    <Modal title={`Which technique makes way for ${MOVE[move].name}?`} onClose={onClose} actions={<Btn onClick={onClose}>Cancel</Btn>}>
      <div className="bm-forget new">{line(move)}</div>
      <p className="bm-ask-note">Nothing is lost: {nameOf(c)} still knows the old one, and you can bring it back here.</p>
      <div className="bm-forgets" onKeyDown={walk}>
        {c.moves.map((id, i) => (
          <button
            key={id}
            type="button"
            className="bm-forget"
            onClick={() => onPick(i)}
            data-testid={`forget-${i}`}
            data-pad-default={i === 0 ? '' : undefined}
          >
            {line(id)}
          </button>
        ))}
      </div>
    </Modal>
  );
}
