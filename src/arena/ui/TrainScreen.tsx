/** Practice Academy: eight drills with medals plus a freeplay sandbox. */
import { useEffect, useRef, useState } from 'react';
import { HEROES } from '../content/kits';
import { DRILLS, Drill, drillConfig, type DrillDef } from '../core/drills';
import { HERO_IDS, type HeroId } from '../core/types';
import type { LocalSession } from '../presentation/controller';
import { checkCounters } from '../save/progress';
import type { Profile } from '../save/save';
import type { MatchCtx, ModeApi } from './api';
import { HeroCard } from './Home';
import { Ic } from './icons';
import { Back, Btn, Chip, arArt } from './kit';

const MEDAL = ['', 'Bronze', 'Silver', 'Gold'];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function recordDrill(p: Profile, id: string, d: Drill): { profile: Profile; earned: string[] } {
  const next: Profile = JSON.parse(JSON.stringify(p)) as Profile, earned: string[] = [], cur = next.drills[id] ?? { medal: 0, best: 0, runs: 0 };
  next.drills[id] = { medal: Math.max(cur.medal, d.medal) as 0 | 1 | 2 | 3, best: cur.best ? Math.min(cur.best, Math.round(d.elapsed * 10) / 10) : Math.round(d.elapsed * 10) / 10, runs: cur.runs + 1 };
  next.totals.drillRuns++; next.totals.practiceMinutes = Math.round((next.totals.practiceMinutes + d.elapsed / 60) * 10) / 10; checkCounters(next, earned); return { profile: next, earned };
}

function DrillHud({ drill, api, retry, exit, title }: { drill: Drill | null; api: ModeApi; retry: () => void; exit: () => void; title: string }) {
  const [, tick] = useState(0), saved = useRef(false);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 100); return () => clearInterval(t); }, []);
  useEffect(() => { if (drill && drill.state === 'done' && !saved.current) { saved.current = true; const r = recordDrill(api.getProfile(), drill.def.id, drill); api.commit(r.profile, r.earned); } }, [drill, drill?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!drill) return <div className="ar-drill free" data-testid="ar-drill"><b>{title}</b><small>Free practice. Nothing is recorded. Press Esc to leave.</small></div>;
  const over = drill.state === 'done' || drill.state === 'failed', pct = Math.min(100, (drill.progress / drill.target) * 100);
  return (
    <>
      <div className="ar-drill" data-testid="ar-drill" data-state={drill.state}><b>{drill.def.name}</b><div className="ar-drill-bar"><i style={{ width: `${pct}%` }}/></div>
        <div className="ar-drill-row"><span data-testid="ar-drill-progress">{drill.progress} / {drill.target} {drill.def.unit}</span><time data-warn={drill.left < 10 ? 1 : 0}>{fmt(drill.left)}</time></div><small>{drill.hint}</small></div>
      {over && <div className="ar-drill-end" role="alertdialog" aria-label="Drill result" data-state={drill.state}><small className="ar-kicker">{drill.state === 'done' ? 'DRILL COMPLETE' : 'DRILL FAILED'}</small>
        <h2>{drill.state === 'done' ? `${MEDAL[drill.medal]} medal` : 'Not this time'}</h2>
        <p className="ar-dim">{drill.state === 'done' ? `Finished in ${fmt(drill.elapsed)}. Gold under ${fmt(drill.def.gold)}, silver under ${fmt(drill.def.silver)}.` : drill.hint}</p>
        <div className="ar-end-actions"><Btn kind="primary" onClick={retry} data-testid="ar-drill-retry" autoFocus>Try again</Btn><Btn onClick={exit} data-testid="ar-drill-exit">Back to academy</Btn></div></div>}
    </>
  );
}

export default function TrainScreen({ api }: { api: ModeApi }) {
  const { profile } = api, [hero, setHero] = useState<HeroId>(profile.setup.hero);
  const run = (def: DrillDef | null) => {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, drill = def ? new Drill(def, seed) : null, cfg = drillConfig(def, hero, seed, profile.setup.arena), id = `p${seed}`;
    const ctx: MatchCtx = {
      id, kind: 'quick', record: false, back: 'train', subtitle: def ? def.name.toUpperCase() : 'FREEPLAY', teams: [{ name: 'You', crest: profile.setup.crest }, { name: def ? 'Targets' : 'Practice', crest: 7 }],
      init: s => { const ls = s as LocalSession; ls.onStep = drill ? (m, evs) => { drill.step(m, evs); ls.markers = drill.markers; } : null; },
      practice: <DrillHud drill={drill} api={api} title={def ? def.name : 'Freeplay'} retry={() => { api.closeSession(); run(def); }} exit={() => api.leave('train')}/>,
    };
    api.launch(cfg, ctx);
  };
  return (
    <main className="ar-screen ar-train" data-testid="ar-train">
      <div className="ar-cup-art" style={{ backgroundImage: `url(${arArt('home/train.webp')})` }} aria-hidden />
      <header className="ar-top">
        <Back onClick={api.onBack} />
        <h2>Practice Academy</h2>
        <Chip tone="gold">
          {Object.values(profile.drills).filter(m => m.medal > 0).length} / {DRILLS.length} passed
        </Chip>
      </header>
      <section className="ar-card">
        <h3>Practice hero</h3>
        <div className="ar-hrow">
          {HERO_IDS.map(h => (
            <HeroCard key={h} h={h} on={hero === h} onPick={() => setHero(h)} small />
          ))}
        </div>
        <p className="ar-dim ar-small">{HEROES[hero].style}</p>
      </section>
      <section className="ar-drills" aria-label="Drills">
        {DRILLS.map((d, i) => {
          const m = profile.drills[d.id],
            md = m?.medal ?? 0;
          return (
            <button key={d.id} className="ar-drillcard" onClick={() => run(d)} data-testid={`ar-drill-${d.id}`} data-medal={md}>
              <span className="ar-drillno">{i + 1}</span>
              <span className="ar-dc-body">
                <b>{d.name}</b>
                <small>{d.blurb}</small>
                <span className="ar-dc-meta">
                  <em>
                    {d.target} {d.unit}
                  </em>
                  <em>{fmt(d.limit)} limit</em>
                  {m?.best ? <em className="best">Best {fmt(m.best)}</em> : null}
                </span>
              </span>
              <i className="ar-medal" aria-label={md ? `${MEDAL[md]} medal` : 'No medal yet'}>
                <Ic n={md ? 'medal' : 'lock'} size={15} />
                <span>{md ? MEDAL[md] : 'Open'}</span>
              </i>
            </button>
          );
        })}
        <button className="ar-drillcard free" onClick={() => run(null)} data-testid="ar-drill-free">
          <span className="ar-drillno">
            <Ic n="target" size={20} />
          </span>
          <span className="ar-dc-body">
            <b>Freeplay</b>
            <small>An empty arena for testing your kit.</small>
            <span className="ar-dc-meta">
              <em>No limits</em>
              <em>Nothing recorded</em>
            </span>
          </span>
          <i className="ar-medal free">
            <Ic n="play" size={14} />
            <span>Play</span>
          </i>
        </button>
      </section>
    </main>
  );
}
