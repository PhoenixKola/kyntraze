import { useEffect, useRef, useState } from 'react';
import { victoryFrames, victoryPoseFor } from './victoryPose';
import type { UiSnapshot } from '../../bridge/UiSnapshot';
import { roundedTime } from '../../core/Math';
import { HintBar, ModalX, usePad } from './Chrome';
import { BuildStrip } from './BuildStrip';
import { ASSET_BASE } from '../assetBase';
import { CURRENCY, FEAT_BY_ID, UNLOCK_BY_ID, CONTRACT_BY_ID } from '../../content/meta';
import { MarksBadge } from './ProgressionScreen';
import { Num } from '../../ui/Num';
import { COSMETICS } from '../../b22/cosmetics';
import { HERO_BY_ID } from '../../content/heroes';
import { LF_COPY } from '../../b31/fractures';
import { JourneyTimeline } from './OdysseyUi';
import { useScrollMore } from '../../ui/useScrollMore';
import { runnerArt } from './Hud';
/** B31A: a Fracture Chronicles mission result: chapter wording, first-clear reward, next chapter, map. */
export interface ChronResult { kicker: string; name: string; reward: number; onNext?: () => void; nextLabel?: string; onMap: () => void }
/** P02: an online run's authoritative result and the rematch state of both seats */
export interface OnlineResultView { label: string; ranked: boolean; rank?: number; partnerHere: boolean; mine: boolean; theirs: boolean; onRematch: () => void; onLobby: () => void }
interface Props { s: UiSnapshot; onRetry: () => void; onHome: () => void; onProgress: () => void; onEndless?: () => void; chron?: ChronResult; online?: OnlineResultView }
const base = ASSET_BASE;

