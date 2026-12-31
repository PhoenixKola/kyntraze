/** The goal collection: choose a kept goal and watch it on the pitch it was scored on. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { systemReducedMotion } from '../../core/format';
import { Ask, Empty } from '../../ui/Frame';
import { HEROES } from '../content/kits';
import { ARENAS } from '../content/progression';
import { loadArenaImages } from '../presentation/assets';
import { ArenaView, preloadHeroes } from '../presentation/view';
import { CLIP_FPS, MAX_GOALS, filmOf, frameAt, type GoalClip } from '../save/goals';
import type { Settings } from '../save/save';
import { bg, tint } from './Page';
import { arArt, fmtClock, portrait } from './kit';

const byline = (g: GoalClip) => (g.own ? 'Own goal' : (g.cast[g.scorer]?.name ?? 'Goal'));

function Film({ clip, settings }: { clip: GoalClip; settings: Settings }) {
  const cv = useRef<HTMLCanvasElement>(null),
    at = useRef(0),
    on = useRef(true),
    rate = useRef(1),
    [shown, setShown] = useState(0),
    [play, setPlay] = useState(true),
    [slow, setSlow] = useState(false),
    [ready, setReady] = useState(false);
  on.current = play;
  rate.current = slow ? 0.35 : 1;
  const calm = settings.reducedMotion || systemReducedMotion(),
    film = useRef(filmOf(clip)),
    length = (film.current.length - 1) / CLIP_FPS;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the film is remounted for another goal; settings cannot change while it is open
  useEffect(() => {
    let raf = 0,
      live = true,
      last = 0,
      tick = 0,
      view: ArenaView | null = null;
    const fit = () => view?.resize(),
      seen = new ResizeObserver(fit);
    void (async () => {
      const imgs = await loadArenaImages(clip.arena);
      await preloadHeroes(clip.cast.map((s, i) => ({ hero: s.hero, form: film.current[0].players[i].form })));
      if (!live || !cv.current) return;
      view = new ArenaView(
        cv.current,
        imgs,
        {
          reducedMotion: !!calm,
          reducedFx: settings.reducedFx,
          shake: false,
          colorblind: settings.colorblind,
          coreSkin: settings.coreSkin,
          trail: settings.trail,
          localSeats: [],
          showHints: false,
          follow: settings.follow,
          aimHelp: false,
          regalia: false,
          face: p => portrait(p.hero, p.form),
        },
        clip.arena,
      );
      seen.observe(cv.current);
      setReady(true);
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0,
          step = on.current ? dt * rate.current : 0;
        last = now;
        at.current += step;
        // the last picture stands for a moment, then the film starts again
        if (at.current > length + 1.1) {
          at.current = 0;
          view!.clearFx();
        }
        const f = frameAt(film.current, at.current);
        view!.draw(f, step, { replay: true, focus: f.core });
        if (now - tick > 60) {
          tick = now;
          setShown(Math.min(length, at.current));
        }
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      seen.disconnect();
    };
  }, []);
  return (
    <div className="am-film" data-ready={ready ? 1 : 0}>
      <div className="screen">
        <canvas ref={cv} aria-label={`${byline(clip)}, ${clip.speed} km/h`} data-testid="ar-film" />
        {!ready && <div className="ar-spinner" role="status" aria-label="Loading" />}
      </div>
      <div className="strip">
        <button type="button" className="kz-b" onClick={() => setPlay(!play)} data-testid="ar-film-play">
          {play ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          min={0}
          max={length}
          step={0.02}
          value={shown}
          style={{ '--v': length ? shown / length : 0 } as CSSProperties}
          onChange={e => {
            at.current = Number(e.target.value);
            setShown(at.current);
            setPlay(false);
          }}
          aria-label="Position in the film"
        />
        <button type="button" className="kz-b" aria-pressed={slow} onClick={() => setSlow(!slow)}>
          Slow motion
        </button>
      </div>
    </div>
  );
}

export function Goals({
  goals,
  settings,
  onGoals,
  onPlay,
}: {
  goals: GoalClip[];
  settings: Settings;
  onGoals: (g: GoalClip[]) => void;
  onPlay?: () => void;
}) {
  const [id, setId] = useState(goals[0]?.id),
    [ask, setAsk] = useState(false),
    g = goals.find(x => x.id === id) ?? goals[0];
  if (!g)
    return (
      <div className="am-body am-goals none">
        <Empty
          title="No goals kept yet"
          ghosts={
            <>
              <i style={bg(arArt('stad/aetherfall.webp'))} />
              <i style={bg(arArt('stad/gloam.webp'))} />
              <i style={bg(arArt('stad/paradox.webp'))} />
            </>
          }
          action={
            onPlay && (
              <button type="button" className="kz-b primary" onClick={onPlay}>
                Play a quick match
              </button>
            )
          }
        >
          At full time, press Keep next to a goal. Up to {MAX_GOALS} goals can be watched again here.
        </Empty>
      </div>
    );
  const by = g.cast[g.scorer] ?? g.cast[0];
  return (
    <div className="am-body am-goals" style={tint(by.hero)}>
      <ul aria-label="Kept goals">
        {goals.map((x, i) => {
          const h = (x.cast[x.scorer] ?? x.cast[0]).hero;
          return (
            <li key={x.id} style={{ ...tint(h), '--i': i } as CSSProperties}>
              <button
                type="button"
                className={x === g ? 'on' : ''}
                aria-pressed={x === g}
                onClick={() => setId(x.id)}
                data-testid={`ar-goal-${i}`}
              >
                <img src={portrait(h)} alt="" />
                <span>
                  <b>{byline(x)}</b>
                  <small>
                    {HEROES[h].name}, {new Date(x.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                  </small>
                </span>
                <em>{x.speed} km/h</em>
              </button>
            </li>
          );
        })}
      </ul>
      <section>
        <header>
          <h2>{byline(g)}</h2>
          <p>
            {fmtClock(g.time)}, {ARENAS.find(a => a.id === g.arena)?.name}, {g.score[0]}–{g.score[1]}
          </p>
          <button type="button" className="kz-b" onClick={() => setAsk(true)} data-testid="ar-goal-drop">
            Take out
          </button>
        </header>
        <Film key={g.id} clip={g} settings={settings} />
      </section>
      {ask && (
        <Ask
          title="Take this goal out?"
          yes="Take out"
          no="Keep it"
          onYes={() => {
            setAsk(false);
            onGoals(goals.filter(x => x !== g));
          }}
          onNo={() => setAsk(false)}
        >
          The film cannot be brought back.
        </Ask>
      )}
    </div>
  );
}
