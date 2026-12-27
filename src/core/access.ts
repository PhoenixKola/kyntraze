/** Reading help that holds in every game at once: larger text and colours for colour-blind players. */
import { browserKV, profileKey, STORES } from './profileStore';
import { saveSlot } from './saveSlot';

export const SIGHTS = ['off', 'protan', 'deutan', 'tritan'] as const;
export type Sight = (typeof SIGHTS)[number];
export interface Access {
  v: 1;
  largeText: boolean;
  sight: Sight;
}
const PLAIN: Access = { v: 1, largeText: false, sight: 'off' };

export function parseAccess(text: string): Access | null {
  const o = JSON.parse(text) as Partial<Access> | null;
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  return { v: 1, largeText: o.largeText === true, sight: SIGHTS.find(s => s === o.sight) ?? 'off' };
}
const slot = saveSlot<Access>({ parse: parseAccess, limit: 1000 });
export const accessKey = () => profileKey(STORES.access);

type M3 = readonly (readonly [number, number, number])[];
/** What each kind of colour blindness sees, in linear light (Machado, Oliveira and Fernandes 2009, full strength). */
export const SEEN: Record<Exclude<Sight, 'off'>, M3> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};
/** Where the part that cannot be seen is moved to: red and green into blue and brightness, blue into red and green. */
const MOVED: Record<Exclude<Sight, 'off'>, M3> = {
  protan: [
    [0, 0, 0],
    [0.7, 1, 0],
    [0.7, 0, 1],
  ],
  deutan: [
    [1, 0.7, 0],
    [0, 0, 0],
    [0, 0.7, 1],
  ],
  tritan: [
    [1, 0, 0.7],
    [0, 1, 0.7],
    [0, 0, 0],
  ],
};
/** The colour change itself. Every row adds up to 1, so white, grey and black stay as they are. */
export function correction(sight: Exclude<Sight, 'off'>): number[][] {
  const seen = SEEN[sight],
    moved = MOVED[sight];
  return [0, 1, 2].map(r =>
    [0, 1, 2].map(c => {
      let v = r === c ? 1 : 0;
      for (let k = 0; k < 3; k++) v += moved[r][k] * ((k === c ? 1 : 0) - seen[k][c]);
      return v;
    }),
  );
}

let now: Access | null = null;
const watchers = new Set<() => void>();
export const access = (): Access => {
  now ??= slot.load(browserKV(), accessKey()).value ?? PLAIN;
  return now;
};
export const onAccess = (cb: () => void) => {
  watchers.add(cb);
  return () => void watchers.delete(cb);
};
export const saveAccess = (a: Access) => slot.write(browserKV(), a, accessKey());

const FILTER = 'kz-sight';
export function applyAccess() {
  const html = document.documentElement,
    { largeText, sight } = access();
  if (largeText) html.dataset.text = 'large';
  else delete html.dataset.text;
  document.getElementById(FILTER)?.closest('svg')?.remove();
  if (sight === 'off') {
    html.style.removeProperty('filter');
    return;
  }
  const rows = correction(sight)
    .map(r => `${r.map(v => v.toFixed(4)).join(' ')} 0 0`)
    .join(' ');
  document.body.insertAdjacentHTML(
    'beforeend',
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="${FILTER}"><feColorMatrix values="${rows} 0 0 0 1 0"/></filter></svg>`,
  );
  html.style.filter = `url(#${FILTER})`;
}
export function setAccess(p: Partial<Omit<Access, 'v'>>) {
  now = { ...access(), ...p };
  saveAccess(now);
  applyAccess();
  for (const w of watchers) w();
}
