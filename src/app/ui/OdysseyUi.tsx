/** B55 Fracture Odyssey UI: the in-run journey plaque, the exit confirmation, the sanctuary (one choice per fighter), the route / vote map, the travel-and-arrival card and the results timeline. Pure views of `snapshot.ody`; every action carries the stage epoch. */
import { mmss } from '../../core/format';
import { useEffect, useRef } from 'react';
import type { OdyHud, Choice } from '../../odyssey/view';
import { odyArt } from '../../odyssey/assets';
import { ASSET_BASE } from '../assetBase';
import './b55.css';

const img = (rel: string) => `${ASSET_BASE}${rel}`;
const ICO: Record<string, string> = { breach: 'breach', relay: 'relay', escort: 'escort', hunt: 'hunt', seal: 'seal' };
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const TOKEN_ICON: Record<string, string> = {
  res_gloam: 'res_gloam',
  res_ashen: 'res_ashen',
  res_aetherfall: 'res_aetherfall',
  res_paradox: 'res_paradox',
};
const pct = (v: number) => `${Math.max(0, Math.min(100, Math.round(v * 100)))}%`;

export function OdysseyHud({ o }: { o: OdyHud }) {
  if (o.stage !== 'combat' && o.stage !== 'clear_pending' && o.stage !== 'exit_open') return null;
  const ob = o.objective,
    icon = ob ? (ICO[ob.family] ?? 'hunt') : 'hunt';
  return (
    <aside className={`ody-hud ${o.kind} ${ob?.interrupted ? 'warn' : ''}`} data-testid="ody-hud" aria-label="Fracture Odyssey journey">
      <header>
        <span className="ody-chap">
          {o.kind === 'secret' ? 'HIDDEN' : o.kind === 'finale' ? 'FINALE' : `CHAPTER ${ROMAN[o.chapter + 1] ?? o.chapter + 1}`}
        </span>
        <b>{o.name}</b>
        <span role="img" className="ody-pips" aria-label="Journey progress">
          {o.journey.map((j, i) => (
            <u
              key={i}
              className={`${j.guardianDown ? 'done' : ''} ${j.live ? 'live' : ''} ${j.arena === 'archive' ? 'secret' : ''}`}
              title={`${j.name}${j.guardianDown ? ' (cleared)' : ''}`}
            />
          ))}
        </span>
        <span className={`ody-risk ${o.risk}`} title={o.riskNote}>
          {o.riskName}
        </span>
      </header>
      {ob && (
        <div className="ody-obj" data-testid="ody-objective">
          <img src={img(odyArt.icon(icon))} alt="" draggable={false} />
          <div>
            <p>{ob.text}</p>
            <span
              className="ody-bar"
              role="progressbar"
              aria-label="Objective progress"
              aria-valuenow={Math.round(ob.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i style={{ width: pct(ob.progress) }} />
            </span>
          </div>
        </div>
      )}
      {(o.resonance.length > 0 || o.fragments > 0 || o.mod) && (
        <footer>
          <span role="img" className="ody-res" aria-label={`Resonance ${o.resonance.length}`}>
            {o.resonance.map(t => (
              <img
                key={t}
                src={img(odyArt.icon(TOKEN_ICON[t] ?? 'res_star'))}
                alt=""
                title={`${t.replace('res_', '')} resonance`}
                draggable={false}
              />
            ))}
            {o.fragments > 0 && (
              <span className="ody-frag" title="Resonance fragments attuned">
                <img src={img(odyArt.icon('fragment'))} alt="" draggable={false} />
                {o.fragments}
              </span>
            )}
          </span>
          {o.mod && (
            <em className="ody-mod" title="Finale modifier">
              {o.modName}
            </em>
          )}
        </footer>
      )}
    </aside>
  );
}

interface Acts {
  slots: number[];
  epoch: number;
  onDepart: () => void;
  onStay: () => void;
  onPick: (slot: number, id: string) => void;
  onVote: (slot: number, id: string) => void;
  onAbstain: (slot: number) => void;
  online: boolean;
  names: string[];
}

function useKeys(fn: (e: KeyboardEvent) => void, deps: unknown[]) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = (e: KeyboardEvent) => ref.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // biome-ignore lint/correctness/useExhaustiveDependencies: the caller owns the list; the handler is always the latest one
  }, deps);
}

function ExitPrompt({ o, a }: { o: OdyHud; a: Acts }) {
  useKeys(e => {
    if (e.key === 'Enter' || e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      a.onDepart();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      a.onStay();
    }
  }, []);
  return (
    <div className="overlay ody-overlay" data-testid="ody-exit">
      <section className="ody-card ody-exit" role="dialog" aria-modal="true" aria-label="Leave this realm">
        <img className="ody-ico-lg" src={img(odyArt.icon('sanctuary'))} alt="" draggable={false} />
        <h2>Leave {o.name}?</h2>
        <p>The guardian is down. Anything left on the ground is pulled to you as you go. You will not return to this realm.</p>
        <div className="ody-actions">
          <button type="button" className="ody-btn primary" data-testid="ody-depart" data-pad-default onClick={a.onDepart}>
            Step through <kbd>Enter</kbd>
          </button>
          <button type="button" className="ody-btn" data-testid="ody-stay" onClick={a.onStay}>
            Stay a moment <kbd>Esc</kbd>
          </button>
        </div>
      </section>
    </div>
  );
}

