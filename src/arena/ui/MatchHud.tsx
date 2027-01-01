/** What sits over the pitch while a match runs: scoreboard, side feed, the round control emblems, the line-up card, the goal moment. Everything stays outside the part of the screen the camera plays in. */
import { GUEST, GUEST_TEXT } from '../core/guests';
import { GUEST_COL } from '../presentation/view/colours';
import { ASSET_BASE } from '../../app/assetBase';
import { useEffect, useMemo, useRef, type CSSProperties, type Ref } from 'react';
import { formIdOf } from '../../presentation/forms/forms';
import { HEROES, TUNE, nextForm } from '../content/kits';
import { CORE_R, PLAYER_R, type Ev, type Team } from '../core/types';
import { FULL_CHAIN, TRICKS, TRICK_TEXT } from '../core/chain';
import { level } from '../core/levels';
import type { FeedItem, Session } from '../presentation/controller';
import { drawMap } from '../presentation/minimap';
import type { Combo } from '../presentation/presenter';
import type { DockKeys } from '../presentation/input';
import type { PV, RView } from '../presentation/snapshot';
import { Ic, type IconName } from './icons';
import { abilityIcon, arArt, fmtClock, formArt, moveIcon, portrait, starArt, type Settings } from './kit';

export interface TeamInfo {
  name: string;
  crest: number;
}
type Goal = Extract<Ev, { t: 'goal' }>;
const css = (v: Record<string, string | number>) => v as CSSProperties;
const inForm = (p: PV) => p.form > 0 && p.formT > 0,
  /** a match with awakened rules never ends the form */ endless = (p: PV) => p.formT > 6000,
  formDur = (p: PV) => Math.max(1, (HEROES[p.hero].forms[p.form]?.mods.dur ?? 10) * 60);

export function Scoreboard({
  rv,
  session,
  teams,
  tc,
  bump,
  crest,
  pennant,
  subtitle,
  ref,
}: {
  rv: RView;
  session: Session;
  teams: [TeamInfo, TeamInfo];
  tc: (t: Team) => string;
  bump: [number, number];
  crest: (t: Team) => string;
  pennant: (t: Team) => string | null;
  subtitle?: string;
  ref: Ref<HTMLElement>;
}) {
  const so = rv.phase === 'so_live' || rv.phase === 'so_intro' || rv.phase === 'so_result',
    warn = !rv.ot && rv.clock < 30 * 60 && rv.phase === 'live' && !session.cfg.noClock;
  const wing = (t: Team) => {
    const flag = pennant(t),
      list = rv.players.filter(p => p.team === t);
    return (
      <div className="arh-wing" data-team={t} style={css({ '--tc': tc(t) })}>
        {flag && <img className="arh-pennant" src={flag} alt="" aria-hidden />}
        <div className="arh-faces">
          {list.map(p => (
            <span
              key={p.idx}
              className="arh-face"
              data-form={inForm(p) ? 1 : 0}
              data-me={session.localSeats.includes(p.idx) ? 1 : 0}
              data-away={p.disconnected ? 1 : 0}
              data-ready={p.formReady && !inForm(p) ? 1 : 0}
              style={css({ '--hc': HEROES[p.hero].accent, '--f': inForm(p) ? Math.min(1, p.formT / formDur(p)) : 0 })}
            >
              <img src={portrait(p.hero, inForm(p) ? p.form : 0)} alt={`${p.name}, ${HEROES[p.hero].name}`} />
            </span>
          ))}
        </div>
        <b className="arh-score" key={rv.score[t]} data-bump={bump[t]} data-testid={`ar-score-${t}`}>
          {rv.score[t]}
        </b>
        <span className="arh-name">
          <img src={crest(t)} alt="" />
          <em>{teams[t].name}</em>
        </span>
      </div>
    );
  };
  return (
    <header className="arh-board" ref={ref} aria-live="off" data-testid="ar-scoreboard">
      {wing(0)}
      <div className="arh-clock" data-warn={warn ? 1 : 0}>
        <time data-testid="ar-clock" data-word={so ? 1 : 0}>
          {so ? 'SHOOT-OUT' : session.cfg.noClock ? '∞' : fmtClock(rv.clock / 60)}
        </time>
        <small>
          {rv.ot
            ? 'OVERTIME'
            : (subtitle ?? (session.cfg.practice ? 'PRACTICE' : session.cfg.cup ? 'FRACTURE CUP' : session.cfg.mode.toUpperCase()))}
        </small>
      </div>
      {wing(1)}
      {so && rv.so && (
        <div className="arh-so">
          {([0, 1] as const).map(t => {
            const a = rv.so!.attempts[t];
            return (
              <span key={t} style={css({ '--tc': tc(t) })}>
                {Array.from({ length: Math.max(3, a.length) }, (_, i) => (
                  <i key={i} data-r={a[i] === undefined ? 'p' : a[i] ? 'y' : 'n'} />
                ))}
              </span>
            );
          })}
          <em>{rv.so.att === 0 ? `${teams[0].name} attacks` : `${teams[1].name} attacks`}</em>
        </div>
      )}
    </header>
  );
}

