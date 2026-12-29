/** Pause, speed and skip while a fight plays. The three speeds stand side by side, so the choice in force is always visible. */
const SPEEDS = [1, 1.5, 2] as const;
type Speed = (typeof SPEEDS)[number];
export function BattleControls({
  paused,
  speed,
  onPause,
  onSpeed,
  onSkip,
}: {
  paused: boolean;
  speed: Speed;
  onPause: () => void;
  onSpeed: (s: Speed) => void;
  onSkip: () => void;
}) {
  return (
    <div className="cv-tape" role="group" aria-label="Battle controls">
      <button
        type="button"
        className="play"
        aria-label={paused ? 'Resume' : 'Pause'}
        title={paused ? 'Resume' : 'Pause'}
        aria-pressed={paused}
        onClick={onPause}
        data-testid="cv-ctl-pause"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={paused ? 'M7 4.500v15l12.500-7.500z' : 'M6 4.500h4.200v15H6zM13.800 4.500H18v15h-4.200z'} />
        </svg>
      </button>
      <div className="speeds" role="radiogroup" aria-label="Battle speed" data-testid="cv-ctl-speed">
        <i aria-hidden="true" style={{ transform: `translateX(${SPEEDS.indexOf(speed) * 100}%)` }} />
        {SPEEDS.map(s => (
          <button key={s} type="button" role="radio" aria-checked={s === speed} onClick={() => onSpeed(s)} data-testid={`cv-speed-${s}`}>
            {s}×
          </button>
        ))}
      </div>
      <button type="button" className="skip" onClick={onSkip} title="Go to the result" data-testid="cv-ctl-skip">
        Skip
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5v14l8-7zM12 5v14l8-7zM20 5h2v14h-2z" />
        </svg>
      </button>
    </div>
  );
}
