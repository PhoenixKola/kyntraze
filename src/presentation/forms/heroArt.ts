import { activeRegistry } from '../../characters/resolve';
import { isPainted } from '../../characters/painted';
import { ASSET_BASE } from '../../app/assetBase';
import { formArtUrl, formIdOf } from './forms';

/** The hero's face for lists and seats, from its package; nothing for an id from an old record that no hero has any more. */
export const heroFace = (hero: string): string | undefined => {
  const portrait = activeRegistry().get(hero)?.portrait;
  return portrait && `${ASSET_BASE}${portrait}`;
};
/** The largest painting there is of a hero: the form's own, or the standing figure. None for a hero nobody has painted yet. */
export function heroPainting(hero: string, form = 0): { src: string; className: string } | undefined {
  const id = formIdOf(hero, form);
  if (id) return { src: `${ASSET_BASE}${formArtUrl(id, 'hero').slice(1)}`, className: 'form' };
  return isPainted(hero) ? { src: `${ASSET_BASE}art/arena/star/${hero}.webp`, className: 'stand' } : undefined;
}