const FEED: Record<FeedItem['kind'], { icon: IconName; say: string }> = {
  save: { icon: 'shield', say: 'Save' },
  pass: { icon: 'assist', say: 'Pass' },
  shot: { icon: 'target', say: 'On target' },
  form: { icon: 'bolt', say: 'Awakens' },
  info: { icon: 'star', say: '' },
  goal: { icon: 'ball', say: 'Goal' },
  skill: { icon: 'star', say: '' },
};
export function Feed({
  items,
  players,
  local,
  tc,
  ref,
}: {
  items: FeedItem[];
  players: PV[];
  local: number[];
  tc: (t: Team) => string;
  ref: Ref<HTMLUListElement>;
}) {
  const shown = items.filter(f => f.kind !== 'pass' || f.who.some(i => local.includes(i))).slice(-3);
  return (
    <ul className="arh-feed" ref={ref} aria-live="polite">
      {shown.map(f => {
        const p = players[f.who[0]],
          q = f.kind === 'pass' ? players[f.who[1]] : null;
        if (!p) return null;
        return (
          <li
            key={f.id}
            data-kind={f.kind}
            data-testid={f.kind === 'form' ? 'ar-awake' : undefined}
            style={css({ '--tc': tc(p.team), '--hc': HEROES[p.hero].accent })}
          >
            <img src={portrait(p.hero, f.form ?? 0)} alt="" />
            <b>{p.name}</b>
            {q ? (
              <>
                <Ic n="assist" size={14} />
                <b>{q.name}</b>
              </>
            ) : f.kind === 'form' ? (
              <em>{HEROES[p.hero].forms[f.form ?? 1]?.name}</em>
            ) : (
              <>
                <Ic n={FEED[f.kind].icon} size={14} />
                <span>{FEED[f.kind].say || f.text}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Who has just come onto the pitch and what it does, until it has done it once. */
export function GuestNote({ rv }: { rv: RView }) {
  const g = rv.guest;
  if (!g || rv.phase !== 'live' || g.acts < GUEST.acts || g.st === 'fall') return null;
  const t = GUEST_TEXT[g.kind];
  return (
    <div className="arh-guest" key={g.kind} style={css({ '--gc': GUEST_COL[g.kind] })} data-testid="ar-guest" role="status">
      <img src={`${ASSET_BASE}art/b22/${g.kind}_f0.png`} alt="" />
      <b>{t.name}</b>
      <span>{t.does}</span>
    </div>
  );
}

/** One athlete's controls: the awakening, two abilities, the signature and the boost they all spend. */
export const liftOf = (rv: RView, seat: number): 'feet' | 'air' | null => {
  const p = rv.players[seat],
    c = rv.core;
  if (rv.phase !== 'live' || !level(p, c) || Math.hypot(c.x - p.x, c.y - p.y) > PLAYER_R + CORE_R + TUNE.flickReach) return null;
  return c.z > 0 ? 'air' : 'feet';
};
/** what the magnet would do now: meet a rival's shot, pull a free core, or nothing */
export const magnetOf = (rv: RView, seat: number): 'shot' | 'pull' | null => {
  const p = rv.players[seat],
    c = rv.core,
    dx = p.x - c.x,
    dy = p.y - c.y,
    d = Math.hypot(dx, dy),
    v = Math.hypot(c.vx, c.vy);
  if (rv.phase !== 'live' || !level(p, c) || c.z > TUNE.bodyHeight || c.holder === seat) return null;
  if (v > TUNE.blockSpeed && d < v * 0.6 && (dx * c.vx + dy * c.vy) / (v * (d || 1)) > 0.9) return 'shot';
  const theirs = c.holder >= 0 && rv.players[c.holder]?.team !== p.team;
  return d < TUNE.magnetR && !theirs ? 'pull' : null;
};
/** The body moves: slide (dive in the sky), flight and supersonic speed, each with its own ring. */
function Moves({ p, keys, up }: { p: PV; keys: DockKeys; up: boolean }) {
  const sky = p.air > 0 && p.alt > 0.5,
    down = p.ko > 0,
    wait = Math.min(1, p.slideCd / TUNE.slideCd),
    slideOk = !down && (sky || (wait <= 0 && p.energy >= TUNE.slideCost)),
    flyOk = !down && (p.air > 0 || p.energy >= TUNE.flyCost),
    fast = p.sonic > 0 ? 1 : Math.min(1, p.rush / TUNE.sonicAfter);
  return (
    <div className="arh-body" data-testid="ar-moves">
      <div
        className="arh-mv"
        data-on={p.slideT > 0 || p.air === 4 ? 1 : 0}
        data-ready={slideOk ? 1 : 0}
        style={css({ '--f': sky ? 0 : 1 - wait })}
        title={sky ? 'Dive: slam down on the pitch, or through the core' : 'Slide: takes the core from a rival and ducks a supersonic hit'}
      >
        <i />
        <img key={sky ? 'dive' : 'slide'} src={moveIcon(sky ? 'dive' : 'slide')} alt="" />
        <kbd>{keys[7]}</kbd>
        <small>{sky ? 'Dive' : 'Slide'}</small>
      </div>
      <div
        className="arh-mv"
        data-on={p.air > 0 ? 1 : 0}
        data-ready={flyOk ? 1 : 0}
        data-hot={up && p.air === 0 && flyOk ? 1 : 0}
        style={css({ '--f': p.alt })}
        title="Hold to take off for the Sky Arena. Flying burns boost."
      >
        <i />
        <img src={moveIcon('fly')} alt="" />
        <kbd>Hold {keys[8]}</kbd>
        <small>{p.air > 0 ? 'Flying' : 'Fly'}</small>
      </div>
      <div
        className="arh-mv"
        data-on={p.sonic > 0 ? 1 : 0}
        data-ready={!down && (p.sonic > 0 || p.energy > 0) ? 1 : 0}
        style={css({ '--f': fast })}
        title="Keep boosting to go supersonic. A supersonic hit knocks a rival out."
      >
        <i />
        <img src={moveIcon('sonic')} alt="" />
        <small>Supersonic</small>
      </div>
    </div>
  );
}
/** The tricks strung together: the newest large, the chain under it, and the time left to add another. */
export function Chain({ p, combo, slot, count }: { p: PV; combo: Combo | undefined; slot: number; count: number }) {
  if (!combo || p.chainT <= 0) return null;
  const id = TRICKS[combo.last],
    full = combo.list.length >= FULL_CHAIN;
  return (
    <aside
      className="arh-chain"
      data-side={count > 1 && slot === 0 ? 'left' : 'right'}
      data-full={full ? 1 : 0}
      style={css({ '--hc': HEROES[p.hero].accent, '--t': Math.min(1, p.chainT / TUNE.chainTime) })}
      aria-live="polite"
      data-testid="ar-chain"
    >
      <div className="now" key={combo.key}>
        <span className="face">
          <img src={moveIcon(id)} alt="" />
        </span>
        <span className="say">
          <b>{TRICK_TEXT[id].name}</b>
          <small>{TRICK_TEXT[id].pays}</small>
        </span>
      </div>
      {combo.list.length > 1 && (
        <div className="row">
          {combo.list.slice(-6).map(t => (
            <img key={t} src={moveIcon(TRICKS[t])} alt="" />
          ))}
          <strong key={combo.list.length}>{full ? `Full chain ×${combo.list.length}` : `Chain ×${combo.list.length}`}</strong>
        </div>
      )}
      <i className="left" />
    </aside>
  );
}
export function MiniMap({ rv, local, cols, mid }: { rv: RView; local: number[]; cols: [string, string]; mid: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (cv.current) drawMap(cv.current, rv, cols, local, performance.now() / 1000);
  });
  return <canvas ref={cv} className="arh-map" data-mid={mid ? 1 : 0} aria-hidden data-testid="ar-map" />;
}
/** The awakening: a portrait inside the ring that fills. */
export function FormRing({ p, cue }: { p: PV /** the key to press, when there is one */; cue?: string }) {
  const h = HEROES[p.hero],
    nextAt = nextForm(p.hero, p.tier),
    next = h.forms[nextAt],
    on = inForm(p),
    ready = !!p.formReady && !on,
    id = formIdOf(p.hero, on ? p.form : nextAt),
    fill = on ? Math.min(1, p.formT / formDur(p)) : Math.min(1, p.resonance / next.threshold);
  const label = on
    ? `${h.forms[p.form].name}, ${endless(p) ? 'for the whole match' : `${Math.ceil(p.formT / 60)} seconds left`}`
    : ready
      ? `Awaken ${h.forms[p.formReady].name}`
      : `Resonance ${Math.floor(p.resonance)} of ${next.threshold} for ${next.name}`;
  return (
    <div
      className="arh-form"
      data-ready={ready ? 1 : 0}
      data-on={on ? 1 : 0}
      data-fin={p.fin}
      style={css({ '--f': fill })}
      title={label}
      aria-label={label}
      role="img"
    >
      <i className="arh-ring" />
      <img src={portrait(p.hero, on ? p.form : nextAt)} alt="" />
      {on && !endless(p) && <em>{Math.ceil(p.formT / 60)}</em>}
      {ready && cue && <kbd>{cue}</kbd>}
      {ready && id && <strong>{next.name}</strong>}
      {on && p.fin === 1 && cue && <kbd>{cue}</kbd>}
      {on && p.fin > 0 && <strong data-testid="ar-finisher">{p.fin === 2 ? 'Strike now' : 'Finisher ready'}</strong>}
    </div>
  );
}
export function Dock({
  p,
  keys,
  slot,
  count,
  tc,
  names,
  call,
  lift,
  magnet,
  up,
  ref,
}: {
  p: PV;
  keys: DockKeys;
  slot: number;
  count: number;
  tc: string;
  names: boolean;
  /** what the call button would say now; null without teammates */ call: string | null;
  /** the core can be lifted now, or lifted again out of the air */ lift: 'feet' | 'air' | null;
  magnet: 'shot' | 'pull' | null;
  /** the core is up in the Sky Arena */ up: boolean;
  ref?: Ref<HTMLElement>;
}) {
  const h = HEROES[p.hero],
    nextAt = nextForm(p.hero, p.tier),
    on = inForm(p),
    ready = !!p.formReady && !on,
    fill = on ? Math.min(1, p.formT / formDur(p)) : Math.min(1, p.resonance / h.forms[nextAt].threshold);
  const pct = Math.floor(fill * 100),
    awaken =
      p.fin === 2 && on
        ? `Strike now: ${h.finisher}`
        : p.fin === 1 && on
          ? 'Ready your finisher'
          : on
            ? 'Awakened'
            : ready
              ? 'Awaken'
              : `Awaken ${pct}%`;
  return (
    <section
      className="arh-dock"
      ref={ref}
      data-coop={count > 1 ? 1 : 0}
      data-side={count > 1 && slot === 1 ? 'right' : 'left'}
      data-names={names ? 1 : 0}
      style={css({ '--tc': tc, '--hc': h.accent })}
      aria-label={`${h.name} controls`}
      data-testid="ar-dock"
    >
      {count > 1 && <span className="arh-seat">P{slot + 1}</span>}
      <FormRing p={p} cue={keys[3]} />
      {h.abilities.map((a, i) => {
        const cd = i === 2 ? p.sigCd : p.abCd[i],
          short = cd <= 0 && p.energy < a.cost;
        return (
          <div
            key={a.id}
            className="arh-ab"
            data-slot={i}
            data-ready={cd <= 0 && !short ? 1 : 0}
            data-short={short ? 1 : 0}
            style={css({ '--f': Math.min(1, cd / a.cd) })}
            title={`${a.name}: ${a.blurb} Costs ${a.cost} boost.`}
          >
            <img src={abilityIcon(p.hero, i, a)} alt={a.name} />
            {cd > 0 && (
              <>
                <i className="arh-sweep" />
                <em>{cd < 1 ? cd.toFixed(1) : Math.ceil(cd)}</em>
              </>
            )}
            {short && (
              <em className="arh-cost">
                <Ic n="bolt" size={11} />
                {a.cost}
              </em>
            )}
            <kbd>{keys[i]}</kbd>
            <small>{a.name}</small>
          </div>
        );
      })}
      <div
        className="arh-boost"
        data-low={p.energy < 20 ? 1 : 0}
        data-on={p.boosting ? 1 : 0}
        data-sonic={p.sonic > 0 ? 1 : 0}
        role="img"
        aria-label={`Boost ${Math.round(p.energy)}`}
      >
        <i style={{ transform: `scaleX(${Math.min(1, p.energy / TUNE.energyMax)})` }} />
        <u />
        <u />
        <u />
      </div>
      <Moves p={p} keys={keys} up={up} />
      <div className="arh-moves">
        <div
          className="arh-call"
          data-hot={ready || (on && p.fin > 0) ? 1 : 0}
          data-off={on && !p.fin ? 1 : 0}
          data-testid="ar-awaken"
          title="Awaken when the ring is full. While awakened, press again to ready one finisher, then strike the core."
        >
          {!(on && p.fin === 2) && <kbd>{keys[3]}</kbd>}
          <span>{awaken}</span>
        </div>
        <div
          className="arh-call"
          data-hot={lift ? 1 : 0}
          data-testid="ar-lift"
          title="Lift the core: over a rival, or again while it falls"
        >
          <kbd>{keys[5]}</kbd>
          <span>{lift === 'air' ? 'Lift again, or strike' : 'Lift the core'}</span>
        </div>
        <div
          className="arh-call"
          data-hot={magnet ? 1 : 0}
          data-testid="ar-magnet"
          title="Hold to pull a free core to you. Press it right as a shot arrives to send it back."
        >
          <kbd>{keys[6]}</kbd>
          <span>{magnet === 'shot' ? 'Block the shot' : 'Pull the core'}</span>
        </div>
        {call && (
          <div className="arh-call" data-wait={p.pingAge > 0 ? 1 : 0} data-testid="ar-call" title="Call to your teammates">
            <kbd>{keys[4]}</kbd>
            <span>{call}</span>
          </div>
        )}
      </div>
    </section>
  );
}

/** Before the first kickoff: who plays whom. */
export function LineUp({
  rv,
  teams,
  tc,
  crest,
  mine,
}: {
  rv: RView;
  teams: [TeamInfo, TeamInfo];
  tc: (t: Team) => string;
  crest: (t: Team) => string;
  mine: number;
}) {
  const me = rv.players[mine],
    lead = (t: Team) =>
      t === me?.team ? me : (rv.players.find(p => p.team === t && p.hero !== me?.hero) ?? rv.players.find(p => p.team === t));
  return (
    <div className="arh-lineup" aria-hidden>
      {([0, 1] as const).map(t => {
        const p = lead(t);
        return p ? (
          <div key={t} data-team={t} style={css({ '--tc': tc(t), '--hc': HEROES[p.hero].accent })}>
            <i />
            <img className="arh-lead" src={starArt(p.hero)} alt="" />
            <span>
              <img src={crest(t)} alt="" />
              <b>{teams[t].name}</b>
              <small>
                {rv.players
                  .filter(q => q.team === t)
                  .map(q => HEROES[q.hero].name)
                  .join('  ')}
              </small>
            </span>
          </div>
        ) : null;
      })}
    </div>
  );
}

export function GoalMoment({
  ev,
  rv,
  teams,
  tc,
  celeb,
  settings,
}: {
  ev: Goal;
  rv: RView;
  teams: [TeamInfo, TeamInfo];
  tc: (t: Team) => string;
  celeb: boolean;
  settings: Settings;
}) {
  const sc = rv.players[ev.scorer],
    as = ev.assist >= 0 ? rv.players[ev.assist] : null,
    sky = ev.points > 1,
    word = ev.own ? 'OWN GOAL' : sky ? 'SKY GOAL' : 'GOAL',
    art = sc && !ev.own && inForm(sc) ? formArt(sc.hero, sc.form, 'hero') : null;
  const bits = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) =>
        css({
          left: `${(i * 37) % 100}%`,
          animationDelay: `${((i * 53) % 50) / 100}s`,
          '--s': 0.6 + ((i * 29) % 10) / 10,
          '--r': `${(i * 71) % 360}deg`,
        }),
      ),
    [],
  );
  return (
    <div
      className="arh-goal"
      style={css({ '--tc': tc(ev.team), '--hc': sc ? HEROES[sc.hero].accent : '#fff' })}
      data-testid="ar-goal"
      data-own={ev.own ? 1 : 0}
      data-sky={sky ? 1 : 0}
      data-side={ev.team}
    >
      <div className="arh-slab" aria-hidden>
        {celeb && <img className="arh-celeb" src={arArt(`cosm/celeb${settings.celebration % 4}.webp`)} alt="" />}
        <i />
        <i />
      </div>
      {sc && !ev.own && <img className="arh-star" data-form={art ? 1 : 0} src={art ? art.src : starArt(sc.hero)} alt="" aria-hidden />}
      {!ev.own && (
        <div className="arh-bits" aria-hidden>
          {bits.map((s, i) => (
            <u key={i} style={s} />
          ))}
        </div>
      )}
      <div className="arh-say">
        <b role="img" className="arh-word" aria-label={word}>
          {[...word].map((ch, i) => (
            <span key={i} style={css({ '--i': i })}>
              {ch === ' ' ? null : ch}
            </span>
          ))}
        </b>
        {/* an own goal says plainly who gets the point and whose player put it in */}
        <div className="arh-who">
          {sc && <strong>{ev.own ? `${sc.name} · ${teams[sc.team].name}` : sc.name}</strong>}
          <small>{ev.own ? `Point to ${teams[ev.team].name}` : teams[ev.team].name}</small>
        </div>
        <div className="arh-meta">
          {sky && (
            <span className="two">
              <img src={moveIcon('skygoal')} alt="" />2 points
            </span>
          )}
          <em>
            {rv.score[0]} – {rv.score[1]}
          </em>
          {as && (
            <span>
              <Ic n="assist" size={15} />
              {as.name}
            </span>
          )}
          <span>
            <Ic n="bolt" size={15} />
            {Math.round(ev.speed)} u/s
          </span>
          <span>{fmtClock(ev.time)}</span>
        </div>
      </div>
    </div>
  );
}
