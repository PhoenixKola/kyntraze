/** The live match: pitch canvas plus broadcast HUD (scoreboard, local ability dock, announcements, feed, pause). Offline and online sessions share it through the Session interface. */
import { callName } from '../core/calls';
import { systemReducedMotion } from '../../core/format';
import { Ic } from './icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formIdOf } from '../../presentation/forms/forms';
import { Ask, PauseMenu } from '../../ui/Frame';
import { heroPainting } from '../../presentation/forms/heroArt';
import { usePadLost } from '../../ui/padLost';
import { useTouch } from '../../ui/touch';
import { TouchDeck } from './TouchDeck';
import { LinkNotice } from '../../ui/LinkNotice';
import { FormReveal } from '../../ui/FormReveal';
import { formReveal, warmForms } from '../../ui/revealStore';
import type { Phase, Team } from '../core/types';
import { ArenaView, preloadHeroes, type ViewOpts } from '../presentation/view';
import { TEAM_COL } from '../presentation/view/colours';
import { loadArenaImages } from '../presentation/assets';
import type { Session } from '../presentation/controller';
import { coreAt, goalFirst, type RView } from '../presentation/snapshot';
import { keyLabel, type Bindings } from '../presentation/input';
import type { ArenaAudio } from '../presentation/audio';
import { Chain, Dock, Feed, GuestNote, GoalMoment, LineUp, liftOf, magnetOf, MiniMap, Scoreboard, type TeamInfo } from './MatchHud';
import { crestArt, arArt, fmtClock, portrait, type Settings } from './kit';

export type { TeamInfo } from './MatchHud';
interface Props {
  session: Session;
  arena: string;
  settings: Settings;
  teams: [TeamInfo, TeamInfo];
  audio: ArenaAudio | null;
  bindings: Bindings;
  onSettings: () => void;
  onQuit: () => void;
  onFinish: () => void;
  practice?: ReactNodeLike;
  subtitle?: string;
  goalTarget?: number;
  hideReplayHint?: boolean;
}
type ReactNodeLike = React.ReactNode;

