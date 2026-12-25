/** The layers every game shares: the pause menu, the question, the sheet and the options page. One structure, themed per game by themes.css; each game brings its own words, art and test ids. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { moveFocus, stepRange } from '../app/ui/useControllerNav';
import './frame.css';

const ARROW: Record<string, 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'> = {
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
};
const REACH =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
const typing = (t: EventTarget | null) =>
  t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !/^(range|checkbox|radio|button|file)$/.test(t.type));
const layers: object[] = [];
/** Focus goes in, stays in and returns to what opened the layer; Escape closes only the top layer; arrows move by layout. */
export function useLayer(ref: RefObject<HTMLElement | null>, onClose?: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the layer keeps the element it opened with
  useEffect(() => {
    const me = {},
      prev = document.activeElement as HTMLElement | null,
      el = ref.current!;
    layers.push(me);
    const reach = () => [...el.querySelectorAll<HTMLElement>(REACH)].filter(x => x.offsetParent !== null && !x.closest('[inert]'));
    (el.querySelector<HTMLElement>('[data-pad-default]') ?? reach()[0] ?? el).focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (layers[layers.length - 1] !== me || document.querySelector('[data-select-pop], [data-capture]')) return;
      const dir = ARROW[e.key],
        from = document.activeElement;
      if (e.key === 'Escape') {
        if (!close.current) return;
        close.current();
      } else if (e.key === 'Tab') {
        const list = reach(),
          i = list.indexOf(from as HTMLElement);
        if (!list.length || (i > 0 && e.shiftKey) || (i >= 0 && i < list.length - 1 && !e.shiftKey)) return;
        list[e.shiftKey ? list.length - 1 : 0].focus();
      } else if (dir && !typing(e.target)) {
        if (!stepRange(from, dir)) {
          const to = moveFocus(el, dir);
          if (to !== from && from?.getAttribute('role') === 'tab' && to?.getAttribute('role') === 'tab') to.click();
        }
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      layers.splice(layers.indexOf(me), 1);
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
}
const hush = (e: { stopPropagation(): void }) => e.stopPropagation();
/** React events of a portal still reach the game behind it: the layer keeps them. */
export const sealed = {
  onClick: hush,
  onPointerDown: hush,
  onPointerUp: hush,
  onPointerMove: hush,
  onMouseDown: hush,
  onWheel: hush,
  onContextMenu: hush,
};

export const CloseX = ({
  onClick,
  label = 'Close',
  testId,
  cancel = true,
}: {
  onClick: () => void;
  label?: string;
  testId?: string;
  cancel?: boolean;
}) => (
  <button
    type="button"
    className="kz-x"
    onClick={onClick}
    aria-label={label}
    title={`${label} (Esc)`}
    data-testid={testId}
    {...(cancel ? { 'data-pad-cancel': true } : {})}
  >
    <i aria-hidden="true" />
  </button>
);
/** The keys that work here, as keyboard caps or controller buttons, whichever is in use. */
export const Hints = ({ back = 'Back', select = 'Select' }: { back?: string; select?: string }) => (
  <p className="kz-hints" aria-hidden="true">
    <span>
      <kbd>↑↓</kbd>Move
    </span>
    <span>
      <kbd>Enter</kbd>
      <i>A</i>
      {select}
    </span>
    <span>
      <kbd>Esc</kbd>
      <i>B</i>
      {back}
    </span>
  </p>
);

export interface Entry {
  id: string;
  label: string;
  hint?: string;
  tone?: 'danger';
  testId?: string;
  run: () => void;
}
interface PauseProps {
  title?: string;
  label?: string;
  kicker?: ReactNode;
  note?: ReactNode;
  entries: Entry[];
  onClose: () => void;
  closeTestId?: string;
  closeLabel?: string;
  side?: ReactNode;
  art?: { src: string; className?: string };
  testId?: string;
  children?: ReactNode;
}
/** Pause: a tall panel of large words over the frozen game, what each one does below them, and what is at stake on the other side. */
export function PauseMenu({
  title = 'Paused',
  label = title,
  kicker,
  note,
  entries,
  onClose,
  closeTestId,
  closeLabel = 'Resume',
  side,
  art,
  testId,
  children,
}: PauseProps) {
  const ref = useRef<HTMLDivElement>(null),
    [at, setAt] = useState(0),
    cur = entries[Math.min(at, entries.length - 1)];
  useLayer(ref, onClose);
  return createPortal(
    <div
      className="kz-layer kz-pause"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-pad-root=""
      data-testid={testId}
      ref={ref}
      {...sealed}
    >
      <button type="button" className="kz-pause-veil" tabIndex={-1} aria-hidden="true" onClick={onClose} />
      {art && <img className={`kz-pause-art ${art.className ?? ''}`} src={art.src} alt="" draggable={false} />}
      {side && <aside className="kz-pause-side">{side}</aside>}
      <section className="kz-pause-menu">
        <header>
          {kicker && <small>{kicker}</small>}
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </header>
        <nav className="kz-entries">
          {entries.map((e, i) => (
            <button
              key={e.id}
              type="button"
              className={`kz-entry ${i === at ? 'on' : ''} ${e.tone ?? ''}`}
              style={{ '--i': i } as CSSProperties}
              onClick={e.run}
              onFocus={() => setAt(i)}
              onPointerEnter={x => {
                if (x.pointerType !== 'touch') x.currentTarget.focus({ preventScroll: true });
              }}
              data-testid={e.testId}
              {...(i === 0 ? { 'data-pad-default': true } : {})}
            >
              <span>{e.label}</span>
            </button>
          ))}
        </nav>
        <p className="kz-tell" key={cur.id}>
          {cur.hint}
        </p>
        {children && <div className="kz-pause-more">{children}</div>}
        <Hints back={closeLabel} />
      </section>
      <CloseX onClick={onClose} label={closeLabel} testId={closeTestId} />
    </div>,
    document.body,
  );
}

/** One question across the middle of the screen. The safe answer has the focus. */
export function Ask({
  title,
  kicker,
  children,
  yes,
  no,
  onYes,
  onNo,
  testId,
  yesTestId,
  noTestId,
  calm: mild = false,
}: {
  title: string;
  kicker?: string;
  children?: ReactNode;
  yes: ReactNode;
  no: ReactNode;
  onYes: () => void;
  onNo: () => void;
  testId?: string;
  yesTestId?: string;
  noTestId?: string /** the first answer is not a loss */;
  calm?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, onNo);
  return createPortal(
    <div
      className={`kz-layer kz-ask ${mild ? 'mild' : ''}`}
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      data-pad-root=""
      data-testid={testId}
      ref={ref}
      {...sealed}
    >
      <section>
        <div className="kz-ask-say">
          {kicker && <small>{kicker}</small>}
          <h2>{title}</h2>
          {children && <div className="kz-ask-text">{children}</div>}
        </div>
        <div className="kz-ask-acts">
          <button type="button" className="kz-b primary" onClick={onNo} data-testid={noTestId} data-pad-default="" data-pad-cancel="">
            {no}
          </button>
          <button type="button" className={`kz-b ${mild ? '' : 'danger'}`} onClick={onYes} data-testid={yesTestId}>
            {yes}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

interface SheetProps {
  title: string;
  kicker?: ReactNode;
  sub?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  actions?: ReactNode;
  art?: ReactNode;
  size?: 's' | 'm' | 'l' | 'xl';
  className?: string;
  scrimClass?: string;
  testId?: string;
  closeTestId?: string;
  closeLabel?: string;
  alert?: boolean;
  attrs?: Record<string, string> /** the content draws its own title */;
  bare?: boolean;
}
/** A window over the page: title and close always in view, the body scrolls. It lives outside the page, so nothing there can clip or restyle it; `scrimClass` carries a game's own measures in. */
export function Sheet({
  title,
  kicker,
  sub,
  onClose,
  children,
  actions,
  art,
  size = 'm',
  className = '',
  scrimClass = '',
  testId,
  closeTestId,
  closeLabel,
  alert = false,
  attrs,
  bare = false,
}: SheetProps) {
  const ref = useRef<HTMLElement>(null);
  useLayer(ref, onClose);
  return createPortal(
    <div
      className={`kz-scrim ${scrimClass}`}
      data-pad-root=""
      {...attrs}
      {...sealed}
      onPointerDown={e => {
        e.stopPropagation();
        if (e.target === e.currentTarget && !alert) onClose?.();
      }}
    >
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: the role is chosen at run time and always takes these attributes */}
      <section
        className={`kz-sheet ${size} ${art ? 'pictured' : ''} ${className}`}
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        tabIndex={-1}
        ref={ref}
      >
        {onClose && <CloseX onClick={onClose} testId={closeTestId} label={closeLabel} />}
        {art && <div className="kz-sheet-art">{art}</div>}
        {!bare && (
          <header className="kz-sheet-head">
            {kicker && <small>{kicker}</small>}
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </header>
        )}
        <div className="kz-sheet-body">{children}</div>
        {actions && <footer className="kz-sheet-acts">{actions}</footer>}
      </section>
    </div>,
    document.body,
  );
}

/** Nothing here yet: what will fill the page, shown as it will look, and the way to earn it. */
export const Empty = ({
  title,
  children,
  ghosts,
  action,
}: {
  title: string;
  children: ReactNode;
  ghosts?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="kz-empty">
    {ghosts && (
      <div className="kz-empty-ghosts" aria-hidden="true">
        {ghosts}
      </div>
    )}
    <h3>{title}</h3>
    <p>{children}</p>
    {action}
  </div>
);
