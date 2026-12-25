/** The options every game shares: groups on the left, settings in the middle, and on the right what the chosen setting does, with a small live demonstration of it. */
import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Select, type Choice } from '../app/ui/Select';
import { CloseX, Hints, useLayer } from './Frame';
import './options.css';

interface Told {
  on: string;
  tell: (f: (now: string) => string) => void;
  pane: HTMLElement | null;
}
const Tell = createContext<Told>({ on: '', tell: () => undefined, pane: null });
export interface OptionTab<T extends string> {
  id: T;
  label: string;
  note?: string;
  icon?: ReactNode;
  testId?: string;
}

export function Options<T extends string>({
  tabs,
  tab,
  onTab,
  children,
  explain = true,
  testId,
}: {
  tabs?: readonly OptionTab<T>[];
  tab?: T;
  onTab?: (t: T) => void;
  children: ReactNode /** false: narrow places, where each setting carries its own note */;
  explain?: boolean;
  testId?: string;
}) {
  const [on, tell] = useState(''),
    [pane, setPane] = useState<HTMLElement | null>(null),
    cur = tabs?.find(t => t.id === tab);
  const shownTab = useRef(tab);
  useEffect(() => {
    if (shownTab.current !== tab) {
      shownTab.current = tab;
      tell('');
    }
  }, [tab]);
  return (
    <Tell.Provider value={{ on, tell, pane }}>
      <div className={`kz-opt ${tabs ? '' : 'solo'} ${explain ? '' : 'plain'}`} data-testid={testId}>
        {tabs && (
          <nav className="kz-opt-tabs" role="tablist" aria-label="Option groups" aria-orientation="vertical">
            {tabs.map(t => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === tab}
                className={t.id === tab ? 'on' : ''}
                onClick={() => onTab?.(t.id)}
                data-testid={t.testId}
                {...(t.id === tab ? { 'data-pad-default': true } : {})}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        )}
        {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: the role is chosen at run time and always takes this attribute */}
        <div className="kz-opt-rows" role={tabs ? 'tabpanel' : 'group'} aria-label={cur?.label} key={tab}>
          {cur?.note && <p className="kz-opt-note">{cur.note}</p>}
          {children}
        </div>
        {explain && <aside className="kz-opt-pane" ref={setPane} aria-hidden="true" />}
      </div>
    </Tell.Provider>
  );
}

interface ScreenProps<T extends string> {
  title?: string;
  kicker?: string;
  tabs?: readonly OptionTab<T>[];
  tab?: T;
  onTab?: (t: T) => void;
  onClose: () => void;
  testId?: string;
  bodyTestId?: string;
  doneTestId?: string;
  closeTestId?: string;
  done?: string;
  explain?: boolean;
  children: ReactNode;
  className?: string;
}
/** The whole-screen options page, over a menu or over a paused game. */
export function OptionsScreen<T extends string>({
  title = 'Options',
  kicker,
  tabs,
  tab,
  onTab,
  onClose,
  testId,
  bodyTestId,
  doneTestId,
  closeTestId,
  done = 'Done',
  explain,
  children,
  className = '',
}: ScreenProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, onClose);
  return createPortal(
    <div
      className={`kz-layer kz-optscreen ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-pad-root=""
      data-testid={testId}
      ref={ref}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
    >
      <header>
        <div>
          {kicker && <small>{kicker}</small>}
          <h2>{title}</h2>
        </div>
        <CloseX onClick={onClose} testId={closeTestId} />
      </header>
      <Options tabs={tabs} tab={tab} onTab={onTab} testId={bodyTestId} explain={explain}>
        {children}
      </Options>
      <footer>
        <Hints />
        <button type="button" className="kz-b primary" onClick={onClose} data-testid={doneTestId}>
          {done}
        </button>
      </footer>
    </div>,
    document.body,
  );
}

interface RowProps {
  label: string;
  note?: ReactNode;
  show?: ReactNode;
}
/** One setting. Pointing at it or focusing it puts its explanation in the pane. */
export function Row({
  label,
  note,
  show,
  children,
  stack = false,
  as: Tag = 'div',
  id,
}: RowProps & { children: ReactNode; stack?: boolean; as?: 'div' | 'label'; id?: string }) {
  const own = useId(),
    key = id ?? own,
    { on, tell, pane } = useContext(Tell),
    here = on === key;
  useEffect(() => {
    if (!on) tell(now => now || key);
  }, [on, key, tell]);
  return (
    <Tag
      className={`kz-row ${stack ? 'stack' : ''} ${here ? 'on' : ''}`}
      onPointerEnter={() => tell(() => key)}
      onFocusCapture={() => tell(() => key)}
    >
      <span className="kz-row-l">
        <b id={`${key}l`}>{label}</b>
        {note && <small id={`${key}n`}>{note}</small>}
      </span>
      <span className="kz-row-c">{children}</span>
      {here &&
        pane &&
        createPortal(
          <div className="kz-say" key={key}>
            {show && <div className="kz-demo">{show}</div>}
            <h3>{label}</h3>
            {note && <p>{note}</p>}
          </div>,
          pane,
        )}
    </Tag>
  );
}
export function SwitchRow({
  label,
  note,
  show,
  on,
  onChange,
  testId,
}: RowProps & { on: boolean; onChange: (on: boolean) => void; testId?: string }) {
  const id = useId();
  return (
    <Row label={label} note={note} show={show} id={id} as="label">
      <em aria-hidden="true">{on ? 'On' : 'Off'}</em>
      <input
        className="kz-switch"
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={e => onChange(e.target.checked)}
        aria-labelledby={`${id}l`}
        aria-describedby={note ? `${id}n` : undefined}
        data-testid={testId}
      />
    </Row>
  );
}
/** 0..1 as a percentage */
export function SliderRow({
  label,
  note,
  show,
  value,
  onChange,
  testId,
}: RowProps & { value: number; onChange: (v: number) => void; testId?: string }) {
  const id = useId(),
    pct = Math.round(value * 100);
  return (
    <Row label={label} note={note} show={show} id={id}>
      <input
        className="kz-range"
        type="range"
        min={0}
        max={100}
        step={5}
        value={pct}
        style={{ '--v': `${pct}%` } as CSSProperties}
        onChange={e => onChange(Number(e.target.value) / 100)}
        aria-labelledby={`${id}l`}
        aria-valuetext={`${pct} percent`}
        data-testid={testId}
      />
      <output>{pct}</output>
    </Row>
  );
}
/** A setting that is an action. */
export function ActRow({
  label,
  note,
  action,
  onClick,
  danger = false,
  testId,
}: RowProps & { action: string; onClick: () => void; danger?: boolean; testId?: string }) {
  return (
    <Row label={label} note={note}>
      <button type="button" className={`kz-b ${danger ? 'danger' : ''}`} onClick={onClick} data-testid={testId}>
        {action}
      </button>
    </Row>
  );
}
export interface Pick<T> {
  value: T;
  label: string;
  hint?: string;
}
/** One of a few, all in view. */
export function ChoiceRow<T extends string | number>({
  label,
  note,
  show,
  value,
  options,
  onChange,
  testId,
}: RowProps & { value: T; options: readonly Pick<T>[]; onChange: (v: T) => void; testId?: string }) {
  const id = useId(),
    hint = options.find(o => o.value === value)?.hint;
  return (
    <Row
      label={label}
      note={
        hint ? (
          <>
            {note}
            {note && ' '}
            <strong>{hint}</strong>
          </>
        ) : (
          note
        )
      }
      show={show}
      id={id}
      stack={options.length > 3}
    >
      <span className="kz-seg" role="radiogroup" aria-labelledby={`${id}l`} data-testid={testId} data-value={value}>
        {options.map(o => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={o.value === value ? 'on' : ''}
            onClick={() => onChange(o.value)}
            data-testid={testId && `${testId}-${o.value}`}
          >
            {o.label}
          </button>
        ))}
      </span>
    </Row>
  );
}
/** One of a few by name, with arrows either side; the full list opens on the name. */
export function PickRow<T extends string>({
  label,
  note,
  show,
  value,
  choices,
  onChange,
  testId,
}: RowProps & { value: T; choices: readonly Choice<T>[]; onChange: (v: T) => void; testId: string }) {
  const at = choices.findIndex(c => c.value === value),
    hint = choices[at]?.hint,
    id = useId();
  const arrow = (d: 1 | -1) => (
    <button
      type="button"
      className={`kz-step ${d < 0 ? 'back' : ''}`}
      tabIndex={-1}
      aria-hidden="true"
      disabled={!choices[at + d]}
      onClick={() => onChange(choices[at + d].value)}
    />
  );
  return (
    <Row
      label={label}
      note={
        hint ? (
          <>
            {note}
            {note && ' '}
            <strong>{hint}</strong>
          </>
        ) : (
          note
        )
      }
      show={show}
      id={id}
    >
      <span className="kz-pick">
        {arrow(-1)}
        <Select label={label} value={value} choices={choices} onChange={onChange} testId={testId} />
        {arrow(1)}
      </span>
    </Row>
  );
}
/** Pictures to choose from; the pane shows the chosen one large. */
export function PictureRow<T extends string>({
  label,
  note,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  note?: string;
  value: T;
  options: readonly { value: T; label: string; text: string; src: string }[];
  onChange: (v: T) => void;
  testId: (v: T) => string;
}) {
  const id = useId(),
    cur = options.find(o => o.value === value)!;
  return (
    <Row
      label={label}
      note={
        <>
          <strong>{cur.label}.</strong> {cur.text} {note}
        </>
      }
      show={<img key={cur.src} src={cur.src} alt="" draggable={false} />}
      id={id}
      stack
    >
      <span className="kz-pics" role="radiogroup" aria-labelledby={`${id}l`}>
        {options.map(o => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={o.value === value ? 'on' : ''}
            onClick={() => onChange(o.value)}
            data-testid={testId(o.value)}
          >
            <img src={o.src} alt="" loading="lazy" draggable={false} />
            <b>{o.label}</b>
          </button>
        ))}
      </span>
    </Row>
  );
}
export const KeyRows = ({ title, rows }: { title: string; rows: readonly (readonly [string, string])[] }) => (
  <section className="kz-keys">
    <h4>{title}</h4>
    <dl>
      {rows.map(([k, what]) => (
        <div key={what}>
          <dt>
            {k.split(' ').map(c => (
              <kbd key={c}>{c}</kbd>
            ))}
          </dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  </section>
);

/* live demonstrations: small CSS scenes that answer to the setting next to them */
export const DemoSound = ({ level, off = false }: { level: number; off?: boolean }) => (
  <div className={`kz-d-sound ${off || !level ? 'off' : ''}`} style={{ '--v': off ? 0 : level } as CSSProperties}>
    {Array.from({ length: 15 }, (_, i) => (
      <i key={i} style={{ '--i': i, '--h': 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + 1)) } as CSSProperties} />
    ))}
  </div>
);
export const DemoFlash = ({ calm: mild }: { calm: boolean }) => (
  <div className={`kz-d-flash ${mild ? 'mild' : ''}`}>
    <b />
    {Array.from({ length: 10 }, (_, i) => (
      <i key={i} style={{ '--a': `${i * 36}deg` } as CSSProperties} />
    ))}
  </div>
);
export const DemoSpeed = ({ rate }: { rate: number }) => (
  <div className="kz-d-speed" style={{ '--t': `${(2.4 / Math.max(0.25, rate)).toFixed(2)}s` } as CSSProperties}>
    <i />
    <b />
    <u />
  </div>
);
export const DemoWindow = ({ size }: { /** 0..1 of the ring's travel; 0 = no prompt */ size: number }) => (
  <div className={`kz-d-window ${size ? '' : 'none'}`} style={{ '--w': size } as CSSProperties}>
    <b />
    <i />
    <u />
  </div>
);
export const DemoText = ({ large = false, strong = false }: { large?: boolean; strong?: boolean }) => (
  <div className={`kz-d-text ${large ? 'large' : ''} ${strong ? 'strong' : ''}`}>
    <b>Aa</b>
    <span>The quick fox reads this line.</span>
  </div>
);