const choiceIcon = (c: Choice) =>
  c.tag === 'heal' || c.tag === 'revive' ? 'sanctuary' : c.tag === 'drive' ? 'risk' : c.tag === 'relic' ? 'fragment' : 'lore';
function Sanctuary({ o, a }: { o: OdyHud; a: Acts }) {
  const sd = o.sanctuary!;
  const mine = sd.slots.filter(s => a.slots.includes(s.slot));
  useKeys(
    e => {
      const n = Number(e.key);
      if (!(n >= 1 && n <= 9)) return;
      const first = mine.find(s => s.pick === null);
      const c = first?.choices[n - 1];
      if (first && c) {
        e.preventDefault();
        a.onPick(first.slot, c.id);
      }
    },
    [sd.epoch, mine.map(s => s.pick).join()],
  );
  const left = sd.limit > 0 ? Math.max(0, Math.ceil(sd.limit - sd.t)) : null;
  return (
    <div
      className="overlay ody-overlay sanct"
      data-testid="ody-sanctuary"
      style={{ ['--ody-bg' as string]: `url(${img(odyArt.sanctuary)})` }}
    >
      <section className="ody-card ody-sanct" role="dialog" aria-modal="true" aria-label="Sanctuary">
        <header>
          <p className="eyebrow">A quiet moment between realms</p>
          <h2>SANCTUARY</h2>
          {left !== null && (
            <span className="ody-timer" data-testid="ody-timer">
              {left}s
            </span>
          )}
        </header>
        <p className="ody-lede">Each fighter takes one gift, once. Nothing here can be repeated.</p>
        <div className="ody-slots">
          {sd.slots.map(s => {
            const you = a.slots.includes(s.slot),
              who = a.names[s.slot] ?? `P${s.slot + 1}`;
            return (
              <section key={s.slot} className={`ody-slot ${s.pick ? 'taken' : ''}`} aria-label={`${who}'s gift`}>
                <h3>
                  {who}
                  {!you && <small> · partner</small>}
                </h3>
                {s.pick ? (
                  <p className="ody-picked" data-testid={`ody-picked-${s.slot}`}>
                    Chosen: {s.choices.find(c => c.id === s.pick)?.label ?? s.pick}
                  </p>
                ) : you ? (
                  <div className="ody-choices">
                    {s.choices.map((c, i) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`ody-choice ${c.tag}`}
                        data-testid={`ody-choice-${s.slot}-${c.tag}`}
                        data-pad-default={i === 0 && s.slot === mine[0]?.slot ? '' : undefined}
                        onClick={() => a.onPick(s.slot, c.id)}
                      >
                        <img src={img(odyArt.icon(choiceIcon(c)))} alt="" draggable={false} />
                        <span>
                          <b>{c.label}</b>
                          <small>{c.sub}</small>
                        </span>
                        <kbd>{i + 1}</kbd>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="ody-wait">Choosing…</p>
                )}
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function RouteSelect({ o, a }: { o: OdyHud; a: Acts }) {
  const r = o.route!,
    left = r.limit > 0 && r.t >= 0 ? Math.max(0, Math.ceil(r.limit - r.t)) : null,
    voted = (slot: number) => r.votes[slot];
  const mine = a.slots[0] ?? 0;
  useKeys(
    e => {
      const n = Number(e.key);
      if (n >= 1 && n <= r.options.length && voted(mine) == null) {
        e.preventDefault();
        a.onVote(mine, r.options[n - 1].id);
      }
    },
    [r.epoch, r.votes.join()],
  );
  return (
    <div className="overlay ody-overlay route" data-testid="ody-route">
      <section
        className="ody-card ody-routecard"
        role="dialog"
        aria-modal="true"
        aria-label="Choose the road"
        style={{ ['--ody-map' as string]: `url(${img(odyArt.map)})` }}
      >
        <header>
          <p className="eyebrow">The road ahead</p>
          <h2>CHOOSE YOUR ROAD</h2>
          {left !== null && (
            <span className="ody-timer" data-testid="ody-timer" aria-live="polite">
              {left}s
            </span>
          )}
        </header>
        <p className="ody-lede">
          {a.online || a.slots.length > 1
            ? 'Vote together. If you disagree when the timer ends, the host’s vote decides.'
            : 'Pick where the journey leads next.'}
        </p>
        <div className="ody-opts">
          {r.options.map((c, i) => {
            const who = r.votes.map((v, s) => (v === c.id ? s : -1)).filter(s => s >= 0);
            return (
              <button
                key={c.id}
                type="button"
                className={`ody-dest ${c.tag} ${who.length ? 'voted' : ''}`}
                data-testid={`ody-route-${c.id.replace(':', '-')}`}
                data-pad-default={i === 0 ? '' : undefined}
                disabled={voted(mine) != null}
                onClick={() => a.onVote(mine, c.id)}
              >
                <img
                  className="ody-dest-art"
                  src={
                    c.id.startsWith('rival:')
                      ? `${ASSET_BASE}art/rivals/${c.id.slice(6)}/backdrop.webp`
                      : img(odyArt.dest(c.tag === 'finale' ? 'seam' : c.id === 'archive' ? 'archive' : c.id))
                  }
                  alt=""
                  draggable={false}
                />
                <span className="ody-dest-t">
                  <b>{c.label}</b>
                  <small>{c.sub}</small>
                </span>
                <kbd>{i + 1}</kbd>
                {who.length > 0 && (
                  <span className="ody-votes">
                    {who.map(s => (
                      <i key={s}>{a.names[s] ?? `P${s + 1}`}</i>
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {a.slots.length > 0 && voted(mine) != null && !r.resolved && (
          <p className="ody-wait" role="status">
            {r.votes.every(v => v != null) ? 'Setting out…' : 'Waiting for your partner…'}
          </p>
        )}
        {r.resolved && (
          <p className="ody-wait" role="status">
            Route chosen: {r.note}
          </p>
        )}
        {(a.online || a.slots.length > 1) && !r.resolved && voted(mine) == null && (
          <button type="button" className="ody-btn ghost" data-testid="ody-abstain" onClick={() => a.onAbstain(mine)}>
            Let my partner decide
          </button>
        )}
        {o.resonance.length > 0 && (
          <footer className="ody-foot">
            <span>Resonance carried</span>
            {o.resonance.map(t => (
              <img key={t} src={img(odyArt.icon(TOKEN_ICON[t] ?? 'res_star'))} alt={t} title={t.replace('res_', '')} draggable={false} />
            ))}
          </footer>
        )}
      </section>
    </div>
  );
}

function Transfer({ o }: { o: OdyHud }) {
  const t = o.transfer!;
  return (
    <div
      className="overlay ody-overlay travel"
      data-testid="ody-travel"
      role="status"
      aria-live="polite"
      aria-label={`Travelling to ${t.to}`}
    >
      <figure className="ody-arrive">
        <img src={img(odyArt.dest(t.toArena === 'aetherfall' ? 'aetherfall' : t.toArena))} alt="" draggable={false} />
        <figcaption>
          <p className="eyebrow">
            {o.kind === 'finale'
              ? 'THE FINAL ROAD'
              : o.kind === 'secret'
                ? 'A HIDDEN PATH'
                : `CHAPTER ${ROMAN[o.chapter + 1] ?? o.chapter + 1}`}
          </p>
          <h2>{t.to}</h2>
          <p>
            {o.guardian ? `Guardian: ${o.guardian}` : ''}
            {o.riskNote ? ` · ${o.riskNote}` : ''}
          </p>
          <span className="ody-load" aria-hidden="true">
            <i />
          </span>
          <small>{t.ready.every(Boolean) ? 'Ready' : 'Shaping the realm…'}</small>
        </figcaption>
      </figure>
    </div>
  );
}

export function OdysseyOverlay(p: { o: OdyHud } & Acts) {
  const { o, ...a } = p;
  if (o.stage === 'exit_prompt') return <ExitPrompt o={o} a={a} />;
  if (o.stage === 'sanctuary' && o.sanctuary) return <Sanctuary o={o} a={a} />;
  if (o.stage === 'route_select' && o.route) return <RouteSelect o={o} a={a} />;
  if (o.stage === 'transferring' && o.transfer) return <Transfer o={o} />;
  return null;
}

/** Results: the journey as a timeline of the realms visited, what was felled and found. */
export function JourneyTimeline({ o }: { o: OdyHud }) {
  const r = o.result;
  return (
    <section className="ody-journey" data-testid="ody-journey" aria-label="Journey summary">
      <h3>The journey</h3>
      <ol>
        {o.journey.map(j => (
          <li key={j.ix} className={`${j.guardianDown ? 'done' : 'lost'} ${j.arena}`}>
            <img src={img(odyArt.dest(j.arena))} alt="" draggable={false} />
            <span>
              <b>{j.name}</b>
              <small>
                {j.guardianDown ? `${j.guardian} fell` : 'the run ended here'} · {mmss(j.seconds)}
                {j.fragment ? ' · fragment' : ''}
                {j.sideDone ? ' · side deed' : ''}
              </small>
            </span>
          </li>
        ))}
      </ol>
      <p className="ody-sum">
        {r
          ? `${r.guardians.length} guardians felled · ${r.resonance.length} resonance${r.archive ? ' · the Silent Archive answered' : ''}${r.discoveries.length ? ` · ${r.discoveries.length} discoveries` : ''}`
          : `${o.journey.filter(j => j.guardianDown).length} guardians felled`}
      </p>
    </section>
  );
}
