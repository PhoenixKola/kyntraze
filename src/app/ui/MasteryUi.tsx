/** B69 Fracture Mastery UI: the rules switch and invitation (mode select), the combo codex, the live chain / opening cue, and the Dojo lesson panel. Everything shown comes from the simulation's resolved state. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './mastery.css';
import type { MasteryHud } from '../../sim/mastery/hooks';
import type { DojoView } from '../../bridge/UiSnapshot';
import { MASTERY_PROFILES, MR, type RipKind } from '../../sim/mastery/rules';
import { LESSONS } from '../../sim/mastery/dojo';
import { FEATS, loadRecord, saveRecord } from '../../sim/mastery/records';
import { ASSET_BASE } from '../assetBase';

const HERO_NAME: Record<string, string> = { kai: 'Kai', ren: 'Ren', sora: 'Sora', vex: 'Vex', astra: 'Astra' };
const heroName = (h: string) => HERO_NAME[h] ?? h[0].toUpperCase() + h.slice(1);
const face = (h: string) => (h === 'kai' ? `${ASSET_BASE}ui/kai-portrait-base.png` : `${ASSET_BASE}ui/heroes/${h}-portrait-base.webp`);
const RIP_LABEL: Record<RipKind, string> = {
  momentum: 'MOMENTUM',
  retaliation: 'RETALIATE',
  precision: 'PRECISION',
  reversal: 'REVERSAL',
  gravity: 'COUNTER',
};
const sec = (ticks: number) => `${Math.round((ticks / 60) * 100) / 100} s`;

/* ------------------------------------------------------------------ mode select */
export function MasteryRules({
  on,
  dojo,
  onToggle,
  onDojo,
  onCodex,
}: {
  on: boolean;
  dojo: boolean;
  onToggle: () => void;
  onDojo: () => void;
  onCodex: () => void;
}) {
  const [invite, setInvite] = useState(() => !loadRecord().invite);
  const dismiss = () => {
    const r = loadRecord();
    saveRecord({ ...r, invite: true });
    setInvite(false);
  };
  return (
    <div className={`ms-living ma-rules ${on ? 'on' : ''}`} data-testid="mastery-rules">
      <button type="button" className="ms-switch" data-testid="mastery-toggle" aria-pressed={on} onClick={onToggle} disabled={dojo}>
        <span className="ms-sw-track" aria-hidden="true">
          <i />
        </span>
        <span className="ms-sw-copy">
          <b>Mastery Rules</b>
          <small>{on ? 'On · unranked' : 'Off · standard'}</small>
        </span>
      </button>
      <p className="ms-living-copy">
        {on ? (
          <>
            <b>Advanced combat:</b> perfect evades, hit-confirmed recovery links, three-move chains and launches. Ordinary play still works;
            records stay separate.
          </>
        ) : (
          <>
            <b>Standard controls and rules,</b> exactly as always.
          </>
        )}
      </p>
      <div className="ma-acts">
        <button type="button" className={`ms-opt ${dojo ? 'on' : ''}`} data-testid="mastery-dojo" aria-pressed={dojo} onClick={onDojo}>
          {dojo ? 'Dojo selected' : 'Mastery Dojo'}
        </button>
        <button type="button" className="ms-opt" data-testid="mastery-codex" onClick={onCodex}>
          Combo cards
        </button>
      </div>
      {invite && (
        <div className="ma-invite" role="note" data-testid="mastery-invite">
          <b>New: Mastery Rules</b>
          <span>Optional advanced combat. Ten short lessons teach it on the real rules.</span>
          <div>
            <button
              type="button"
              className="ms-opt on"
              onClick={() => {
                onDojo();
                dismiss();
              }}
            >
              Try training
            </button>
            <button type="button" className="ms-opt" onClick={dismiss}>
              Not now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ codex */
export function MasteryCodex({ onClose, hero }: { onClose: () => void; hero?: string }) {
  const ids = Object.keys(MASTERY_PROFILES);
  const [sel, setSel] = useState(() => (hero && ids.includes(hero) ? hero : ids[0]));
  const [tab, setTab] = useState<'hero' | 'rules'>('hero');
  const rec = useMemo(() => loadRecord(), []),
    ref = useRef<HTMLDivElement>(null),
    back = useRef<Element | null>(null);
  useEffect(() => {
    back.current = document.activeElement;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => {
      window.removeEventListener('keydown', k, true);
      (back.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);
  const p = MASTERY_PROFILES[sel];
  return createPortal(
    <div
      className="ma-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="Mastery combo cards"
      data-testid="mastery-codex-panel"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ma-codex" ref={ref}>
        <header className="ma-head">
          <div>
            <small>Fracture Mastery</small>
            <h2>Combo cards</h2>
          </div>
          <div className="ma-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'hero'}
              className={tab === 'hero' ? 'on' : ''}
              onClick={() => setTab('hero')}
            >
              Heroes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rules'}
              className={tab === 'rules' ? 'on' : ''}
              onClick={() => setTab('rules')}
            >
              Shared rules
            </button>
          </div>
          <button type="button" className="ma-x" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </header>
        {tab === 'hero' ? (
          <div className="ma-cbody">
            <nav className="ma-heroes" aria-label="Hero">
              {ids.map(h => (
                <button
                  key={h}
                  type="button"
                  className={h === sel ? 'on' : ''}
                  aria-pressed={h === sel}
                  onClick={() => setSel(h)}
                  data-testid={`codex-${h}`}
                >
                  <img src={face(h)} alt="" draggable={false} />
                  <span>
                    <b>{heroName(h)}</b>
                    <small>{MASTERY_PROFILES[h].title}</small>
                  </span>
                </button>
              ))}
            </nav>
            <section className="ma-hero" aria-live="polite">
              <p className="ma-kicker">
                {heroName(sel)} · {p.title}
              </p>
              <h3>{p.mechanic}</h3>
              <div className="ma-cards">
                {p.combos.map(c => (
                  <article key={c.id} className="ma-card">
                    <h4>{c.name}</h4>
                    <ol className="ma-steps">
                      {c.steps.map((st, i) => (
                        <li key={i}>
                          <i>{i + 1}</i>
                          {st}
                        </li>
                      ))}
                    </ol>
                    <p>
                      <b>When:</b> {c.cond}
                    </p>
                    <p className="ma-pay">
                      <b>Payoff:</b> {c.payoff}
                    </p>
                  </article>
                ))}
              </div>
              <p className="ma-fine">
                Launches:{' '}
                {p.launch.length
                  ? p.launch.map(s => s.toUpperCase()).join(' and ') + ' (ordinary foes only)'
                  : 'none; this hero answers on the ground'}
                . Ultimates and V signatures are never cancelled.
              </p>
              {rec.heroes[sel] && (
                <p className="ma-fine">
                  Your Mastery runs as {heroName(sel)}: {rec.heroes[sel].runs} · perfect evades {rec.heroes[sel].evades} · finishers{' '}
                  {rec.heroes[sel].finishers}
                </p>
              )}
            </section>
          </div>
        ) : (
          <div className="ma-rulesgrid">
            {[
              [
                'Perfect evade',
                `Dash so a real, telegraphed attack is refused within ${sec(MR.evadeWin)} of the dash starting. Body contact never counts. One per attack, then a ${sec(MR.evadeCd)} cooldown. A late dash is still a normal, safe dodge.`,
              ],
              [
                'Opening',
                `A perfect evade (or Vex's perfect parry) opens about ${sec(MR.riposteTicks)}: the next move you start that really hits gains a bounded bonus, once.`,
              ],
              [
                'Recovery link',
                'Only after a move really hit, in its last 0.14–0.22 s: a fresh dash or ability starts at once. Costs and cooldowns stay paid. Ultimates, V signatures and guards never link.',
              ],
              [
                'Chain',
                `Three different moves (Q, E, R), each hitting within ${sec(MR.chainWin)} of the last: the first hit of the third move is the finisher, +${MR.finisherBonus * 100}%, then a short lock. A move whose blast lands later still counts if it was cast in time. Stances (Surge Step, Vex's guards and Legion) count when used in reach. Repeats, auto strikes, companions and effects never count.`,
              ],
              [
                'Launch',
                `Some moves lift ordinary foes for ${sec(MR.liftTicks)}: hits on a hanging foe gain +${MR.airBonus * 100}%, then it lands once. Bosses, rivals and heavies resist; relaunch has a cooldown.`,
              ],
              [
                'Records',
                'Mastery runs are unranked with their own records and cosmetic feats. The Dojo and training never earn marks or unlocks.',
              ],
            ].map(([t, d]) => (
              <article key={t} className="ma-card">
                <h4>{t}</h4>
                <p>{d}</p>
              </article>
            ))}
            <article className="ma-card ma-feats">
              <h4>Feats</h4>
              <ul>
                {(Object.keys(FEATS) as (keyof typeof FEATS)[]).map(f => (
                  <li key={f} className={rec.feats[f] ? 'got' : ''}>
                    <b>{FEATS[f].name}</b>
                    <small>{FEATS[f].how}</small>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ live cue */
const CUE: Record<string, string> = { evade: 'PERFECT EVADE', link: 'LINK', chain: 'FINISHER READY', finisher: 'FINISHER', riposte: '' };
export function MasteryCue({ m, reduced }: { m: MasteryHud; reduced: boolean }) {
  const last = m.ev[m.ev.length - 1],
    [flash, setFlash] = useState<{ id: number; k: string; n: number; tag?: string } | null>(null),
    seen = useRef(last?.id ?? 0);
  useEffect(() => {
    const fresh = m.ev.filter(e => e.id > seen.current);
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].id;
    const big = [...fresh]
      .reverse()
      .find(e => e.k === 'evade' || e.k === 'finisher' || e.k === 'counter' || e.k === 'link' || e.k === 'launch' || e.k === 'precision');
    if (big) setFlash(big);
  }, [m.ev]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(t);
  }, [flash]);
  const idle = m.step === 0 && !m.ripKind && !flash && !m.link;
  const label = flash
    ? flash.k === 'counter'
      ? `${RIP_LABEL[(flash.tag as RipKind) ?? 'momentum'] ?? 'COUNTER'} +${flash.n}%`
      : flash.k === 'finisher'
        ? `FINISHER +${flash.n}%`
        : flash.k === 'launch'
          ? 'LAUNCH'
          : flash.k === 'precision'
            ? 'PRECISE +12%'
            : (CUE[flash.k] ?? '')
    : '';
  return (
    <div className={`ma-cue ${idle ? 'idle' : ''} ${reduced ? 'calm' : ''}`} data-testid="mastery-cue" aria-hidden={idle}>
      {flash && (
        <div key={flash.id} className={`ma-flash k-${flash.k}`} role="status">
          {label}
        </div>
      )}
      <div className="ma-ribbon" aria-label={`Chain ${m.step} of 3${m.armed ? ', finisher ready' : ''}`}>
        {[1, 2, 3].map(i => (
          <i key={i} className={i <= m.step ? 'on' : ''} />
        ))}
        {m.armed && <b>FINISH</b>}
        {m.link && <em className="ma-link">LINK</em>}
      </div>
      {m.ripKind && (
        <div className="ma-open" style={{ ['--k' as string]: String(Math.min(1, m.ripLeft / (MR.riposteTicks / 60))) }}>
          <span>{RIP_LABEL[m.ripKind]}</span>
          <small>next hit +{Math.round(m.ripTotal * 100)}%</small>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Dojo */
export function DojoPanel({ d, onCmd: send, onExit }: { d: DojoView; onCmd: (c: string) => void; onExit: () => void }) {
  const onCmd = (c: string) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    send(c);
  };
  const [open, setOpen] = useState(true);
  const cur = LESSONS.find(l => l.n === d.lesson) ?? null;
  const doneAll = { ...d.saved, ...d.done };
  return (
    <aside className={`ma-dojo ${open ? '' : 'min'}`} data-testid="dojo-panel" aria-label="Mastery Dojo">
      <header>
        <div>
          <small>Mastery Dojo · practice only</small>
          <h3>{cur ? `${cur.n}. ${cur.title}` : 'Free practice'}</h3>
        </div>
        <button
          type="button"
          className="ma-x"
          aria-label={open ? 'Collapse' : 'Expand'}
          aria-expanded={open}
          onClick={e => {
            setOpen(o => !o);
            e.currentTarget.blur();
          }}
        >
          {open ? '–' : '+'}
        </button>
      </header>
      {open && (
        <>
          <p className={`ma-goal ${d.result === 'success' ? 'ok' : d.result === 'wrong-hero' ? 'warn' : ''}`} data-testid="dojo-goal">
            {d.result === 'success' ? (
              <>
                <b>Success.</b> {cur?.goal}
              </>
            ) : (
              d.goal
            )}
          </p>
          {cur && d.result !== 'wrong-hero' && <p className="ma-hint">{cur.hint}</p>}
          <div className="ma-dacts">
            {d.result === 'success' && d.lesson < LESSONS.length && (
              <button type="button" className="ms-opt on" data-testid="dojo-next" onClick={() => onCmd('next')}>
                Next lesson
              </button>
            )}
            <button type="button" className="ms-opt" data-testid="dojo-reset" onClick={() => onCmd('reset')}>
              {d.result === 'success' ? 'Retry' : 'Reset'}
            </button>
            <button type="button" className="ms-opt" onClick={onExit}>
              Return
            </button>
          </div>
          <ol className="ma-lessons" aria-label="Lessons">
            {LESSONS.map(l => {
              const wrong = !!l.hero && l.hero !== d.hero;
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    className={`${l.n === d.lesson ? 'on' : ''} ${doneAll[l.id] ? 'done' : ''}`}
                    aria-current={l.n === d.lesson}
                    title={wrong ? `Play as ${heroName(l.hero!)} to practise this lesson` : l.goal}
                    onClick={() => onCmd(`sel:${l.n}`)}
                    data-testid={`dojo-l${l.n}`}
                  >
                    <i>{doneAll[l.id] ? '✓' : l.n}</i>
                    <span>{l.title}</span>
                    {wrong && <em>{heroName(l.hero!)}</em>}
                  </button>
                </li>
              );
            })}
            <li>
              <button type="button" className={d.lesson === 0 ? 'on' : ''} onClick={() => onCmd('sel:0')} data-testid="dojo-free">
                <i>∞</i>
                <span>Free practice</span>
              </button>
            </li>
          </ol>
        </>
      )}
    </aside>
  );
}
