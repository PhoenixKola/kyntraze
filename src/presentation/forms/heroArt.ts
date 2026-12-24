import { ASSET_BASE } from '../../app/assetBase';
import { formArtUrl, formIdOf } from './forms';

const STANDING = new Set(['kai', 'ren', 'sora', 'vex', 'astra']);
/** The largest painting there is of a hero: the form's own, or the standing figure. None for a hero nobody has painted yet. */
export function heroPainting(hero: string, form = 0): { src: string; className: string } | undefined {
  const id = formIdOf(hero, form);
  if (id) return { src: `${ASSET_BASE}${formArtUrl(id, 'hero').slice(1)}`, className: 'form' };
  return STANDING.has(hero) ? { src: `${ASSET_BASE}art/arena/star/${hero}.webp`, className: 'stand' } : undefined;
}