/** Victory and defeat share one structure (stats, build, actions) so the flow is the same; victory adds the key art, crest and a gold treatment. */
export function ResultsScreen({ s, onRetry, onHome, onProgress, onEndless, chron, online }: Props) {
  const pad = usePad(), scroll = useRef<HTMLDivElement>(null), won = s.phase === 'victory', rw = s.reward, canEndless = won && !!s.asc?.canEndless && !!onEndless, chronNext = !!(chron && won && chron.onNext);
  useScrollMore(scroll, [s.phase]);
  const heroName = HERO_BY_ID[s.hero].name;
  const od = s.ody, bosses = s.run.bossTotal > 0 && s.run.bossTotal >= s.bosses ? `${s.bosses}/${s.run.bossTotal}` : s.bosses;
  const stats: [string, string | number, string][] = [['TIME', roundedTime(s.seconds), 'Time'], ['LEVEL', s.level, 'Level'], ['ELIMS', s.kills.toLocaleString(), 'Eliminations'], od ? ['GUARDIANS', od.journey.filter(j => j.guardianDown).length, 'Guardians defeated'] : ['BOSSES', bosses, 'Bosses defeated']];
  const actions = Number(chronNext) + Number(canEndless) + (online ? 2 : 1) + Number(!!chron) + Number(!online) + 1;
  return (
    <div className={`overlay results-overlay rx ${won ? 'won' : 'lost'}`} data-testid="results-screen" data-outcome={won ? 'victory' : 'defeat'}>
      <div className="rx-bg" style={{ backgroundImage: `url(${base}ui/${won ? 'victory-key' : 'defeat-key'}.webp)` }} aria-hidden="true" />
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
          <span>
            {won ? 'STANDING AT THE SEAM' : 'THE ZONE WAS LOST'} · LV {s.level}
          </span>
        </p>
      </aside>
      <section className="rx-panel" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <ModalX onClose={onHome} label="Back to the Fracture Nexus" />
        <header className="rx-head">
          <img className="rx-crest" src={`${base}ui/${won ? 'victory-crest' : 'defeat-crest'}.png`} alt="" draggable={false} />
          <img className="rx-mini" src={`${base}${runnerArt(s.hero, s.bestForm).portrait}`} alt="" draggable={false} />
          <div className="rx-titles">
            <p className="eyebrow rx-eyebrow" data-testid="result-hero">
              {chron
                ? `${heroName} · ${chron.kicker}`.replace(/^(\w+) ·  · /i, '$1 · ')
                : od
                  ? `${heroName} · FRACTURE ODYSSEY`
                  : `${heroName} · ${won ? s.run.wonText : 'CONNECTION TO THE ZONE LOST'}`}
            </p>
            <h2 id="result-title" className="rx-title">
              {chron
                ? won
                  ? 'CHAPTER COMPLETE'
                  : 'MISSION FAILED'
                : od
                  ? won
                    ? 'THE SEAM IS WHOLE'
                    : 'THE JOURNEY ENDS'
                  : won
                    ? 'THE FRACTURE HOLDS'
                    : 'RUN TERMINATED'}
            </h2>
            {chron ? (
              <p className="rx-sub" data-testid="chron-result">
                {chron.name}
                {won
                  ? chron.reward > 0
                    ? ` · first clear +${chron.reward} Marks`
                    : ' · replay, no second reward'
                  : ' · nothing is lost. Try again, or step back to the map.'}
              </p>
            ) : (
              won && <p className="rx-sub">{heroName} sealed the rift. The zone falls quiet.</p>
            )}
            {s.b22Crest && (
              <p className="res-b22crest rx-equipped" data-testid="res-b22crest">
                <img
                  src={`${base}ui/crests/${s.b22Crest}_s.png`}
                  alt=""
                  draggable={false}
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                EQUIPPED CREST · {COSMETICS.find(c => c.id === s.b22Crest)?.name.toUpperCase() ?? ''}
              </p>
            )}
          </div>
          <div className="rx-score">
            <span className="rx-score-label">SCORE</span>
            <b className="rx-score-num"><Num value={s.score} from={0} /></b>
            <span className="rx-score-unit">PTS</span>
          </div>
        </header>
        <div className="rx-scroll" ref={scroll} data-testid="results-scroll">
          {online && (
            <p className="rx-chron" data-testid="online-result">
              <b>ONLINE · {online.label}</b>
              {online.ranked
                ? online.rank
                  ? ` · verified, board rank #${online.rank}`
                  : ' · verified result'
                : ' · exhibition: unranked, no unlocks, crests or permanent rewards'}
            </p>
          )}
          {chron && (
            <p className="rx-chron" data-testid="chron-reward">
              <b>{chron.name}</b>
              {won
                ? chron.reward > 0
                  ? ` · first clear: +${chron.reward} Marks`
                  : ' · replay: no second reward'
                : ' · the mission was lost. Nothing is taken; try again or return to the map.'}
            </p>
          )}
          <div className="rx-stats">
            {stats.map(([k, v, t]) => (
              <div key={k} className="rx-stat" title={t}>
                <span>{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <p className="rx-meta">
            <span>
              <em>ARENA</em>
              <b className="res-arena">{s.arenaName}</b>
            </span>
            <span>
              <em>SEED</em>
              <b>{s.seed}</b>
            </span>
          </p>
          {od && <JourneyTimeline o={od} />}
          {s.lf && (s.lf.summary.hist.length > 0 || s.lf.summary.stats.discovered > 0) && (
            <section className="lf-sum rx-lf" data-testid="lf-summary">
              <h4>
                LIVING FRACTURES · {s.lf.summary.stats.won} won · {s.lf.summary.stats.failed + s.lf.summary.stats.expired} missed
                {s.lf.summary.stats.relics ? ` · ${s.lf.summary.stats.relics} relic${s.lf.summary.stats.relics > 1 ? 's' : ''}` : ''}
              </h4>
              <ul>
                {s.lf.summary.hist.slice(-5).map((h, i) => (
                  <li key={i} className={h.outcome}>
                    <b>{LF_COPY[h.kind].name}</b>
                    <em>{h.outcome.toUpperCase()}</em>
                    <span>{h.note}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {s.nemesisNews.length > 0 && (
            <div className="rw-panel rx-rw rx-bond" data-testid="nemesis-news">
              <header>
                <span>FRACTURE NEMESIS</span>
              </header>
              <ul>
                {s.nemesisNews.map(l => (
                  <li key={l}>
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!s.masteryNews?.length && (
            <div className="rw-panel rx-rw rx-bond" data-testid="mastery-news">
              <header>
                <span>FRACTURE MASTERY</span>
              </header>
              <ul>
                {s.masteryNews.map(l => (
                  <li key={l}>
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {s.bondNews.length > 0 && (
            <div className="rw-panel rx-rw rx-bond" data-testid="bond-news">
              <header>
                <span>CELESTIAL BONDS</span>
              </header>
              <ul>
                {s.bondNews.map(l => (
                  <li key={l}>
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rw && (
            <div className="rw-panel rx-rw" data-testid="reward-panel">
              <header>
                <span>{CURRENCY.name} EARNED</span>
                <b data-testid="reward-total">+<Num value={rw.total} from={0} /></b>
                <MarksBadge marks={rw.balance} crest={s.crest} />
              </header>
              <ul>
                {rw.lines.map(l => (
                  <li key={l.label}>
                    <span>{l.label}</span>
                    <b>+{l.marks}</b>
                  </li>
                ))}
              </ul>
              {(rw.newFeats.length > 0 || rw.unlocked.length > 0) && (
                <div className="rw-new">
                  {rw.newFeats.map(f => (
                    <span key={f} className="rw-chip feat">
                      ★ {FEAT_BY_ID[f].name}
                    </span>
                  ))}
                  {rw.unlocked.map(u => (
                    <span key={u} className="rw-chip unlock">
                      NEW: {UNLOCK_BY_ID[u].name}
                    </span>
                  ))}
                </div>
              )}
              {rw.contract && (
                <p className="rw-contract">
                  {CONTRACT_BY_ID[rw.contract].name}: {rw.contractDone ? 'COMPLETE' : 'NOT COMPLETED · bonus pays on victory'}
                </p>
              )}
              {rw.firstRun && (
                <p className="rw-intro">
                  Marks are <b>permanent</b>. XP and upgrades reset every run; spend marks in the Armory on starting boons, tools and contracts.
                </p>
              )}
            </div>
          )}
          <BuildStrip owned={s.owned} title="BUILD" />
        </div>
        <footer className="rx-foot">
          <div className={`rx-actions n${actions}`}>
            {chronNext && (
              <button className="rx-btn gold" onClick={chron!.onNext} data-testid="chron-next" data-pad-default>
                <b>{chron!.nextLabel ?? 'NEXT CHAPTER'}</b>
                <span>→</span>
              </button>
            )}
            {canEndless && (
              <button className="rx-btn gold" onClick={onEndless} data-testid="continue-endless">
                <b>CONTINUE · ENDLESS</b>
                <span>∞</span>
              </button>
            )}
            {online && (
              <button
                className="rx-btn gold"
                onClick={online.onRematch}
                disabled={!online.partnerHere || online.mine}
                data-pad-default
                data-testid="results-rematch"
              >
                <b>
                  {!online.partnerHere
                    ? 'PARTNER LEFT'
                    : online.mine
                      ? online.theirs
                        ? 'STARTING…'
                        : 'WAITING FOR PARTNER'
                      : online.theirs
                        ? 'ACCEPT REMATCH'
                        : 'REMATCH'}
                </b>
                <span>↻</span>
              </button>
            )}
            {online && (
              <button className="rx-btn ghost" onClick={online.onLobby} data-testid="results-lobby">
                <b>ONLINE LOBBY</b>
              </button>
            )}
            {!online && (
              <button
                className={`rx-btn ${canEndless || chronNext ? 'ghost' : 'gold'}`}
                onClick={onRetry}
                data-pad-default={chronNext ? undefined : ''}
                data-pad-start
                data-testid="results-retry"
              >
                <b>{chron ? (won ? 'REPLAY MISSION' : 'RETRY MISSION') : won ? 'RUN IT AGAIN' : 'RETRY SAME SEED'}</b>
                <span>↗</span>
              </button>
            )}
            {chron && (
              <button className="rx-btn ghost" onClick={chron.onMap} data-testid="chron-map">
                <b>CHRONICLES</b>
              </button>
            )}
            {!online && (
              <button className="rx-btn ghost" onClick={onProgress} data-testid="results-armory">
                <b>ARMORY{rw && rw.balance > 0 ? ` · ${rw.balance}` : ''}</b>
              </button>
            )}
            <button className="rx-btn ghost" onClick={onHome}>
              <b>RETURN TO HUB</b>
            </button>
          </div>
          <HintBar
            hints={
              pad && !online
                ? [
                    { key: 'ENTER', pad: 'A', label: 'SELECT' },
                    { key: 'ENTER', pad: 'START', label: 'RETRY' },
                  ]
                : [{ key: 'ENTER', pad: 'A', label: 'SELECT' }]
            }
          />
        </footer>
      </section>
    </div>
  );
}

/** The hero's real sprite on the results stage: on a win the pose for the form reached (authored Victory clip, or held Transform/Sphere frames, looped
 *  ping-pong); on a loss the Idle loop under the stage's cold light. Hidden on short or narrow screens by CSS so the action footer always fits. */
function HeroPose({ hero, form, won, partner }: { hero: string; form: number; won: boolean; partner?: boolean }) {
  return won ? <VictoryPoseView hero={hero} form={form} partner={partner}/> : <DefeatPoseView hero={hero} form={form} partner={partner}/>;
}
/** a pose sheet frame in a box centred on the clip's ground origin, so a clip with a widened frame (its own origin) stands where a tight one would */
function PoseFrame({ cls, testid, form, st, i }: { cls: string; testid: string; form?: number; st: { url: string; w: number; h: number; ox: number; n: number }; i: number }) {
  const half = Math.max(st.ox, st.w - st.ox), w = Math.ceil(half * 2);
  return <div className={cls} data-testid={testid} data-form={form} aria-hidden="true" style={{ width: w, height: st.h, ['--w' as string]: `${w}px` }}>
    <span style={{ position: 'absolute', display: 'block', left: Math.round(half - st.ox), top: 0, width: st.w, height: st.h, backgroundImage: `url(${st.url})`, backgroundSize: `${st.n * st.w}px ${st.h}px`, backgroundPosition: `-${i * st.w}px 0` }}/>
  </div>;
}
function DefeatPoseView({ hero, form, partner }: { hero: string; form: number; partner?: boolean }) {
  const [st, setSt] = useState<{ url: string; w: number; h: number; ox: number; n: number; fps: number } | null>(null), [i, setI] = useState(0);
  useEffect(() => {
    let dead = false; const root = victoryPoseFor(hero, form).root;
    fetch(`${base}art/${root}/south/manifest.json`).then(r => r.json()).then(m => {
      const a = m.animations?.Idle; if (dead || !a) return;
      setSt({ url: `${base}art/${root}/south/${a.sheet}`, w: a.frame_width ?? m.frame_width, h: a.frame_height ?? m.frame_height, ox: (a.origin_px ?? m.origin_px)[0], n: a.frames, fps: Math.min(10, a.fps ?? 8) });
    }).catch(() => undefined);
    return () => { dead = true; };
  }, [hero, form]);
  useEffect(() => {
    if (!st || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let k = 0; const t = window.setInterval(() => { k = (k + 1) % st.n; setI(k); }, 1000 / st.fps); return () => window.clearInterval(t);
  }, [st]);
  if (!st) return null;
  return <PoseFrame cls={`res-pose defeat ${partner ? 'partner' : ''}`} testid={partner ? 'defeat-pose-partner' : 'defeat-pose'} st={st} i={i}/>;
}
function VictoryPoseView({ hero, form, partner }: { hero: string; form: number; partner?: boolean }) {
  const [st, setSt] = useState<{ url: string; w: number; h: number; ox: number; n: number; from: number; to: number; fps: number; intro: number } | null>(null), [i, setI] = useState(0);
  useEffect(() => {
    let dead = false; const p = victoryPoseFor(hero, form);
    fetch(`${base}art/${p.root}/south/manifest.json`).then(r => r.json()).then(m => {
      const own = m.animations?.Victory, a = own ?? m.animations?.[p.clip]; if (dead || !a) return; const f = victoryFrames(own ? 'Victory' : p.clip, a.frames, a.events);
      setSt({ url: `${base}art/${p.root}/south/${a.sheet}`, w: a.frame_width ?? m.frame_width, h: a.frame_height ?? m.frame_height, ox: (a.origin_px ?? m.origin_px)[0], n: a.frames, from: f.from, to: f.to, fps: Math.min(own ? 10 : 8, a.fps ?? 8), intro: own ? 0 : f.from }); setI(own ? 0 : f.from);
    }).catch(() => undefined);
    return () => { dead = true; };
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
  return <PoseFrame cls={`res-pose ${partner ? 'partner' : ''}`} testid={partner ? 'victory-pose-partner' : 'victory-pose'} form={form} st={st} i={i}/>;
}
