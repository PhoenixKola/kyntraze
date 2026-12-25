import { useLayoutEffect, type CSSProperties, type ReactNode } from 'react';
import { ASSET_BASE } from '../../assetBase';
import { HintBar, type Hint } from '../Chrome';
import { isUnlockAll } from '../../../core/profileStore';

/** B29 menu kit: one frame, one panel language, one card, one primary action, one tab strip. Every menu screen is built from these so they read as the same game. Visual anchor: Fracture Nexus + Settings. All sizes use --u so 640x360 simply scales. */
const DEFAULT_HINTS: Hint[] = [
  { key: 'ENTER', pad: 'A', label: 'SELECT' },
  { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' },
  { key: 'ESC', pad: 'B', label: 'BACK' },
];

/** content names are stored in capitals; menus show them as names */
export const nice = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
interface FrameProps {
  testId?: string;
  eyebrow: string;
  title: string;
  sub?: string;
  onBack: () => void;
  backLabel?: string;
  right?: ReactNode;
  hints?: Hint[];
  className?: string;
  accent?: string;
  bg?: string /** the screen's own picture, in place of the backdrop */;
  scene?: ReactNode /** keep the screen's own art bright (darken only behind text columns) */;
  lit?: boolean;
  children: ReactNode;
}
/** Screen frame: dimmed living backdrop, header (back, eyebrow, title, optional right slot), body, hint bar. Esc / pad B go back. */
export function Frame({
  testId,
  eyebrow,
  title,
  sub,
  onBack,
  backLabel = '← Back',
  right,
  hints = DEFAULT_HINTS,
  className = '',
  accent,
  bg,
  scene,
  lit,
  children,
}: FrameProps) {
  useLayoutEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onBack]);
  return (
    <main
      className={`b29 ${lit ? 'lit' : ''} ${className}`}
      data-testid={testId}
      style={accent ? ({ '--acc': accent } as CSSProperties) : undefined}
    >
      <div className="b29-clip" aria-hidden="true">
        {scene ?? <div className="b29-bg" style={{ backgroundImage: `url(${ASSET_BASE}${bg ?? 'art/nexus/bg.webp'})` }} />}
      </div>
      <div className="b29-veil" aria-hidden="true" />
      <header className="b29-head">
        <button type="button" className="text-button b29-back" onClick={onBack} data-pad-cancel>
          {backLabel}
        </button>
        <div className="b29-titles">
          <p className="eyebrow">
            <span className="orange-tick" />
            {eyebrow}
            {isUnlockAll() && (
              <span
                className="b29-preview"
                data-testid="preview-badge"
                title="?unlock=all: everything is open in a separate profile; nothing shown here was earned"
              >
                Preview profile · nothing earned
              </span>
            )}
          </p>
          <h2>{title}</h2>
          {sub && <p className="b29-sub">{sub}</p>}
        </div>
        {right && <div className="b29-right">{right}</div>}
      </header>
      <div className="b29-body">{children}</div>
      <HintBar hints={hints} />
    </main>
  );
}
/** The one primary action of a screen. */
export const Cta = ({
  children,
  sub,
  onClick,
  disabled,
  testId,
  pad,
}: {
  children: ReactNode;
  sub?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  testId?: string;
  pad?: boolean;
}) => (
  <button
    type="button"
    className="b29-cta"
    onClick={onClick}
    disabled={disabled}
    data-testid={testId}
    data-pad-default={pad === false ? undefined : ''}
    data-pad-start={pad === false ? undefined : ''}
  >
    <b>{children}</b>
    {sub && <small>{sub}</small>}
  </button>
);
