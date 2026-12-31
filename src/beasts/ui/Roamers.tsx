/** The wild creatures and the tracks on the map. Places change every frame and are written straight to the elements; only a change of mood draws anew. */
import type { RefObject } from 'react';
import type { Journal } from '../core/progress';
import { TRACKS } from '../core/hunt';
import { SPECIES_BY_ID } from '../content/species';
import { fieldOf, packName, type Roamer } from '../world/roam';
import { MAP_H, MAP_W, depthScale } from '../world/walk';
import type { Roam } from './root/useRoam';
import { AFF_COLOR, CreatureImg, bArt } from './kit';

/** realms that share the plants of a neighbour */
const BRUSH: Partial<Record<string, string>> = { haven: 'canopy', heart: 'rift' };

export type RoamEls = Map<number, HTMLElement>;
/** Puts every creature where it is now. */
export function placeRoamers(list: Roamer[], els: RoamEls, keeper: { x: number; y: number }, sneaking: boolean) {
  const far = (r: Roamer) => Math.hypot(r.at.x - keeper.x, r.at.y - keeper.y),
    nearest = list.reduce<Roamer | null>((a, r) => (!a || far(r) < far(a) ? r : a), null);
  for (const r of list) {
    const el = els.get(r.id);
    if (!el) continue;
    const d = far(r);
    el.style.left = `${(r.at.x / MAP_W) * 100}%`;
    el.style.top = `${(r.at.y / MAP_H) * 100}%`;
    el.style.zIndex = String(10 + Math.round(r.at.y / 20));
    el.style.setProperty('--dir', `${r.dir}rad`);
    el.style.setProperty('--k', String(depthScale(r.at.y, 1.1, 0.8)));
    el.style.setProperty('--heed', String(r.heed));
    el.dataset.flip = Math.cos(r.dir) < 0 ? '1' : '';
    const tag = els.get(-r.id);
    if (tag) {
      tag.style.left = el.style.left;
      tag.style.top = el.style.top;
      tag.dataset.close = r === nearest && d < 240 ? '1' : '';
    }
    el.dataset.cone = sneaking && d < 420 && r.mode !== 'sleep' && r.mode !== 'chase' && r.mode !== 'flee' ? '1' : '';
  }
}
export function Roamers({ roam, journal, els }: { roam: Roam; journal: Journal; els: RefObject<RoamEls> }) {
  const f = fieldOf(journal.team),
    trail = roam.trail(),
    open = trail && trail.step < TRACKS ? trail.at[trail.step] : null;
  return (
    <>
      {open && (
        <span
          className={`bs-track ${f.tracker ? 'clear' : ''}`}
          style={{ left: `${(open.x / MAP_W) * 100}%`, top: `${(open.y / MAP_H) * 100}%` }}
          data-testid="bs-track"
          aria-hidden="true"
        >
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      {roam.list().map(r => {
        const sp = SPECIES_BY_ID[r.foes[0].species],
          masked = r.hidden && !f.tracker && r.mode !== 'chase' && r.mode !== 'flee';
        return (
          <div
            key={r.id}
            ref={e => {
              if (e) els.current.set(r.id, e);
              else els.current.delete(r.id);
            }}
            className={`bs-roam m-${r.mode} ${r.hunt ? 'hunt' : ''} ${masked ? 'masked' : ''} ${r.foes.length > 1 ? 'two' : ''}`}
            style={{ ['--aff' as string]: AFF_COLOR[sp.aff] }}
            data-testid="bs-roam"
            data-mode={r.mode}
            data-id={r.id}
            aria-hidden="true"
          >
            <s className="cone" />
            <i className="shade" />
            {masked ? (
              <span className="rustle">
                <img src={bArt(`ui/brush_${BRUSH[journal.zone] ?? journal.zone}.webp`)} alt="" draggable={false} />
              </span>
            ) : (
              <span className="body">
                {r.foes.map((c, n) => (
                  <span key={n} style={{ ['--sc' as string]: SPECIES_BY_ID[c.species].scale * (r.hunt ? 1.35 : 1) }}>
                    <CreatureImg id={c.species} rare={c.rare} className={c.rare ? 'rare' : ''} />
                  </span>
                ))}
              </span>
            )}
            <em className="mood">
              {r.mode === 'notice' || r.mode === 'chase' ? '!' : r.mode === 'sleep' ? 'z z' : r.mode === 'tired' ? '…' : ''}
            </em>
            <span className="heed" />
          </div>
        );
      })}
      {roam.list().map(r => {
        const masked = r.hidden && !f.tracker && r.mode !== 'chase' && r.mode !== 'flee',
          fresh = r.foes.some(c => !journal.owned[c.species]);
        return (
          <b
            key={r.id}
            ref={e => {
              if (e) els.current.set(-r.id, e);
              else els.current.delete(-r.id);
            }}
            className={`bs-roam-tag ${r.hunt ? 'hunt' : ''}`}
            style={{ ['--aff' as string]: AFF_COLOR[SPECIES_BY_ID[r.foes[0].species].aff] }}
            aria-hidden="true"
          >
            {masked ? 'Something rustles' : packName(r.foes)}
            <small>
              Lv {r.foes.map(c => c.level).join(' and ')}
              {!masked && fresh ? ' · new' : ''}
            </small>
          </b>
        );
      })}
    </>
  );
}