export function MatchScreen({ session, arena, settings, teams, audio, bindings, onSettings, onQuit, onFinish, practice, subtitle }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    feedRef = useRef<HTMLUListElement>(null),
    boardRef = useRef<HTMLElement>(null),
    dockRef = useRef<HTMLElement>(null),
    dock2Ref = useRef<HTMLElement>(null),
    view = useRef<ArenaView | null>(null),
    [ready, setReady] = useState(false),
    [rv, setRv] = useState<RView | null>(null),
    [paused, setPaused] = useState(false),
    [confirm, setConfirm] = useState(false);
  const thumbs = useTouch() && session.localSeats.length === 1;
  const [rotate, setRotate] = useState(false),
    [flash, setFlash] = useState<{ k: number; text: string } | null>(null),
    [bump, setBump] = useState<[number, number]>([0, 0]),
    [, force] = useState(0);
  const lastPhase = useRef<Phase | ''>(''),
    lastScore = useRef<[number, number]>([0, 0]);
  const reduce = settings.reducedMotion || systemReducedMotion();

  const viewOpts: ViewOpts = {
    reducedMotion: !!reduce,
    reducedFx: settings.reducedFx,
    shake: settings.shake,
    colorblind: settings.colorblind,
    coreSkin: settings.coreSkin,
    trail: settings.trail,
    localSeats: session.localSeats,
    showHints: settings.hints,
    follow: settings.follow,
    aimHelp: settings.aimHelp,
    regalia: settings.regalia,
    face: p => portrait(p.hero, p.form),
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: one view per arena; the screen is remounted for another session and options are applied below
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __arena?: unknown }).__arena = { session };
    let live = true;
    const cv = canvas.current!;
    session.toWorld = (cx, cy) => view.current?.toWorld(cx, cy) ?? { x: 0, y: 0 };
    (async () => {
      const imgs = await loadArenaImages(arena);
      await preloadHeroes(session.cfg.seats.map(s => ({ hero: s.hero, form: 0 })));
      if (!live) return;
      const v = new ArenaView(cv, imgs, viewOpts, arena);
      view.current = v;
      session.onEvents = (evs, r) => {
        for (const e of evs) {
          v.fx.event(e, 'p' in e ? coreAt(r, e.p) : e.t === 'goal' ? goalFirst(r) : r);
          if (e.t === 'form' && e.on && session.localSeats.includes(e.p)) {
            const p = r.players[e.p],
              id = p && formIdOf(p.hero, e.form);
            if (id)
              formReveal.show(
                id,
                !session.online && session.localSeats.length === 1 ? 'band' : 'slim',
                v.opts.reducedMotion,
                session.online || session.localSeats.length > 1 ? 1200 : v.opts.reducedMotion ? 650 : 900,
              );
          }
        }
      };
      setReady(true);
    })();
    for (const i of session.localSeats) warmForms(session.cfg.seats[i].hero);
    return () => {
      live = false;
      session.onEvents = null;
      formReveal.clear();
    };
  }, [arena]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: viewOpts is rebuilt every render from the settings listed here
  useEffect(() => {
    // a thumb aims less finely than a mouse
    session.help = settings.aimHelp || thumbs;
    if (view.current) view.current.opts = viewOpts;
  }, [settings, reduce, ready, session, thumbs]);

  useEffect(() => {
    if (!ready) return;
    let raf = 0,
      last = performance.now(),
      hudAt = 0;
    const onResize = () => {
      view.current?.resize();
      setRotate(window.innerHeight > window.innerWidth * 1.15);
    };
    onResize();
    window.addEventListener('resize', onResize);
    const vis = () => {
      if (document.hidden && !session.online) {
        session.pause();
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', vis);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const v = view.current;
      if (!v) return;
      const f = session.frame(dt);
      v.lastScorer = f.rv.score[0] !== lastScore.current[0] ? 0 : f.rv.score[1] !== lastScore.current[1] ? 1 : v.lastScorer;
      v.markers = session.markers ?? [];
      v.draw(f.rv, dt * f.rate, {
        replay: f.replay,
        focus: f.focus,
        aimOf: p => (session.localSeats.includes(p.idx) ? (f.aim.get(p.idx) ?? null) : null),
      });
      // a part of the HUD steps back while the core or your athlete is underneath it
      if (!canvas.current) return;
      const cr = canvas.current.getBoundingClientRect(),
        spots =
          f.rv.phase === 'goal'
            ? []
            : [f.rv.core, ...(f.rv.spare ? [f.rv.spare] : []), ...session.localSeats.map(i => f.rv.players[i]).filter(p => p?.active)].map(
                p => ({
                  ...v.toScreen(p.x, p.y, p.alt),
                  up: 'idx' in p ? 130 * v.s * v.zoom : 20,
                }),
              );
      for (const el of [boardRef.current, feedRef.current, dockRef.current, dock2Ref.current]) {
        if (!el) continue;
        const r = el.getBoundingClientRect(),
          under =
            r.height > 0 &&
            spots.some(
              q =>
                cr.left + q.x > r.left - 14 &&
                cr.left + q.x < r.right + 14 &&
                cr.top + q.y > r.top - 6 &&
                cr.top + q.y - q.up < r.bottom + 6,
            );
        if ((el.dataset.dodge === '1') !== under) el.dataset.dodge = under ? '1' : '0';
      }
      if (now - hudAt > 50) {
        hudAt = now;
        setRv(f.rv);
        force(n => n + 1);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ready, session]);

  // the hand-off to the result screen: a timer owned by the screen, not by the announcement effect (which re-runs with every HUD refresh and used to clear it)
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const finishTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(finishTimer.current), []);
  // announcements
  useEffect(() => {
    if (!rv) return;
    if (rv.phase !== lastPhase.current) {
      if (rv.phase === 'ot_countdown') setFlash({ k: Date.now(), text: 'OVERTIME · SUDDEN DEATH' });
      if (rv.phase === 'so_intro') setFlash({ k: Date.now(), text: `SKILL SHOT · ROUND ${(rv.so?.round ?? 0) + 1}` });
      if (rv.phase === 'ended') {
        if (rv.endReason !== 'overtime' && rv.endReason !== 'goal limit') setFlash({ k: Date.now(), text: 'FULL TIME' });
        window.clearTimeout(finishTimer.current);
        finishTimer.current = window.setTimeout(() => finishRef.current(), 1400);
      }
      lastPhase.current = rv.phase;
    }
    if (rv.score[0] !== lastScore.current[0] || rv.score[1] !== lastScore.current[1]) {
      setBump([rv.score[0] !== lastScore.current[0] ? 1 : 0, rv.score[1] !== lastScore.current[1] ? 1 : 0]);
      lastScore.current = [rv.score[0], rv.score[1]];
      setTimeout(() => setBump([0, 0]), 700);
    }
  }, [rv, onFinish]);

  const doPause = useCallback(() => {
    if (session.online) {
      setConfirm(true);
      return;
    }
    session.pause();
    setPaused(true);
    audio?.sfx('ui');
  }, [session, audio]);
  usePadLost(() => {
    if (!session.online && !paused && !session.result) doPause();
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (bindings.pause.includes(e.code) && !e.repeat && !paused) doPause();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [bindings, doPause, paused]);
  useEffect(() => {
    const t = setInterval(() => {
      if (!session.paused && paused) setPaused(false);
    }, 200);
    return () => clearInterval(t);
  }, [session, paused]);
  const resume = () => {
    session.resume();
    setPaused(false);
    audio?.sfx('ok');
  };

  const unsaved = session.cfg.cup
    ? 'This fixture is not recorded. You can replay it from the cup screen.'
    : session.cfg.practice
      ? 'Practice is not recorded.'
      : 'An unfinished match is not recorded.';
  const local = useMemo(() => session.localSeats, [session]);
  const cd =
      rv && (rv.phase === 'countdown' || rv.phase === 'ot_countdown' || rv.phase === 'so_intro')
        ? Math.max(1, Math.ceil(rv.phaseT / 60))
        : 0,
    opening = !!rv && rv.phase === 'countdown' && rv.tick < 200 && !session.cfg.practice;
  const cb = settings.colorblind,
    banner = session.goalBanner;
  const tc = (t: Team) => TEAM_COL(t, cb);
  const mine: Team | -1 = rv?.players[local[0]]?.team ?? -1,
    cos = !settings.hideCosmetics && !session.cfg.practice;
  const crestFor = (t: Team) =>
    cos && t === mine && settings.emblem > 0 ? arArt(`cosm/emblem${settings.emblem % 4}.webp`) : crestArt(teams[t].crest);
  return (
    <div className="ar-match" data-touch={thumbs ? 1 : 0} data-testid="ar-match" data-phase={rv?.phase ?? 'loading'}>
      <canvas ref={canvas} className="ar-canvas" aria-label="Match pitch" data-testid="ar-canvas" />
      {!ready && (
        <div className="ar-loading" role="status">
          <div className="ar-spinner" />
          <b>Preparing the stadium…</b>
        </div>
      )}
      {rv && (
        <>
          <Scoreboard
            ref={boardRef}
            rv={rv}
            session={session}
            teams={teams}
            tc={tc}
            bump={bump}
            crest={crestFor}
            pennant={t => (cos && t === mine ? arArt(`cosm/banner${settings.banner % 4}.webp`) : null)}
            subtitle={subtitle}
          />
          <div className="ar-actions" hidden={paused}>
            {!session.online && (
              <button type="button" className="ar-icon-btn" onClick={doPause} aria-label="Pause" title="Pause (Esc)" data-testid="ar-pause">
                <Ic n="pause" size={18} />
              </button>
            )}
            <button
              type="button"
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
          <GuestNote rv={rv} />
          <Feed ref={feedRef} items={session.feed} players={rv.players} local={local} tc={tc} />
          {rv.phase !== 'replay' &&
            !thumbs &&
            local.map(
              (seat, i) =>
                rv.players[seat] && (
                  <Dock
                    key={seat}
                    ref={i ? dock2Ref : dockRef}
                    p={rv.players[seat]}
                    keys={session.keys(seat)}
                    slot={i}
                    count={local.length}
                    tc={tc(rv.players[seat].team)}
                    names={rv.phase === 'countdown'}
                    call={rv.phase === 'live' || rv.phase === 'countdown' ? callName(rv, seat) : null}
                    lift={liftOf(rv, seat)}
                    magnet={magnetOf(rv, seat)}
                    up={rv.core.alt > 0.5}
                  />
                ),
            )}
          {thumbs && rv.phase !== 'replay' && rv.phase !== 'ended' && !paused && rv.players[local[0]] && (
            <TouchDeck
              p={rv.players[local[0]]}
              tc={tc(rv.players[local[0]].team)}
              call={rv.phase === 'live' || rv.phase === 'countdown' ? callName(rv, local[0]) : null}
              lift={liftOf(rv, local[0])}
              magnet={magnetOf(rv, local[0])}
            />
          )}
          {local.map(
            (seat, i) =>
              rv.phase === 'live' &&
              rv.players[seat] && <Chain key={seat} p={rv.players[seat]} combo={session.tricks.get(seat)} slot={i} count={local.length} />,
          )}
          {(rv.phase === 'live' || rv.phase === 'countdown' || rv.phase === 'ot_countdown') && !opening && (
            <MiniMap rv={rv} local={local} cols={[tc(0), tc(1)]} mid={local.length > 1} />
          )}
          {opening && <LineUp rv={rv} teams={teams} tc={tc} crest={crestFor} mine={local[0]} />}
          {cd > 0 && (
            <div className="arh-count" key={`${rv.phase}${cd}`} data-testid="ar-countdown" aria-live="assertive">
              {cd}
            </div>
          )}
          {flash && (
            <div className="arh-flash" key={flash.k} onAnimationEnd={() => setFlash(null)}>
              {flash.text}
            </div>
          )}
          {banner && (rv.phase === 'goal' || (rv.phase === 'ended' && (rv.endReason === 'overtime' || rv.endReason === 'goal limit'))) && (
            <GoalMoment
              ev={banner.ev}
              rv={rv}
              teams={teams}
              tc={tc}
              settings={settings}
              celeb={cos && banner.ev.team === mine && !banner.ev.own}
            />
          )}
          {rv.phase === 'replay' && (
            <div className="arh-replay" data-testid="ar-replay" style={{ '--rp': session.replayProgress } as React.CSSProperties}>
              <b>REPLAY</b>
              {session.lastGoal && (
                <em data-testid="ar-replay-who">
                  {session.lastGoal.own ? 'Own goal' : 'Goal'} · {rv.players[session.lastGoal.scorer]?.name ?? ''} ·{' '}
                  {fmtClock(session.lastGoal.time)}
                </em>
              )}
              <i className="arh-replay-bar" aria-hidden />
              <button
                type="button"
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
      {session.net && !session.result && <LinkNotice net={session.net} pill onLeave={onQuit} />}
      <FormReveal />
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
        <PauseMenu
          kicker={rv ? `${teams[0].name} ${rv.score[0]} : ${rv.score[1]} ${teams[1].name}` : undefined}
          note="The clock, the bots and the replay are frozen."
          onClose={resume}
          entries={[
            { id: 'resume', label: 'Resume', hint: 'Back onto the pitch.', run: resume },
            { id: 'options', label: 'Options', hint: 'Sound, camera, controls and aim help.', run: onSettings },
            { id: 'quit', label: 'Quit match', hint: unsaved, tone: 'danger', run: () => setConfirm(true) },
          ]}
          art={rv?.players[local[0]] && heroPainting(rv.players[local[0]].hero, rv.players[local[0]].form)}
        />
      )}
      {confirm && (
        <Ask title="Quit this match?" yes="Quit" no="Keep playing" onYes={onQuit} onNo={() => setConfirm(false)}>
          {unsaved}
        </Ask>
      )}
    </div>
  );
}
