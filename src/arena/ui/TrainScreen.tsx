/** Practice Academy: drills with medals in three groups, plus a freeplay sandbox. */
import { mmss } from '../../core/format';
import { isTouch } from '../../ui/touch';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { HEROES } from '../content/kits';
import { DRILLS, DRILL_PARTS as PARTS, Drill, drillConfig, type DrillDef, type DrillPart as Part } from '../core/drills';
import { inFront, putSpot, takeSpot, type Spot } from '../core/spot';
import type { HeroId } from '../core/types';
import { keyLabel } from '../presentation/input';
import type { LocalSession } from '../presentation/controller';
import { checkCounters } from '../save/progress';
import type { Profile } from '../save/save';
import type { MatchCtx, ModeApi } from './api';
import { Faces, Figure, MEDAL, Medal, Page, tint } from './Page';
import { Board } from './drillArt';
import { Bars, arArt } from './kit';

/** the lessons of the academy, in the words of the on-screen buttons */
const thumbWords = (t: string) =>
  t
    .replace('Hold Shift to boost', 'Push the stick past its edge to boost')
    .replace('Pass (C or K)', 'Pass')
    .replace('(V, or press the right stick)', '(the Lift button)')
    .replace('which keys to press', 'what to press')
    .replace('Press X (or the left stick)', 'Tap Block')
    .replace('Press X', 'Tap Block')
    .replace(/press F to awaken/i, m => `${m[0] === 'P' ? 'T' : 't'}ap your portrait to awaken`)
    .replace('press Pass (C or K)', 'tap Pass')
    .replace('dash (Space)', 'dash')
    .replace('lift the core (V)', 'lift the core')
    .replace(/ \((Q|E|R)\)/, '');

function recordDrill(p: Profile, id: string, d: Drill): { profile: Profile; earned: string[] } {
  const next: Profile = JSON.parse(JSON.stringify(p)) as Profile,
    earned: string[] = [],
    cur = next.drills[id] ?? { medal: 0, best: 0, runs: 0 };
  next.drills[id] = {
    medal: Math.max(cur.medal, d.medal) as 0 | 1 | 2 | 3,
    best: cur.best ? Math.min(cur.best, Math.round(d.elapsed * 10) / 10) : Math.round(d.elapsed * 10) / 10,
    runs: cur.runs + 1,
  };
  next.totals.drillRuns++;
  next.totals.practiceMinutes = Math.round((next.totals.practiceMinutes + d.elapsed / 60) * 10) / 10;
  checkCounters(next, earned);
  return { profile: next, earned };
}

/** What the free pitch remembers between frames; the session applies an order on its next step. */
interface Bench {
  session: LocalSession | null;
  order: 'save' | 'reset' | null;
  spot: Spot | null;
}
function useTrainKeys(on: { busy: () => boolean; reset: () => void; save?: () => void }) {
  const now = useRef(on);
  now.current = on;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || now.current.busy()) return;
      if (e.code === 'Backspace') {
        e.preventDefault();
        now.current.reset();
      } else if (e.code === 'KeyB') now.current.save?.();
    };
    let held = true,
      raf = 0;
    const poll = () => {
      const view = [...(navigator.getGamepads?.() ?? [])].some(g => g?.buttons[8]?.pressed);
      if (view && !held && !now.current.busy()) now.current.reset();
      held = view;
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    window.addEventListener('keydown', down);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', down);
    };
  }, []);
}
/** Never takes the focus: Space is the dash, and would press a focused button. */
function PitchKey({ k, onUse, id, children }: { k: string; onUse: () => void; id: string; children: ReactNode }) {
  return (
    <button type="button" tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={onUse} data-testid={id}>
      <kbd>{k}</kbd>
      {children}
    </button>
  );
}

