/** Rare colours: the creature's own picture with its hues turned, made once per species and kept, so the rig, the lists and the field all draw the same picture. */
import { useEffect, useState } from 'react';
import { SPECIES_BY_ID } from '../content/species';
import type { Affinity } from '../core/types';
import { creatureUrl } from './creatureUrl';

const TURN: Record<Affinity, number> = { flame: 180, tide: 120, verdant: 300, stone: 240, storm: 120, umbral: 120 };
const made = new Map<string, string>(),
  making = new Map<string, Promise<string>>();
export function rareUrl(id: string): Promise<string> {
  const known = making.get(id);
  if (known) return known;
  const plain = creatureUrl(id),
    p = (async () => {
      const im = new Image();
      im.src = plain;
      await im.decode();
      const c = document.createElement('canvas'),
        g = c.getContext('2d')!;
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      g.filter = `hue-rotate(${TURN[SPECIES_BY_ID[id].aff]}deg)`;
      g.drawImage(im, 0, 0);
      const blob = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/webp', 0.95));
      return blob ? URL.createObjectURL(blob) : plain;
    })().catch(() => {
      making.delete(id);
      return plain;
    });
  making.set(id, p);
  void p.then(u => made.set(id, u));
  return p;
}
/** the picture to draw; `null` for the moment a rare one is still being made */
export function useCreatureUrl(id: string, rare = false): string | null {
  const [, seen] = useState('');
  useEffect(() => {
    let live = true;
    if (rare && !made.has(id)) void rareUrl(id).then(u => live && seen(u));
    return () => {
      live = false;
    };
  }, [id, rare]);
  return rare ? (made.get(id) ?? null) : creatureUrl(id);
}
