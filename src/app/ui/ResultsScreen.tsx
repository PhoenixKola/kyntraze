import { systemReducedMotion } from '../../core/format';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { victoryFrames, victoryPoseFor } from './victoryPose';
import type { UiSnapshot } from '../../bridge/UiSnapshot';
import { roundedTime } from '../../core/Math';
import { BuildStrip } from './BuildStrip';
import { ASSET_BASE } from '../assetBase';
import { CURRENCY, FEAT_BY_ID, UNLOCK_BY_ID, CONTRACT_BY_ID } from '../../content/meta';
import { Num } from '../../ui/Num';
import { COSMETICS } from '../../b22/cosmetics';
import { HERO_BY_ID } from '../../content/heroes';
import { LF_COPY } from '../../b31/fractures';
import { JourneyTimeline } from './OdysseyUi';
import { useScrollMore } from '../../ui/useScrollMore';
import { runnerArt } from './HudParts';
import '../results.css';
/** B31A: a Fracture Chronicles mission result: chapter wording, first-clear reward, next chapter, map. */
export interface ChronResult {
  kicker: string;
  name: string;
  reward: number;
  onNext?: () => void;
  nextLabel?: string;
  onMap: () => void;
}
/** P02: an online run's authoritative result and the rematch state of both seats */
export interface OnlineResultView {
  label: string;
  ranked: boolean;
  rank?: number;
  partnerHere: boolean;
  mine: boolean;
  theirs: boolean;
  onRematch: () => void;
  onLobby: () => void;
}
interface Props {
  s: UiSnapshot;
  onRetry: () => void;
  onHome: () => void;
  onProgress: () => void;
  onEndless?: () => void;
  chron?: ChronResult;
  online?: OnlineResultView;
}
const base = ASSET_BASE;

