/** Records: the keeper and the team on the road they walked, and the numbers of it. */
import type { CSSProperties } from 'react';
import { SPECIES } from '../content/species';
import { ZONE_BY_ID } from '../content/campaign';
import { completionPct } from '../core/session';
import type { Journal } from '../core/progress';
import { Num } from '../../ui/Num';
import { bArt } from './kit';
import { Page, Standing, landOf } from './Page';

export function Records({ journal: j, onClose }: { journal: Journal; onClose: () => void }) {
  const r = j.records,
    mins = Math.floor(r.playMs / 60000),
    pct = completionPct(j),
    bound = Object.keys(j.owned).length;
  const rows: [string, string][] = [
    ['Battles fought', `${r.battles}`],
    ['Turns fought', r.turns.toLocaleString('en')],
    ['Creatures that fell', `${r.faints}`],
    ['Bindings made', `${r.binds}`],
    ['Evolutions', `${r.evolutions}`],
    ['Echo Tower', j.tower.best ? `Floor ${j.tower.best}` : 'Not climbed'],
    ['Rare colours', `${Object.keys(j.rares).length}`],
    ['Friend duels', `${r.duelWins} won, ${r.duelLosses} lost`],
    ['Steps walked', Math.round(r.steps / 40).toLocaleString('en')],
    ['Time on the road', `${Math.floor(mins / 60)} h ${mins % 60} min`],
  ];
  return (
    <Page
      testId="bs-records-screen"
      title="Records"
      sub={`Keeper ${j.keeper.name}`}
      scene={landOf(j.zone)}
      onBack={onClose}
      backId="records-close"
      className="bm-records"
    >
      <div className="bm-walkers">
        <img src={bArt(`npc/keeper${j.keeper.look}.webp`)} alt="" draggable={false} />
        <Standing team={j.team} />
      </div>
      <section className="bm-paper bm-tallybook">
        <div className="big" style={{ '--p': pct } as CSSProperties}>
          <b>
            <Num value={pct} from={0} />%
          </b>
          <span>of the journey, now in {ZONE_BY_ID[j.zone].name}</span>
          <i aria-hidden="true" />
        </div>
        <div className="two">
          <div>
            <b>
              <Num value={r.wins} from={0} />
            </b>
            <span>{r.wins === 1 ? 'battle won' : 'battles won'}</span>
          </div>
          <div>
            <b>
              <Num value={bound} from={0} />
              <small>/{SPECIES.length}</small>
            </b>
            <span>creatures bound</span>
          </div>
        </div>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Page>
  );
}
