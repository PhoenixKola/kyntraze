import { useLayoutEffect, useRef, useState } from 'react';

/** After this long the screen shows with whatever has arrived. */
const LONGEST = 6000,
  FADE = 280;
const arrived = new Set<string>();

const artOf = (root: HTMLElement): string[] => {
  const urls = new Set<string>();
  for (const el of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
    if (el instanceof HTMLImageElement) {
      if (el.src && el.loading !== 'lazy') urls.add(el.src);
    } else for (const m of getComputedStyle(el).backgroundImage.matchAll(/url\("(.+?)"\)/g)) if (!m[1].startsWith('data:')) urls.add(m[1]);
  }
  return [...urls].filter(u => !arrived.has(u));
};
const fetched = (url: string) =>
  new Promise<void>(done => {
    const im = new Image();
    im.onload = () => {
      arrived.add(url);
      done();
    };
    im.onerror = () => done();
    im.src = url;
  });

/** Placed last inside a screen: covers it until its pictures are here, so a slow connection never shows it half empty. Pictures seen before cost nothing. */
export function ArtCover() {
  const ref = useRef<HTMLDivElement>(null),
    [state, setState] = useState<'wait' | 'fade' | 'gone'>('wait');
  useLayoutEffect(() => {
    const host = ref.current?.parentElement,
      missing = host ? artOf(host.closest('main') ?? host) : [];
    if (!missing.length) {
      setState('gone');
      return;
    }
    let live = true,
      fade = 0;
    const show = () => {
      if (!live) return;
      live = false;
      setState('fade');
      fade = window.setTimeout(() => setState('gone'), FADE);
    };
    const cap = window.setTimeout(show, LONGEST);
    void Promise.all(missing.map(fetched)).then(show);
    return () => {
      live = false;
      window.clearTimeout(cap);
      window.clearTimeout(fade);
    };
  }, []);
  if (state === 'gone') return null;
  return (
    <div ref={ref} className={`kz-cover ${state}`} role="status" aria-label="Loading" data-testid="art-cover">
      <i aria-hidden="true" />
    </div>
  );
}
