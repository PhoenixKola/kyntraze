/** The named creatures: what is said about each, how far its tracks have been read, and what it leaves behind. */
import type { CSSProperties } from 'react';
import { ZONE_BY_ID } from '../content/campaign';
import { HUNTS, type Hunt } from '../content/hunts';
import { CHARM } from '../content/perks';
import { SPECIES_BY_ID } from '../content/species';
import { REST, TRACKS, activeHunt, huntKnown, huntSteps, huntWins } from '../core/hunt';
import type { Journal } from '../core/progress';
import { Coin, CreatureImg } from './kit';
import { charmPic } from './Nature';
import { Book, affVar, mapOf, pic } from './Page';

function Card({ h, j, i }: { h: Hunt; j: Journal; i: number }) {
  const known = huntKnown(j, h),
    won = huntWins(j, h),
    on = activeHunt(j, h.zone),
    steps = huntSteps(j, h),
    rest = (j.flags[`${h.id}_at`] ?? 0) + REST - j.records.battles;
  return (
    <li className={won ? 'got' : known ? 'open' : ''} style={{ '--i': i, ...affVar(h.species) } as CSSProperties} data-testid={h.id}>
      <span className="pic">
        <i style={pic(mapOf(h.zone))} aria-hidden="true" />
        <CreatureImg id={h.species} rare={won > 0} silhouette={!won} />
      </span>
      <span className="say">
        <b>{known ? h.name : 'Nobody speaks of it yet'}</b>
        <small>
          {ZONE_BY_ID[h.zone].name}
          {known ? `, level ${h.level}` : ''}
          {won ? `, ${SPECIES_BY_ID[h.species].name}` : ''}
        </small>
        <q>{known ? h.tale : 'The story has to come further first.'}</q>
        {known && (
          <span className="state">
            {on ? (
              <>
                <span className="paws" role="img" aria-label={`${steps} of ${TRACKS} tracks read`}>
                  {Array.from({ length: TRACKS }, (_, n) => (
                    <i key={n} className={n < steps ? 'on' : ''} />
                  ))}
                </span>
                {steps >= TRACKS ? 'It is near. Go and find it.' : `${steps} of ${TRACKS} tracks read`}
              </>
            ) : (
              `Resting. Fresh tracks after ${rest} more ${rest === 1 ? 'battle' : 'battles'}.`
            )}
          </span>
        )}
      </span>
      {known && (
        <span className={`gift ${won ? 'had' : ''}`} title={CHARM[h.charm].text}>
          <img src={charmPic(h.charm)} alt="" draggable={false} />
          <small>{won ? `Won ${won === 1 ? 'once' : `${won} times`}` : CHARM[h.charm].name}</small>
          <Coin n={h.coins} />
        </span>
      )}
    </li>
  );
}
export function Hunts({ j }: { j: Journal }) {
  return (
    <Book
      turn="hunts"
      className="bm-hunts"
      left={
        <ul>
          {HUNTS.slice(0, 4).map((h, i) => (
            <Card key={h.id} h={h} j={j} i={i} />
          ))}
        </ul>
      }
      right={
        <>
          <ul>
            {HUNTS.slice(4).map((h, i) => (
              <Card key={h.id} h={h} j={j} i={i + 4} />
            ))}
          </ul>
          <p className="how">
            Every realm hides one creature with a name. Walk onto a glowing track to read it and follow where it leads. After the third it
            is near: sneak up from behind, or stand your ground.
          </p>
        </>
      }
    />
  );
}
