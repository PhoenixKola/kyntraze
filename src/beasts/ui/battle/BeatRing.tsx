import type { Beat, BeatApi } from './useBeat';

const SAY: Record<string, string> = { late: 'Late', early: 'Early', 1: 'Good', 2: 'Perfect', 3: 'Dodged' };
/** A ring that closes on the creature: press when it meets the inner one. */
export function BeatRing({ beat, lead }: { beat: Beat; lead: number }) {
  const { kind, rule } = beat.ev,
    r = beat.result;
  return (
    <span
      className={`bs-beat ${kind} r-${rule} ${r === null ? '' : `end g-${r}`}`}
      style={{ ['--lead' as string]: `${lead}ms` }}
      data-testid="bs-beat"
      data-kind={kind}
      aria-hidden="true"
    >
      <i className="goal" />
      <i className="ring" />
      {r !== null && r !== 0 && r !== 'none' && (
        <b>{r === 2 && kind === 'guard' ? 'Perfect block' : r === 1 && kind === 'guard' ? 'Block' : SAY[String(r)]}</b>
      )}
    </span>
  );
}
/** What to press, in words, and two large buttons for touch. */
export function BeatPrompt({ api }: { api: BeatApi }) {
  const b = api.beat;
  if (!b || b.result !== null) return null;
  const strike = b.ev.kind === 'strike',
    rule = b.ev.rule;
  return (
    <div className={`bs-prompt ${strike ? 'strike' : 'guard'}`} role="status" data-testid="bs-prompt">
      {rule !== 'dodge' && (
        <button type="button" data-beat-btn onPointerDown={() => api.press(false)}>
          <kbd>Space</kbd>
          <b>{strike ? 'Strike' : 'Block'}</b>
        </button>
      )}
      {!strike && rule !== 'block' && (
        <button type="button" className="dodge" data-beat-btn onPointerDown={() => api.press(true)}>
          <kbd>Shift</kbd>
          <b>Dodge</b>
        </button>
      )}
      <span>
        {strike
          ? 'when the ring closes'
          : rule === 'block'
            ? 'It cannot be dodged'
            : rule === 'dodge'
              ? 'Blocking hardly helps'
              : 'Dodging is all or nothing'}
      </span>
    </div>
  );
}
