/** The live match: pitch canvas plus broadcast HUD (scoreboard, local ability dock, announcements, feed, pause). Offline and online sessions share it through the Session interface. */
import { Ic } from './icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HEROES } from '../content/kits';
import { TUNE } from '../content/kits';
import { type Phase, type Team } from '../core/types';
import { ArenaView, TEAM_COL } from '../presentation/view';
import { loadArenaImages } from '../presentation/assets';
import { preloadHeroes } from '../presentation/view';
import type { Session } from '../presentation/controller';
import type { RView } from '../presentation/snapshot';
import { ACTION_LABEL, keyLabel, type Bindings } from '../presentation/input';
import type { ArenaAudio } from '../presentation/audio';
import { portrait, abilityIcon, crestArt, arArt, Btn, fmtClock, type Settings } from './kit';

export interface TeamInfo { name: string; crest: number }
interface Props {
  session: Session; arena: string; settings: Settings; teams: [TeamInfo, TeamInfo]; audio: ArenaAudio | null; bindings: Bindings;
  onSettings: () => void; onQuit: () => void; onFinish: () => void; practice?: ReactNodeLike; subtitle?: string; goalTarget?: number; hideReplayHint?: boolean;
}
type ReactNodeLike = React.ReactNode;

export function MatchScreen({ session, arena, settings, teams, audio, bindings, onSettings, onQuit, onFinish, practice, subtitle }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), feedRef = useRef<HTMLUListElement>(null), view = useRef<ArenaView | null>(null), [ready, setReady] = useState(false), [rv, setRv] = useState<RView | null>(null), [paused, setPaused] = useState(false), [confirm, setConfirm] = useState(false);
  const [rotate, setRotate] = useState(false), [flash, setFlash] = useState<{ k: number; text: string } | null>(null), [bump, setBump] = useState<[number, number]>([0, 0]), [, force] = useState(0), [awake, setAwake] = useState<{ k: number; hero: import('../core/types').HeroId; form: number; team: Team; mine: boolean } | null>(null);
  const lastPhase = useRef<Phase | ''>(''), lastScore = useRef<[number, number]>([0, 0]);
  const reduce = settings.reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __arena?: unknown }).__arena = { session };
    let live = true; const cv = canvas.current!; session.toWorld = (cx, cy) => view.current?.toWorld(cx, cy) ?? { x: 0, y: 0 };
    (async () => {
      const imgs = await loadArenaImages(arena); await preloadHeroes(session.cfg.seats.map(s => ({ hero: s.hero, form: 0 })));
      if (!live) return; const v = new ArenaView(cv, imgs, { reducedMotion: !!reduce, reducedFx: settings.reducedFx, shake: settings.shake, colorblind: settings.colorblind, coreSkin: settings.coreSkin, trail: settings.trail, localSeats: session.localSeats, showHints: settings.hints, follow: settings.follow }, arena);
      view.current = v; session.onEvents = (evs, r) => { for (const e of evs) { v.event(e, r); if (e.t === 'form' && e.on) { const p = r.players[e.p]; if (p) setAwake({ k: Date.now() + e.p, hero: p.hero, form: e.form, team: p.team, mine: session.localSeats.includes(e.p) }); } } }; setReady(true);
    })();
    return () => { live = false; session.onEvents = null; };
  }, [arena]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const v = view.current; if (v) v.opts = { ...v.opts, reducedMotion: !!reduce, reducedFx: settings.reducedFx, shake: settings.shake, colorblind: settings.colorblind, coreSkin: settings.coreSkin, trail: settings.trail, showHints: settings.hints, follow: settings.follow, localSeats: session.localSeats }; }, [settings, reduce, ready, session]);

  useEffect(() => {
    if (!ready) return; let raf = 0, last = performance.now(), hudAt = 0;
    const onResize = () => { view.current?.resize(); setRotate(window.innerHeight > window.innerWidth * 1.15); }; onResize(); window.addEventListener('resize', onResize);
    const vis = () => { if (document.hidden && !session.online) { session.pause(); setPaused(true); } }; document.addEventListener('visibilitychange', vis);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; const v = view.current; if (!v) return;
      const f = session.frame(dt); v.lastScorer = f.rv.score[0] !== lastScore.current[0] ? 0 : f.rv.score[1] !== lastScore.current[1] ? 1 : v.lastScorer;
      v.markers = session.markers ?? []; v.draw(f.rv, dt, { replay: f.replay, focus: f.focus, aimOf: p => session.localSeats.includes(p.idx) ? (f.aim.get(p.idx) ?? null) : null });
      // P04: the event feed sits over the top of the pitch; when the core or your own athlete passes beneath it, the feed steps back so neither is hidden
      const fe = feedRef.current; if (fe) { const cr = canvas.current!.getBoundingClientRect(), fr = fe.getBoundingClientRect(), over = (p: { x: number; y: number }, up: number) => { const at = v.toScreen(p.x, p.y), x = cr.left + at.x, y = cr.top + at.y; return x > fr.left - 40 && x < fr.right + 40 && y > fr.top - 40 && y - up < fr.bottom + 40; }, under = fr.height > 0 && (over(f.rv.core, 0) || session.localSeats.some(i => f.rv.players[i]?.active && over(f.rv.players[i], 60))); if ((fe.dataset.dodge === '1') !== under) fe.dataset.dodge = under ? '1' : '0'; }
      if (now - hudAt > 50) { hudAt = now; setRv(f.rv); force(n => n + 1); }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', vis); };
  }, [ready, session]);

  // the hand-off to the result screen: a timer owned by the screen, not by the announcement effect (which re-runs with every HUD refresh and used to clear it)
  const finishRef = useRef(onFinish); finishRef.current = onFinish; const finishTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(finishTimer.current), []);
  // announcements
  useEffect(() => {
    if (!rv) return; if (rv.phase !== lastPhase.current) {
      if (rv.phase === 'ot_countdown') setFlash({ k: Date.now(), text: 'OVERTIME · SUDDEN DEATH' }); if (rv.phase === 'so_intro') setFlash({ k: Date.now(), text: `SKILL SHOT · ROUND ${(rv.so?.round ?? 0) + 1}` });
      if (rv.phase === 'ended') { window.clearTimeout(finishTimer.current); finishTimer.current = window.setTimeout(() => finishRef.current(), 1400); } lastPhase.current = rv.phase;
    }
    if (rv.score[0] !== lastScore.current[0] || rv.score[1] !== lastScore.current[1]) { setBump([rv.score[0] !== lastScore.current[0] ? 1 : 0, rv.score[1] !== lastScore.current[1] ? 1 : 0]); lastScore.current = [rv.score[0], rv.score[1]]; setTimeout(() => setBump([0, 0]), 700); }
  }, [rv, onFinish]);

  const doPause = useCallback(() => { if (session.online) { setConfirm(true); return; } session.pause(); setPaused(true); audio?.sfx('ui'); }, [session, audio]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (bindings.pause.includes(e.code) && !e.repeat && !paused) doPause(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [bindings, doPause, paused]);
  useEffect(() => { const t = setInterval(() => { if (!session.paused && paused) setPaused(false); }, 200); return () => clearInterval(t); }, [session, paused]);
  const resume = () => { session.resume(); setPaused(false); audio?.sfx('ok'); };

  const local = useMemo(() => session.localSeats, [session]);
  const clock = rv ? fmtClock(rv.clock / 60) : '0:00', sc = rv?.score ?? [0, 0], warn = rv && !rv.ot && rv.clock < 30 * 60 && rv.phase === 'live', cd = rv && (rv.phase === 'countdown' || rv.phase === 'ot_countdown' || rv.phase === 'so_intro') ? Math.max(1, Math.ceil(rv.phaseT / 60)) : 0;
  const cb = settings.colorblind, banner = session.goalBanner;
  const tc = (t: Team) => TEAM_COL(t, cb);
  const mine: Team | -1 = rv?.players[local[0]]?.team ?? -1, cos = !settings.hideCosmetics && !session.cfg.practice;
  const crestFor = (t: Team) => (cos && t === mine && settings.emblem > 0 ? arArt(`cosm/emblem${settings.emblem % 4}.webp`) : crestArt(teams[t].crest));
  return (
    <div className="ar-match" data-testid="ar-match" data-phase={rv?.phase ?? 'loading'}>
      <canvas ref={canvas} className="ar-canvas" aria-label="Match pitch" data-testid="ar-canvas" />
      {!ready && (
        <div className="ar-loading" role="status">
          <div className="ar-spinner" />
          <b>Preparing the stadium…</b>
        </div>
      )}
      {rv && (
        <>
          <header className="ar-board" aria-live="off" data-testid="ar-scoreboard">
            <div className="ar-team" data-team="0" style={{ '--tc': tc(0) } as React.CSSProperties}>
              <img src={crestFor(0)} alt="" width={34} height={34} />
              <span className="ar-tn">{teams[0].name}</span>
              {cos && mine === 0 && <img className="ar-pennant" src={arArt(`cosm/banner${settings.banner % 4}.webp`)} alt="" aria-hidden />}
              <b className={`ar-sc ${bump[0] ? 'bump' : ''}`} data-testid="ar-score-0">
                {sc[0]}
              </b>
            </div>
            <div className="ar-clock" data-warn={warn ? 1 : 0}>
              <time data-testid="ar-clock">
                {rv.phase === 'so_live' || rv.phase === 'so_intro' || rv.phase === 'so_result' ? 'SHOOT-OUT' : session.cfg.noClock ? '∞' : clock}
              </time>
              <small>
                {rv.ot ? 'OVERTIME' : (subtitle ?? (session.cfg.practice ? 'PRACTICE' : session.cfg.cup ? 'FRACTURE CUP' : session.cfg.mode.toUpperCase()))}
              </small>
            </div>
            <div className="ar-team" data-team="1" style={{ '--tc': tc(1) } as React.CSSProperties}>
              <b className={`ar-sc ${bump[1] ? 'bump' : ''}`} data-testid="ar-score-1">
                {sc[1]}
              </b>
              <span className="ar-tn">{teams[1].name}</span>
              <img src={crestFor(1)} alt="" width={34} height={34} />
              {cos && mine === 1 && <img className="ar-pennant" src={arArt(`cosm/banner${settings.banner % 4}.webp`)} alt="" aria-hidden />}
            </div>
          </header>
          {rv.so && (rv.phase === 'so_live' || rv.phase === 'so_intro' || rv.phase === 'so_result') && <Shootout rv={rv} tc={tc} />}
          <div className="ar-actions">
            {!session.online && (
              <button className="ar-icon-btn" onClick={doPause} aria-label="Pause" title="Pause (Esc)" data-testid="ar-pause">
                <Ic n="pause" size={18} />
              </button>
            )}
            <button
              className="ar-icon-btn"
              onClick={() => {
                audio?.sfx('ui');
                onSettings();
                if (!session.online) doPause();
              }}
              aria-label="Options"
              title="Options"
            >
              <Ic n="gear" size={19} />
            </button>
          </div>
          <ul className="ar-feed" ref={feedRef} aria-live="polite">
            {session.feed.map(f => (
              <li key={f.id} data-kind={f.kind} style={{ '--tc': f.team >= 0 ? tc(f.team as Team) : '#fff' } as React.CSSProperties}>
                {f.text}
              </li>
            ))}
          </ul>
          {local.map(
            (seat, i) =>
              rv.players[seat] && (
                <Dock
                  key={seat}
                  p={rv.players[seat]}
                  bindings={bindings}
                  slot={i}
                  count={local.length}
                  tc={tc(rv.players[seat].team)}
                  practiceNote={!!session.cfg.practice}
                />
              ),
          )}
          {cd > 0 && (
            <div className="ar-count" key={`${rv.phase}${cd}`} data-testid="ar-countdown" aria-live="assertive">
              {cd}
            </div>
          )}
          {flash && (
            <div className="ar-flash" key={flash.k} onAnimationEnd={() => setFlash(null)}>
              {flash.text}
            </div>
          )}
          {banner && (rv.phase === 'goal' || rv.phase === 'replay' || rv.phase === 'ended') && (
            <>
              {cos && banner.ev.team === mine && !banner.ev.own && (
                <img className="ar-celeb" src={arArt(`cosm/celeb${settings.celebration % 4}.webp`)} alt="" aria-hidden />
              )}
              <GoalBanner ev={banner.ev} players={rv.players} teams={teams} tc={tc} />
            </>
          )}
          {awake && <Awakening key={awake.k} a={awake} tc={tc(awake.team)} onDone={() => setAwake(null)} />}
          {rv.phase === 'replay' && (
            <div className="ar-replay" data-testid="ar-replay" style={{ '--rp': session.replayProgress } as React.CSSProperties}>
              <b>REPLAY</b>
              {session.lastGoal && (
                <em data-testid="ar-replay-who">
                  {session.lastGoal.own ? 'Own goal' : 'Goal'} · {rv.players[session.lastGoal.scorer]?.name ?? ''} · {fmtClock(session.lastGoal.time)}
                </em>
              )}
              <i className="ar-replay-bar" aria-hidden />
              <button
                className="ar-btn quiet"
                onClick={() => {
                  session.skip();
                  audio?.sfx('ui');
                }}
                aria-label={`Skip the replay (${keyLabel(bindings.skip[0])})`}
              >
                Skip <kbd>{keyLabel(bindings.skip[0])}</kbd>
              </button>
            </div>
          )}
          {session.online && (session.lag > 0 || session.rtt > 0) && (
            <div className="ar-net" data-bad={session.rtt > 180 ? 1 : 0}>
              {session.rtt} ms
            </div>
          )}
          {practice}
        </>
      )}
      {rotate && (
        <div className="ar-rotate" role="alert">
          <div className="ar-rot-icon" aria-hidden>
            <Ic n="rotate" size={64} />
          </div>
          <h2>Rotate your device</h2>
          <p>Fracture Arena is played in landscape so the whole pitch stays visible.</p>
        </div>
      )}
      {paused && !confirm && (
        <div className="ar-scrim" role="dialog" aria-modal="true" aria-label="Paused">
          <div className="ar-modal ar-pausebox">
            <div className="ar-mbadge">
              <Ic n="pause" size={26} />
            </div>
            <small className="ar-kicker">PAUSED</small>
            <h2>Match paused</h2>
            <p className="ar-dim">The clock, bots and replay are frozen.</p>
            <div className="ar-stack">
              <Btn kind="primary" icon={<Ic n="play" size={16} />} onClick={resume} autoFocus>
                Resume
              </Btn>
              <Btn
                icon={<Ic n="gear" size={16} />}
                onClick={() => {
                  onSettings();
                }}
              >
                Options &amp; controls
              </Btn>
              <Btn kind="danger" icon={<Ic n="exit" size={16} />} onClick={() => setConfirm(true)}>
                Quit match
              </Btn>
            </div>
          </div>
        </div>
      )}
      {confirm && (
        <div className="ar-scrim" role="alertdialog" aria-modal="true" aria-label="Quit match">
          <div className="ar-modal ar-pausebox warnbox">
            <div className="ar-mbadge warn">
              <Ic n="exit" size={26} />
            </div>
            <small className="ar-kicker warn">LEAVE MATCH</small>
            <h2>Quit this match?</h2>
            <p className="ar-dim">
              {session.cfg.cup
                ? 'This fixture is not recorded as played. You can replay it from the cup screen.'
                : session.cfg.practice
                  ? 'Practice is not recorded.'
                  : 'An unfinished match is not recorded.'}
            </p>
            <div className="ar-row ar-mrow">
              <Btn onClick={() => setConfirm(false)} autoFocus icon={<Ic n="play" size={16} />}>
                Keep playing
              </Btn>
              <Btn kind="danger" onClick={onQuit} icon={<Ic n="exit" size={16} />}>
                Quit
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Shootout({ rv, tc }: { rv: RView; tc: (t: Team) => string }) {
  const so = rv.so!; const dots = (t: 0 | 1) => { const a = so.attempts[t], n = Math.max(3, a.length); return [...Array(n)].map((_, i) => <i key={i} data-r={a[i] === undefined ? 'p' : a[i] ? 'y' : 'n'}/>); };
  return <div className="ar-so"><div style={{ '--tc': tc(0) } as React.CSSProperties}>{dots(0)}</div><span>{so.att === 0 ? '◀ attacking' : 'defending'}</span><div style={{ '--tc': tc(1) } as React.CSSProperties}>{dots(1)}</div></div>;
}
function GoalBanner({ ev, players, teams, tc }: { ev: Extract<import('../core/types').Ev, { t: 'goal' }>; players: RView['players']; teams: [TeamInfo, TeamInfo]; tc: (t: Team) => string }) {
  const sc = players[ev.scorer], as = ev.assist >= 0 ? players[ev.assist] : null, word = ev.own ? 'OWN GOAL' : 'GOAL', dir = ev.team === 0 ? 1 : -1;
  const bits = useMemo(() => [...Array(26)].map((_, i) => ({ x: (i * 37) % 100, d: (i * 53) % 40 / 100, s: 0.6 + ((i * 29) % 10) / 10, r: (i * 71) % 360, w: 6 + (i * 13) % 9 })), []);
  return (
    <div className="ar-goal" style={{ '--tc': tc(ev.team), '--dir': dir } as React.CSSProperties} data-testid="ar-goal" data-own={ev.own ? 1 : 0}>
      <div className="ar-goal-bar"/><div className="ar-goal-streaks" aria-hidden><i/><i/><i/></div>
      <div className="ar-goal-bits" aria-hidden>{bits.map((b, i) => <u key={i} style={{ left: `${b.x}%`, animationDelay: `${b.d}s`, '--s': b.s, '--r': `${b.r}deg`, width: `${b.w}px`, height: `${b.w * 0.5}px` } as React.CSSProperties}/>)}</div>
      <b className="ar-goal-word" aria-label={word}>{[...word].map((ch, i) => <span key={i} className={ch === ' ' ? 'sp' : undefined} style={{ animationDelay: `${i * 0.05}s` }}>{ch}</span>)}</b>
      {/* an own goal says plainly who gets the point and whose player put it in */}
      <div className="ar-goal-who"><small>{ev.own ? `Point to ${teams[ev.team].name}` : teams[ev.team].name}</small>{sc && <strong>{ev.own ? `${sc.name} · ${teams[sc.team].name}` : sc.name}</strong>}</div>
      <div className="ar-goal-meta">{as && <span>Assist · {as.name}</span>}<span>{Math.round(ev.speed)} u/s</span><span>{fmtClock(ev.time)}</span></div>
    </div>
  );
}
function Awakening({ a, tc, onDone }: { a: { hero: import('../core/types').HeroId; form: number; mine: boolean }; tc: string; onDone: () => void }) {
  const h = HEROES[a.hero], f = h.forms[Math.min(a.form, h.forms.length - 1)];
  return (
    <div className="ar-awake" data-mine={a.mine ? 1 : 0} style={{ '--hc': h.accent, '--tc': tc } as React.CSSProperties} onAnimationEnd={e => { if (e.target === e.currentTarget) onDone(); }} data-testid="ar-awake" role="status">
      <div className="ar-awake-rays" aria-hidden/><div className="ar-awake-band"/>
      <img src={portrait(a.hero, a.form)} alt="" width={96} height={96}/>
      <div className="ar-awake-text"><small>{h.name} awakens</small><b>{f.name}</b></div>
    </div>
  );
}

function Dock({ p, bindings, slot, count, tc, practiceNote }: { p: RView['players'][number]; bindings: Bindings; slot: number; count: number; tc: string; practiceNote: boolean }) {
  const h = HEROES[p.hero], form = h.forms[p.tier + 1], thr = form?.threshold ?? 100, ready = !!p.formReady, active = p.formT > 0 && p.form > 0;
  const keys = [bindings.abilityA[0], bindings.abilityB[0], bindings.signature[0]];
  return (
    <section className="ar-dock" data-coop={count > 1 ? 1 : 0} data-side={count > 1 && slot === 1 ? 'right' : 'left'} style={{ '--tc': tc, '--hc': h.accent } as React.CSSProperties} aria-label={`${h.name} controls`} data-testid="ar-dock">
      <div className="ar-dock-hero"><img src={portrait(p.hero, active ? p.form : 0)} alt="" width={54} height={54}/><div><b>{h.name}</b><small>{active ? h.forms[p.form].name : h.role}</small></div></div>
      <div className="ar-meter boost" data-low={p.energy < 20 ? 1 : 0} title="Boost energy"><i style={{ width: `${p.energy}%` }}/><span>BOOST {Math.round(p.energy)}</span></div>
      <div className="ar-abs">{h.abilities.map((a, i) => { const cd = i === 2 ? p.sigCd : p.abCd[i], total = a.cd, frac = Math.min(1, cd / total), short = p.energy < a.cost && cd <= 0; return (
        <div
          key={a.id}
          className="ar-ab"
          data-ready={cd <= 0 && !short ? 1 : 0}
          data-short={short ? 1 : 0}
          title={`${a.name}: ${a.blurb} Cost ${a.cost} boost.`}
        >
          <img src={abilityIcon(p.hero, i, a)} alt={a.name} width={44} height={44} />
          {cd > 0 && (
            <>
              <i className="sweep" style={{ '--f': frac } as React.CSSProperties} />
              <em>{cd.toFixed(cd < 10 ? 1 : 0)}</em>
            </>
          )}
          <kbd>{keyLabel(keys[i])}</kbd>
          <small>{a.cost}</small>
        </div>
      ); })}</div>
      <div className="ar-res" data-ready={ready ? 1 : 0} data-active={active ? 1 : 0}>
        <div className="bar"><i style={{ width: `${Math.min(100, p.resonance)}%` }}/>{h.forms.slice(1).map(f => <u key={f.id} style={{ left: `${f.threshold}%` }} data-hit={p.resonance >= f.threshold ? 1 : 0}/>)}</div>
        <span>{active ? `${h.forms[p.form].name} · ${Math.ceil(p.formT / 60)}s` : ready ? <b>Awaken: {h.forms[p.formReady].name} <kbd>{keyLabel(bindings.form[0])}</kbd></b> : form ? `Resonance ${Math.floor(p.resonance)}/${thr} → ${form.name}` : 'Final form reached'}</span>
      </div>
      {practiceNote && <small className="ar-dim">Practice: nothing here is recorded</small>}
    </section>
  );
}
export const ControlsList = ({ bindings }: { bindings: Bindings }) => <dl className="ar-keys">{(Object.keys(bindings) as (keyof Bindings)[]).filter(a => a !== 'pause').map(a => <div key={a}><dt>{ACTION_LABEL[a]}</dt><dd>{bindings[a].map(k => <kbd key={k}>{keyLabel(k)}</kbd>)}</dd></div>)}</dl>;
void TUNE;
