import { useEffect } from 'react';
import { ZONE_INFO as ZONES } from '../../content/campaign';
import { pic, mapOf } from '../Page';
import * as story from '../../content/story';

export function Credits({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['Escape', 'Enter', ' '].includes(e.key)) onDone();
    };
    window.addEventListener('keydown', k);
    const t = setTimeout(onDone, 36000);
    return () => {
      window.removeEventListener('keydown', k);
      clearTimeout(t);
    };
  }, [onDone]);
  return (
    <main className="bm bm-credits" data-testid="bs-credits" onClick={onDone}>
      {ZONES.map((z, i) => (
        <i key={z.id} style={{ ...pic(mapOf(z.id)), '--i': i } as React.CSSProperties} aria-hidden="true" />
      ))}
      <div className="roll">
        {story.CREDITS.map(c => (
          <section key={c.head}>
            <h2>{c.head}</h2>
            {c.lines.map(l => (
              <p key={l}>{l}</p>
            ))}
          </section>
        ))}
        <p className="end">The realms are yours to wander.</p>
      </div>
      <button type="button" className="kz-b" onClick={onDone} data-testid="credits-skip">
        Skip
      </button>
    </main>
  );
}
