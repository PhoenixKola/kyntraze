/** The settings that hold in every game at once, for any options page: fullscreen, larger text, colours. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { access, onAccess, setAccess, type Sight } from '../core/access';
import { ChoiceRow, DemoText, SwitchRow, type Pick } from './Options';

export const useAccess = () => useSyncExternalStore(onAccess, access);

const asked = () => !!document.fullscreenElement,
  filled = () => asked() || window.matchMedia('(display-mode: fullscreen)').matches;
/** Esc keeps meaning "pause" while the game fills the screen; holding it still leaves fullscreen. */
const keepEsc = () => {
  const k = (navigator as { keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
  if (asked()) void k?.lock?.(['Escape']).catch(() => undefined);
  else k?.unlock?.();
};
export function useFullscreen() {
  const [on, setOn] = useState(filled),
    [byKey, setByKey] = useState(() => filled() && !asked());
  useEffect(() => {
    const look = () => {
        setOn(filled());
        setByKey(filled() && !asked());
      },
      q = window.matchMedia('(display-mode: fullscreen)');
    document.addEventListener('fullscreenchange', look);
    q.addEventListener('change', look);
    return () => {
      document.removeEventListener('fullscreenchange', look);
      q.removeEventListener('change', look);
    };
  }, []);
  const set = async (want: boolean) => {
    try {
      if (want) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      else if (asked()) await document.exitFullscreen();
    } catch {
      /* refused by the browser: the switch keeps showing what is true */
    }
    keepEsc();
  };
  return { can: document.fullscreenEnabled, on, byKey, set };
}
export const FULL_NOTE = 'The game fills the whole screen. Esc still pauses; hold Esc to leave.',
  FULL_KEY_NOTE = 'Turned on with F11, so F11 turns it off.',
  TEXT_NOTE = 'Bigger small print and menus in every game.',
  SIGHT_NOTE = 'Moves colours that look alike apart, in every game.';
export const SIGHT_CHOICES: readonly Pick<Sight>[] = [
  { value: 'off', label: 'Off' },
  { value: 'protan', label: 'Red', hint: 'For weak or missing red (protanopia).' },
  { value: 'deutan', label: 'Green', hint: 'For weak or missing green (deuteranopia), the most common kind.' },
  { value: 'tritan', label: 'Blue', hint: 'For weak or missing blue (tritanopia).' },
];
/** The six colours that carry meaning, shown through the chosen correction like the rest of the page. */
const DemoSight = () => (
  <div className="kz-d-sight">
    {['#ff5d55', '#6fe08c', '#ffd34d', '#58d6ff', '#b57bff', '#ff9a3c'].map(c => (
      <i key={c} style={{ background: c }} />
    ))}
  </div>
);
/** `own`: the game had its own larger-text switch before; it counts until this one is touched. */
export function AccessRows({ own, onOwn, title = true }: { own?: boolean; onOwn?: () => void; title?: boolean }) {
  const a = useAccess(),
    full = useFullscreen(),
    large = a.largeText || !!own;
  return (
    <>
      {title && <h4>Every game</h4>}
      {full.can && (
        <SwitchRow
          label="Fullscreen"
          note={full.byKey ? FULL_KEY_NOTE : FULL_NOTE}
          on={full.on}
          onChange={on => void full.set(on)}
          testId="opt-fullscreen"
        />
      )}
      <SwitchRow
        label="Larger text"
        note={TEXT_NOTE}
        on={large}
        onChange={on => {
          setAccess({ largeText: on });
          if (own && !on) onOwn?.();
        }}
        testId="opt-large-text"
        show={<DemoText large={large} />}
      />
      <ChoiceRow
        label="Colour-blind colours"
        note={SIGHT_NOTE}
        value={a.sight}
        options={SIGHT_CHOICES}
        onChange={sight => setAccess({ sight })}
        testId="opt-sight"
        show={<DemoSight />}
      />
    </>
  );
}