/** Victory and defeat share one structure (stats, build, actions) so the flow is the same; victory adds the key art, crest and a gold treatment. */
export function ResultsScreen({ s, onRetry, onHome, onProgress, onEndless, chron, online }: Props) {
  const scroll = useRef<HTMLDivElement>(null),
    won = s.phase === 'victory',
    rw = s.reward,
    canEndless = won && !!s.asc?.canEndless && !!onEndless,
    chronNext = !!(chron && won && chron.onNext);
  useScrollMore(scroll, [s.phase]);
  const heroName = HERO_BY_ID[s.hero].name;
  const od = s.ody,
    bosses = s.run.bossTotal > 0 && s.run.bossTotal >= s.bosses ? `${s.bosses}/${s.run.bossTotal}` : s.bosses;
  const stats: [string, string | number][] = [
    ['Time', roundedTime(s.seconds)],
    ['Level', s.level],
    ['Eliminations', s.kills.toLocaleString('en-US')],
    od ? ['Guardians', od.journey.filter(j => j.guardianDown).length] : ['Bosses', bosses],
  ];
  const mode = chron ? chron.kicker : od ? 'Fracture Odyssey' : won ? s.run.wonText : 'Connection to the zone lost';
  const title = chron
    ? won
      ? 'CHAPTER COMPLETE'
      : 'MISSION FAILED'
    : od
      ? won
        ? 'THE SEAM IS WHOLE'
        : 'THE JOURNEY ENDS'
      : won
        ? 'THE FRACTURE HOLDS'
        : 'RUN TERMINATED';
  const news: [string, string, string[]][] = [
    ['nemesis-news', 'Fracture Nemesis', s.nemesisNews],
    ['mastery-news', 'Fracture Mastery', s.masteryNews ?? []],
    ['bond-news', 'Celestial Bonds', s.bondNews],
  ];
  const lf = s.lf && (s.lf.summary.hist.length > 0 || s.lf.summary.stats.discovered > 0) ? s.lf.summary : null;
  return (
    <div
      className={`overlay results-overlay rx ${won ? 'won' : 'lost'}`}
      data-testid="results-screen"
      data-outcome={won ? 'victory' : 'defeat'}
    >
      <div className="rx-sky" aria-hidden="true">
        <div className="rx-bg" style={{ backgroundImage: `url(${base}ui/${won ? 'victory-key' : 'defeat-key'}.webp)` }} />
      </div>
      <div className="rx-shade" aria-hidden="true" />
      <div className="rx-motes" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <aside className={`rx-stage ${s.partner ? 'duo' : ''}`} aria-hidden="true">
        <i className="rx-shaft" />
        <div className="rx-cast">
          <i className="rx-plinth" />
          {s.partner && <HeroPose hero={s.partner.hero} form={s.partner.form} won={won} partner />}
          <HeroPose hero={s.hero} form={s.bestForm} won={won} />
        </div>
        <p className="rx-stage-name">
          <b>{s.partner ? `${heroName} & ${HERO_BY_ID[s.partner.hero].name}` : heroName}</b>
          <span>{won ? 'Standing at the seam' : 'The zone was lost'}</span>
        </p>
      </aside>
      <section className="rx-in" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <div className="rx-panel">
          <header className="rx-head">
            <img className="rx-mini" src={`${base}${runnerArt(s.hero, s.bestForm).portrait}`} alt="" draggable={false} />
            <div className="rx-titles">
              <p className="rx-eyebrow" data-testid="result-hero">
                {heroName}
                {mode && ` · ${mode}`}
              </p>
              <h2 id="result-title" className="rx-title">
                {title}
              </h2>
              {chron ? (
                <p className="rx-sub" data-testid="chron-result">
                  {chron.name}
                  {won
                    ? chron.reward > 0
                      ? `. First clear: +${chron.reward} marks.`
                      : '. A replay pays no second reward.'
                    : '. Nothing is lost: try again, or step back to the map.'}
                </p>
              ) : (
                won && (
                  <p className="rx-sub">
                    {s.partner ? `${heroName} and ${HERO_BY_ID[s.partner.hero].name}` : heroName} sealed the rift. The zone falls quiet.
                  </p>
                )
              )}
              {online && (
                <p className="rx-sub" data-testid="online-result">
                  <b>{online.label}</b>
                  {online.ranked
                    ? online.rank
                      ? ` · verified, board rank #${online.rank}`
                      : ' · verified result'
                    : ' · exhibition: no rank, unlocks or permanent rewards'}
                </p>
              )}
            </div>
          </header>
          <div className="rx-scroll" ref={scroll} data-testid="results-scroll">
            <div className="rx-tally">
              <p className="rx-score">
                <span>Score</span>
                <b className="rx-score-num">
                  <Num value={s.score} from={0} />
                </b>
                {s.record && (
                  <small className={s.record.beaten ? 'new' : ''} data-testid="result-record">
                    {!s.record.best
                      ? 'First score with this hero here'
                      : s.record.beaten
                        ? `New record, ${(s.score - s.record.best).toLocaleString('en-US')} more than before`
                        : `Your best is ${s.record.best.toLocaleString('en-US')}`}
                  </small>
                )}
              </p>
              <dl className="rx-stats">
                {stats.map(([k, v]) => (
                  <div key={k} className="rx-stat">
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rx-cols">
              {rw && (
                <section className="rx-block rx-pay" data-testid="reward-panel">
                  <h3>
                    <img src={`${base}ui/meta/mark.webp`} alt="" draggable={false} />
                    <b data-testid="reward-total">
                      +<Num value={rw.total} from={0} />
                    </b>
                    {CURRENCY.name}
                  </h3>
                  <ul>
                    {rw.lines.map((l, i) => (
                      <li key={l.label} style={{ '--i': i } as CSSProperties}>
                        <span>{l.label.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase())}</span>
                        <b>+{l.marks}</b>
                      </li>
                    ))}
                  </ul>
                  {rw.contract && (
                    <p>
                      <b>{CONTRACT_BY_ID[rw.contract].name}</b>{' '}
                      {rw.contractDone ? 'contract complete.' : 'was not completed. Its bonus pays on a victory.'}
                    </p>
                  )}
                  {rw.firstRun && (
                    <p>
                      Marks are <b>permanent</b>. XP and upgrades reset every run; spend marks in the Armory on starting boons, tools and
                      contracts.
                    </p>
                  )}
                </section>
              )}
              <div className="rx-side">
                {s.toll && (
                  <section className="rx-block rx-toll" data-testid="toll">
                    <h3>
                      {s.toll.last ? `Brought down by ${s.toll.last.name.replace(/^(The|A) /, w => w.toLowerCase())}` : 'What hurt you'}
                    </h3>
                    {s.toll.last && <p>{s.toll.last.tip}</p>}
                    <ul>
                      {s.toll.rows.map((r, i) => (
                        <li key={r.id} style={{ '--i': i, '--p': r.part } as CSSProperties}>
                          <i aria-hidden="true">{r.art && <img src={`${base}${r.art}`} alt="" draggable={false} />}</i>
                          <span>{r.name}</span>
                          <b>{r.dmg.toLocaleString('en-US')}</b>
                          <u aria-hidden="true" />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {s.dealt.length > 0 && (
                  <section className="rx-block rx-toll dealt" data-testid="dealt">
                    <h3>What your damage came from</h3>
                    <ul>
                      {s.dealt.map((r, i) => (
                        <li key={r.id} style={{ '--i': i, '--p': r.part } as CSSProperties}>
                          <i aria-hidden="true">{r.art ? <img src={`${base}${r.art}`} alt="" draggable={false} /> : r.key}</i>
                          <span>{r.name}</span>
                          <b title={`${r.dmg.toLocaleString('en-US')} damage`}>{Math.round(r.part * 100)}%</b>
                          <u aria-hidden="true" />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {rw && (rw.newFeats.length > 0 || rw.unlocked.length > 0) && (
                  <section className="rx-block rx-new">
                    <h3>New</h3>
                    {rw.newFeats.map(f => (
                      <span key={f} className="feat">
                        {FEAT_BY_ID[f].name}
                      </span>
                    ))}
                    {rw.unlocked.map(u => (
                      <span key={u}>{UNLOCK_BY_ID[u].name}</span>
                    ))}
                  </section>
                )}
                <section className="rx-block">
                  <BuildStrip owned={s.owned} title="Build" />
                  <p className="rx-meta">
                    <b className="res-arena">{s.arenaName}</b>
                    <span>
                      Seed <b>{s.seed}</b>
                    </span>
                    {s.b22Crest && (
                      <span data-testid="res-b22crest">
                        Crest <b>{COSMETICS.find(c => c.id === s.b22Crest)?.name}</b>
                      </span>
                    )}
                  </p>
                </section>
                {news.map(
                  ([id, name, lines]) =>
                    lines.length > 0 && (
                      <section key={id} className="rx-block" data-testid={id}>
                        <h3>{name}</h3>
                        {lines.map(l => (
                          <p key={l}>{l}</p>
                        ))}
                      </section>
                    ),
                )}
                {lf && (
                  <section className="rx-block rx-lf" data-testid="lf-summary">
                    <h3>Living Fractures</h3>
                    <p>
                      {lf.stats.won} won, {lf.stats.failed + lf.stats.expired} missed
                      {lf.stats.relics ? `, ${lf.stats.relics} relic${lf.stats.relics > 1 ? 's' : ''}` : ''}
                    </p>
                    <ul>
                      {lf.hist.slice(-5).map((h, i) => (
                        <li key={i} className={h.outcome}>
                          <b>{LF_COPY[h.kind].name}</b>
                          <em>{h.outcome}</em>
                          <span>{h.note}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
            {od && <JourneyTimeline o={od} />}
          </div>
        </div>
        <footer className="rx-foot">
          {chronNext && (
            <button type="button" className="rx-btn gold" onClick={chron!.onNext} data-testid="chron-next" data-pad-default>
              {chron!.nextLabel ?? 'Next chapter'}
            </button>
          )}
          {canEndless && (
            <button type="button" className="rx-btn gold" onClick={onEndless} data-testid="continue-endless">
              Continue in Endless
            </button>
          )}
          {online && (
            <button
              type="button"
              className="rx-btn gold"
              onClick={online.onRematch}
              disabled={!online.partnerHere || online.mine}
              data-pad-default
              data-testid="results-rematch"
            >
              {!online.partnerHere
                ? 'Partner left'
                : online.mine
                  ? online.theirs
                    ? 'Starting…'
                    : 'Waiting for partner'
                  : online.theirs
                    ? 'Accept rematch'
                    : 'Rematch'}
            </button>
          )}
          {online && (
            <button type="button" className="rx-btn ghost" onClick={online.onLobby} data-testid="results-lobby">
              Online lobby
            </button>
          )}
          {!online && (
            <button
              type="button"
              className={`rx-btn ${canEndless || chronNext ? 'ghost' : 'gold'}`}
              onClick={onRetry}
              data-pad-default={chronNext ? undefined : ''}
              data-pad-start
              data-testid="results-retry"
            >
              {chron ? (won ? 'Replay mission' : 'Retry mission') : won ? 'Run it again' : 'Retry same seed'}
            </button>
          )}
          {chron && (
            <button type="button" className="rx-btn ghost" onClick={chron.onMap} data-testid="chron-map">
              Chronicles
            </button>
          )}
          {!online && (
            <button type="button" className="rx-btn ghost" onClick={onProgress} data-testid="results-armory">
              Armory
              {rw && rw.balance > 0 && (
                <span>
                  <img src={`${base}ui/meta/mark.webp`} alt="" draggable={false} />
                  {rw.balance.toLocaleString('en-US')}
                </span>
              )}
            </button>
          )}
          <button type="button" className="rx-btn ghost" onClick={onHome} data-testid="results-home" data-pad-cancel>
            Return to hub
          </button>
        </footer>
      </section>
    </div>
  );
}

/** The hero's real sprite on the results stage: on a win the pose for the form reached (authored Victory clip, or held Transform/Sphere frames, looped
 *  ping-pong); on a loss the Idle loop under the stage's cold light. Hidden on short or narrow screens by CSS so the action footer always fits. */
function HeroPose({ hero, form, won, partner }: { hero: string; form: number; won: boolean; partner?: boolean }) {
  return won ? <VictoryPoseView hero={hero} form={form} partner={partner} /> : <DefeatPoseView hero={hero} form={form} partner={partner} />;
}
/** a pose sheet frame in a box centred on the clip's ground origin, so a clip with a widened frame (its own origin) stands where a tight one would */
function PoseFrame({
  cls,
  testid,
  form,
  st,
  i,
}: {
  cls: string;
  testid: string;
  form?: number;
  st: { url: string; w: number; h: number; ox: number; n: number };
  i: number;
}) {
  const half = Math.max(st.ox, st.w - st.ox),
    w = Math.ceil(half * 2);
  return (
    <div
      className={cls}
      data-testid={testid}
      data-form={form}
      aria-hidden="true"
      style={{ width: w, height: st.h, ['--w' as string]: `${w}px` }}
    >
      <span
        style={{
          position: 'absolute',
          display: 'block',
          left: Math.round(half - st.ox),
          top: 0,
          width: st.w,
          height: st.h,
          backgroundImage: `url(${st.url})`,
          backgroundSize: `${st.n * st.w}px ${st.h}px`,
          backgroundPosition: `-${i * st.w}px 0`,
        }}
      />
    </div>
  );
}
function DefeatPoseView({ hero, form, partner }: { hero: string; form: number; partner?: boolean }) {
  const [st, setSt] = useState<{ url: string; w: number; h: number; ox: number; n: number; fps: number } | null>(null),
    [i, setI] = useState(0);
  useEffect(() => {
    let dead = false;
    const root = victoryPoseFor(hero, form).root;
    fetch(`${base}art/${root}/south/manifest.json`)
      .then(r => r.json())
      .then(m => {
        const a = m.animations?.Idle;
        if (dead || !a) return;
        setSt({
          url: `${base}art/${root}/south/${a.sheet}`,
          w: a.frame_width ?? m.frame_width,
          h: a.frame_height ?? m.frame_height,
          ox: (a.origin_px ?? m.origin_px)[0],
          n: a.frames,
          fps: Math.min(10, a.fps ?? 8),
        });
      })
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [hero, form]);
  useEffect(() => {
    if (!st || systemReducedMotion()) return;
    let k = 0;
    const t = window.setInterval(() => {
      k = (k + 1) % st.n;
      setI(k);
    }, 1000 / st.fps);
    return () => window.clearInterval(t);
  }, [st]);
  if (!st) return null;
  return (
    <PoseFrame cls={`res-pose defeat ${partner ? 'partner' : ''}`} testid={partner ? 'defeat-pose-partner' : 'defeat-pose'} st={st} i={i} />
  );
}
function VictoryPoseView({ hero, form, partner }: { hero: string; form: number; partner?: boolean }) {
  const [st, setSt] = useState<{
      url: string;
      w: number;
      h: number;
      ox: number;
      n: number;
      from: number;
      to: number;
      fps: number;
      intro: number;
    } | null>(null),
    [i, setI] = useState(0);
  useEffect(() => {
    let dead = false;
    const p = victoryPoseFor(hero, form);
    fetch(`${base}art/${p.root}/south/manifest.json`)
      .then(r => r.json())
      .then(m => {
        const own = m.animations?.Victory,
          a = own ?? m.animations?.[p.clip];
        if (dead || !a) return;
        const f = victoryFrames(own ? 'Victory' : p.clip, a.frames, a.events);
        setSt({
          url: `${base}art/${p.root}/south/${a.sheet}`,
          w: a.frame_width ?? m.frame_width,
          h: a.frame_height ?? m.frame_height,
          ox: (a.origin_px ?? m.origin_px)[0],
          n: a.frames,
          from: f.from,
          to: f.to,
          fps: Math.min(own ? 10 : 8, a.fps ?? 8),
          intro: own ? 0 : f.from,
        });
        setI(own ? 0 : f.from);
      })
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [hero, form]);
  useEffect(() => {
    if (!st || st.to <= st.from) return;
    let dir = 1,
      k = st.intro,
      entered = st.intro >= st.from;
    const t = window.setInterval(() => {
      k += dir;
      if (!entered) {
        if (k >= st.from) {
          k = st.from;
          entered = true;
        }
      } else if (k >= st.to) {
        k = st.to;
        dir = -1;
      } else if (k <= st.from) {
        k = st.from;
        dir = 1;
      }
      setI(k);
    }, 1000 / st.fps);
    return () => window.clearInterval(t);
  }, [st]);
  if (!st) return null;
  return (
    <PoseFrame
      cls={`res-pose ${partner ? 'partner' : ''}`}
      testid={partner ? 'victory-pose-partner' : 'victory-pose'}
      form={form}
      st={st}
      i={i}
    />
  );
}
