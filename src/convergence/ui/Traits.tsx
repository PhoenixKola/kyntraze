/** Trait list: one aligned row per trait. The metal of the badge says how strong it is, the bar how far the next step is, and a card with every step and unit opens beside it. Counting rules are the core's (distinct fielded units, doctrines may add a virtual member). */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { type TraitState, TRAIT } from '../content/synergy';
import { defOf, UNITS } from '../content/units';
import { Portrait } from './kit';
import { metalOf, traitIcon } from './data';
import { TraitGlyph } from './TraitGlyph';

type Id = keyof typeof TRAIT;
/** one notch per unit up to the highest step, with a wider gap after each step */
function Track({ id, count, to = count }: { id: Id; count: number; to?: number }) {
  const steps = TRAIT[id].tiers.map(x => x.at);
  return (
    <span className="track" aria-hidden="true">
      {Array.from({ length: steps[steps.length - 1] }, (_, i) => (
        <i key={i} className={`${i < count ? 'on' : i < to ? 'more' : ''} ${steps.includes(i + 1) ? 'step' : ''}`} />
      ))}
    </span>
  );
}
export function TraitPanel({
  states,
  next,
  rail = false,
}: {
  states: TraitState[];
  /** the traits as they would be with the unit being looked at in the shop */ next?: TraitState[] | null;
  /** badges only, for small screens */ rail?: boolean;
}) {
  const [open, setOpen] = useState<null | { id: string; at: DOMRect }>(null),
    refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const show = (id: string) => {
    const at = refs.current[id]?.getBoundingClientRect();
    if (at) setOpen({ id, at });
  };
  const fresh = next?.filter(x => x.count > 0 && !states.some(y => y.id === x.id)) ?? [];
  if (!states.length && !fresh.length) return null;
  const st0 = open && states.find(x => x.id === open.id);
  return (
    <section className={`cv-traits ${rail ? 'rail' : ''}`} data-testid={rail ? undefined : 'cv-traits'} aria-label="Traits">
      <ul>
        {states.map(st => {
          const id = st.id as Id,
            tiers = TRAIT[id].tiers,
            goal = st.next ?? tiers[tiers.length - 1].at,
            on = st.tier >= 0,
            then = next?.find(x => x.id === id),
            gain = !!then && then.count > st.count,
            up = !!then && then.tier > st.tier;
          return (
            <li key={id}>
              <button
                type="button"
                ref={el => {
                  refs.current[id] = el;
                }}
                className={`${rail ? 'cv-thex' : 'cv-trow'} m${metalOf(st.tier, tiers.length)} ${on ? 'on' : ''}`}
                data-trait={id}
                data-count={st.count}
                data-tier={st.tier}
                data-gain={gain ? (up ? 'tier' : 'one') : undefined}
                aria-expanded={open?.id === id}
                aria-label={`${id}, ${st.count} fielded. ${on ? `Tier ${st.tier + 1} active.` : 'Not yet active.'} ${st.next ? `${st.next - st.count} more for the next tier.` : 'Highest tier.'}`}
                onPointerEnter={() => show(id)}
                onPointerLeave={() => setOpen(null)}
                onFocus={() => show(id)}
                onBlur={() => setOpen(null)}
                onKeyDown={e => {
                  if (e.key === 'Escape') setOpen(null);
                }}
              >
                <span className="badge" key={st.tier}>
                  <TraitGlyph id={id} />
                </span>
                {!rail && <span className="nm">{id}</span>}
                <b>
                  {gain ? then.count : st.count}
                  {!rail && <small>/{goal}</small>}
                </b>
                {!rail && <Track id={id} count={st.count} to={gain ? then.count : st.count} />}
              </button>
            </li>
          );
        })}
      </ul>
      {!rail && fresh.length > 0 && (
        <p className="cv-fresh" aria-hidden="true">
          {fresh.map(x => (
            <span key={x.id}>
              <TraitGlyph id={x.id as Id} />
              {x.id} <b>+1</b>
            </span>
          ))}
        </p>
      )}
      {open && st0 && createPortal(<TraitPopover id={open.id as Id} at={open.at} st={st0} />, document.body)}
    </section>
  );
}
function TraitPopover({ id, at, st }: { id: Id; at: DOMRect; st: TraitState }) {
  const t = TRAIT[id],
    ref = useRef<HTMLDivElement>(null),
    [pos, setPos] = useState<CSSProperties>({ left: at.right + 10, top: at.top, visibility: 'hidden' });
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(at.right + 10, window.innerWidth - r.width - 8)),
      top: Math.max(8, Math.min(at.top, window.innerHeight - r.height - 8)),
    });
  }, [at]);
  const carriers = UNITS.filter(u => u.origin === id || u.role === id).sort(
    (a, b) => Number(st.members.includes(b.id)) - Number(st.members.includes(a.id)) || a.tier - b.tier,
  );
  return (
    <div ref={ref} className={`cv-pop cv-tpop m${metalOf(st.tier, t.tiers.length)}`} role="tooltip" style={pos}>
      <header>
        <img src={traitIcon(id)} alt="" />
        <div>
          <strong>{id}</strong>
          <small>
            {t.kind === 'origin' ? 'Origin' : 'Role'} · {st.count} fielded
          </small>
        </div>
      </header>
      <ol className="cv-tiers">
        {t.tiers.map((x, i) => (
          <li key={x.at} className={i === st.tier ? 'now' : st.count >= x.at ? 'past' : ''}>
            <b>{x.at}</b>
            <span>{x.text}</span>
          </li>
        ))}
      </ol>
      <div role="group" className="cv-members" aria-label="Units with this trait">
        {carriers.map(u => (
          <span key={u.id} className={st.members.includes(u.id) ? 'in' : ''}>
            <Portrait def={u.id} />
            <i>{defOf(u.id).name}</i>
          </span>
        ))}
      </div>
    </div>
  );
}
