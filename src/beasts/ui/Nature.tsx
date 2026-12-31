/** What makes one creature different from the next: the habit of its family, the trait it was born with, the charm it wears and what its bond has given it. */
import { SPECIES_BY_ID } from '../content/species';
import { CHARM, CHARMS, PERK, traitOf } from '../content/perks';
import { bondTier, charmsFree, type Journal } from '../core/progress';
import type { Creature } from '../core/types';
import { Btn, Icon, Modal, bArt, nameOf } from './kit';
import { walk } from './Page';

export const charmPic = (id: string) => bArt(`ui/${id.replace('ch_', 'charm_')}.webp`);
const BONDS = [
  ['bond1', 20],
  ['bond2', 45],
  ['bond3', 75],
] as const;

export function Nature({ c, onCharm }: { c: Creature; onCharm: () => void }) {
  const habit = PERK[SPECIES_BY_ID[c.species].family],
    trait = traitOf(c),
    charm = c.charm ? CHARM[c.charm] : null,
    tier = bondTier(c.bond);
  return (
    <div className="bm-nature" data-testid="nature">
      <dl>
        {habit && (
          <div>
            <dt>
              <small>Family habit</small>
              <b>{habit.name}</b>
            </dt>
            <dd>{habit.text}</dd>
          </div>
        )}
        <div data-testid="nature-trait">
          <dt>
            <small>Trait</small>
            <b>{trait.name}</b>
          </dt>
          <dd>{trait.text}</dd>
        </div>
      </dl>
      <button type="button" className={`worn ${charm ? 'has' : ''}`} onClick={onCharm} data-testid="nature-charm">
        {charm ? <img src={charmPic(charm.id)} alt="" draggable={false} /> : <i aria-hidden="true">+</i>}
        <span>
          <small>Charm</small>
          <b>{charm?.name ?? 'Nothing worn'}</b>
          <span>{charm?.text ?? 'Choose one from your bag.'}</span>
        </span>
      </button>
      <ol aria-label="Bond rewards">
        {BONDS.map(([id, need], i) => (
          <li key={id} className={tier > i ? 'on' : ''}>
            <i>{tier > i ? <Icon n="heart" size={17} /> : need}</i>
            <span>
              <b>{PERK[id].name}</b>
              <small>{PERK[id].text}</small>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
export function CharmChoice({
  c,
  journal,
  onPick,
  onClose,
}: {
  c: Creature;
  journal: Journal;
  onPick: (id: string | null) => void;
  onClose: () => void;
}) {
  const own = CHARMS.filter(x => (journal.charms[x.id] ?? 0) > 0),
    wearer = (id: string) => [...journal.team, ...journal.storage].find(x => x.charm === id && x.uid !== c.uid);
  return (
    <Modal
      title={`A charm for ${nameOf(c)}`}
      wide
      onClose={onClose}
      actions={
        <>
          {c.charm && (
            <Btn onClick={() => onPick(null)} data-testid="charm-off">
              Take it off
            </Btn>
          )}
          <Btn onClick={onClose}>Close</Btn>
        </>
      }
    >
      {own.length ? (
        <ul className="bm-charms" onKeyDown={walk}>
          {own.map(x => {
            const on = c.charm === x.id,
              free = charmsFree(journal, x.id),
              by = free <= 0 && !on ? wearer(x.id) : undefined;
            return (
              <li key={x.id}>
                <button
                  type="button"
                  className={on ? 'on' : ''}
                  aria-pressed={on}
                  aria-disabled={by ? true : undefined}
                  onClick={() => !by && onPick(on ? null : x.id)}
                  data-testid={`charm-${x.id}`}
                >
                  <img src={charmPic(x.id)} alt="" draggable={false} />
                  <span>
                    <b>{x.name}</b>
                    <small>{x.text}</small>
                    <em>{on ? 'Worn now' : by ? `Worn by ${nameOf(by)}` : `${free} free`}</em>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="bm-ask-note">
          You own no charms yet. Brindle sells them in the Haven, guardians leave one behind when they fall, and rare hunts lead to the
          best.
        </p>
      )}
    </Modal>
  );
}