function DrillHud({
  drill,
  bench,
  api,
  hero,
  retry,
  exit,
  title,
}: {
  drill: Drill | null;
  bench: Bench;
  api: ModeApi;
  hero: HeroId;
  retry: () => void;
  exit: () => void;
  title: string;
}) {
  const [, tick] = useState(0),
    saved = useRef(false);
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 100);
    return () => clearInterval(t);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: records once, when the drill ends
  useEffect(() => {
    if (drill && drill.state === 'done' && !saved.current) {
      saved.current = true;
      const r = recordDrill(api.getProfile(), drill.def.id, drill);
      api.commit(r.profile, r.earned);
    }
  }, [drill, drill?.state]);
  const reset = () => {
      if (drill) retry();
      else bench.order = 'reset';
    },
    save = () => {
      bench.order = 'save';
    };
  useTrainKeys({ busy: () => !!bench.session?.paused, reset, save: drill ? undefined : save });
  if (!drill)
    return (
      <div className="ar-drill free" data-testid="ar-drill">
        <b>{title}</b>
        <small>
          {bench.spot
            ? 'Shot saved. Put it back as often as you like.'
            : 'Nothing is recorded. Save a ball you like, then hit it again and again.'}
        </small>
        <div className="ar-drill-keys">
          <PitchKey k="⌫" onUse={reset} id="ar-ball-back">
            {bench.spot ? 'Repeat shot' : 'Ball to me'}
          </PitchKey>
          <PitchKey k="B" onUse={save} id="ar-ball-save">
            {bench.spot ? 'Save new shot' : 'Save shot'}
          </PitchKey>
        </div>
      </div>
    );
  const keys = api.getProfile().settings.bindings,
    touch = isTouch(),
    /** the lessons name the default keys; whoever changed theirs reads their own */
    say = (t: string) =>
      (touch ? thumbWords(t) : t)
        .replace(/right click/g, keyLabel(keys.slide[0]).toLowerCase() === 'right click' ? 'right click' : keyLabel(keys.slide[0]))
        .replace(/\bSpace\b/g, keyLabel(keys.dash[0])),
    over = drill.state === 'done' || drill.state === 'failed',
    pct = Math.min(100, (drill.progress / drill.target) * 100);
  return (
    <>
      <div className="ar-drill" data-testid="ar-drill" data-state={drill.state}>
        <b>{drill.def.name}</b>
        <div className="ar-drill-bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="ar-drill-row">
          <span data-testid="ar-drill-progress">
            {drill.progress} / {drill.target} {drill.def.unit}
          </span>
          <time data-warn={drill.left < 10 ? 1 : 0}>{mmss(drill.left)}</time>
        </div>
        <small>{say(drill.hint)}</small>
        <div className="ar-drill-keys">
          <PitchKey k="⌫" onUse={retry} id="ar-drill-restart">
            Restart
          </PitchKey>
        </div>
      </div>
      {over && (
        <div className="am am-drillend" role="alertdialog" aria-label="Drill result" data-state={drill.state} style={tint(hero)}>
          <Figure h={hero} />
          <section>
            <small>{drill.def.name}</small>
            <h2>{drill.state === 'done' ? `${MEDAL[drill.medal]} medal` : 'Not this time'}</h2>
            {drill.state === 'done' ? (
              <>
                <Medal m={drill.medal} className="won" />
                <p>
                  Finished in <b>{mmss(drill.elapsed)}</b>
                </p>
                <ul className="am-times">
                  <li className={drill.medal >= 3 ? 'on' : ''}>
                    <Medal m={3} />
                    {mmss(drill.def.gold)}
                  </li>
                  <li className={drill.medal >= 2 ? 'on' : ''}>
                    <Medal m={2} />
                    {mmss(drill.def.silver)}
                  </li>
                  <li className="on">
                    <Medal m={1} />
                    {mmss(drill.def.limit)}
                  </li>
                </ul>
              </>
            ) : (
              <p>
                {say(drill.hint)} You reached {drill.progress} of {drill.target} {drill.def.unit}.
              </p>
            )}
            <footer>
              <button type="button" className="kz-b primary" onClick={retry} data-testid="ar-drill-retry" autoFocus>
                Try again
              </button>
              <button type="button" className="kz-b" onClick={exit} data-testid="ar-drill-exit">
                Back to training
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}

/** the group you practised last is open when you come back from the pitch */
let last: Part = 'basics';

export default function TrainScreen({
  api,
  ask,
  onAsked,
}: {
  api: ModeApi;
  /** a drill to begin at once */ ask?: string | null;
  onAsked?: () => void;
}) {
  const { profile } = api,
    [hero, setHero] = useState<HeroId>(profile.setup.hero),
    [part, setPart] = useState<Part>(() => last);
  last = part;
  const run = (def: DrillDef | null) => {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
      drill = def ? new Drill(def, seed) : null,
      bench: Bench = { session: null, order: null, spot: null },
      cfg = drillConfig(def, hero, seed, profile.setup.arena),
      id = `p${seed}`;
    const ctx: MatchCtx = {
      id,
      kind: 'quick',
      record: false,
      back: 'train',
      subtitle: def ? def.name.toUpperCase() : 'FREEPLAY',
      teams: [
        { name: 'You', crest: profile.setup.crest },
        { name: def ? 'Targets' : 'Practice', crest: 7 },
      ],
      init: s => {
        const ls = s as LocalSession;
        bench.session = ls;
        ls.coach = drill ? m => drill.drive(m) : null;
        ls.onStep = drill
          ? (m, evs) => {
              drill.step(m, evs);
              ls.markers = drill.markers;
            }
          : m => {
              if (bench.order === 'save') {
                bench.spot = takeSpot(m) ?? bench.spot;
                const c = bench.spot?.core;
                ls.markers = c ? [{ x: c.x, y: c.y, r: 34, col: '#ffd36b', on: true }] : [];
              } else if (bench.order === 'reset') {
                const s = bench.spot ?? inFront(m);
                if (s) putSpot(m, s);
              }
              bench.order = null;
            };
      },
      practice: (
        <DrillHud
          drill={drill}
          bench={bench}
          api={api}
          hero={hero}
          title={def ? def.name : 'Freeplay'}
          retry={() => {
            api.closeSession();
            run(def);
          }}
          exit={() => api.leave('train')}
        />
      ),
    };
    api.launch(cfg, ctx);
  };
  const asked = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the drill this screen was opened with
  useEffect(() => {
    const def = DRILLS.find(x => x.id === ask);
    if (!def || asked.current) return;
    asked.current = true;
    onAsked?.();
    run(def);
  }, []);
  const won = DRILLS.filter(d => (profile.drills[d.id]?.medal ?? 0) > 0).length,
    gold = DRILLS.filter(d => profile.drills[d.id]?.medal === 3).length,
    d = HEROES[hero];
  return (
    <Page
      testId="ar-train"
      title="Training"
      sub={`${DRILLS.length} drills with medals, and an empty pitch`}
      scene={arArt('home/train.webp')}
      onBack={api.onBack}
      className="am-train"
      style={tint(hero)}
      right={
        <p className="am-tally">
          <span>
            <b>{won}</b> of {DRILLS.length} passed
          </span>
          <span>
            <Medal m={3} />
            <b>{gold}</b>
          </span>
        </p>
      }
    >
      <div className="am-body">
        <section className="am-coach">
          <Figure h={hero} />
          <div className="who">
            <h2>{d.name}</h2>
            <p>{d.role}</p>
            <Bars stats={d.stats} />
          </div>
          <Faces label="Your athlete" value={hero} onPick={setHero} />
        </section>
        <section className="am-school">
          <div className="am-parts" role="tablist" aria-label="Drill groups">
            {PARTS.map(q => {
              const all = DRILLS.filter(q.has);
              return (
                <button
                  key={q.id}
                  type="button"
                  role="tab"
                  aria-selected={part === q.id}
                  onClick={() => setPart(q.id)}
                  data-testid={`ar-part-${q.id}`}
                >
                  <b>{q.name}</b>
                  <small>
                    {all.filter(x => (profile.drills[x.id]?.medal ?? 0) > 0).length} of {all.length}
                  </small>
                </button>
              );
            })}
          </div>
          <div className="am-drills" role="tabpanel" aria-label="Drills" key={part} data-part={part}>
            {DRILLS.filter(PARTS.find(q => q.id === part)!.has).map((x, i) => {
              const m = profile.drills[x.id],
                md = m?.medal ?? 0,
                next = md < 3 ? [x.limit, x.silver, x.gold][md] : 0;
              return (
                <button
                  key={x.id}
                  type="button"
                  className={`am-drill m${md} ${x.group === 'final' ? 'free final' : ''}`}
                  onClick={() => run(x)}
                  data-testid={`ar-drill-${x.id}`}
                  data-medal={md}
                  style={{ '--i': i } as CSSProperties}
                >
                  <Board id={x.id} art={!!x.group} />
                  <Medal m={md} />
                  <span>
                    <b>{x.name}</b>
                    <small>{x.blurb}</small>
                    <em>
                      {m?.best ? <span className={next ? 'extra' : ''}>Best {mmss(m.best)}. </span> : null}
                      <span className={next ? '' : 'extra'}>{next ? `${MEDAL[md + 1]} in ${mmss(next)}` : 'All done'}</span>
                    </em>
                  </span>
                </button>
              );
            })}
            {part === 'basics' && (
              <button
                type="button"
                className="am-drill free"
                onClick={() => run(null)}
                data-testid="ar-drill-free"
                style={{ '--i': 11 } as CSSProperties}
              >
                <Board id="free" />
                <span>
                  <b>Freeplay</b>
                  <small>An empty pitch for testing your kit.</small>
                  <em>No clock, nothing recorded</em>
                </span>
              </button>
            )}
          </div>
        </section>
      </div>
    </Page>
  );
}
