/** Speaking across the table: a small button by your plate opens six lines, and what is said appears beside whoever said it. */
import { useEffect, useRef, useState } from 'react';
import { SAY, lineOf } from '../../content/lines';
import type { HeroId, Side } from '../../core/types';
import { THEM, YOU, type DuelController } from '../../presentation/controller';
import { lgCue } from '../../presentation/audio';

export function Talk({ ctl, foe }: { ctl: DuelController; foe: HeroId | null }) {
  const [open, setOpen] = useState(false),
    box = useRef<HTMLDivElement>(null),
    talk = ctl.talk,
    mine = ctl.deck.heroes[0],
    newest = Math.max(talk.said[YOU]?.key ?? 0, talk.said[THEM]?.key ?? 0);
  useEffect(() => {
    if (newest) lgCue('ui', 0.7);
  }, [newest]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
        if (!box.current?.contains(e.target as Node)) setOpen(false);
      },
      esc = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        e.stopImmediatePropagation();
        setOpen(false);
      };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc, true);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  return (
    <>
      {([THEM, YOU] as Side[]).map(side => {
        const s = talk.said[side];
        return (
          s && (
            <p key={`${side}-${s.key}`} className={`lg-say ${side === YOU ? 'you' : 'them'}`} role="status" data-testid={`lg-say-${side}`}>
              {lineOf(side === YOU ? mine : foe, s.kind)}
            </p>
          )
        );
      })}
      <div className="lg-talk" ref={box}>
        <button
          type="button"
          className="lg-talk-btn"
          aria-label="Say something"
          title="Say something (T)"
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
          data-testid="lg-talk"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 4h16v11h-9l-5 5v-5H4z" />
          </svg>
        </button>
        {open && (
          <div className="lg-talk-list" role="group" aria-label="Lines" data-testid="lg-talk-list">
            {SAY.map((k, i) => (
              <button
                key={k}
                type="button"
                autoFocus={i === 0}
                onClick={() => {
                  if (talk.say(k)) setOpen(false);
                }}
                data-testid={`lg-say-${k}`}
              >
                {lineOf(mine, k)}
              </button>
            ))}
            <button
              type="button"
              className="mute"
              aria-pressed={talk.muted}
              onClick={() => talk.mute(!talk.muted)}
              data-testid="lg-talk-mute"
            >
              {talk.muted ? 'Let the opponent speak' : 'Silence the opponent'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
